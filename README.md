# Largest Loss Finder

[Open the calculator](https://lordprincebtc100-hub.github.io/drawdown-scope/) · [Technical design](docs/ARCHITECTURE.md)

## Which stretch of time lost the most money?

A shop can have a profitable month and still suffer several difficult days in a row. This tool finds the biggest combined loss over a run of consecutive days, weeks or other equal periods.

## How it works

Enter one change in cents for each period, oldest first. Use a minus sign for a loss. The tool keeps a running total. At each step it looks back for the highest earlier total within your time limit and measures how far the total has fallen.

## Try it in your browser

1. Copy `[500,-200,-450,300,-100]` into the box, including the square brackets.
2. Set maximum periods to 2. Treat each entry as one day.
3. Select **Analyze**. Your browser does the calculation on your device.

**Reading the report** — Loss Cents is 650. Days two and three lost $2.00 and $4.50, adding up to $6.50. Start is 1 because counting begins at zero. End is 3 because the first entry after the loss is excluded.

The limit is a maximum, so a single day can win. This measures a past cash loss in cents. It cannot predict future losses.

Choose **Download JSON** to save a copy of the results as a text file, or **Clear** to start again.

---

## Cash reserve stress scenario (optional)

A shop owner can repeat past daily cash changes against a hypothetical opening
balance and a minimum cash floor, instead of considering absolute rolling loss
alone. Enter opening cash 500 cents, minimum reserve 200 cents and signed
changes `[-300,-100,90]`. Closing balances are 200, 100 and 190 cents; the
lowest balance is 100 at close 2. The first breach is close 2 and two closes
are below the floor. Another 100 opening cents would have met the floor through
this **historical replay**. Max-period loss is still calculated separately:
with a one-period window it is 300 cents, while the reserve scenario uses the
entire series.

Leave opening cash blank to keep the old report shape. Both optional scenario
inputs use nonnegative integer cents, with a 9 billion cent cap; blank floor
defaults to zero. Period 0 refers to the opening balance and period n is the
closing balance after n entries. A no-breach first period is represented by
JSON null and displayed as None. Exactly meeting the floor is not a breach.
The JSON report includes the opening and floor assumptions, closing and lowest
cash, lowest period, first breach and closing-balance breach count, and extra
opening cash. All calculations are in the browser, with no uploads or account
connections. This is neither a prediction nor financial/investment advice,
and absolute cash loss in cents is not percentage market drawdown.

## Holding period sensitivity

Two consecutive losses of 500 and 400 cents produce a worst loss of 500 cents over one period and 900 over two. State the window whenever reporting the result.

[Calculation](src/engine.ts) · [Regression test](tests/check.mjs) · [Related work: Weekly Cash Flow](https://github.com/lordprincebtc100-hub/weekly-cash-flow) · [Portfolio](https://github.com/lordprincebtc100-hub/data-analysis-portfolio)

## Developer quickstart

Install Node.js 24 and run from the repository root.

```sh
npm ci
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8080 in a modern browser. On Windows use `py -3` for Python. Paste `[500,-200,-450,300,-100]` and choose **Analyze** with default settings. Expect `{"lossCents": 650, "start": 1, "end": 3}`. Download the report as JSON or clear the form.

## Contract

Signed changes in cents, in chronological order. Each signed change must be an integer between −9 billion and 9 billion cents to keep cumulative arithmetic exact. Maximum periods defaults to 30. Use an integer from 1 through 2,147,483,647. Supply 1 through 1,000,000 entries and at most 32 million characters to the text interface. Send integer literals without decimals or exponents. JSON numbers are parsed as IEEE 754 doubles before validation.

For each exclusive end subtract the current prefix from the largest eligible earlier prefix. Expire old candidates and remove strictly smaller tails since a later larger value dominates for every future end. Preserve equal prefixes for earliest start and keep first end on ties. No loss returns the empty interval at zero. Each index enters and exits at most once. O(n) time and O(n) preallocated storage trade memory for predictable allocation. This is absolute loss in cents, without compounding or cash-flow adjustment.

## Integration

```js
import { analyze } from "./dist/engine.js"
console.log(analyze([500,-200,-450,300,-100]))
```

Use `run(text)` for JSON. Invalid inputs throw synchronously. Both functions leave caller arrays unchanged. Use `npm run build` before importing. The package exports the engine and its declarations.

**Batch pipeline** — feed a single JSON array from an export job. The optional argument overrides the default parameter where applicable.

```sh
node examples/batch.mjs < batch.json > report.json
```

**Observability pipeline** — extract `changeCents` from each newline-delimited JSON record and emit Prometheus text samples at default settings. Use one independent batch per invocation. Stage the output in a temporary file and rename on success for a node_exporter textfile collector.

```sh
node examples/telemetry.mjs < events.ndjson > report.tmp && mv report.tmp report.prom
```

Example events.ndjson

```jsonl
{"changeCents": 500}
{"changeCents": -200}
{"changeCents": -450}
{"changeCents": 300}
{"changeCents": -100}
```

## Benchmark

Run `npm run bench`. This snapshot uses 50,000 synthetic observations, seed 17, default settings, five warmups and 31 timed calls per isolated Node process. Throughput uses median time. Peak resident memory includes the runtime, input generation and warmups. The engine validates input while the independent reference assumes valid data. Parsing and rendering are excluded. Hardware and scheduler load affect these numbers.

v24.22.3 linux x64 INTEL(R) XEON(R) PLATINUM 8573C

| Method | Median ms | p95 ms | Rows/s | Peak RSS MiB |
|---|---:|---:|---:|---:|
| Monotonic prefix queue | 14.207 | 56.815 | 3519431 | 54.4 |
| Bounded exhaustive scan | 27.918 | 88.525 | 1790970 | 34.3 |

## Deployment and maintenance

Run `npm run build` and publish only `dist/` on an HTTPS static host with JavaScript MIME types and module workers enabled. [Live application](https://lordprincebtc100-hub.github.io/drawdown-scope/). GitHub Pages publishes the root of main on push. Run `npm test` and commit the refreshed root HTML, JavaScript and CSS alongside source changes. CI checks those files on three operating systems. Branch publishing runs independently of CI. The manual deploy job is for installations configured with GitHub Actions as the Pages source. See [architecture](docs/ARCHITECTURE.md), [contributing](CONTRIBUTING.md), [security](SECURITY.md) and [MIT license](LICENSE).

## Release and privacy

Historical cash changes cannot predict investment performance. See the [deployment, data handling and recovery checklist](RELEASE.md).

## Operational report

Mean loss is the net loss divided by periods in the worst run. With no loss, duration and mean loss are zero. Use equally spaced periods in a single currency. The browser JSON export includes the observation count. The existing run and analyze functions retain their original result shape. The optional third argument to `operationalReport(text, maximumPeriods, { openingCents, floorCents })` adds the historical reserve scenario without changing existing report values.
