export type Observation = number;
export interface Batch {
  values: readonly Observation[];
  parameter?: number;
}
function integer(x: unknown): x is number {
  return (
    typeof x === "number" &&
    Number.isSafeInteger(x) &&
    Math.abs(x) <= 9000000000
  );
}
function validRow(v: unknown): v is Observation {
  return integer(v);
}
export function analyze(a: readonly Observation[], k = 30) {
  if (!Array.isArray(a) || a.length === 0 || a.length > 1000000)
    throw new RangeError("Provide 1 to 1,000,000 observations");
  if (!Number.isSafeInteger(k) || k < 1 || k > 2147483647)
    throw new RangeError("Parameter must be an integer from 1 to 2147483647");
  for (let i = 0; i < a.length; i++)
    if (!validRow(a[i]))
      throw new TypeError("Invalid observation at index " + i);
  // Monotonic prefix queue

  const prefix = new Float64Array(a.length + 1),
    queue = new Uint32Array(a.length + 1);
  let head = 0,
    tail = 1,
    lossCents = 0,
    start = 0,
    end = 0;
  for (let i = 1; i <= a.length; i++) {
    prefix[i] = prefix[i - 1]! + a[i - 1]!;
    while (queue[head]! < i - k) head++;
    const best = queue[head]!,
      loss = prefix[best]! - prefix[i]!;
    if (loss > lossCents) {
      lossCents = loss;
      start = best;
      end = i;
    }
    while (tail > head && prefix[queue[tail - 1]!]! < prefix[i]!) tail--;
    queue[tail++] = i;
  }
  return { lossCents, start, end };
}
export type Report = ReturnType<typeof analyze>;
function parseBatch(text: string) {
  if (text.length > 32000000)
    throw new RangeError("Input exceeds 32 million characters");
  // Reject lossy coercions such as 1e-400 becoming zero or a fraction
  // near MAX_SAFE_INTEGER silently rounding to a whole number.
  if (/[.eE]/.test(text))
    throw new TypeError("Use whole numbers without decimals or exponents.");
  const values: unknown = JSON.parse(text);
  if (!Array.isArray(values)) throw new TypeError("Expected a JSON array");
  return values;
}

export function run(text: string, parameter?: number): Report {
  return analyze(parseBatch(text), parameter);
}

export interface ReserveScenario {
  openingCents: number;
  floorCents: number;
}

// A historical cash scenario, separate from absolute peak-to-trough loss.
// Period 0 is opening cash; period i is closing cash after i changes.
function replayReserve(values: readonly Observation[], reserve: ReserveScenario) {
  const { openingCents, floorCents } = reserve;
  if (!integer(openingCents) || openingCents < 0 ||
      !integer(floorCents) || floorCents < 0)
    throw new RangeError("Opening cash and reserve floor must be whole cents from 0 to 9 billion");
  let balance = openingCents,
    minimum = openingCents,
    minimumPeriod = 0,
    firstBreach: number | null = balance < floorCents ? 0 : null,
    closesBelowFloor = 0;
  for (let i = 0; i < values.length; i++) {
    balance += values[i]!;
    if (balance < minimum) {
      minimum = balance;
      minimumPeriod = i + 1;
    }
    if (balance < floorCents) {
      closesBelowFloor++;
      if (firstBreach === null) firstBreach = i + 1;
    }
  }
  return {
    openingCashCents: openingCents,
    reserveFloorCents: floorCents,
    closingCashCents: balance,
    lowestCashCents: minimum,
    lowestCashPeriod: minimumPeriod,
    firstBelowFloorPeriod: firstBreach,
    closesBelowFloor,
    extraOpeningCashCents: Math.max(0, floorCents - minimum),
  };
}

// Keep the core API and receipt shape stable for callers without a scenario.
export function operationalReport(text: string, parameter: number, reserve?: ReserveScenario) {
  const values = parseBatch(text);
  const report = analyze(values, parameter);
  const count = values.length;
  const base = { ...report, observations: count, maxPeriods: parameter, lossPeriods: report.end - report.start, meanLossCentsPerPeriod: report.lossCents / Math.max(1, report.end - report.start) };
  return reserve === undefined ? base : { ...base, ...replayReserve(values, reserve) };
}
