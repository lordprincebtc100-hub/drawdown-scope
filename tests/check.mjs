import test from "node:test";
import assert from "node:assert/strict";
import { analyze, run, operationalReport } from "../dist/engine.js";
import { generate, reference } from "../benchmarks/reference.mjs";
const sample = [500, -200, -450, 300, -100];
test("input contract", () => {
  for (const bad of [
    [],
    [null],
    [Infinity],
    [1.2],
    [{}],
    new Array(1000001),
    new Array(2),
    [9000000001],
  ])
    assert.throws(() => analyze(bad));
  for (const k of [0, -1, 1.2, Infinity, 2147483648])
    assert.throws(() => analyze(sample, k));
  for (const text of ["null", "{", "[]", " ".repeat(32000001)])
    assert.throws(() => run(text));
});
test("differential replay and immutability", () => {
  for (let seed = 1; seed <= 500; seed++) {
    const a = generate((seed % 150) + 1, seed),
      k = (seed % 40) + 1;
    const before = structuredClone(a);
    assert.deepEqual(analyze(a, k), reference(a, k));
    assert.deepEqual(a, before);
  }
});
test("ties, boundaries, reversed order and singleton", () => {
  for (const a of [
    sample,
    [...sample].reverse(),
    [sample[0]],
    Array(101).fill(sample[0]),
  ])
    for (const k of [1, 2, 1000, 2147483647])
      assert.deepEqual(run(JSON.stringify(a), k), reference(a, k));
});
test("worker integration", async () => {
  globalThis.self = globalThis;
  await import("../dist/worker.js");
  for (const text of ["{", "[]", JSON.stringify(sample)]) {
    let result;
    globalThis.postMessage = (x) => (result = x);
    self.onmessage({ data: { text, parameter: 30 } });
    if (text.length > 2) {
      assert.equal(result.report.observations, sample.length);
      for (const [field, value] of Object.entries(reference(sample)))
        assert.equal(result.report[field], value);
    }
    else assert.ok(result.error);
  }
  let result;
  globalThis.postMessage = (x) => (result = x);
  self.onmessage({ data: { text: "[-300,-100,90]", parameter: 1, reserve: { openingCents: 500, floorCents: 200 } } });
  assert.equal(result.report.extraOpeningCashCents, 100);
});

test("form lifecycle and download", async () => {
  const nodes = new Map();
  const element = () => ({
    remove() {},
    replaceChildren() {},
    append() {},
    removeAttribute(key) {
      delete this[key];
    },
  });
  globalThis.document = {
    createElement: element,
    querySelector(key) {
      if (!nodes.has(key)) nodes.set(key, element());
      return nodes.get(key);
    },
  };
  let active;
  globalThis.Worker = class {
    constructor() {
      active = this;
    }
    terminate() {}
    postMessage(msg) {
      this.message = msg;
    }
  };
  await import("../dist/app.js");
  const form = nodes.get("form"),
    submit = () => form.onsubmit({ preventDefault() {} });
  nodes.get("textarea").value = JSON.stringify(sample);
  nodes.get("#parameter").valueAsNumber = 1;
  submit();
  assert.equal(active.message.parameter, 1);
  active.onmessage({ data: { report: analyze(sample, 1) } });
  assert.equal(nodes.get("a").hidden, false);
  nodes.get("#opening").value = "";
  nodes.get("#floor").value = "100";
  nodes.get("#floor").valueAsNumber = 100;
  submit();
  assert.match(nodes.get("output").textContent, /Enter opening cash/);
  nodes.get("#opening").value = "500";
  nodes.get("#opening").valueAsNumber = 500;
  submit();
  assert.deepEqual(active.message.reserve, { openingCents: 500, floorCents: 100 });
  active.onmessage({ data: { report: operationalReport("[50,-10]", 1, active.message.reserve) } });
  assert.equal(nodes.get("a").hidden, false);
  form.onreset();
  assert.equal(nodes.get("a").hidden, true);
  submit();
  active.onmessage({ data: { error: "Invalid" } });
  assert.equal(nodes.get("output").textContent, "Invalid");
  submit();
  const old = active;
  submit();
  old.onerror();
  assert.match(nodes.get("output").textContent, /Calculating/);
  active.onerror();
  assert.match(nodes.get("output").textContent, /unavailable/);
  globalThis.Worker = class {
    constructor() {
      throw Error("disabled");
    }
  };
  submit();
  assert.match(nodes.get("output").textContent, /Unable/);
});

test("reject decimal and exponent coercion", () => {
  for (const s of ["[1e-400]", "[9007199254740990.1]"])
    assert.throws(() => run(s), /whole numbers/);
});

test("Holding period sensitivity", () => {
  const series = [-500, -400, 100];
  assert.equal(analyze(series, 1).lossCents, 500);
  assert.equal(analyze(series, 2).lossCents, 900);
});

test("operational report includes the decision context", async () => {
  const { operationalReport } = await import("../dist/engine.js");
  const report = operationalReport("[-100,-200,400]", 2);
  assert.equal(report.meanLossCentsPerPeriod, 150);
  assert.throws(() => operationalReport("[1e-400]", 1));
});


test("cash reserve stress is a separate historical full-series scenario", () => {
  const text = "[-300,-100,90]";
  const result = operationalReport(text, 1, { openingCents: 500, floorCents: 200 });
  assert.equal(result.lossCents, 300);
  assert.equal(result.openingCashCents, 500);
  assert.equal(result.reserveFloorCents, 200);
  assert.equal(result.closingCashCents, 190);
  assert.equal(result.lowestCashCents, 100);
  assert.equal(result.lowestCashPeriod, 2);
  assert.equal(result.firstBelowFloorPeriod, 2);
  assert.equal(result.closesBelowFloor, 2);
  assert.equal(result.extraOpeningCashCents, 100);
  assert.equal(operationalReport(text, 3, { openingCents: 500, floorCents: 200 }).extraOpeningCashCents, 100);
  assert.equal("openingCashCents" in operationalReport(text, 3), false);
});

test("reserve opening breach, exact floor, ties and negative cash", () => {
  const opening = operationalReport("[20,10]", 2, { openingCents: 100, floorCents: 120 });
  assert.equal(opening.firstBelowFloorPeriod, 0);
  assert.equal(opening.lowestCashPeriod, 0);
  assert.equal(opening.closesBelowFloor, 0);
  assert.equal(opening.extraOpeningCashCents, 20);
  const noBreach = operationalReport("[10,-10,0]", 2, { openingCents: 100, floorCents: 100 });
  assert.equal(noBreach.firstBelowFloorPeriod, null);
  assert.equal(noBreach.lowestCashPeriod, 0);
  assert.equal(noBreach.extraOpeningCashCents, 0);
  const negative = operationalReport("[-500,100]", 2, { openingCents: 0, floorCents: 100 });
  assert.equal(negative.lowestCashCents, -500);
  assert.equal(negative.closingCashCents, -400);
  assert.equal(negative.closesBelowFloor, 2);
  assert.equal(negative.extraOpeningCashCents, 600);
});

test("reserve scenario validates limits and whole cents", () => {
  for (const reserve of [
    { openingCents: -1, floorCents: 0 },
    { openingCents: 0, floorCents: -1 },
    { openingCents: 9000000001, floorCents: 0 },
    { openingCents: 0, floorCents: 1.1 },
    { openingCents: NaN, floorCents: 0 },
    { openingCents: "100", floorCents: 0 },
  ]) assert.throws(() => operationalReport("[0]", 1, reserve), /whole cents/);
  assert.equal(
    operationalReport("[-9000000000]", 1, {openingCents: 9000000000, floorCents: 9000000000}).extraOpeningCashCents,
    9000000000
  );
});
