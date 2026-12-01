# Effect end to end in core: Effect's time stays wall time, failures are reported where they stop, and the per-frame path gets cheaper

#83 gathered what was left for core to use Effect end to end once ADR-0027 put every Primitive on the Frame loop: a frame-time `effect/Clock` (A), typed errors and error reporting (C), and the start path and per-frame allocation (D). Its part B, a pipeable `Machine` module, became ADR-0028. The grill found most of A and C already holding through Effect's own defaults, or without a caller yet, and measured D's hypotheses. Effect's time stays wall time and frame time is the Machine combinators', so `Clock.delay` goes. A machine's build keeps its `never`, and a run's defect stays the thrown value, which Effect already names after its run. Failures are reported to `ErrorReporter` where they stop, at the bindings' unobserved fibers, and an app installs its loggers, its level, its reporters and the devtools on the Environment it hands the provider. A dev check for non-finite Frames is off by default and free when off. On the per-frame path an index in range is a plain read, `springValues` steps in place, and the Clock's `time` and `dt` Atoms go. The start path, where the span per run is most of a start, is #87's. This amends ADR-0006, ADR-0017, ADR-0025, ADR-0027 and ADR-0028.

## Why

- **#83's direction** (a design discussion on 2026-10-08, after #68): core should use Effect end to end, be extensible through `pipe`, and report its failures. It listed every part as undecided: "It needs a grill first, and will likely split into slices as #68 did."
- **Where core stood at `935e493`:**
  - **Time.** `Clock.delay` waits on `Clock.ticks` through a `mapAccum`: a fiber and a subscription per wait. ADR-0028 kept it "until #83 (A) replaces it". Its one caller is its own test (`packages/test/test/util-effect.test.ts:11`). Nothing in dom, solid or the examples runs `Effect.sleep`, `Effect.delay`, `Effect.timeout` or `Schedule` in an animation: the spine folds its stagger and `delayChildren` into each leg's `delay`, and `when` waits on settles (`use-wardic.tsx:1210-1231`). The only raw timers left are the Resize block's (#45), which are wall time.
  - **Errors.** Every error channel in core is `never`. A step or sink that throws ends its run with `Exit.die` (ADR-0027, decision 7). The registry's "can't blend" case is a warning and a Discrete pair (ADR-0026, decision 4).
  - **Logs.** 22 `logDebug`, 2 `logWarning` and 6 `logError` calls in `packages/*/src`, and no Info. Nothing installs a Logger, a minimum level, an `ErrorReporter` or a Tracer.
  - **D's hypotheses.** A run started at 8–44 ms per 1,000, against 3.5–5.9 ms for a plain handle (ADR-0027, decision 6). Each element allocated a fresh state and Frame per tick, 0.95 MB per frame on `springValues/loop` in Node. The Clock's `time` and `dt` Atoms were written every tick, and #83 found nothing reading them.
  - **Silent boundaries.** A defect in presence's exit (`presence.tsx:221-223`), in drag's track, or in a recognizer's signal (`runScoped`, `provider.tsx:245-269`) stops that feature with nothing logged: the shape #75 found in the projection coordinator.

## Decisions (grilled 2026-10-10 against effect 4.0.2's `dist`)

1. **Effect's time stays wall time; frame time is the Machine combinators' (amends ADR-0025's decision 8 and ADR-0028's decision 12).**
   - **No frame-time `effect/Clock` until something calls one.** `Effect.sleep`, `delay`, `timeout`, `Schedule`, `repeat` / `retry`, `Stream.debounce` and `throttle` run on Effect's default `Clock`, wall time. Frame time (CONTEXT.md) is what a run on the Clock counts: `Machine.delay`'s and `holdAfter`'s Holds, a tween's `duration`, a stagger.
   - **`Clock.delay` goes,** with no alias, and its test with it. A run held in frame time is `Machine.run(b.pipe(Machine.delay(0.3)), sink)` after `run(a)`: its sink gets its start value, `done: false`, through the Hold, as Motion's `delay` does. That's #95's reasoning for `wait`, `onSettle` and `group`, which nothing outside core's tests called either.
   - **Why not now: a frame-time Clock has two timebases to reconcile, and no caller to answer for.** Effect's combinators read the time from the same Clock they sleep on:
     - `Schedule` reads `currentTimeMillisUnsafe()`, then sleeps the step's delay (`Schedule.js:215-223`);
     - `Stream.timeout`, `debounce` and `aggregateWithin` set a deadline from `currentTimeMillisUnsafe()` and sleep `deadline − now` (`Stream.js:1982-1995`, `:5447-5480`, `:6000-6043`).

     #83's lean, `sleep` on frames and the rest probed, leaves a debounce waking before its wall-time deadline and sleeping again. Both on frame time, `TestClock`'s way (its millis, nanos and monotonic time move together, `testing/TestClock.js:87-95`), stamps every span (`internal/effect.js:2709`, `endSpan`), log date (`:3147-3150`) and `ErrorReporter` timestamp (`:3412`) under that Clock in frame time, so anything inside one task, building a machine or a Retarget, traces as 0 ms. #87 profiles exactly those.
   - **What a frame-time Clock has to answer, when a caller comes:** its reach (animation programs only, so #45's and #69's wall-time policies stay wall time); what `currentTimeMillis`, `currentTimeNanos` and `monotonicTimeNanos` report; whether `sleep(0)` is the next tick or a yield; and raw or clamped `dt`, with #23. A sleep would start as a run does, so measure it against a run's start first.
   - **ADR-0025's decision 8, its `Schedule` bullet,** now reads: `Schedule` runs on wall time, as all of Effect's time does; `delay`, `stagger` and the `repeat` legs run on frame time, through the Machine combinators. It's not a mismatch to fix but the split.
   - **ADR-0028's decision 12, the services' row:** `delay` → `Clock.delay` is gone.
   - **Rejected:**
     - **A frame-time Clock for animation programs now,** #83's direction: no caller, and each of the questions above would be answered for none.
     - **Keeping `Clock.delay` until one comes:** a second way to hold in frame time beside `Machine.delay`, with a fiber and a subscription per wait.
2. **A machine's build keeps `E = never`; its first typed error is #66's (ADR-0026's decision 4 stands).**
   - **Nothing a build does today can fail.** Of #83's four cases:
     - "no entry decodes a pair" (`"auto"` → `"none"`) is a Discrete pair, by ADR-0024 and CONTEXT.md, and silent: an ordinary switch;
     - "an entry decodes a pair it can't blend" (`"10px"` → `"1em"`) is a Discrete pair too, CONTEXT.md's own example, with the registry's warning, as Motion warns;
     - #66's decode hasn't landed;
     - "a Probe target is missing" isn't a build's: `Probe.measure` is `Effect<Bounds>`, and no constructor in `Machine.ts` reads a Probe.
   - **A typed error would bring back what ADR-0026 removed.** As a defect at `resolve`, "that defect failed the element's whole leg, so one key stopped every key" (decision 4). A typed error in `springBlend`'s build fails the whole build too, so the binding's `catchTag` couldn't fall back for one key: it would rebuild without it, or the error would carry each pair's fallback. That's today's behaviour, in more code, for a policy no caller wants changed.
   - **#66 decides the shape of the first one.** ADR-0028's decision 3 already gives a build that needs a service an `E` (`Effect<Machine<F>, E, R>`). The plain constructors (`Machine.tween`, `spring`, `animate`, …) return a `Machine`, so a decode that rejects would make them Effects, or run in the binding instead: one of #66's own "where" options.
   - **Rejected:** `Schema.TaggedError`s for #83's four cases, and the binding choosing the fallback with `catchTag` (#83, C.1).
3. **A run's defect stays the thrown value: Effect names its run.**
   - **Effect 4 annotates the defect with the run's span.** When a run's fiber resumes from its `Deferred` with `Exit.die`, `exitFailCause` annotates the cause with the fiber's stack frame (`effect/Cause/StackTrace`, `internal/core.js:338-348`), which the run's `withSpan` pushed with the span's name (`provideSpanStackFrame`, `internal/effect.js:2746`). `Cause.pretty` prints it. Since #87 the loop annotates a run's defect itself, with a frame of the span's name and no call site: *Amendment (#87)*.
   - **Measured** (`.tmp/83-defect/probe.ts`: a step that throws on its second tick, on core's real Frame loop, logged as the spine's `legEnded` logs):

     ```
     ERROR: wardic.spine: a leg failed
     Error: boom in step
         at <anonymous> (probe.ts:16:30)
         at tick (internal/frameLoop.ts:131:29)
         at wardic.springValues (internal/frameLoop.ts:220:14)
     id: el-1
     ```

     The frame is the span's name, not a function's, so minifying doesn't lose it. dom's `coordinator failed` reads `at wardic.projection.coordinator` the same way, and a reporter receives each reason's annotations (decision 4).
   - **A wrapper would cost the reporters their grouping.** Error trackers group by the error's type and message, so a `StepDefect` around every throw puts a blender's `TypeError` and a sink's `RangeError` in one bucket, unless every reporter unwraps it.
   - **Not recorded:** the `dt` of the tick that threw, and the span's attributes. A NaN after a stall is decision 7's.
   - **Rejected:** `Exit.die` with a `StepDefect` carrying `machine.span.name`, its attributes and the tick's `dt` (#83, C.2).
4. **Failures are reported where they stop: the bindings' unobserved fibers. Core doesn't report.**
   - **Where a failure stops,** a binding reports it with `ErrorReporter.report(cause)` beside its log:
     - the boundaries that log today: the spine's `legEnded` (`wardic.spine: a leg failed`) and dom's five `wardic.projection: … failed`;
     - the boundaries that are silent today, which gain a log at Error and a report: presence's exit, and `runScoped`, which covers drag's track, `streamToSignal` (the hover, press and focus signals) and `useWardicFiber` in one place.
   - **Core doesn't report.** The Frame loop hands each run's failure to its caller (ADR-0027, decision 7), and a Tier 2 caller may recover (`retry`, `catchCause`): a report from the loop would flag a failure its caller handles.
   - **An app installs its reporters** on the Environment it hands the provider, `ErrorReporter.layer([…])` merged into `env`, Effect's own way. Wardic ships none.
   - **Why it costs nothing:**
     - Effect never reports by itself: only `withErrorReporting` and `ErrorReporter.report` reach `reportCauseUnsafe` (`internal/effect.js:3400-3415`, `ErrorReporter.js:199-202`), and a `runFork` fiber that fails unobserved isn't reported;
     - with no reporter installed, a report is one `getRef` and a size check (`:3406-3407`), on the failure path only;
     - a reporter dedupes a cause and its original error (`ErrorReporter.js:62-90`), so a cause that crosses two boundaries reports once.
   - **The risk:** `effect/ErrorReporter` is `@stability unstable` in 4.0.2. The use is a handful of `report` calls and one documented `layer`.
   - **Rejected:** reporting at the Frame loop's boundary (#83, C.4).
5. **No Logger and no minimum level: Effect's defaults are production's.**
   - **Effect 4.0.2's defaults:** `MinimumLogLevel` is `"Info"` (`internal/references.js:39-42`), and the loggers are the console logger and the tracer logger (`internal/effect.js:3037-3039`). The console logger pretty-prints a log's cause, decision 3's frame included (`:3340-3350`). So Wardic's Debug logs are filtered, and its warnings and errors reach the console.
   - **An app turns Wardic's Debug logs on in development** through `env`, which `WardicProvider` already takes (`provider.tsx:104-105`):

     ```ts
     <WardicProvider env={Layer.mergeAll(DomLive, Logger.layer([Logger.consolePrettyBrowser()]), Layer.succeed(References.MinimumLogLevel, "Debug"))}>
     ```

     The docs show it, with decision 4's reporters and decision 6's devtools.
   - **Rejected:**
     - **`MinimumLogLevel` at `"Warn"` in production** (#83, C.5): Wardic logs nothing at Info, so it would filter only an app's own Info logs, where they share the runtime;
     - **a Wardic `devLayer`:** the two lines above, under a second name, with no caller.
   - Skipping the start log when Debug is filtered is a cost question: decision 9.
6. **Devtools are Effect's: `DevTools.layer()` on `env`.**
   - **It's #83's "the loop's spans and metrics, without a custom Tracer".** `effect/devtools`' `layer(url?)` is a `Layer<never>` (`devtools/DevTools.d.ts:60`) that installs a tracer mirroring the current one and streams span starts, events and ends, and metric snapshots, over a WebSocket to the Effect devtools process. An app merges it into `env` in development, and the docs show it beside the logger.
   - **The spans reach it:** the burst's spans reach the Tracer of the run that starts it, since `provideContext` merges the Layer's build context over the caller's and the build context has no Tracer (ADR-0027, *Implementation in #74*).
   - **The metrics should, and a slice checks it.** The loop updates its gauge, counters and histogram against its build context (`internal/frameLoop.ts:147-148`, `:164`), and the devtools' snapshot reads the `MetricRegistry` from its own (`Metric.js:1363-1364`). A `Context.Reference`'s default value is cached on the reference (`Context.js:593-595`), so both should be one registry. The slice runs a devtools tracer beside `DomLive` and reads the burst's `wardic.frameloop` span, each run's span and the three metrics, as #74 checked the layout lab's Tracer.
   - **#75's "a future timeline or devtools":** this is the devtools. The layout lab's timeline stays.
   - **The risk:** `effect/devtools` is `@stability unstable`. Wardic only documents it.
7. **A dev check for non-finite Frames: off by default, a sink wrapper at a run's add.**
   - **What it catches:** a NaN or an Infinity a step produces. Today it's written as `NaNpx`, which the browser drops without a word, so the element stops moving. #66 rejects NaN in options, the commonest source, but not what a step makes of good options, or a machine built with `Machine.make`.
   - **The switch:** `FrameLoop.CheckFrames`, a `Context.Reference<boolean>`, `false` by default. An app turns it on in development through `env`, beside decision 5's logger.
   - **The check:** `run` reads the Reference once per start, from the caller's fiber. When it's on, it wraps the run's sink in a check of each Frame's `value`: a number passes `Number.isFinite`; a record's values are checked one by one; a string fails on `"NaN"` or `"Infinity"`. A failure throws a `NonFiniteFrame` defect with the key and the value, which the tick's `try` ends the run with (`Exit.die`), and decision 3's annotation names the run.
   - **Why a sink wrapper, not a second tick:**
     - main's tick doesn't change, so it isn't kept twice, and off costs nothing per frame by construction: the wrap is at start, and only when on;
     - read from the caller's fiber, the Reference works when an app merges it beside `DomLive` with `Layer.mergeAll`. Read at the loop's build, it would see only what the FrameLoop layer was built with, and a `mergeAll` sibling isn't that: decision 6's reason the burst's spans reach the app's Tracer.
   - **Measured** (`bench:core`, 11 paired reps on the bench server; head / base, median [p25–p75]):
     - **a costlier off,** a second tick chosen once at the loop's build plus a 4 ms comparison (`probe/83-check-off` against main): every workload passes on every engine, and Node's bytes per frame are unchanged or lower. Noise controls: Bun +0.8%, Node −1.4%, Chromium +0.5%.

       | Off / main | Bun | Node | Chromium |
       |---|---|---|---|
       | `springValues/loop` | −7.4% [−10.9, −3.7] | +0.7% [−0.8, +1.0] | +1.7% [+0.0, +10.0] |
       | `animateValues/loop` | +4.4% [−3.9, +6.0] | −3.9% [−6.4, −1.8] | −2.1% [−4.2, +4.3] |
       | `springBlend/loop` | +1.2% [−4.4, +2.8] | −4.7% [−5.6, −2.7] | +3.4% [−4.8, +4.8] |
       | `chase/loop` | −1.5% [−11.3, +2.9] | −1.0% [−5.3, +2.8] | +0.0% [+0.0, +11.1] |
       | `animateComplex/loop` | +1.1% [−3.2, +1.7] | +0.9% [−1.7, +1.9] | −0.8% [−1.7, +0.0] |
       | `animateRepeat/loop` | +1.8% [−5.9, +5.1] | −0.1% [−3.3, +0.8] | +1.6% [+0.0, +4.4] |
       | `animateRepeatDelay/loop` | −0.8% [−5.7, +1.8] | −0.6% [−2.0, +0.9] | +0.0% [−3.2, +1.6] |

     - **on, against that off** (report-only; noise controls Bun −2.4%, Node −2.0%, Chromium −0.9%): `springValues/loop` +6.0% / −5.6% / +8.6% (Bun / Node / Chromium), `springBlend/loop` +28.7% / +17.8% / +25.0%, `animateValues/loop` +32.1% / +22.3% / +27.7%, the rest from +0.0% (`chase/loop`, Chromium) to +41.2% (`animateComplex/loop`, Bun). The string scans dominate, and Node's bytes rise up to 18%. Development only.
   - **Its limits:** dom's projection coordinator writes the gate directly and its Frames carry nothing, so the box math isn't checked; and a string value that really contains "Infinity" would trip it.
   - **Rejected:** a second tick function chosen at the loop's build (#83, C.3), measured above: the tick kept twice, and a switch that a `mergeAll` sibling doesn't reach.
8. **No frame budget warning: the tick histogram is the record.**
   - **#83's proposal:** a Warning once per burst when a tick passes ADR-0027 decision 1's 4 ms.
   - **It fires on a fast desktop.** The off variant above carried it. In one head run on the bench server (Ryzen 7 9700X), it fired in 7 of 21 loop bursts, at 4.1–12.0 ms ticks with 1,000 runs, all in the rounds the gate discards: likely the first ticks, before the JIT warms. An app would warn the first time a page animates 1,000 elements on hardware that meets the target.
   - **A Warning reaches production:** decision 5 keeps Effect's `"Info"` minimum.
   - **ADR-0027's target is steady frames,** not a burst's first tick. A rule that fits it (skip a burst's first ticks, a p95 over a window) is policy without a caller, and `wardic_frameloop_tick_ms` (ADR-0027, decision 6) already holds every tick, which decision 6's devtools show.
   - **Found on the way:** Effect's default logger wrote the Warning to stdout, which the bench's `run.ts` parses as JSON. The probe sent it to stderr (`References.LogToStderr`).
   - **Rejected:** the Warning (#83, C.6), and the same check at Debug, which fires on the same cold ticks.
9. **The start path: `FrameLoop.run` stays as it is, and #87 decides with its profile.** #87 decided: *Amendment (#87)*.
   - **Measured** (`.tmp/83-starts/`: 1,000 `FrameLoop.run` starts in one task on core's real Clock and Frame loop, `MixedScheduler("sync")` as the bench's; a copy of `internal/frameLoop.ts` with each variant; 11 paired reps on the bench server). Main's 1,000 starts take 5.0–7.4 ms for `springValues` and 4.2–7.1 ms for `springBlend`, 4–7 µs a start; building 1,000 `springBlend` machines, blenders resolved, takes 3.8–6.3 ms more. Each variant / main, median [p25–p75]:

     | Starts | Bun | Node | Chromium |
     |---|---|---|---|
     | no start log, `springValues` | −2.9% [−23.3, +0.6] | −17.2% [−23.4, −14.5] | −11.3% [−20.1, −8.3] |
     | no start log, `springBlend` | −4.0% [−24.8, −2.1] | −9.2% [−14.8, −7.8] | −7.8% [−8.3, −5.9] |
     | no span, `springValues` | −40.3% [−60.9, −33.3] | −40.1% [−45.0, −39.8] | −72.8% [−75.9, −72.5] |
     | no span, `springBlend` | −31.3% [−45.9, −27.0] | −61.4% [−64.6, −58.9] | −78.4% [−79.3, −77.8] |
     | neither, `springValues` | −55.0% [−66.8, −51.5] | −57.5% [−64.5, −57.0] | −81.5% [−82.7, −81.4] |
     | tracing off (`References.TracerEnabled` `false`), `springValues` | +14.8% [+3.0, +20.0] | +0.3% [−11.2, +0.7] | −7.0% [−12.4, −5.9] |
     | tracing off, `springBlend` | −17.2% [−17.8, −15.5] | −20.8% [−26.1, −1.4] | −5.2% [−6.2, −3.6] |
     | the log's annotations on the log alone, `springValues` | +27.7% [+13.4, +33.5] | +0.6% [−7.9, +6.1] | +0.5% [−19.9, +2.0] |
     | `runAll`: one `acquireUseRelease`, log and span per batch, a `Deferred` per entry, `springValues` | −83.9% [−88.6, −77.8] | −86.6% [−88.9, −85.6] | −94.5% [−95.0, −94.0] |

   - **The span is most of a start, about 1.4–5.5 µs here,** more than ADR-0027 decision 3's "about 1 µs", which timed `Effect.makeSpan` alone, not all of `withSpan`. It's what traces a Primitive, and decision 3's naming comes from it.
   - **Effect's own switch saves little.** A noop span still runs `withSpan`'s machinery (`makeSpanUnsafe` → `noopSpan`, `useSpan`, the stack frame), so an app turning tracing off doesn't get the span's share back. Decision 3's frame survives it: the noop span's `_tag` is `"Span"` (`internal/effect.js:2659-2660`), so `provideSpanStackFrame` still runs (`.tmp/83-defect/probe-notrace.ts`).
   - **The log is a small share** (0.2–1 µs), and it's what decision 5's Debug shows in development.
   - **`runAll` has no caller:** each element's spine effect starts its own legs, so a batch across elements needs a coordinator in the spine, which is #87's. ADR-0027 left a cheaper API "beside `run` if a burst of starts shows up in a profile".
   - **#87 decides.** A Retarget of 1,000 elements took 106–149 µs an element in #76's page (the WSL host); #87 inferred core's two starts an element at about 45 ms of a 127 ms Retarget, and nothing else in it is profiled. Whether per-animation spans go is a call with the whole task in view: this breakdown goes to #87.
   - **Rejected for #83:** skipping the start log when Debug is filtered, narrowing its annotations, `runAll`, and dropping the span per run (#83, D).
10. **On the per-frame path, an index in range by construction is a plain read (amends `effect-first.md`'s per-frame forms).**
    - **The rule:** `xs[i]`, never `Arr.getUnsafe(xs, i)`. A value present by construction keeps `UndefinedOr.getOrThrow(x)`, which measured free and keeps a defect on a broken invariant. tsconfig has no `noUncheckedIndexedAccess`, so `xs[i]` types as `T` with no cast; an out-of-range read gives `undefined`, which throws on an object, or becomes a NaN that decision 7's check catches in development.
    - **Why: `Arr.getUnsafe` is a call V8 doesn't reduce to an index.** It's `dual(2, …)`, `Math.floor` and a bounds check (`Array.js:815-821`). One loop, ns per element against plain indexing, 11 paired reps, a fresh process or page each (`.tmp/83-index/`):

      | Loop | Form | Bun | Node | Chromium |
      |---|---|---|---|---|
      | a sum of numbers | `getUnsafe`, called before with three element types | ×5.97 [5.94, 6.00] | ×5.75 [5.69, 5.77] | ×6.03 [6.01, 6.05] |
      | | `getUnsafe`, not | ×5.73 [5.71, 5.74] | ×5.75 [5.66, 5.77] | ×5.98 [5.97, 6.01] |
      | | a module-local `at(xs, i)` | ×1.02 | ×1.00 | ×0.98 |
      | objects, calling a method | `getUnsafe`, called before with three element types | ×2.20 [2.10, 2.23] | ×2.86 [2.83, 2.87] | ×2.46 [2.44, 2.47] |
      | | `getUnsafe`, not | ×1.09 [1.07, 1.09] | ×2.86 [2.83, 2.86] | ×2.46 [2.44, 2.48] |

      In V8 the cost is the call itself; in JSC, the other element types its shared body has seen. **A new hot caller slows the old ones:** decision 11's in-place step, first written with `getUnsafe`, made Bun's `springValues/loop` 3.8× slower and Node's unchanged `animateComplex/loop` 48% slower, through the tick's own `getUnsafe`.
    - **Main pays for it today.** Its twelve per-frame calls (`internal/frameLoop.ts:128`, `:141`; `Machine.ts:260`; `Interpolator.ts:260`, `:261` twice, `:296` twice, the complex blend; `Easing.ts:205`, `:206`; `Scalar.ts:59`, `:62`) as plain reads (`probe/83-index`, `bench:core --base main`, 11 paired reps; noise controls Bun +0.8%, Node +0.6%, Chromium +1.4%): every row passes, and Node's bytes are unchanged or lower.

      | Workload | Bun | Node | Chromium |
      |---|---|---|---|
      | `animateComplex/loop` | −38.4% [−39.9, −37.4] | −7.5% [−8.3, −6.4] | −11.6% [−14.5, −9.9] |
      | `chase/loop` | −19.4% [−27.2, −14.8] | −4.6% [−13.7, −2.9] | −10.0% [−10.0, +0.0] |
      | `springValues/loop` | −13.0% [−18.1, −3.9] | −2.8% [−3.1, −2.4] | −1.7% [−8.6, +4.7] |
      | `springBlend/loop` | −12.9% [−16.0, +2.0] | +0.5% | −0.0% |
      | `animateComplex` (Stream) | −12.6% [−13.4, −11.4] | −1.3% [−2.7, −1.1] | −1.6% [−2.2, +0.0] |
      | the rest | −6.1 to +3.6% | −1.5 to +0.7% | −2.1 to +1.6% |

    - **`getOrThrow` doesn't pay.** Its five per-frame calls (`holdAfter`'s held ticks, `Machine.ts:381-382`; `springValues`' per-key loop, `:636-637`; `springBlend`'s `map`, `:859`) as plain reads on top (`--base probe/83-index`): every median between −4.7% and +2.3%, noise controls 0.0% to +1.0%.
    - **Held by lint:** `no-restricted-properties` on `Arr.getUnsafe` in the per-frame loop files and `Easing.ts`. Input-event code (`Reorder.ts`, `Velocity.trailing`) keeps it.
    - **Found with it:** `Interpolator.array`'s blend runs `Arr.map` with a closure each frame (`Interpolator.ts:127`), against the per-frame forms. It becomes a counted loop in the same slice, with a unit test. No bench workload interpolates an array, so it's unmeasured.
    - `effect-first.md` states the rule, and its *Pitfalls* the reason: an Effect function on the per-frame path is measured before it goes there, as a combinator layer is (ADR-0028, *Implementation in #94*).
11. **`springValues` steps in place (amends ADR-0027's decision 4 and ADR-0028's decision 7).**
    - **The leaf** rewrites its state and one Frame object per run each tick. The other leaves (`tween`, `spring`, `decay`, `chase`, `decayVec`) allocate their Frame per tick as now, until a measurement asks.
    - **The contract, on `FrameLoop.Sink` and `Machine.run`:** a Frame handed to a sink is the run's until the next tick, so a sink that keeps it copies it. `run`'s settled Frame is stable: nothing steps after a settle. **`Machine.toStream` copies a record Frame** (its `value` and `velocity`) before it emits, so a Stream consumer owns each emission and Tier 2's Stream semantics don't change.
    - **Measured** (`probe/83-in-place`: the leaf in place, with plain indexing, and `toStream`'s copy; `bench:core --base main`, 11 paired reps; noise controls Bun +1.3%, Node −1.2%, Chromium +0.5%). Its Frames are main's, through both drivers, on uneven dts (`.tmp/83-steps/parity.ts`). Every row passes.

      | Workload | Bun | Node | Chromium | Node MB per frame |
      |---|---|---|---|---|
      | `springValues/loop` | −39.1% [−39.9, −36.8] | −44.1% [−44.3, −43.6] | −46.7% [−50.7, −44.1] | 0.92 → 0.14 |
      | `springBlend/loop` | −5.5% [−14.3, −2.8] | −16.8% [−20.7, −15.2] | −14.3% [−18.5, −11.3] | 1.05 → 0.76 |
      | `springValues` (Stream) | −4.4% | −3.9% | −10.3% | 4.95 → 4.44 |
      | the other Stream rows (the copy) | −1.5 to +4.3% | −2.1 to +3.7% | −2.7 to +3.5% | +0.07 to +0.11 |
      | the other loop rows | −11.3 to +2.7% | −1.3 to +1.1% | −2.1 to +0.0% | unchanged |

      Node's one bytes flag, `animateValues/loop` 0.73 → 0.80 MB, is inside what it reads on identical code (0.69–0.80, ADR-0028, *Implementation in #94*). Steps alone (`.tmp/83-steps/`), GC was about 2.5% of main's step time, so the gain is the step's own work, not the collector's.
    - **Why `springValues`:** it's the binding's hottest leaf, the spine's numeric legs, presence's numeric exit and drag's snap to origin, and `springBlend`'s progress rides it.
    - **No sink that sees its Frames keeps one:** the spine's legs spread into new Snapshot objects, `gate.write` copies (`Object.assign`, `gate.ts:232`), `recordFrame` copies (`use-wardic.tsx:634`) and the settled Frame is dropped (`:930`); presence's `commitFrame` copies (`presence.tsx:205-209`); drag's snap to origin builds a fresh `{ x, y }` (`drag.ts:321`).
    - **Two sinks keep `decayVec`'s,** so it doesn't step in place until they copy: drag's fling release stores `frame.value` in its track's `Ref` (`drag.ts:303-305`), and `Drag.fling` emits `frame.value` (`Drag.ts:264-266`).
    - **Not measured:** a real page, where the gate's flush is about 80% of the loop's JS (#79), so the page's share of the gain is smaller than the loop rows (*inferred*).
    - **Rejected:** every leaf in place now: `decayVec`'s sinks keep its Frames, and nothing measured the others.
12. **The Clock's `time` and `dt` Atoms go.**
    - **Nothing reads them.** Their one reader is a Clock test (`packages/core/test/refresh-frame-clock.test.ts:305`, `:331-341`). `Clock.ts`, `packages/test/src/clock.ts:17-18` and `:71-72`, and `frame-loop.test.ts`' fake Clocks construct them. No `src`, the bench or the examples reads either.
    - **They're the Clock's only reason to need an `AtomRegistry`.** `Clock.fromRefreshFrames` then needs a `Scope` alone, and `ClockDomLive` drops its requirement. `DomLive` keeps the registry, for `Probe.viewport` and `prefersReducedMotion`.
    - **Not for CPU** (`.tmp/83-tick/`: a real Clock, one subscriber, 20,000 Refresh frames, without the two writes against main, 11 paired reps): Bun −3.7% [−10.3, +0.7], Node −2.8% [−3.9, −2.6], Chromium −2.5% [−5.1, −0.7], about 20–24 ns per Refresh frame, once per frame, not per element. #83's "probably nothing; one look" holds.
    - **The change:** `Clock.Clock` loses `time` and `dt`, and `@wardic/test`'s Clocks theirs, with no alias. The Clock test reads `ticks`. A frame-time signal, if an app ever wants one, reads `ticks`, as the legs do.
    - CONTEXT.md's flagged ambiguity on "Atom" names `Probe`'s Atoms alone.
13. **How #83 lands.** Each slice adds an *Implementation in* section here, and the amendments to the ADRs it changes, as ADR-0027's and ADR-0028's slices did.
    - **This record first,** docs only: ADR-0030; CONTEXT.md's Frame time and its "Atom" ambiguity; `effect-first.md`'s per-frame read rule; `pipeable.md`'s sink contract.
    - **#109 (slice 1), core: `Clock.delay` and the Clock's `time` / `dt` Atoms go** (decisions 1 and 12). It amends ADR-0025 (decision 8's `Schedule` bullet), ADR-0028 (decision 12's services row), ADR-0006 and ADR-0017 (the Atoms).
    - **#110 (slice 2), core: per-frame reads are plain** (decision 10), with the lint and `Interpolator.array`'s loop.
    - **#111 (slice 3), core: `springValues` steps in place** (decision 11), with the sink contract and `toStream`'s copy. Blocked by #110. It amends ADR-0027 and ADR-0028.
    - **#112 (slice 4), core: `FrameLoop.CheckFrames`** (decision 7).
    - **#113 (slice 5), the bindings: failures reported where they stop** (decision 4), with the docs' `env` recipe (decisions 5 and 6) and the devtools check.
    - **Comments, not slices:** #87 (decision 9's breakdown, and whether spans per run stay); #45 and #69 (decision 1: their timers and policies are wall time, Effect's); #66 (decision 2); #68 and #79 (decisions 10 and 11); #23 (decision 1's open questions).
    - **Filed from #83's "tick as fixed phases":** #114, React Native's one multiplexed `requestAnimationFrame`, a Clock tick and a gate flush from one callback (`docs/research/clock-and-scheduler.md`, Option C), which no issue held. The other gap, the coordinator's place in a tick, is answered: order within a tick is add order, and nothing depends on it (ADR-0027, *Implementation in #75*).

## Consequences

- **Breaking, for Tier 2 and Environment authors:** `Clock.delay` and the Clock's `time` and `dt` go, and `Clock.fromRefreshFrames` no longer needs an `AtomRegistry` (#109). A sink keeps a `springValues` Frame only by copying it (#111). Core is unpublished, so nothing is aliased.
- **Effect's time is wall time, everywhere.** Frame time is what the Machine combinators hold, and CONTEXT.md now defines it. A frame-time `effect/Clock` waits for a caller, with decision 1's questions to answer.
- **Failures reach the console and an app's reporters wherever the bindings stop them,** including the three boundaries that were silent (#113). Core reports nothing; each run's failure stays its caller's.
- **An app configures observability on `env`,** with Effect's own layers: a logger and a level, its reporters, the devtools. Wardic ships none of them, and its defaults are Effect's.
- **The per-frame path gets faster** at no change in Frames: up to 38% on `animateComplex/loop` from plain reads (#110), and 39–47% on `springValues/loop` from stepping in place (#111), with Node's bytes per frame there 0.92 → 0.14 MB.
- **A dev check exists for non-finite Frames,** off by default and free when off (#112).
- **The start path is #87's,** with this record's breakdown, and per-animation spans stay until its profile says otherwise.
- **Not done here:** typed build errors (#66's); a `StepDefect`; a frame budget warning; a `devLayer`; `runAll`; stepping in place for the other leaves.

## Implementation in #110 (slice 2): per-frame reads are plain, held by lint

- **The twelve calls are plain reads,** at the sites decision 10 lists, unchanged on main since `3a8b72c`: the tick's two loops (`internal/frameLoop.ts`), `concatAll`'s seam (`Machine.ts`), `formatComplex`'s three and `blendNumbers`' two (`Interpolator.ts`), the sampled spring easing's two (`Easing.ts`) and `snapTo`'s two (`Scalar.ts`). The commit is the prototype's (`probe/83-index`, `58021db`) without its casts: it wrote `xs[i] as T`, and with no `noUncheckedIndexedAccess` each read already types as its element. `Scalar.ts` drops its `effect/Array` import, which nothing else there used. The other files keep theirs.
- **Input-event code keeps `getUnsafe`:** `Reorder.ts`' six calls and `Velocity.trailing`'s one. `UndefinedOr.getOrThrow` stays where a value is present by construction.
- **`Interpolator.array`'s blend is `blendArrays`:** a counted loop that pushes into a new array each frame, reading `to` through the early-return `endAt` as before, so an element past `to`'s end holds `from`'s. The tests came first, against main's `Arr.map`, and pass unchanged on the loop. Two mutations of the loop, reading `to[i]` without `endAt` and counting to `to.length`, each fail them. No bench workload interpolates an array, so it's unmeasured, as decision 10 says.
- **The lint:** `PER_FRAME_READS` in `eslint.config.js` is `PER_FRAME_LOOPS` and `Easing.ts`, and it gets `no-restricted-properties` on `Arr.getUnsafe` (`object: "Arr"`, `property: "getUnsafe"`), its message pointing at `effect-first.md`. Checked: an `Arr.getUnsafe` appended to each of the seven files fails lint, and the same line in `Reorder.ts` and `Velocity.ts` passes.
  - **What it doesn't reach:** the per-frame files outside the list (`Point.ts`, `Box.ts`, `Wave.ts`, `ReducedMotion.ts`, `internal/stepper.ts`), none of which calls `getUnsafe`; `Velocity.between`, since `Velocity.ts` also holds `trailing`, which keeps it; and a named import, `import { getUnsafe } from "effect/Array"`, since the rule matches the `Arr.` member. Review holds those.
  - `effect-first.md` said lint holds the rule "in the per-frame files"; it now names the loop files and `Easing.ts`.
- **Nothing else differs from decision 10.**
- **Tests:** `interpolate.test.ts` pins the array entry's blend: each element lerped at any `t`, unclamped; a `to` shorter than `from` (the elements past its end hold `from`'s); a `to` longer than `from` (`from`'s length), and an empty `from`; a new array each frame, with the endpoints unchanged. Every other test passes as it was: 652 node tests and 635 browser tests, the browser tier on a warm cache.
- **The gate run** (`fe5cc05`, `bench:core --base main`, 11 paired reps on the bench server; noise controls Bun +0.0% on a Bun-only rerun, its first at −4.4%, Node −1.0%, Chromium +2.8%). Every row passes on every engine, and Node's bytes per frame are unchanged or lower on every row, so no bytes flag needs the steps-only probe. Head / base, median [p25–p75], beside the prototype's medians (decision 10):

  | Workload | Bun | Node | Chromium | Prototype, Bun / Node / Chromium |
  |---|---|---|---|---|
  | `animateComplex/loop` | −37.0% [−38.0, −35.6] | −7.2% [−8.1, −6.0] | −12.3% [−14.6, −11.6] | −38.4 / −7.5 / −11.6% |
  | `chase/loop` | −26.2% [−30.0, −20.6] | −8.2% [−12.0, −7.6] | −10.0% [−10.0, −10.0] | −19.4 / −4.6 / −10.0% |
  | `springValues/loop` | −4.9% [−13.9, +0.2] | −3.1% [−3.6, −2.9] | +1.8% [−3.3, +5.1] | −13.0 / −2.8 / −1.7% |
  | `springBlend/loop` | −4.4% [−12.6, −0.4] | −2.9% [−4.5, +1.9] | +3.1% [+0.0, +6.5] | −12.9 / +0.5 / −0.0% |
  | `animateComplex` (Stream) | −10.2% [−12.4, −7.9] | −1.6% [−1.8, −1.3] | −1.8% [−2.6, −1.3] | −12.6 / −1.3 / −1.6% |
  | the rest | −5.7 to +2.5% | −0.7 to +1.7% | −4.4 to +1.3% | −6.1 to +3.6 / −1.5 to +0.7 / −2.1 to +1.6% |

  - **The complex blend's gain holds:** `animateComplex/loop`, whose blend reads four entries per number each frame (five of the twelve call sites), lands within 1.4 points of the prototype on every engine.
  - **The JavaScript on every benched path is the prototype's:** the casts are erased, and no workload interpolates an array. So where the columns differ, Bun's `springValues/loop` and `springBlend/loop` (−4.9% and −4.4% against −13.0% and −12.9%, each with a p25–p75 of 12–14 points) and Chromium's same two (+1.8% and +3.1% against −1.7% and −0.0%), it's one run against another, inside the gate both times.

## Implementation in #111 (slice 3): `springValues` steps in place

- **The leaf:** each run holds its keys' springs as four arrays (targets, positions, velocities, elapsed), built at `start()`, and one Frame whose `value` and `velocity` records are built there too. Its step clamps `dt` once, loops over the keys by index with plain reads (decision 10), and rewrites the records and `done`. Nothing is allocated per tick, where main's tick allocated a record of states, a state and a result per key, two records and the Frame.
- **`Spring.step`'s integration is written out in the step,** as in the prototype (`probe/83-in-place`, `eeda7eb`). Called per key, `Spring.step` returns a new state and result, and a shared function called per key per frame is the cost decision 10 measured. An oracle holds the two equal (*Tests*). `Spring.ts` is unchanged.
- **The step's shape was settled on the bench's Node loop row, not on steps alone.** The first version ran Node's `springValues/loop` 24% faster than main, against the prototype's 44%, so it was taken apart (Node alone, 5 paired reps a variant):
  - **Steps alone** (`.tmp/111-bytes/`, #94's probe with a base ref: 1,000 machines stepped by hand over 2,000 frames, 9 processes a side) put the first version at 0.125 ms a frame against the prototype's 0.106, both at 30,464 bytes. Three changes each sped the steps up: the Frame's records and each key read through locals, the spring's fields destructured in `start()` (0.117 together), and the 1/240 s substep as a literal rather than a constant shared with `Spring.ts` through `internal/stepper.ts` (0.111). A module-level constant in `Machine.ts` measured as the import did: V8 folds the literal.
  - **On the loop row, the three together went the other way:** 10% slower than the first version, allocating 0.38 MB a frame against 0.14 (the gate's second run, below). Each alone kept 0.14 MB, the literal −2.7% and the locals −2.3%, and with any one of the three taken out the other two still allocated 0.38 MB.
  - **The difference was the records:** the prototype's step, transplanted onto this branch, ran the row 21% faster than the first version with the literal, at 0.14 MB. It has all three changes, and builds its records from `{}` a key at a time where this step used `Rec.fromEntries`. With its records built that way (`Arr.reduce`), the step with all three changes ran 23% faster than that version, at 0.14 MB. In isolation both ways give fast properties and the same map (`%HasFastProperties`, `%HaveSameMap`), so V8's mechanism isn't identified; only the measurement is.
  - **Landed:** all three changes, and the records from `{}`. `Spring.ts` is unchanged. Steps alone pointed the wrong way here, so the gate's loop row decides a per-frame shape.
- **What differs from the prototype:**
  - it's written in the per-frame forms and passes lint, where the prototype had `any`, `typeof`, a ternary, `!`, an `if … else` and a bare `keys.map`;
  - `toStream`'s copy is narrower. The prototype copied every Frame. As landed, `owned` copies a Frame whose `value` is a record (`Predicate.isObject`), and its `velocity` when that's a record too, and a number Frame passes as it is: a leaf's is fresh each tick, and a held one (`delay`, `holdAfter`) is never rewritten. `decayVec`'s point and `animateValues`' and `springBlend`'s records are copied as well, since `toStream` can't tell a fresh record from a rewritten one.
- **The contract** is on `FrameLoop.Sink`, `Machine.run` and `springValues`, and in `Frame.ts`' module doc and `MultiPhysics`' seeding note. `pipeable.md` had it already. ADR-0027 and ADR-0028 each gain an *Amendment (#111)*.
- **The combinators over a rewritten Frame,** checked against the contract:
  - `concat`'s seam re-stamps the settled Frame with a spread that shares its records, and the settled segment never steps again;
  - `holdAfter` keeps the settled Frame and its re-stamp, after the last step;
  - `delay`'s held start Frame is the leaf's own Frame, from `step(0)`, returned while nothing steps. The first step after the hold rewrites it, and by then the hold no longer returns it;
  - `map`'s function reads its tick's Frame, and `springBlend`'s `blendAt` builds a new one;
  - `forever` restarts with a new run, which has its own Frame.
- **No sink in the bindings keeps a Frame,** checked on main: the spine's legs spread into new Snapshot objects, `gate.write` copies with `Object.assign` (`gate.ts:232`), as do `recordFrame` (`use-wardic.tsx:634`) and presence's `commitFrame` (`presence.tsx:205-209`), and drag's snap to origin builds a fresh point (`drag.ts:321`). The bench's sink counts Frames.
- **Two test sinks kept Frames:** `machines.test.ts`' `bothDrivers` and `spring-values-max-dt.test.ts`' `onTheLoop` pushed each Frame into an array. They copy it now, as the contract asks of any sink that keeps one.
- **Nothing else differs from decision 11:** the other leaves allocate their Frame per tick, and `decayVec` waits for its two sinks.
- **Tests:**
  - **Parity, written first and passing on main:** `springValuesOracle` in `machines.test.ts` is `springValues` as main defined it, one `Machine.spring` step per key from its own start, settling once every key rests. Three cases through `toStream` on the uneven dts: four keys from a velocity through both stalls; options' `from` and `velocity` as the defaults, with a mass of 1.5 and a delay; a key at its target from the start. The both-drivers list gains a `springValues` case with a delay, so the loop's Frames are pinned to the oracle's too. `springBlend`'s existing oracle rides `springValues`, so it's pinned through it.
  - **The mass is 1.5 on purpose:** with mass 1 or 2 the division is exact, so an integration reordered as `(force * h) / mass` passed every case. With 1.5 it fails.
  - **The combinators:** `concat`, `delay`, `holdAfter`, `map` and `forever` over `springValues`, each against the same combinator over the oracle, then through both drivers.
  - **The contract,** in `frames-in-place.test.ts`:
    - a machine that rewrites a record Frame gives `toStream` emissions that keep their values, each in objects of its own. It fails without the copy;
    - on the loop, a sink that stores `springValues`' Frame stores one object, holding the latest tick's values;
    - the settled Frame stays as it settled after more ticks;
    - through `toStream`, every emission, its `value` and its `velocity` is its own.
  - **With `bothDrivers`' sink not copying,** both `springValues` cases fail.
  - Every other test passes as it was: 666 node tests and 635 browser tests, the browser tier on a warm cache.
- **The gate run** (`1650cb5`, `bench:core --base main`, 11 paired reps on the bench server; noise controls Bun −2.2%, Node −0.8%, Chromium −0.5%). Every row passes on every engine, and Node's bytes per frame are unchanged or lower on every row. Head / base, median [p25–p75], beside the prototype's medians (decision 11):

  | Workload | Bun | Node | Chromium | Node MB per frame | Prototype, Bun / Node / Chromium |
  |---|---|---|---|---|---|
  | `springValues/loop` | −41.0% [−44.5, −38.0] | −43.5% [−43.9, −43.1] | −51.7% [−56.3, −50.0] | 0.88 → 0.14 | −39.1 / −44.1 / −46.7% |
  | `springBlend/loop` | −8.3% [−12.9, −6.1] | −22.3% [−24.5, −19.9] | −17.2% [−19.4, −14.5] | 1.12 → 0.69 | −5.5 / −16.8 / −14.3% |
  | `springValues` (Stream) | −4.8% [−6.5, −1.8] | −5.2% [−6.2, −4.5] | −8.4% [−10.6, −7.8] | 4.95 → 4.44 | −4.4 / −3.9 / −10.3% |
  | `springBlend` (Stream) | +2.2% [−0.5, +2.7] | −3.6% [−5.2, −2.5] | −2.0% [−4.5, −0.5] | 5.11 → 4.86 | |
  | the other record Streams (the copy) | +1.1 to +3.0% | +1.2 to +3.5% | +1.8 to +3.2% | +0.10 to +0.11 | −1.5 to +4.3 / −2.1 to +3.7 / −2.7 to +3.5% |
  | `chase` (Stream, number Frames) | −1.0% | +2.2% | +1.4% | 4.13 → 4.13 | |
  | the other loop rows | −9.8 to +3.4% | −4.1 to +4.4% | −1.9 to +2.1% | unchanged or lower | −11.3 to +2.7 / −1.3 to +1.1 / −2.1 to +0.0% |

  The other record Streams are `animateValues`, `animateComplex`, `animateRepeat` and `animateRepeatDelay`, whose Frames `toStream` now copies. `chase`'s Frames pass the copy's check uncopied. Node's `chase/loop` reads +4.4% [+1.6, +5.1] on code this slice doesn't touch: `chase`'s step is unchanged, and so is `Spring.ts`.
- **The runs before it,** on earlier versions of the slice's last commit, which the bisect's `tmp/111-*` branches on the bench remote keep:
  - **`561d075`, the first version:** Bun's `animateRepeatDelay` (Stream) failed at +6.1% [+2.3, +7.6], the copy, and passed at +4.8% [+2.4, +4.9] in a Bun-only rerun. Node's bytes flagged `animateValues/loop` (0.73 → 0.80), whose step this slice doesn't change: steps alone read the same floor on both sides (main 672,526 bytes a frame [640,347–688,314], head 688,314 [640,334–736,355]), the flap #94 found. `springValues/loop` read −36.7% / −24.2% / −40.3%.
  - **`fbbcd83`, the three changes with `Rec.fromEntries`' records:** every row passed, but Node's `springValues/loop` read −16.3% at 0.38 MB, which set off the bisect above.
  - **`33bb4a3`, the first version with the literal:** Bun's `animateComplex` (Stream) failed at +5.1% [+1.9, +7.3], the copy. Node's first reading had a noise control of −3.5%; its rerun passed every row on time, with the same bytes flap. `springValues/loop` read −35.0% / −27.0% / −40.4%.
- **Declared (the maintainer's call, 2026-10-11): what the copy costs.** `toStream`'s copy costs the record Streams 1–4% and about 0.1 MB a frame in Node. Bun's crossed +5% in two of its five runs (`animateRepeatDelay` +6.1%, `animateComplex` +5.1%) and passed in the other three. The copy is decision 11's, so a Stream consumer keeps owning its Frames. It's on Tier 2's `Stream` path alone: the bindings run on the loop, which doesn't copy. Copying only what a step rewrites would need a field on the `Machine` data type that every combinator passes on; it wasn't taken.

## Implementation in #109 (slice 1): `Clock.delay` and the Clock's `time` and `dt` Atoms go

- **`Clock.delay` goes,** with no alias, and its test (`util-effect.test.ts`) with it (decision 1). Nothing else called it.
- **`Clock.Clock` is `{ ticks, tick }`** (decision 12):
  - `tick` and the Priming tick publish `dt` and write no Atom;
  - `Clock.fromRefreshFrames` requires a `Scope` alone, and so does its build context;
  - the module's doc drops "the only writer of the `time`/`dt` Atoms". Its clamp note, which still named `Machine.clampDt(MAX_DT)`, now says each leaf's step clamps at `MAX_DT` (#78).
- **`ClockDomLive` is a `Layer<Clock>` requiring nothing.** `DomLive` keeps the `AtomRegistry`, for `Probe.viewport` and `prefersReducedMotion`, and its doc and `probe.ts`' no longer cite the Clock's Atoms.
- **`@wardic/test`'s `makeTestClock` and `pushable`** drop their inert Atoms, and so do `frame-loop.test.ts`' two fake Clocks. Core's two Clock harnesses build `fromRefreshFrames` without a registry.
- **The bench's harness still provides an `AtomRegistry`:** the base side's core needs it until main has this slice.
- **The records:** an *Amendment (#109)* each in ADR-0025 (decision 8's `Schedule` bullet), ADR-0028 (decision 12's services row), ADR-0006 (`Clock.time` among the Atom inputs) and ADR-0017 (decision 2's `time` Atom), with a pointer from each amended line. CONTEXT.md's "Atom" ambiguity says the Clock's went with #109.
- **Nothing differs from decisions 1 and 12.**
- **Tests:**
  - **Written first and passing on main,** in `refresh-frame-clock.test.ts`, where the Atoms' one reader was. "Writes the time and dt Atoms" became a test of what the Clock ticks: nothing before the end of the task, `NOMINAL_DT` for the Priming tick, `NOMINAL_DT` again for the first Refresh frame, which has no timestamp before it, then 0.1 s between 1000 and 1100 ms.
  - **The repeated-timestamp test read `time` back on the timestamps.** It fires one more frame instead, its callback late, and checks that frame's `dt` is the timestamps' interval (1050.01 − 1033.34), not `now()`'s.
  - **No Frame changes:** every other test passes as it was. That's 665 node tests, one fewer for `Clock.delay`'s, and 635 browser tests, the browser tier on a warm cache.
- **The gate run** (`06d66df`, `bench:core --base main`, 11 paired reps on the bench server). Every row passes on every engine, and Node's bytes per frame are unchanged or lower on every row. Head / base medians, the ranges across each group's rows:

  | | Bun | Node | Chromium |
  |---|---|---|---|
  | `ticksOnly`, the noise control | +2.8% [−4.3, +4.3] | −2.6% [−4.4, +2.0] | −0.0% [−4.1, +0.0] |
  | the seven `Stream` workloads | −4.3 to +3.0% | −1.2 to +0.3% | −1.3 to +0.9% |
  | the seven loop workloads | −1.9 to +2.2% | −2.4 to +0.8% | −3.0 to +1.9% |

  - **`ticksOnly` runs each core's Clock,** so this slice's tick is on both sides of the noise control. The two writes it drops come once per Refresh frame, about 20–24 ns (decision 12), against `ticksOnly`'s 1.07–1.76 ms a frame at 1,000 subscribers, so it still reads the run's noise.
  - **No workload was expected to move,** and none did past the noise: the Clock's tick is once per Refresh frame, not per element.

## Implementation in #112 (slice 4): `FrameLoop.CheckFrames`

- **`FrameLoop.CheckFrames`,** a `Context.Reference<boolean>`, `false` by default.
- **`FrameLoop.NonFiniteFrame`,** a `Data.TaggedError`, so an `Error` named `NonFiniteFrame`. It carries:
  - `key`, the record key that held the value, `None` when the Frame's value is the number itself;
  - `value`, what it held;
  - a `message` naming both: `a non-finite Frame: x is NaN`, or `a non-finite Frame: its value is NaN`.
- **`run` reads the switch from the caller's fiber, once per run** (`Effect.service` in its acquire), and wraps the run's sink only when it's on. The tick doesn't change, so off costs a `Reference` read per start and nothing per frame.
- **The check, per frame with it on:**
  - a number passes `Number.isFinite`;
  - a string fails if it holds "NaN" or "Infinity";
  - a record's values are checked one by one, in a loop over its keys.

  A failure throws, so the tick's `try` ends the run with `Exit.die`. Decision 3's stack frame names the run: the cause pretty-prints `at <the run's span>`.
- **Both live in `internal/frameLoop.ts`,** a per-frame loop file, and the `FrameLoop` module re-exports them. Defined in `FrameLoop.ts` instead, the two modules would import each other, and a module that imports the internal one first, as `frame-loop.test.ts` does, would find the service's `make` undefined.
- **`effect/Data` is new to core,** so it joins `optimizeDeps.include` in the three browser configs (`effect-first.md`'s *Pitfalls*). The browser tier's second run found the cache warm.
- **What decision 7 left open:** the key of a number Frame, which has none, is `None`.
- **Not measured:** the on path as built. Decision 7 measured the same check in a second tick (+6% to +41% a frame); the wrapper adds a call per Frame to it. It's for development only.
- **The `env` recipe that turns it on** is slice 5's (#113).
- **Tests** (`check-frames.test.ts`):
  - **On, merged beside the loop with `Layer.mergeAll`:**
    - a number Frame's NaN, a record's Infinity and a blended string's NaN each kill their run with `NonFiniteFrame`, its key and its value, before its sink sees them;
    - a healthy run on the same loop goes on and settles;
    - the cause pretty-prints the message and `at <the run's span>`;
    - finite Frames pass.
  - **Off,** by default or set `false`: the NaN reaches the sink, and the run settles.
  - **Where it's read:** provided to the run alone, the check is on; provided to the loop's build alone, it's off for a caller that doesn't see it. With the switch read at the loop's build instead, six of the nine tests fail.
  - Every other test passes as it was: 674 node tests and 635 browser tests, the browser tier on a warm cache.
- **The gate run** (`9c07bd5`, `bench:core --base main`, 11 paired reps on the bench server): the off path, the default. Every row passes on every engine, and Node's bytes per frame are unchanged or lower on every row. Head / base medians, the ranges across each group's rows:

  | | Bun | Node | Chromium |
  |---|---|---|---|
  | `ticksOnly`, the noise control | +0.1% [−0.8, +3.4] | +2.7% [−1.3, +3.0] | +0.0% [−5.0, +0.9] |
  | the seven `Stream` workloads | −4.1 to +0.8% | −0.6 to +1.2% | −1.1 to +1.0% |
  | the seven loop workloads | −6.5 to +4.2% | −1.1 to +0.6% | −2.1 to +3.4% |

  The read per start doesn't show: Node's loop starts moved −0.1 to +0.4 ms per 1,000 (starts are reported, not gated).

## Implementation in #113 (slice 5): failures reported where they stop, and observability on `env`

- **`reportFailure(message, cause)`,** in dom's `report.ts`, Tier 2 and exported for binding authors: it logs at Error with the cause, then calls `ErrorReporter.report(cause)`. An interruption is neither. Every boundary in both bindings calls it, so the interruption rule holds in one place, and each passes the cause on as it came, which is what lets a reporter dedupe it.
- **The boundaries, as landed:**
  - **Logged before, now reported too:**
    - the spine's `wardic.spine: a leg failed`, annotated with the element's `id`;
    - dom's five `wardic.projection: … failed`: a pass's end-of-task span, a pass-end listener (reported as `Cause.die` of what it threw), the measure pass, the blocked pass, and the coordinator, annotated with `active`.
  - **Silent before, now logged at Error and reported:**
    - presence's exit, `wardic.presence: an exit failed`;
    - `runScoped`, `wardic.runScoped: a fiber failed`, which covers drag's track, `streamToSignal` (the hover, press and focus signals) and `useWardicFiber`.
- **One change at the edges:** dom's three `tapCause` boundaries logged an interruption too. Now none does, as the coordinator and the spine already didn't.
- **`useWardicFiber` hands its fiber to the app,** which may join it. Its failure is logged and reported anyway, since decision 4 has `runScoped` cover it, and the fiber still fails with it.
- **Core doesn't report, and nothing installs a Logger, a level or a reporter** (decisions 4 and 5).
- **The `env` recipe** is in the root README, under *Observability in development*, merged beside `DomLive`:
  - `Logger.layer([Logger.consolePrettyBrowser()])`;
  - `Layer.succeed(References.MinimumLogLevel, "Debug")`;
  - `ErrorReporter.layer([reporter])`;
  - `DevTools.layer()`;
  - `Layer.succeed(FrameLoop.CheckFrames, true)`.

  A test builds that `env`, typed `WardicEnv`.
- **The devtools check confirms decision 6's inference.** The real devtools client ran over a fake WebSocket standing in for the devtools process, merged beside `DomLive` with `Layer.mergeAll`, through a tween, a spring and a run whose step throws. It sent the burst's `wardic.frameloop` span and each run's span. Its last metrics snapshot, sent as its scope closes, held `wardic_frameloop_animations`, `_settled`, `_failed` and `_tick_ms`. The loop and the client share the default `MetricRegistry`.
- **`optimizeDeps.include`:** `effect/ErrorReporter` in the three browser configs; `effect/devtools` in dom's and solid's browser configs; `effect/socket` in dom's. The tests import the last two.
- **Nothing else differs from decisions 4 to 6.**
- **Tests:**
  - **`error-reporting.browser.test.tsx`,** on `DomLive` with a logger and a recording reporter in `env`, each boundary failing for real:
    - the spine's leg, through a blend that throws;
    - presence's exit, through an exit to that colour, with the node removed either way;
    - `runScoped`, through a `useWardicFiber` fiber that dies;
    - drag's track, through `runScoped`: with `CheckFrames` on, a `snapToOrigin` release whose spring steps NaN dies with `NonFiniteFrame`, slice 4's check meeting this slice's report.

    Each is logged at Error with its cause and reported once. Retargets mid-flight and an unmount log nothing and report nothing. A cause that crosses two boundaries is logged twice and reported once. Without the report call, five of these fail; without the interruption guard, the interruption test fails.
  - **`projection-coordinator.browser.test.ts`:**
    - the coordinator whose step throws is reported once, with the defect;
    - the six tests that log no error report nothing.
  - **`devtools.browser.test.ts`:** the check above.
  - Every other test passes as it was: 674 node tests and 643 browser tests, the browser tier on a warm cache.
- **No bench run:** nothing changes per frame.
- **#83's slices have all landed:** #109, #110, #111, #112 and this one.

## Amendment (#87, 2026-10-15): the loop names a run's defect; per-animation spans stay, without a stack

ADR-0040 is #87's record: decision 9's question, answered with the whole task profiled.

- **Decision 3 keeps its output and changes its mechanism.** A run's span no longer pushes a stack frame (ADR-0040, decision 3). So a step or sink that throws ends its run with `Cause.die` annotated with a `Cause.StackTrace` frame of the run's span name and no call site (`dieNamed`, `internal/frameLoop.ts`). `Cause.pretty` prints `at wardic.springValues` where it printed `at wardic.springValues (…/frameLoop.ts:377:14)`, a location that never named the app's code. The defect is still the thrown value, and a reporter still receives the annotation (decision 4).
- **Decision 9: per-animation spans stay.** The span's cost at a start was mostly Effect's call-site stack (`addSpanStackTrace`), which no Wardic span captures now (ADR-0040, decision 2). Its cost at an interruption was its frame, which a run's span no longer pushes. What's left of a span per run is about 3.5 µs per run in a Retarget (ADR-0040, decision 3's rejected option). The start log stays. `runAll` and the rest of an interrupt's cost go to #200.
- **Pinned by** core's SF1–SF3 (`test/frame-loop.test.ts`) and check-frames' existing `at test.record`.


## Amendment (#257 item 4, 2026-10-23): a per-frame callback's run of throws reports once

Decision 4 reports each failure where it stops. An app's callback that throws is one too, and it's caught where it's called, so the animation or the gesture goes on. A callback called every frame or every move would report every time while it kept throwing. A probe's `onUpdate` logged `wardic.gate: an onCommit failed` about 60 times a second. Each throw is a new `Error`, which a reporter doesn't dedupe.

**Grilled 2026-10-23 (Q3: A):** a per-frame callback reports the first throw of a run. A call that returns ends the run, so a callback that recovers and then fails again reports again.
- **It covers** the gate's `onCommit` (`onUpdate`, on both bindings) and Solid 1's `onDrag` and `onPan`.
- **A discrete callback** (`onTap`, `onDragEnd`, `onExitComplete`) still reports each throw.
- **Rejected:** reporting every throw (B), and calling a callback no more after its first throw (C).

Pinned by dom's `gate.node.test.ts` **GC6** and the Solid tests ADR-0046's *Amendment (#257 item 4)* lists.

## Amendment (#663, 2026-11-07): `springValues` gives its keys by index, and writes its velocity record only when asked

Decision 11's step wrote both of its Frame's records, `value` and `velocity`, every tick. V8 boxes a number stored under a computed key: about 12 B a store, where a named store or an indexed one allocates nothing (`.tmp/564-canvas/q1/micro-store.mjs` on `probe/564-canvas`). That was the whole of `springValues/loop`'s 0.14 MB a frame. A spring leg in the spine paid it twice for its velocities: once in `springValues`' record, and once copying it into the element's Snapshot, every frame. Only a Retarget, a handoff or an exit reads them (#663; #564's research, Part 9).

- **A `springValues` Frame gives its keys by index** (`Frame.SpringValues`): `keys`, `positions` and `velocities`, the run's own arrays, beside its records. `Frame.isSpringValues` tells it from another record Frame.
- **`start.records: "value"`** asks for the `value` record alone. The velocity record then holds its start. The default writes both, as before.
- **Two loops, one chosen per run.** A run that writes both records steps by decision 11's loop, unchanged. A run asked for `"value"` steps by the same loop less the velocity store.
  - **Tried first:** a choice per key in the one loop cost the default path 3.6–4.4% in V8.
  - **Tried second:** writing the records after the loop cost it 21–23% in JSC, and failed `bench:core` on Bun's `springValues/loop` twice.
  - **Tried third:** writing only the velocity record after the loop cost it 5.4–5.8% in Chromium, failing twice.
  - **The cost of two loops is size:** 0.1 KB gzipped on `s2-slim`, whose budget rose to 117.9 KB for it (ADR-0067, *Amendment (#663)*).
- **`toStream` emits a `springValues` Frame's records alone** (`Machine.Streamed`). Its arrays are its run's, rewritten each tick, and copying them cost the Stream workload 15% more bytes in Node.
- **`Playback`'s held Frame zeroes `velocities`** as it does `velocity`, with arrays of its own.
- **Who reads by index:**
  - **`springBlend` and a Path's progress** read their one key's position by index.
  - **The spine's spring leg** asks for `"value"`. It keeps its last Frame on its `Running`, and reads a key's velocity from it when one is asked for, as a Blend leg's are from its frames (`numbersVelocityOf`). A landed spring leg leaves its keys' velocities at 0 in the Snapshot.
  - **A resolver and Animation controls** read the Snapshot's `velocitiesNow()`.
  - **The presence's exit** reads a spring's velocities by index.
- **Measured** (11 paired reps on the bench box, `--base origin/main`):
  - **`bench:core` passes every row in all three engines.** Bun's noise control was −0.8% and Chromium's −3.0%. Node's was out of range on both runs (+4.2%, −5.0%), so its times are indicative, while its bytes are exact.

    | Workload | Bun | Node | Chromium | Node MB per frame |
    |---|---|---|---|---|
    | `springValues/loop` | −4.5% | +0.5% / −0.1% | −1.2% | 1.28 → 1.28 |
    | `springValues` (Stream) | −1.8% | +2.9% / +1.5% | +1.7% | 1.81 → 1.81 |
    | `springBlend/loop` | +1.3% | −4.2% / −4.8% | −3.8% | 0.75 → 0.73 |
  - **The spine's spring legs** (P7, `.tmp/564-canvas/p7-spine-bench.ts`: 1,000 elements through `createAnimate`'s path, 5 keys on a spring, every one retargeted each round; 5 interleaved processes a side; the same scene drawn, checksum 19,119.7): a frame 0.425 → 0.361 ms in Bun (−15%) and 0.535 → 0.448 ms in Node (−16%), Node's bytes a frame 214 → 146 KB (−32%), a retarget flat.
  - **`bench:solid`** passes, noise control +0.4%: every warm task within ±2.2%, bytes +0.7% (Solid 1) and −0.3% (Solid 2), retained flat. Its layout scene's `page frame` read +11.4% (a fail) in one run, and +6.3% and −0.7% in the next. The scene is noisy, and the change doesn't touch its path.
- **Pinned by** `packages/test/test/spring-values-records.test.ts` SV1–SV4, and by the velocity tests that caught the readers above: `dynamic-variants` DV3, `presence-key` PK2 and `tween-velocity` VL10.

## Amendment (#672, 2026-11-14): `Report` moves into core

ADR-0071's decision 6 (#561's round 6, Q22), built in #672's first PR.

- **`Report` is core's,** as `@wardic/core/unstable/Report`: `failure`, `debugKept`, `debugOf`, `DebugLog`. It was dom's `internal/report.ts`; its `reportFailure` is exported as `failure`, the name `@wardic/dom/Report` gave it, so the spine's `Report.failure` needs only its import changed when it moves.
- **Core's engine still doesn't report** (decision 4 above): the Frame loop hands each run's failure to its caller. The spine does, as a binding boundary, and it moves into core (#672), so the reporting it does comes with it.
- **`@wardic/dom/Report` stays,** re-exporting core's: it's the Tier 2 face binding authors import (ADR-0041). dom's own modules import core's.
- **Unstable:** public, with no semver promise; Wardic's own packages always match it, through the Changesets fixed group (ADR-0071, decision 5) (*Amended by* *Amendment (#566)*: through exact pins).

## Amendment (#566, 2026-11-18): exact pins, not the fixed group

The *Amendment (#672)*'s `Report` is unstable, and Wardic's own packages match it through exact pins, not through the Changesets fixed group alone, since `@wardic/solid` left the group at its 2.0: ADR-0071, *Amendment (#566)*.

## Amendment (#979, groups D and G, 2026-11-27): core reports what no binding's fiber sees

Decision 4's "core doesn't report" is for the Frame loop, whose caller may recover. ADR-0074's rule needs a failure reported where no binding's fiber is there to see it:
- **A Live value's run** (group D, ADR-0043's amendment) reports a dependent or a source that throws;
- **A watch with no `onDefect`** (group G, ADR-0055's amendment) reports its handler's throw, which went up the platform's dispatch before.

Each reports through `Report.failureOn`, on the Effect context it was built or started in, captured once and used only at a failure, so an app's logger and ErrorReporters, installed on the provider's `env`, hear it. `InputFeed.switched`, a plain function with no context of its own, reports on Effect's default runtime when it's called with no `onDefect`; Recognizer hands its keys' switch its own. The engine itself still doesn't report.

## Amendment (#895, 2026-11-29): the tween leaf and the blends step in place, and the per-frame path's other records go

**What happened.** #883's colour probe found that a Subject moving on the Imperative track allocated about 350–385 B per frame with one numeric key. #895's attribution (posted on the issue) found 322 B of it fixed per Subject, in five sites, one of them decision 11's "until a measurement asks". It ran on Node 22.22 with 1,000 Subjects on `@wardic/object`'s runtime, under the sampling heap profiler, counting objects freed by either GC. `@wardic/dom`'s elements paid the same core sites: 205 B per element per frame with one key and 621 B with three (Solid 2's production build, in Chromium).

**Decided** (#895's grill, 2026-11-29, Q1–Q16, and Q17 asked at review):
1. **The goal is 0 B per moving Subject per frame,** measured the issue's way. Whatever can't reach it is named, measured and decided on its own (Q2).
2. **The tween leaf and the blends step in place** (Q5, (a)):
   - **What:** `tweenLeaf`'s time and Frame, and `animateValues`' and `springBlend`'s record and Frame, belong to their run, made at `start()` and rewritten each tick, as decision 11's `springValues` are. `blendedBy` replaces `blendAt`.
   - **What stays:** `spring`, `decay`, `chase` and `decayVec` as they were, until a measurement asks.
   - **The contract:** decision 11's covers it. `toStream` now copies a number Frame too, and `Machine`'s `start` says a Frame is the run's until its next step, as a sink's already said.
3. **A Blend leg keeps its last two frames in two records of its own** (Q6, (a), `keepFrame`). They're swapped each frame, the frame's values copied into the newer, for the leg's velocity (#464). A leg that lands on its first frame keeps none.
   - **Two fields, not one pair:** the review's version, the two records in one object of the leg's, measured 16 B more per Subject per frame on FB1's probe (52.8 B). So they're the leg's two fields, the newer read with `UndefinedOr.getOrThrow`, which measured free.
4. **The rest** (Q7):
   - The Blend sink writes the Snapshot in place (`Object.assign`), as #659's Follow sink does.
   - Playback's `drive` keeps its run's time as a field of a `{ time }` it makes at `start()`. It's not on the Playhead, which every machine driven through it writes.
   - The Flush gate's lists keep their storage (`EntryList`: a count, the slots cleared). `length = 0` dropped the storage, so the list grew again every flush.
5. **Scope** (Q4): the core sites both tracks share. `@wardic/dom`'s own per-frame patch and style strings are #1030's.
6. **What's left** (Q13, Q14):
   - **36.8 B of V8 boxing the blend's numbers:** 16 B per Subject for the progress handed to each key's blender, and 16 B per key for each blended number. That's #1031's.
   - **The Clock's per-frame Effect,** 4.8 KB a frame however many Subjects (ADR-0027's `Stream.map`). Accepted as a per-frame constant.
   - **In Chromium, `Object.assign` boxes each number it copies** (Q17, (a)): 12 B a key at each of the Blend sink's three copies (into the Snapshot, `keepFrame`'s record, the gate's `write`). Node's V8 doesn't box there, so FB1 never sees it. Added to #1031's scope.

**Measured:** bytes per Subject per frame with one numeric key, by FB1's probe and the issue's method. Node 22.22.3 and 24.22.3 read alike.

| After | B |
|---|---|
| `main` | 353.6 |
| the tween leaf in place | 265.7 |
| `blendedBy` | 169.5 |
| `keepFrame` and `Object.assign` | 97.7 |
| Playback's time on a field | 65.8 |
| the Flush gate's lists | **36.8** |

- **Three keys** read 68.8 B, against 417.7 before.
- **`@wardic/dom`'s elements** (Solid 2's production build in Chromium, 1,000 of them): from 205 to 115.5 B per element per frame with one key, and from 621 to 498.1 with three. What's left with one key: 65.7 B of #1030's patch and style strings; 36 B of `Object.assign` boxing its copies' numbers (#1031); and 12 B of the blend's own boxing (#1031).
- **The leaf's Frame costs nothing to make where its reader takes it at once.** V8's escape analysis removes it on FB1's path and in Chromium's, so the leaf's 104 B was its time, not its Frame. It's in place anyway, for a reader that keeps it: a sink, or Playback's held frame.

**Tests:**
- **FB1** (`packages/object/test/frame-bytes.test.ts`): at most 60 B per Subject per frame (Q15), red on `main` at 353.6. Its probe, `frame-bytes.run.ts`, runs in a `node` of its own with `--expose-gc --max-semi-space-size=256`. The bound allows a JIT mode that boxes once more (+16 B, seen with three loaded), and still fails if any site comes back, the smallest of them the gate's lists at 29 B.
- **IP1 and IP2** (`packages/test/test/in-place-frames.test.ts`): `toStream`'s emissions of a tween and of `animateValues` are each their own, with each tick's values.
- **The test helpers that kept a Frame** now copy it (`packages/test/test/kept.ts`).

**Mutations:** 7 of 7 caught, each run alone from a copy.
- **FB1 caught:** the leaf's time made each step, `blendedBy`'s record made each step, the spread back, the gate's `length = 0` back, and Playback's time back on a closure `let`.
- **VLV1, VL1, VL3 and VL5 caught** `keepFrame` keeping the frame's own record.
- **IP1 caught** `toStream` passing a number Frame as it is.
- **Not caught, as expected:** the leaf's Frame alone made each step passes FB1, for the reason above.

**Cost,** on the bench box, `--base main`, 11 paired reps:
- **`bench:core`:** passed.
  - Bun's first run flagged `springBlend/loop` and `animateRepeatDelay/loop`, and its rerun passed both. The controls read −0.1% (Bun), −2.5% (Node) and 0.0% (Chromium).
  - Node's bytes per frame fell on every blend row: `animateValues/loop` 0.80 → 0.62 MB, `springBlend/loop` 0.73 → 0.56, `animateRepeat/loop` 0.80 → 0.70 and `animateComplex/loop` 2.64 → 2.45. The Stream rows fell 0.1–0.2 MB each.
  - Times: Node's `animateRepeat` −14.1%, Chromium's `animateValues/loop` −6.4%.
  - One row grew: `chase` (Stream), 1.49 → 1.56 MB and +2.2% on Node. That's `toStream` copying a number Frame.
- **`bench:three`:**
  - **The gains:** `meshes/each` −8.3% on Bun (−19.9% at ten times), with Node's bytes per frame 0.31 → 0.05 MB (3.09 → 0.48). `stage/ward` −11.9% on Bun, its Node bytes 0.31 → 0.07.
  - **One row failed both Bun runs:** `raycast/meshes x10`, at +11.4% [+1.8% – +19.3%] and +13.7% [+3.9% – +17.3%]. It runs no animation (a hover watched, 10,000 meshes raycast each frame), so of this change it runs only an empty tick and an empty flush. Node read it at −14.5%.
  - **On identical code** (`--head main --engines bun`) the same row read +1.6% [−10.5% – +14.9%], and ADR-0073 recorded it at −8.0%. So it's that row's own spread, recorded here rather than counted against this change.
- **`bench:solid`:** passed.
  - Bytes per element per round −5.2% (Solid 1, 84.6 → 80.2 KB) and −5.8% (Solid 2, 84.5 → 79.6). The layout scenes' KB per frame −0.9% and −1.3%.
  - Every warm task within ±2.3%, with the control at +1.6%. Retained heap flat.
- **`bun run size`** (Q16, (a)): every app grew 134–195 B gzip (328–387 B minified) over #1026's, all of it core's. The five budgets are raised by what they measured.

## Amendment (#1031, 2026-11-30): the tween's Frame a class of its own, a blend's record made with its keys, and the keyframes step in place

**What happened.** #895 left a moving Subject 36.8 B per frame with one numeric key, and 68.8 B with three (FB1's probe). #1031 blamed that on the blender calls: the progress boxed as it's passed (16 B a Subject), and each key's number boxed as its blender returns it (16 B a key). In Chromium, #895's probe of `@wardic/dom`'s elements also found `Object.assign` boxing each number at the Blend sink's three copies a frame, 12 B a key each.

The grill's probe (`.tmp/1031-probe/`) found that attribution wrong: removing every blender call saves nothing. What it found instead:
- **The 16 B a Subject is the tween leaf's Frame.** As a `{ value, done }` literal it shared V8's hidden class with `blendedBy`'s Frame, whose `value` is a record. So its `value` field held anything, and each frame's number was boxed into it.
- **The 16 B a key is the store into `blendedBy`'s record,** not the blender's return.
- **Chromium's `Object.assign` boxes only a record's raw-number fields.** V8 picks a field's form from its first value. `blendedBy`'s record was made empty, so its numbers went in as raw doubles, and each copy read them boxed again.
- **The keyframes step** (`keyframesValues`, #429) still made a record and a Frame every frame, and kept its time in a closure's `let`, boxed each frame: 132.8 B a Subject with one key.

**Forms measured.** The probe's forms: Node in B per Subject per frame, Chromium in B per element per frame, each at 1 key / 3 keys. Every form drew `main`'s frames, hashed over 180 frames.

| Form | Node | Chromium | Time a frame |
|---|---|---|---|
| `main` | 36.8 / 68.8 | 39.6 / 341.5 | |
| A: a number pair computed inline, with no blender call | 36.8 / 68.8 | 39.0 / 342.3 | Node −5% / −7%, Bun −10% / −14% |
| B: the progress through a cell | 36.8 / 68.8 | 39.4 / 342.7 | flat |
| C: the blender writing into the record | 36.8 / 68.8 | 39.2 / 342.2 | +3% |
| F: the tween's Frame, a class of its own | 20.8 / 52.8 | 26.3 / 329.0 | flat |
| T: the blend record made with its keys, `null` | 36.8 / 68.8 | 26.6 / 192.9 | flat |
| **F and T** | **20.8 / 52.8** | **14.8 / 181.6** | flat |
| D1 / D2: the copies as a `for…in` / an indexed loop | 36.8 / 68.8 | no saving | D2: Node +19% |

**Decided** (#1031's grill, 2026-11-30, Q1–Q14):
1. **Scope** (Q1): the blend's boxing wherever the blend runs, and the copies'.
   - **Out:** the Clock's per-frame Effect, accepted in #895; a non-number key's own result; dom's strings, which are #1030's.
2. **The goal** (Q2): 0 B for numeric keys in Node, and nothing from the blend or the copies in Chromium. Whatever can't reach it is named.
3. **The public blend shapes stay** (Q3): `KeyBlend`, `KeyRule` and the interpolators.
4. **The tween's Frame is a class of its own** (Q5, F): `TweenFrame`, in `internal/stepper.ts`.
   - Its fields are assigned in its constructor, and declared with `declare`.
   - A field declared with a value starts as `undefined`, which keeps it generic: the probe's first try saved nothing.
5. **A blend's record is made with its keys, `null`** (Q6, T, `seededRecordOf`). A key named `__proto__` is left out, since setting it would set the record's prototype (the review's). It's a plain loop over the items, each key read by a function made once: built with an `Arr.map` of the keys and an `Arr.reduce`, a run's start cost 300 B more (`animateValues`' 376 → 681 B), and `bench:solid`'s bytes per element per round read +2%. It's a mount-path site (#540), marked and listed in `effect-first.md` as one.
   - **What it does:** its fields then hold anything, so a number is boxed once, as it's stored, and every copy takes that box. Node already did this; Chromium's three copies stop boxing.
   - **The catch:** it rests on V8's choice of a field's form, so no Node test sees it. #895's probe of `@wardic/dom`'s elements, in Chromium, is its check.
6. **The keyframes step runs in place** (Q9):
   - its record and its Frame are its run's, made at `start()` and rewritten each tick (decision 11);
   - its record is made as T's;
   - `toStream` copies it, as it copies every Frame whose `value` is a record.
   - **Found while implementing:** its time was a closure's `let`, boxed each frame. It's now on a field (`initTween()`'s `{ elapsed }`), as Playback's is (#895, Q7).
7. **Playback hands a run the frame's own `dt` at speed 1** (found while implementing, when FB2 failed under the node tier's load).
   - **The cause:** each driven run's tick, `dt` times the Playhead's speed, is a new number, and a step V8 hasn't inlined is passed it boxed: 16 B a run a frame.
   - **Why it came and went:** whether the step was inlined turned on when its optimised code finished compiling in the background. A loaded machine, or compiling on the main thread (`--no-concurrent-recompilation`), left it out. That's #895's "JIT mode that boxes once more".
   - **The fix:** at speed 1, within the clamp, the tick is the frame's `dt` itself, the number `tickOf` gives there, which arrives boxed once for every run. With it, every case reads the same in both modes and under load.
8. **What's left is accepted** (Q7):
   - **Each key's number, boxed as it's stored into the record:** 16 B a key in Node, 12 in Chromium. Only a channel that isn't a record would remove it: a `Float64Array` carried from the blend through the Snapshot, the sink's copies, the gate and the renderer.
   - **The Clock's per-frame Effect:** 4.8 B a Subject.
9. **The number fast path is out** (Q8, A). It saves no bytes, though it's 5–14% faster a frame. It needs to know that a pair resolves to core's number blend, which is a question for the registry: #1036.
10. **Rejected** (Q10):
   - **B and C:** they save nothing, and they change `KeyBlend`.
   - **D1 and D2:** they save nothing in Chromium, whose keyed reads box as `Object.assign` does. D2 also costs Node 19%.

**Measured.** In Node, FB's probe, in B per Subject per frame; Node 22.22 and 24.22 read alike. In Chromium 147, #895's probe of `@wardic/dom`'s elements (Solid 2's production build, 1,000 of them), in B per element per frame.

| | `main` | #1031 |
|---|---|---|
| one numeric key, Node | 36.8 | **20.8** |
| three numeric keys, Node | 68.8 | **52.8** |
| one key through three keyframes, Node | 132.8 | **20.8** |
| one key, Chromium | 39.8 | **14.6** |
| three keys, Chromium | 342.1 | **181.0** |

- **Chromium's 181.0 B at three keys** breaks down as:
  - 142.8 B `@wardic/dom`'s own write (#1030's remainder): 102.2 B in its projector, and 40.6 B attributed to the Flush gate's flush, which calls it;
  - 36.2 B the three stores' boxes, in the Frame loop's `tick`.
- **The keyframes step's last 16 B was its time:** with no blender call at all it still read 36.8 B. Its time on a field took it to 20.8.

**Tests:**
- **FB1–FB3** (`packages/object/test/frame-bytes.test.ts`, Q11): at most 28, 60 and 28 B, red on `main`.
  - Each reads the lowest of three processes, each compiling its optimised code on the main thread (`--no-concurrent-recompilation`), so a box that shows only when a step isn't inlined always shows (decision 7).
  - So each bound sits 7 B over what's left, and the smallest site, a box at 16 B, fails it.
- **IP3** (`packages/test/test/frames-in-place.test.ts`, Q12): `keyframesValues`' `toStream` emissions are each their own.
- **The keyframes and duration tests** (`keyframes.test.ts`, `tween-duration.test.ts`) keep each Frame they read, through `packages/core/test/kept.ts`. It's a copy of `packages/test`'s `kept`, which core's tests can't import, since their `rootDir` is core.
  - `tween-duration.test.ts` had kept the same Frame object 40 times since #895, so it compared only the last one (the review's).

**Mutations** (Q13): 6 of 7 caught, each run alone from a copy.
- **FB1 and FB2 caught** the tween's Frame back to a literal.
- **FB1–FB3 caught** Playback's tick back to `tickOf` at every speed.
- **FB3 caught** the keyframes record made each frame, the keyframes Frame made each frame, and its time back in a closure's `let`.
- **IP2 and IP3 caught** `toStream` passing a record Frame as it is.
- **Not caught, as expected:** T removed (decision 5).

**Cost,** on the bench box, `--base main`, 11 paired reps:
- **`bench:core`:** passed.
  - **Bun:** `animateRepeatDelay/loop` failed its first run (+9.1%) and passed its rerun (+3.6%), as it did for #895.
  - **Node:** `batch/probe`, which runs none of this, failed its first run and passed its rerun. `keyframesValues` was −4.2% and `animateRepeatDelay/loop` −5.8%. The keyframes rows' bytes a frame fell 2.18 → 2.07 MB (Stream) and 0.78 → 0.67 (loop).
  - **Chromium:** every row passed, `keyframesValues/loop` −8.9%.
  - An earlier run, on the code before decision 7, read Node as too noisy twice while two review agents read the tree beside it. Bun and Chromium passed there too.
- **`bench:three`:** passed on both engines.
  - **Node:** `meshes/each x10` was −5.3%, its bytes a frame 0.48 → 0.32 MB. `meshes/each` fell 0.08 → 0.06, and `stage/ward` and `stage/sceneObject` 0.07 → 0.05.
  - **Bun:** every row passed. `main`'s `meshes/each x10` read 10.5 ms, as Bun's renamed bundles do (#1033).
- **`bench:solid`:** passed, every warm task and layout frame within noise.
  - **The bytes per element per round read +1.4% on Solid 1 (76.0 → 77.1 KB) and +0.5% on Solid 2 (76.3 → 77.0),** each 25th percentile just over 0%. Its first run read +2.0% and +1.8%: that was `seededRecordOf` built with an `Arr.map` and an `Arr.reduce`, now a loop (decision 5).
  - **Where the rest comes from isn't found.** In Node, a run's start costs what it did: a tween 176 B, `animateValues` 376 and `springBlend` 3,170. Only `keyframesValues`' grew (152 → 288 B), whose record and Frame are now made once a run instead of every frame, and the page uses none. A frame's bytes fell in Chromium (decision 2's goal).
- **`bun run size`:** every app grew 112–162 B gzip (236–268 B minified), all of it core's. All five budgets were raised by what they measured: `s1-slim` 97.8, `s2-slim` 120.5, `f-slim` 200.9, `t2-stage` 247.4 and `t2-features` 255.2.

## Amendment (#1036, 2026-11-30): a blend machine computes a pair of numbers core's number blend takes in its own loop

**What it changes.** `blendedBy` (`animateValues`, `springBlend`) and the keyframes step called each key's blender every frame, a pair of two plain numbers included, whose blend is `Interpolator.number`'s `Scalar.lerp`. Such a pair is now computed in the loop, with no call, and with no blend made for it when the machine is built. #1031's probe had measured the idea 5–14% faster a frame (its decision 9). It needed to know which pairs resolve to core's number blend, which only the registry knows.

**Forms measured** (`.tmp/1036-probe/`, on `main` after #1031): 1,000 Subjects on `@wardic/object`'s runtime, per-frame time against `main`, the median of 20 processes per form, the forms interleaved. Chromium is the JS inside the frame callbacks, 1,000 of `@wardic/dom`'s elements on an unminified production build, 5 browsers.

| Form | Node, 1 / 3 keys | Bun, 1 / 3 keys | Chromium, 1 / 3 keys |
|---|---|---|---|
| A: any two numbers computed in the loop (no registry asked) | −3.8 / −4.9% | −4.6 / −8.6% | |
| B: a flag and each end in typed arrays of their own | −7.5 / −2.3% | −2.7 / −5.8% | −1.8 / −5.5% |
| **C: a `null` blender, the ends at `2i` / `2i + 1` of one array** | **−8.4 / −8.8%** | **−3.7 / −5.1%** | **−6.6 / −6.6%** |

- **A is wrong:** it draws an app's number kind, registered ahead of core's, with core's blend.
- **B costs where nothing is fast:** +4–9%, and it lost most of keyframes' gain.
- **Every form drew `main`'s frames,** hashed over 180 frames and over edge values: NaN, ±Infinity, −0, a difference past 1e308 and denormals, through tweens, mirrored keyframes and a spring. Bun's raw bytes differed only in NaN bit patterns, which JS can't observe.

**Decided** (#1036's grill, 2026-11-30, Q1–Q12):
1. **Go, with C** (Q1, Q5): the re-measurement shows a real gain.
2. **No public shape changes** (Q2): the Interpolator `Entry`, the `InterpolatorRegistry` service and `KeyBlend` stay. A core patch.
3. **Only where core's number blend would have run** (Q3): no Key rule takes the key, and the registry resolves the pair to `Interpolator.number` itself. The step is `Scalar.lerp`, the number blend's own (Q8), so a pair's frames are that blend's by construction.
4. **The registry says which pairs** (Q6). Core's `InterpolatorRegistry.make` gives the registry's value a check (`internal/lerpsNumbers.ts`): whether a pair of numbers resolves to `Interpolator.number` itself, by the first-kind walk `resolve` does, compared by identity.
   - **Internal:** nothing outside core reads or sets it, so it isn't exported, not even under `unstable/`. It's carried on the registry's value under a key no other module can name, as #1030's projector is carried on the Renderer's, through one helper both use (`internal/carried.ts`).
   - **A registry an app implements itself** carries none, and every pair blends as before. `withKeyRules`' registry is a spread of the one it layers, so it keeps the check.
   - **The check answers for its own `resolve`** (the review's): a spread of the registry carries it too, so a registry an app makes from core's with a `resolve` of its own would have skipped that `resolve` for a pair of numbers. The check is kept beside the `resolve` it was made with, and is used only while the registry's `resolve` is that one.
   - **An app's kind registered ahead,** or one reusing `Interpolator.number`'s `blend`, isn't `Interpolator.number`, so its pairs blend through it.
   - **Nothing needs clearing:** a machine resolves its pairs when it's built and keeps them, so a kind registered later can't leave one stale.
5. **Each key's plan is a value made once per leg** (Q8): a `Lerp` with its ends, or a `Blend` with its blender, by the leg's planner, which reads the registry's check once. A leg lays its plans out as C: each key's blender, `null` for a `Lerp`, beside a plain array of the `Lerp`s' ends. The frame loop only reads it.
   - **The ends' array is a plain one** (Q8): a `Float64Array` cost each start 230–565 B more, and no less a frame.
   - **The loop's branch is written in `blendedBy`'s loop and in the keyframes step,** not in a function both call: called, one key's frame allocated 36.8 B in Node, not 20.8. It checks `Predicate.isNull` and leaves with `continue`, the per-frame path's early return (`=== null` measured the same).
   - **A keyframes Track holds each direction's blenders and ends flat,** and the step reads the ends only for a `Lerp`, as C did. Measured in Bun, three ways:
     - **through a lanes record:** keyframes with an app's kind registered ahead (decision 8) +6.8% to +9.7% a frame;
     - **flat, every Interval's ends read:** that case +3.9%, but `bench:core`'s `keyframesValues`, a bag of string keys, +5.4% and +6.0%, failing its gate;
     - **flat, a `Lerp`'s ends alone:** that case +5.4%, and `keyframesValues` −4.6%.
   - **Built with `Arr`,** as the per-leg rules ask: bench:solid's bytes per element show no helper cost that would make it a mount-path loop (#540).
6. **The callers** (Q7): `blendedBy`, so `animateValues` and `springBlend`, and the keyframes step, Interval by Interval. `LiveValue`'s `interpolate` and `transform` stay as they are: one blend a read, not a per-key loop. Batch already lerps inline.
7. **No bytes test** (Q9, then the user's): the probe's one bytes saving, a number key beside a unit string at 84.8 → 68.8 B per Subject per frame in Node, shows only when V8 compiles the frame in the background on an idle thread. Compiled on the main thread (`--no-concurrent-recompilation`, FB's mode), `main`, C and this change all read 84.8. Under load, 9 of 12 processes read 84.8 (decision 7 of *Amendment (#1031)*'s cause). FB1–FB3 read what they did on `main`: 20.8, 52.8 and 20.8 B.
8. **Accepted** (Q5): keyframes with an app's number kind registered ahead, so that no pair is a `Lerp`, cost +5.4% a frame in Bun (three keys, its rounds 0% to +10%), and Node reads −0.7%. No shipped code registers a kind.

**Measured,** this change against `main`, on the bench box: per-frame time, the median of 10 processes each, `main`'s and this change's interleaved (an earlier run with form C beside them read this change at or past C on every row); bytes per `animate()` that starts a run, the median of 5. Bun ran the TypeScript source, unbundled, so #1033's renamed identifiers don't come into it.

| | Node | Bun | Bytes per start (Node) |
|---|---|---|---|
| one numeric key | −10.4% | −8.1% | 50.0 → 49.6 KB |
| three numeric keys | −8.0% | −6.9% | 94.1 → 90.8 KB |
| a number and a unit string | −12.8% | −8.9% | 131.0 → 110.8 KB |
| a unit string only | 0.0% | −3.4% | |
| one key through three keyframes | −16.9% | −4.3% | 65.9 → 63.9 KB |
| three keys through three keyframes | −12.0% | −5.6% | |
| three keys, an app's number kind registered ahead | −2.3% | −0.6% | |
| three keys through keyframes, an app's number kind registered ahead | −0.7% | +5.4% | |
| `springBlend`, one key, stepped by hand | −5.2% | −37.0% | |
| `animateValues`, one key, stepped by hand | −9.8% | −35.4% | |

**Tests** (`packages/core/test/number-lerp.test.ts`):
- **NL1:** `animateValues` (tweened, and repeating in reverse), `keyframesValues` (and mirrored) and `springBlend` draw, value for value (`Object.is`), what a registry draws where a copy of core's number kind, registered ahead, blends every pair. Over 200 seeded random pairs and the edge values above.
- **NL2:** a number kind an app registers ahead (`t²`) blends every pair of numbers, in all three.
- **NL3:** a Key rule that takes a pair of numbers keeps its blend, a tween's and each keyframes Interval's.
- **NL4:** a registry an app makes from core's with a `resolve` of its own blends every pair through that (the review's).

**Mutations** (Q9): 7 of 8 caught, each run alone from a copy.
- **NL2 caught** the registry's check saying yes to any pair of numbers.
- **NL3 caught** the check asked before the Key rule.
- **NL4 caught** the check used for a `resolve` other than its own.
- **NL1 caught** another lerp expression, in `blendedBy`'s loop and in the keyframes step.
- **KF9–KF11 and NL1–NL3 caught** a `Lerp`'s end written at the wrong place; **KF11 caught** keyframes never reading its stops backward.
- **Not caught, as expected:** no `Lerp` at all (decision 7).

**Cost,** on the bench box, `--base main`:
- **`bench:core`:** passed.
  - **The blend rows,** Bun / Node / Chromium:
    - `animateValues/loop` −18.6% / −8.8% / −11.1%;
    - `springBlend/loop` −18.3% / −9.9% / 0.0%;
    - `keyframesValues` −1.4% / −1.0% / −2.6%;
    - `keyframesValues/loop` +0.7% / −6.7% / −8.3%.
  - **Node's first run read too noisy** (`ticksOnly` −3.0%) and passed its rerun.
  - **`batch/probe`'s bytes swing:** this workload, a machine of its own that runs none of this, read +6.1%, +31.0%, −0.8%, +62.0% and −0.5% across five Node runs, on 0.01 MB a frame. It failed the gate of the first `bench:core`, on an earlier commit of this change, and passed the two after.
  - **An earlier form failed Bun's `keyframesValues`:** reading every Interval's ends (decision 5).
- **`bench:three`:** passed on both engines. A scene's positions and colour channels are pairs of numbers: `meshes/each` −6.7% in Node and −5.5% in Bun, `meshes/each x10` −21.0% and −15.7%.
- **`bench:solid`:** passed, every warm task within noise, mount −2.8% (Solid 1) and −5.2% (Solid 2). The bytes per element per round fell 2.1% on Solid 1 (76.8 → 75.1 KB) and 2.3% on Solid 2 (76.8 → 74.9), past #1031's +1.4% and +0.5%: a number key's start makes no blend.
- **`bun run size`:** every app grew 381–453 B gzip, core's 1.0 KB minified: the registry's check, the plans, their layout and the loops' branch. The user chose to raise the budgets by what they measured: `s1-slim` 98.2, `s2-slim` 120.9, `f-slim` 201.3, `t2-stage` 247.7 and `t2-features` 255.6.
