# Largest Loss Finder architecture

## Decision and invariant

Locate the worst cumulative loss within a fixed holding horizon. The library accepts signed changes in cents, in chronological order. For each exclusive end subtract the current prefix from the largest eligible earlier prefix. Expire old candidates and remove strictly smaller tails since a later larger value dominates for every future end. Preserve equal prefixes for earliest start and keep first end on ties. No loss returns the empty interval at zero. Each index enters and exits at most once. O(n) time and O(n) preallocated storage trade memory for predictable allocation. This is absolute loss in cents, without compounding or cash-flow adjustment.

The implementation specializes an established algorithm. The independent comparison path uses bounded exhaustive scan. Both must agree on the complete report. See [the test suite](../tests/check.mjs) for seeded differential checks and boundary cases.

## Data flow diagram

```mermaid
flowchart LR
    Analyst -->|JSON text| UI[Browser form]
    UI -->|structured clone| W[Dedicated worker]
    W -->|run| V[Parse and validate]
    V -->|accepted batch| A[Monotonic prefix queue]
    A -->|numeric report| W
    V -->|input error| W
    W -->|reply| UI
    UI -->|explicit download| File[(Local JSON)]
    Pipeline -->|typed observations| A
```

## Logical ERD

The model exists in memory for one invocation. Position is the array index. No persistent IDs, account records or server database are required.

```mermaid
erDiagram
    BATCH ||--|{ OBSERVATION : contains
    BATCH ||--o| REPORT : yields
    BATCH {
        int parameter
    }
    OBSERVATION {
        int position
        int changeCents
    }
    REPORT {
        int lossCents
        int start
        int end
    }
```

## Class diagram

These are module responsibilities and structural types. The engine exports pure functions and has no singleton state.

```mermaid
classDiagram
    class App {
        clear()
        onsubmit()
    }
    class Worker {
        handle(RequestData) Reply
    }
    class Engine {
        run(string, number) Report
        analyze(Observation[], number) Report
    }
    class Report {
        int lossCents
        int start
        int end
    }
    App --> Worker : postMessage
    Worker --> Engine : run
    Engine ..> Report : returns
```

## Workflow and failure handling

```mermaid
sequenceDiagram
    actor User
    participant Form
    participant Worker
    User->>Form: Submit batch
    Form->>Form: Release old URL and terminate prior job
    Form->>Worker: Text and settings
    alt Invalid batch
        Worker-->>Form: Validation error
    else Valid batch
        Worker-->>Form: Report
        Form-->>User: Metrics and download
    end
    Form->>Worker: Terminate
```

Editing or clearing cancels outstanding work. Worker startup and copying strings add overhead, especially on small inputs. Node callers bypass both. JSON parsing materializes the full input before checking row count. Budget for text, parsed values and working storage together. A 32 million character ceiling is a guardrail, not an assurance that a phone has sufficient memory. Treat untrusted network requests separately with byte limits before buffering, timeouts and process isolation.

## Operations

Serve version-consistent assets from one origin. Revalidate HTML and modules on deployment since names are stable. Roll back by restoring the prior dist artifact as a unit. Check a known batch after every release. The app makes no telemetry calls. Collect aggregate job duration and error counts at the calling process if monitoring is required.
