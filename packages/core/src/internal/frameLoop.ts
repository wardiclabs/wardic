/**
 * The **Frame loop**'s implementation (ADR-0027), behind the `FrameLoop` module's service and
 * `layer` (ADR-0028, decision 11): one fiber per burst that steps every running
 * Primitive's machine once per tick, in one pass, and hands each its Frame. Each animation used
 * to be a fiber running its own `Stream`; at 1,000 Subjects that machinery was about 90% of a
 * Primitive's per-frame cost.
 *
 * - **A run** is `run(machine, sink)`: an entry added, its Frames handed to `sink` from the loop's
 *   next tick (or its Late step, below), and its settled Frame returned. Its fiber parks on its entry
 *   (`Effect.callback`, the entry made as it parks, with the fiber's resume): the loop's end resumes it,
 *   a settle, a defect or the burst's end, and takes the entry off, and interrupting it takes the
 *   entry off at once. A run given a token (`run(machine, sink, { supersede })`, #200) joins it, and
 *   `Supersede.end` takes it off at once too, resuming its fiber with `Superseded`: no interrupt, and
 *   no interrupt cause for every finalizer to combine (ADR-0027, *Amendment (#200)*).
 * - **A burst** is the loop's one `Clock.ticks` subscription, held in a field of the loop's (#746) and forked
 *   under the Layer's build context (never a caller's scheduler or span, the Clock's own rule,
 *   ADR-0017). The first run starts it, once its entry is on the loop; it ends itself at the first tick with nothing left, so
 *   a Retarget (a removal, then an add, in one call) keeps it, and the Clock goes idle at its
 *   next Refresh frame. The Layer's `Scope` closing interrupts it.
 * - **A tick** steps the entries the tick began with: an entry added during it (from a sink)
 *   isn't stepped by it, and one removed during it gets no Frame. It steps them in add
 *   order, those added with `runLast` after all the others (ADR-0027, *Amendment (#137)*). A step or sink that
 *   throws ends only its own run (`Exit.die`); a failure of the loop itself fails every run
 *   still on it, and the next run starts a fresh burst. That includes a run a continuation
 *   starts while the ending burst resumes its runs (#81).
 * - **The end of a tick** calls each `afterTick` hook, with the tick's dt, after every step and sink
 *   and the continuations of the runs that settled in it, the tick that ends a burst included. The flush
 *   gate flushes there, so a value is drawn in the Refresh frame that computed it (ADR-0033). A run
 *   a hook starts keeps the burst: whether it ends is counted after the hooks (#209).
 * - **The Late window** runs from a tick's first step until a microtask the tick queues at its end
 *   (ADR-0027 *Amendment (#680)*): what starts in it is drawn in that tick's Refresh frame, after the
 *   tick. A run `run` added in it, during the tick or in a microtask the tick's own code queued (Solid
 *   2's effects, a promise it resolved), takes its **Late step** in that microtask: one step at the
 *   tick's dt, and the hooks again, so the frame draws it, not its origin. A round whose steps or hooks
 *   add more runs is followed by another, at most `MAX_LATE_ROUNDS`; the rest step at the next tick. A
 *   `runLast` run takes none: the projection's coordinator, its one caller, would step again the nodes
 *   an after-tick Measure pass already stepped. One the tick stepped steps again at dt 0 after a round
 *   that stepped a `run` run, so it reads what that round wrote.
 *   `inLateWindow()` reads it, for the projection's Measure pass (ADR-0018 *Amendment (#673)*).
 *
 * Observability: a span per run, named after its Primitive (`machine.span`), and one per burst
 * (`wardic.frameloop`). A run's `<name>: start` debug log, annotated with its span's attributes,
 * built only when a Debug log would be kept (#542). Per tick, no span or log. With the metrics an app
 * gives (`FrameLoop.layerMetrics`, #518): a gauge of running animations and a histogram of ms per tick,
 * each one `updateUnsafe` (ADR-0027, decision 6), and the runs that settled or failed in it, counted as
 * they end and added at its end by the loop's own `afterTick` hook, its first (#542). The histogram ends
 * before the hooks, so it measures the steps alone, not the gate's flush (ADR-0033).
 *
 * A run's span is opened without a stack frame (ADR-0040, decision 3): `useSpan` with the span as
 * the `ParentSpan`, not `withSpan`, whose frame Effect stamps on an interrupted run's cause and
 * hashes in every finalizer it passes. So the loop names a run's defect itself, with a frame of
 * the run's name (ADR-0030, decision 3). No span here captures a call-site stack (decision 2).
 *
 * The dev check for non-finite Frames (`CheckFrames`, ADR-0030 decision 7) is a sink wrapper a
 * run gets at its start when the check is on, so the tick is the same either way.
 *
 * Internal (ADR-0028, decision 11): the service's shape (`run`, `runLast`, `afterTick`,
 * `inLateWindow`, `tickCount`, `hint`) and `make`, behind `FrameLoop.layer`.
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { constUndefined, identity } from "effect/Function"
import * as LogLevel from "effect/LogLevel"
import type * as Metric from "effect/Metric"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as References from "effect/References"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as Tracer from "effect/Tracer"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Clock from "../Clock.ts"
import type * as Frame from "../Frame.ts"
import * as Supersede from "../Supersede.ts"
import type * as FrameLoop from "../FrameLoop.ts"
import type * as Machine from "../Machine.ts"
import * as Report from "../unstable/Report.ts"
import * as FirstSteps from "./firstSteps.ts"
import { none, SpansGiven, traced } from "./tracing.ts"

// @wardic/core compiles against ES2022 alone, which does not declare `performance` (see
// refresh-frame-clock.ts). It is a host global in every Environment Wardic targets.
declare const performance: { readonly now: () => number }
// The same for `queueMicrotask` (see Microtask.ts): the Late window's end (#680).
declare const queueMicrotask: (callback: () => void) => void

/** A run's options: the token it joins, so its caller can end it with others, and its timeline. */
// #200; #1026.
export interface RunOptions {
  /** The token: `Supersede.end` on it ends every run that joined it. */
  readonly supersede?: Supersede.Supersede | undefined
  /** Its start read from the frame timeline: it steps at the ticks' dt from its first frame ({@link dtOf}). */
  readonly onFrameTimeline?: boolean | undefined
}

/** `run`'s and `runLast`'s shape: a run given a token can also end `Superseded`. */
export interface Run {
  <F extends Frame.Frame<unknown>>(machine: Machine.Machine<F>, sink: FrameLoop.Sink<F>): Effect.Effect<F>
  <F extends Frame.Frame<unknown>>(machine: Machine.Machine<F>, sink: FrameLoop.Sink<F>, options: RunOptions): Effect.Effect<F | Supersede.Superseded>
}

/** The Frame loop's members: what `FrameLoop` gives. */
export interface Shape {
  /**
   * Runs `machine` on the loop, handing each of its Frames to `sink`, from the loop's next tick until it
   * settles; added in the loop's Late window, from its Late step there. Succeeds with the settled Frame; a machine that never settles, `chase`, runs until it's
   * interrupted or superseded. Dies with the defect if its step or its sink throws. Interrupting it
   * removes it at once.
   *
   * Given a `Supersede` token (`{ supersede }`), the run joins it, and `Supersede.end(token)` ends it at
   * once, as an interrupt would, but its fiber succeeds with `Superseded`.
   */
  // One span per run, named after its Primitive. #200: no interrupt cause to build; its span ends with
  // `superseded: true`.
  readonly run: Run
  /**
   * `run`, but stepped after every run `run` added, in each tick: for a machine that reads what the
   * others' sinks wrote in the same tick. Among themselves, these runs step in the order they were added.
   * One added in the Late window takes no Late step: its first step is the next tick. One the tick
   * stepped steps again at dt 0 after a Late round that stepped a `run` run.
   */
  // ADR-0027, *Amendment (#137)*: the projection's coordinator is the one caller.
  readonly runLast: Run
  /**
   * Calls `hook` at the end of every tick, with the tick's seconds, after every run's step and sink and
   * the continuations of the runs that settled in it, and again after each of its Late rounds, until the
   * `Scope` closes. Hooks run in the order they were added. A plain call, typed like a `Sink`, so a hook
   * that returns an Effect doesn't compile. A hook doesn't throw: one that does fails the tick, and with
   * it every run on the loop.
   */
  // ADR-0033: the flush gate's flush. The tick's dt: ADR-0027 *Amendment (#673)*, for the projection's
  // after-tick pass. Again after a Late round (#680), so the gate flushes what the round wrote.
  readonly afterTick: (hook: (dt: number) => undefined) => Effect.Effect<void, never, Scope.Scope>
  /**
   * Whether the **Late window** is open now: from a tick's first step until the microtask it queued at
   * its end has run. What's written then is drawn in that tick's Refresh frame, after the tick.
   */
  // ADR-0027 *Amendment (#680)* (was `ticking()`, #673): the projection's Measure pass reads it at a
  // trigger, to know it will run after its frame's tick.
  readonly inLateWindow: () => boolean
  /**
   * How many ticks the loop has run: 0 before any. Neither a Late round nor a binding's hint window is a
   * tick, so a run's Late step reads the count it was started at, and any step at a later tick a greater one.
   */
  // #991 (ADR-0043, *Amendment (#991)*): `velocity` tells its run's Late step by it. Not the Clock's
  // `frameAt`, which repeats on Firefox's frame after an input (#18) and is `NaN` before any frame.
  readonly tickCount: () => number
  /**
   * A binding's hint: its code runs inside the Refresh frame whose time is `frameTime`, after the
   * frame's tick, as a binding that renders in a frame callback of its own does (ADR-0071 decision 32).
   * Opens the **Late window** when a burst's last tick was this frame's (`Clock.frameAt`) or no burst runs
   * (no tick is coming this frame), so the runs added after it, in the rest of the callback and its
   * microtasks, take their Late step and are drawn in this frame, and a queued Measure pass runs as an after-tick one. With a
   * tick still to come in the frame, nothing: that tick is their first step. Idle, the Late step's dt is
   * the last tick's, or a nominal frame before any.
   */
  // #791 (ADR-0018 *Amendment (#673)*'s deferred "binding's hint"; ADR-0071 decision 32).
  readonly hint: (frameTime: number) => void
}

/** One hook on the loop's ticks, one object per `afterTick`, so removing it removes only that one. */
interface Hook {
  readonly hook: (dt: number) => undefined
  /** Whether its calls are throwing: reported at the first, again once one has returned. */
  failing: boolean
}

/** One run on the loop. */
interface Entry {
  /** Its span's name, which names its defect (ADR-0040, decision 3). */
  readonly name: string
  readonly step: (dt: number) => Frame.Frame<unknown>
  readonly sink: FrameLoop.Sink<Frame.Frame<unknown>>
  readonly settles: boolean
  /**
   * Resumes its run's fiber with how it ended: by the loop, the settled Frame, the defect, or an interruption; by
   * its token, `Superseded` (#200). The fiber's own, given as the entry is made, so no entry is on the loop without
   * it; the loop lets it go as it calls it ({@link RESUMED}).
   */
  // #1124's PR 4, Q41: where a `Deferred` the run's fiber awaited was.
  resume: (exit: Exit.Exit<Frame.Frame<unknown> | Supersede.Superseded>) => void
  removed: boolean
  /**
   * Added in the Late window and not yet stepped (#680): a `run` run's Late step is due; a `runLast` run
   * waits for the next tick, and the dt-0 step leaves it out.
   */
  late: boolean
  /** Its span, when traced: marked `late` at its Late step (#680). */
  readonly span: Tracer.Span | undefined
  /**
   * What it owes of a long task's time (`FirstSteps`, #1026): its first step, until it's taken, then that
   * frame's lateness, which its second step leaves out, then 0. 0 from the start for a run on
   * the frame timeline, and on an Environment that tells no late frame.
   */
  owed: number
}

/**
 * An ended entry's resume, in place of its fiber's, once the loop has ended its run or its fiber was interrupted:
 * such a run stays in its token until the token's next `end`, a settled leg's until its Subject's next change, and
 * its fiber's resume holds the fiber and its wait.
 */
// #1124's PR 4, Q41: held, it kept 0.18 KB more an element at rest on the hooks' bench page (`retained-hooks`).
const RESUMED = (_exit: Exit.Exit<Frame.Frame<unknown> | Supersede.Superseded>): void => undefined

/** How many Late rounds a window runs before the rest wait for the next tick: the Measure pass's cap (#680). */
const MAX_LATE_ROUNDS = 5

/** The line past which a Refresh frame ran late, in ms (`Clock.LateFrames`): `NaN` where none is told. */
const lateAfterOf = (timing: Clock.LateFrameTiming): number => {
  if (timing === "timestamp") return Number.NaN
  return timing.ranAfter
}

/** Whether a run keeps the frame timeline's time (`RunOptions.onFrameTimeline`). */
const onFrameTimeline = (options: RunOptions | undefined): boolean => {
  if (Predicate.isUndefined(options)) return false
  return options.onFrameTimeline === true
}

/**
 * The Frame loop's metrics: the running animations, the runs that settled and failed, and each tick's
 * ms. None unless an app gives them (`FrameLoop.layerMetrics`, #518), so an app that reads none ships and
 * updates none.
 */
export interface Metrics {
  readonly animations: Metric.Gauge<number>
  readonly settled: Metric.Counter<number>
  readonly failed: Metric.Counter<number>
  readonly tickMs: Metric.Histogram<number>
}

/**
 * Where a run's fiber finds the metrics. The loop takes them from the first run that has them: an app
 * gives them beside its Environment, which the loop's own build doesn't see, as `CheckFrames` is read.
 */
// #518, ADR-0067 *Amendment (#518)*, decision 2.
export const MetricsGiven: Context.Reference<Metrics | undefined> = Context.Reference<Metrics | undefined>("@wardic/core/FrameLoop/Metrics", {
  defaultValue: constUndefined,
})

/**
 * A check for development, off by default: on, every run started where it's on checks each Frame before
 * its sink gets it, and fails with `NonFiniteFrame` on a NaN or an Infinity. Read once a run, from the
 * caller's fiber, so an app turns it on by merging `Layer.succeed(CheckFrames, true)` beside its
 * Environment.
 */
// ADR-0030, decision 7. `FrameLoop.CheckFrames`.
export const CheckFrames: Context.Reference<boolean> = Context.Reference<boolean>("@wardic/core/FrameLoop/CheckFrames", {
  defaultValue: () => false,
})

/**
 * A Frame with a NaN or an Infinity in its `value`: the defect a checked run dies with. `key` is the key
 * that held it, `None` when the value is the number itself, and `value` is what it held.
 */
// ADR-0030, decision 7; the run's span names the run (decision 3). `FrameLoop.NonFiniteFrame`.
export class NonFiniteFrame extends Data.TaggedError("NonFiniteFrame")<{
  readonly key: Option.Option<string>
  readonly value: unknown
  readonly message: string
}> {}

/** The defect for `value` at `key`. Not the per-frame path: a run fails once. */
const nonFinite = (key: Option.Option<string>, value: unknown): NonFiniteFrame =>
  new NonFiniteFrame({
    key,
    value,
    message: Option.match(key, {
      onNone: () => `a non-finite Frame: its value is ${String(value)}`,
      onSome: (name) => `a non-finite Frame: ${name} is ${String(value)}`,
    }),
  })

/** A number that isn't finite, or a string that holds one: written out, "NaN" or "Infinity". */
const isNonFinite: Predicate.Predicate<unknown> = (value) => {
  if (Predicate.isNumber(value)) return !Number.isFinite(value)
  if (Predicate.isString(value)) return value.includes("NaN") || value.includes("Infinity")
  return false
}

/**
 * Throw `NonFiniteFrame` if a Frame's `value`, or one of a record's values, isn't finite. Per
 * frame with the check on (ADR-0025): statement `if`s, and a loop over the record's keys.
 */
const checkValue = (value: unknown): void => {
  if (isNonFinite(value)) throw nonFinite(Option.none(), value)
  if (!Predicate.isObject(value)) return
  for (const key in value) {
    if (isNonFinite(value[key])) throw nonFinite(Option.some(key), value[key])
  }
}

/** `sink`, each Frame checked first: a run's sink with `CheckFrames` on. */
const checked =
  <F extends Frame.Frame<unknown>>(sink: FrameLoop.Sink<F>): FrameLoop.Sink<F> =>
  (frame, dt) => {
    checkValue(frame.value)
    return sink(frame, dt)
  }

/**
 * A run's defect, named after its run: annotated with a stack frame of the run's span name and no
 * call site, so `Cause.pretty` prints `at <name>` (ADR-0030 decision 3, ADR-0040 decision 3). The
 * frame its span would have pushed, done here, only when a run dies.
 */
const dieNamed = (name: string, defect: unknown): Exit.Exit<never> =>
  Exit.failCause(Cause.annotate(Cause.die(defect), Context.make(Cause.StackTrace, { name, stack: constUndefined, parent: undefined })))

/** How the runs still on the loop end when a burst ends with them: interrupted, or failed with its cause. */
const endingOf = (exit: Exit.Exit<void>): Exit.Exit<never> =>
  Exit.match(exit, {
    // Only a Clock whose ticks end (a finite test Clock) ends a burst with runs left.
    onSuccess: () => Exit.interrupt(),
    onFailure: (cause) =>
      Bool.match(Cause.hasInterruptsOnly(cause), {
        onTrue: () => Exit.interrupt(),
        onFalse: () => Exit.failCause(cause),
      }),
  })

/** Adds `run` to `token`'s runs: read-only to the token's users, added to here, emptied by `Supersede.end` (#618, F1). */
const joinSupersede = (token: Supersede.Supersede, run: Supersede.Run): void => {
  const runs = token.runs as Array<Supersede.Run>
  runs.push(run)
}

/** A traced run's mark as it ends `Superseded` (#200): its span then ends OK, `superseded: true`. */
const supersededOn =
  (span: Tracer.Span) =>
  (value: unknown): Effect.Effect<void> => {
    if (Supersede.isSuperseded(value)) span.attribute("superseded", true)
    return Effect.void
  }

/**
 * Build the Frame loop over the Environment's `Clock`. Needs a `Scope` (the burst's
 * fiber ends with it), so the `FrameLoop` module wraps it as its `layer`. Its span
 * captures no call-site stack (ADR-0040, decision 2), so not `Effect.fn`, which always does:
 * `Effect.fnUntraced`, the span its pipeable (#460, Q6).
 */
export const make = Effect.fnUntraced(
  function* () {
    const clock = yield* Clock.Clock
    // The burst runs here, under the Layer's build context, never in a caller's.
    const buildContext = yield* Effect.context<Clock.Clock | Scope.Scope>()
    /** A hook's throw, reported on what the loop was built with: its failure path. */
    const hookFailed = (defect: unknown): void => {
      Effect.runForkWith(buildContext)(Report.failure("wardic.frameLoop: an afterTick hook failed", Cause.die(defect)))
    }
    // The burst's fiber (#746: what a `FiberHandle` held, in a field, so an app ships no FiberHandle): a
    // new burst's replaces it, interrupting it, and the loop's Scope interrupts it and lets it go. Once
    // that Scope has closed, the loop takes no run (`entered`), as the handle's closed state had it.
    let held: Fiber.Fiber<void> | undefined
    let closed = false
    yield* Effect.addFinalizer(() =>
      Effect.suspend(() => {
        closed = true
        const last = held
        held = undefined
        return UndefinedOr.match(last, { onUndefined: () => Effect.void, onDefined: Fiber.interrupt })
      }),
    )
    /** Hold `fiber`, the burst just forked: the one before it, still ending its runs, is interrupted. */
    const hold = (fiber: Fiber.Fiber<void>): void => {
      const previous = held
      // Held before the interruption, which may re-enter through a finalizer, as FiberHandle does.
      held = fiber
      if (Predicate.isNotUndefined(previous)) previous.interruptUnsafe()
      fiber.addObserver(() => {
        if (held === fiber) held = undefined
      })
    }
    const entries: Array<Entry> = []
    // The runs `runLast` added, stepped after `entries` in each tick.
    const lastEntries: Array<Entry> = []
    // The `afterTick` hooks, replaced (never changed in place) by an add or a removal, so the end
    // of a tick calls the hooks there were when it began calling them, whatever a hook adds or
    // removes.
    let hooks: ReadonlyArray<Hook> = []
    // Whether a burst holds the loop's subscription. A run's continuation runs inline while the
    // ending burst is still `held`, so the loop tracks its burst here rather than asking whether one
    // is held (#81).
    let bursting = false
    // The Late window (ADR-0027 *Amendment (#680)*): open from a tick's first step until the microtask
    // queued at its end has run. `lateWindowQueued` keeps one microtask per window, however many ticks open
    // it before a checkpoint (a test firing frames back to back).
    let lateWindowOpen = false
    let lateWindowQueued = false
    // The dt of the tick that opened the window: a Late step's. A nominal frame before any tick, for a
    // window a hint opens while idle (#791).
    let tickDt = Clock.NOMINAL_DT
    // The ticks run, for `tickCount` (#991): one add a tick.
    let ticked = 0
    // A late frame, as the Environment tells one (#1026, `Clock.LateFrames`): the line, in ms, `NaN` for
    // none. Telling one, each tick reads its frame's timestamp and when it ran, on the Clock's `now()`, and
    // how late it is by its lag, in seconds (`tickLateByLag`); a hint's window while the loop idles tells nothing.
    const lateAfter = lateAfterOf(yield* Clock.LateFrames)
    const tellsLate = !Number.isNaN(lateAfter)
    let tickLateByLag = 0
    let lastStamp = Number.NaN
    // The frames' interval (`frameInterval`), once a tick, from the last five gaps between their timestamps, and
    // how late the tick's frame is by its gap (`tickLateByGap`), in seconds (`FirstSteps.intervalOf`, `lateByGap`;
    // #1048, #1050). The time between
    // bursts is no frame's gap: a burst's first tick times none (`gapFrom` is `NaN` from its start), nor does a
    // frame that repeats the one before's timestamp. A gap the loop hasn't timed is a 60 Hz frame's.
    let gapFrom = Number.NaN
    // The four gaps before the tick's, newest first.
    let gapBefore1 = FirstSteps.NOMINAL_FRAME_MS
    let gapBefore2 = FirstSteps.NOMINAL_FRAME_MS
    let gapBefore3 = FirstSteps.NOMINAL_FRAME_MS
    let gapBefore4 = FirstSteps.NOMINAL_FRAME_MS
    let frameInterval = Clock.NOMINAL_DT
    let tickLateByGap = 0
    // Whether the tick is stepping its runs now (#1028): a step in its window after them is a Late step, the
    // loop's own or one a run takes there itself (the projection's after-tick step), and a member made in the
    // window owes it none of the window's frame, whose dt it takes.
    let tickStepping = false
    // The `run` runs added in the window, in add order: their Late step is due. The `runLast` runs added
    // in it take none, and are marked only so the dt-0 step leaves them out: they step at the next tick.
    const lateFirst: Array<Entry> = []
    const lateLast: Array<Entry> = []
    // A hook that threw in a Late round: the burst it interrupts ends every run with it (#680, Q15).
    let lateFailure: Cause.Cause<never> | undefined
    // The runs the loop ended since it last counted (#542): a settle or a failure, into the counters
    // once per tick. An interruption is neither, nor a superseded run, which the loop doesn't end.
    let settledCount = 0
    let failedCount = 0
    // The metrics, once a run brings them (#518).
    let metrics: Metrics | undefined

    /** End `entry`'s run: removed, counted, and its fiber resumed with `exit` (inline, within the tick). */
    const end = (entry: Entry, exit: Exit.Exit<Frame.Frame<unknown>>): void => {
      entry.removed = true
      if (Exit.isSuccess(exit)) settledCount++
      if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) failedCount++
      const resume = entry.resume
      entry.resume = RESUMED
      resume(exit)
    }

    /** The runs ended since the last count, into the counters: once per tick, and as a burst ends. */
    const countEnds = (): undefined => {
      if (Predicate.isNotUndefined(metrics)) {
        if (settledCount > 0) metrics.settled.updateUnsafe(settledCount, buildContext)
        if (failedCount > 0) metrics.failed.updateUnsafe(failedCount, buildContext)
      }
      settledCount = 0
      failedCount = 0
      return undefined
    }
    // The loop's own hook, the first: the counts reach the counters at the end of every tick, and
    // `tick`, the per-frame path, is as it was (#542).
    hooks = [{ hook: countEnds, failing: false }]

    // Per frame (ADR-0025): plain calls only, in the one `Stream.map` call per tick (ADR-0027,
    // decision 8); counted loops, statement `if`s, a `try` per entry (it costs nothing measurable).

    /**
     * The tick's frame, told late or on time (#1026): late by its lag once its callback ran past the line after
     * its timestamp, a long task delaying it (`FirstSteps.lateByLag`). A frame that repeats the one before's
     * timestamp (a runtime's second frame after an input), which the Clock times by `now()`, is on time. Its gap
     * from the frame before, in a burst, times the frames' interval, and tells whether a long task delayed it,
     * however it's stamped (`FirstSteps.lateByGap`). Once a tick, where late frames are told: the rule's numbers come from
     * `FirstSteps`, and this keeps them.
     */
    // A repeated timestamp: Firefox's frame right after an input (#18; ADR-0017, amended by #2).
    const tellLate = (): void => {
      const stamp = clock.frameAt()
      tickLateByLag = 0
      if (stamp !== lastStamp) tickLateByLag = FirstSteps.lateByLag(clock.now() - stamp, lateAfter) / 1000
      tickLateByGap = 0
      const gap = stamp - gapFrom
      if (gap > 0) {
        const interval = FirstSteps.intervalOf(gap, gapBefore1, gapBefore2, gapBefore3, gapBefore4)
        tickLateByGap = FirstSteps.lateByGap(gap, interval) / 1000
        frameInterval = interval / 1000
        gapBefore4 = gapBefore3
        gapBefore3 = gapBefore2
        gapBefore2 = gapBefore1
        gapBefore1 = gap
      }
      gapFrom = stamp
      lastStamp = stamp
    }

    /**
     * The loop's ticks as the rule reads them (`FirstSteps`): its own entries' dt, and a run's that keeps the
     * rule per member, a Batch's, carried on the service (#1028). Its reads are the loop's own fields.
     */
    const reader: FirstSteps.Reader = {
      madeOwing: () => {
        if (!tellsLate) return 0
        if (lateWindowOpen) return FirstSteps.madeOwing(tickLateByLag)
        return FirstSteps.madeOwing(0)
      },
      owingDt: (owed, dt) => FirstSteps.owingDt(owed, dt, lateWindowOpen && !tickStepping, tickLateByGap, frameInterval),
      owedAfter: (owed) => FirstSteps.owedAfter(owed, tickLateByLag),
    }

    /**
     * The dt `entry` steps at (#1026): the tick's, but a run takes none of a long task's time from before it
     * began (`FirstSteps`). What was running catches up, as before; a run on the frame timeline keeps the
     * ticks' dt. Per frame: a field read, and nothing made.
     */
    const dtOf = (entry: Entry, dt: number): number => {
      const owed = entry.owed
      if (owed === 0) return dt
      entry.owed = reader.owedAfter(owed)
      return reader.owingDt(owed, dt)
    }

    /**
     * Step the last lane's first `count` entries, in add order, as `tick` steps the others. Per frame,
     * and only while it holds a run.
     */
    const stepLast = (count: number, dt: number): void => {
      for (let i = 0; i < count; i++) {
        const entry = lastEntries[i]
        if (entry.removed) continue
        try {
          const at = dtOf(entry, dt)
          const frame = entry.step(at)
          entry.sink(frame, at)
          if (entry.settles && frame.done) end(entry, Exit.succeed(frame))
        } catch (defect) {
          end(entry, dieNamed(entry.name, defect))
        }
      }
    }

    /** Drop the last lane's removed entries in place, keeping order; how many are left. Per frame. */
    const compactLast = (): number => {
      let kept = 0
      for (let i = 0; i < lastEntries.length; i++) {
        const entry = lastEntries[i]
        if (entry.removed) continue
        lastEntries[kept] = entry
        kept++
      }
      lastEntries.length = kept
      return kept
    }

    // The first lane's loops stay inline in `tick`: moved into a function shared with the last lane,
    // Node's `chase/loop` ran 55% slower (`bench:core`, ADR-0027 *Amendment (#137)*).
    const tick = (dt: number): boolean => {
      ticked++
      // A window this tick finds open is the last frame's, its checkpoint not yet run (back-to-back
      // frames in a test): its runs are on the lanes, so this tick steps them.
      if (lateFirst.length + lateLast.length > 0) dropLate()
      lateWindowOpen = true
      tickDt = dt
      if (tellsLate) tellLate()
      // The tick's start, read only for the metrics' histogram (#518).
      let t0 = 0
      if (Predicate.isNotUndefined(metrics)) t0 = performance.now()
      // Both counts before any step: a run added during the tick isn't stepped by it. A `run` run takes its
      // Late step at the window's end, a `runLast` run waits for the next tick (#680).
      const count = entries.length
      const lastCount = lastEntries.length
      tickStepping = true
      for (let i = 0; i < count; i++) {
        const entry = entries[i]
        if (entry.removed) continue
        try {
          const at = dtOf(entry, dt)
          const frame = entry.step(at)
          entry.sink(frame, at)
          if (entry.settles && frame.done) end(entry, Exit.succeed(frame))
        } catch (defect) {
          end(entry, dieNamed(entry.name, defect))
        }
      }
      // The last lane, after every other run (ADR-0027, *Amendment (#137)*).
      if (lastCount > 0) stepLast(lastCount, dt)
      tickStepping = false
      // Drop the removed entries in place, keeping order (and those added during the pass).
      let kept = 0
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        if (entry.removed) continue
        entries[kept] = entry
        kept++
      }
      entries.length = kept
      if (lastEntries.length > 0) kept += compactLast()
      if (Predicate.isNotUndefined(metrics)) {
        metrics.animations.updateUnsafe(kept, buildContext)
        metrics.tickMs.updateUnsafe(performance.now() - t0, buildContext)
      }
      // The end of the tick: everything for this Refresh frame is written (ADR-0033). After
      // `tickMs`, which stays the cost of the steps alone.
      // Each hook's own (#979, ADR-0074): one that throws is reported once until a call returns, and the
      // others run. A try per hook, around its direct call, its flag cleared only when it's set.
      const ended = hooks
      for (let i = 0; i < ended.length; i++) {
        const added = ended[i]
        try {
          added.hook(dt)
          if (added.failing) added.failing = false
        } catch (defect) {
          if (!added.failing) hookFailed(defect)
          added.failing = true
        }
      }
      // The window stays open to the end of this frame's microtasks, which take the Late steps (#680).
      if (!lateWindowQueued) {
        lateWindowQueued = true
        queueMicrotask(endLateWindow)
      }
      // The burst ends with no run left, counted after the hooks: one a hook started (the flush
      // gate's, running a binding's batch, #209) takes its Late step and starts the next burst.
      return entries.length + lastEntries.length === 0
    }

    /** Clear the Late lists: each run on them steps at the next tick. */
    const dropLate = (): void => {
      for (let i = 0; i < lateFirst.length; i++) lateFirst[i].late = false
      for (let i = 0; i < lateLast.length; i++) lateLast[i].late = false
      lateFirst.length = 0
      lateLast.length = 0
    }

    /** Drop `list`'s first `count` entries in place, keeping the rest's order. */
    const dropFirst = (list: Array<Entry>, count: number): void => {
      const left = list.length - count
      for (let i = 0; i < left; i++) list[i] = list[i + count]
      list.length = left
    }

    /**
     * One step of `entry` at `at`: its Frame to its sink, its settle, or its defect, as a tick's. A Late
     * step's dt is its first's; a dt-0 step leaves what it owes as it was.
     */
    const stepOne = (entry: Entry, at: number): void => {
      try {
        const frame = entry.step(at)
        entry.sink(frame, at)
        if (entry.settles && frame.done) end(entry, Exit.succeed(frame))
      } catch (defect) {
        end(entry, dieNamed(entry.name, defect))
      }
    }

    /** `entry`'s Late step, at the last tick's dt, its span marked. */
    const lateStep = (entry: Entry): boolean => {
      entry.late = false
      if (entry.removed) return false
      if (Predicate.isNotUndefined(entry.span)) entry.span.attribute("late", true)
      stepOne(entry, dtOf(entry, tickDt))
      return true
    }

    /**
     * One Late round: the first lane's due runs, then, when one of them stepped, the last lane's runs the
     * tick stepped again at dt 0, so they read what it wrote (#137's reads, Q9), then every hook. What the
     * round adds is the next round's.
     */
    const lateRound = (): void => {
      const firstCount = lateFirst.length
      let stepped = 0
      for (let i = 0; i < firstCount; i++) if (lateStep(lateFirst[i])) stepped++
      if (stepped > 0) {
        const count = lastEntries.length
        for (let i = 0; i < count; i++) {
          const entry = lastEntries[i]
          if (entry.removed || entry.late) continue
          stepOne(entry, 0)
        }
      }
      dropFirst(lateFirst, firstCount)
      const again = hooks
      // As the tick's (#979).
      for (let i = 0; i < again.length; i++) {
        const added = again[i]
        try {
          added.hook(tickDt)
          if (added.failing) added.failing = false
        } catch (defect) {
          if (!added.failing) hookFailed(defect)
          added.failing = true
        }
      }
    }

    /**
     * The Late window's end, the microtask its tick queued: the Late rounds, then the window closes. A run
     * left past the cap steps at the next tick. A hook that throws ends every run, as in a tick (Q15).
     */
    const endLateWindow = (): void => {
      lateWindowQueued = false
      if (!lateWindowOpen) return
      let rounds = 0
      try {
        while (lateFirst.length > 0 && rounds < MAX_LATE_ROUNDS) {
          rounds++
          lateRound()
        }
      } catch (defect) {
        failLate(defect)
        return
      }
      // Past the cap, the first lane's rest step at the next tick; the last lane's were never due.
      if (lateFirst.length + lateLast.length > 0) dropLate()
      lateWindowOpen = false
    }

    /**
     * A hook threw in a Late round, outside the burst's stream: the burst is interrupted, and its end
     * fails every run with the defect, as a hook that throws in a tick fails it (#680, Q15).
     */
    const failLate = (defect: unknown): void => {
      lateFailure = Cause.die(defect)
      const fiber = burstFiber()
      if (Predicate.isNotUndefined(fiber)) {
        fiber.interruptUnsafe()
        return
      }
      endAll(Exit.void)
    }

    /** The burst's fiber, if one holds the subscription. */
    const burstFiber = (): Fiber.Fiber<void, unknown> | undefined => held

    /** A binding's hint (above): the window opened under the rule, closed by the microtask it queues. */
    const hint = (frameTime: number): void => {
      if (lateWindowOpen) return
      if (bursting && clock.frameAt() !== frameTime) return
      lateWindowOpen = true
      // Idle, no tick told its frame (#1026): a run made in it is told nothing late. While a burst runs, it's
      // the frame the last tick told, which still stands (#1050).
      if (!bursting) {
        tickLateByLag = 0
        tickLateByGap = 0
      }
      if (!lateWindowQueued) {
        lateWindowQueued = true
        queueMicrotask(endLateWindow)
      }
    }

    const tickCount = (): number => ticked

    const afterTick = (hook: (dt: number) => undefined): Effect.Effect<void, never, Scope.Scope> => {
      const added: Hook = { hook, failing: false }
      return Effect.acquireRelease(
        Effect.sync(() => {
          hooks = Arr.append(hooks, added)
        }),
        () =>
          Effect.sync(() => {
            hooks = Arr.filter(hooks, (h) => h !== added)
          }),
      )
    }

    /**
     * A burst ended: end every run still on the loop as `endingOf` says. `bursting` clears before
     * any run resumes, so a run a continuation starts gets the next burst, inline (#81). If that
     * burst ends at once (a dead Clock), its `endAll` runs inside this one: one level deep, since
     * the runs it ends are still starting, not waiting. Not the per-frame path.
     */
    const endAll = (exit: Exit.Exit<void>): void => {
      // A Late round's hook threw (#680, Q15): this burst was interrupted for it, and its runs end with it.
      const failure = lateFailure
      lateFailure = undefined
      const ending = UndefinedOr.match(failure, { onUndefined: () => endingOf(exit), onDefined: (cause) => Exit.failCause(cause) })
      const failed = Bool.or(Exit.isFailure(exit), Predicate.isNotUndefined(failure))
      bursting = false
      // A burst that failed closes the window: no later call is in it (#673, TK3; #680). One that ran out
      // of runs leaves it open, so a run started after its last tick, in its frame, takes its Late step.
      if (failed) {
        lateWindowOpen = false
        dropLate()
      }
      Arr.forEach(Arr.appendAll(entries.splice(0), lastEntries.splice(0)), (entry) => {
        if (!entry.removed) end(entry, ending)
      })
      if (Predicate.isNotUndefined(metrics)) metrics.animations.updateUnsafe(0, buildContext)
      countEnds()
    }

    const ticking: Effect.Effect<void> = clock.ticks.pipe(
      Stream.map(tick),
      Stream.takeUntil(identity),
      Stream.runDrain,
      Effect.onExit((exit) => Effect.sync(() => endAll(exit))),
      (self) => traced(self, "wardic.frameloop", { root: true }),
      Effect.provideContext(buildContext),
    )

    /**
     * Start a burst, inline: no scheduler hop before the subscription. Called as a run's entry is added and
     * no burst holds the subscription, so the burst's first tick finds it, a Clock that ticks as it's
     * subscribed to included. While a burst ends its runs, the new one replaces it as the one `held` (#81).
     * A closed loop never gets here: it takes no run (`entered`).
     */
    const startBurst = (fiber: Fiber.Fiber<unknown, unknown>): void => {
      bursting = true
      // The time since the last burst's last frame is no frame's gap (#1048).
      gapFrom = Number.NaN
      // Detached and started at once (`runForkWith` evaluates it in the call), as `FiberHandle.run` forks: no
      // scheduler hop before the subscription, and no caller's fiber its parent. Its context is the run's fiber's,
      // the Layer's build context laid over it, as `forkDetach` from that fiber had it: a tracer an app merges
      // beside its Environment sees the burst's span and its Clock's.
      // #1124's PR 4, Q41: from the run's callback, where the fiber runs no Effect; under the build context alone, a
      // tracer merged beside the Environment saw neither span (dom's devtools and projection-coordinator cases).
      hold(Effect.runForkWith(fiber.context)(ticking))
    }

    /**
     * A run added to `lane`: `run`'s and `runLast`'s one body. Its span is the `ParentSpan` of what
     * runs inside it, with no stack frame (ADR-0040, decision 3), opened only when a tracer is
     * installed (ADR-0040, *Amendment (#460)*): an app's, the devtools', a test's. Effect's default
     * records a span nothing reads, a leg's largest cost after its machine.
     */
    const runIn = (lane: Array<Entry>, late: Array<Entry>): Run =>
      (<F extends Frame.Frame<unknown>>(machine: Machine.Machine<F>, sink: FrameLoop.Sink<F>, options?: RunOptions) =>
        Effect.withFiber((fiber) => {
          // Its start log only when a Debug log would be kept (#542): Effect's own rule, read once.
          const logged = !LogLevel.isGreaterThan(fiber.getRef(References.MinimumLogLevel), "Debug")
          // The metrics from the first run whose fiber has them (#518); none is read once they're in.
          if (Predicate.isUndefined(metrics)) metrics = fiber.getRef(MetricsGiven)
          // `CheckFrames` from the caller's fiber, once per run: with it off, the sink as it is.
          const check = fiber.getRef(CheckFrames)
          // Its span, the app's to give (#746): none without `Spans.layer`, and no closure for it.
          const spans = fiber.getRef(SpansGiven)
          if (spans === none) return added(fiber, lane, late, machine, sink, options, check, undefined, logged)
          return spans.run(fiber, machine.span.name, machine.span.attributes, (span) => added(fiber, lane, late, machine, sink, options, check, span, logged))
        })) as Run

    /**
     * The run itself: its start log when `logged`, then its fiber parked on its entry, on `lane` (and in its
     * token, given one), until its end resumes it or its interruption takes it off. A superseded end marks `span`.
     */
    // #1124's PR 4, Q41: one `Effect.callback` a run, traced or not, where an `acquireUseRelease` made its entry and
    // its fiber awaited a `Deferred` in it, its release taking the entry off on every exit.
    const added = <F extends Frame.Frame<unknown>>(
      fiber: Fiber.Fiber<unknown, unknown>,
      lane: Array<Entry>,
      late: Array<Entry>,
      machine: Machine.Machine<F>,
      sink: FrameLoop.Sink<F>,
      options: RunOptions | undefined,
      check: boolean,
      span: Tracer.Span | undefined,
      logged: boolean,
    ): Effect.Effect<F | Supersede.Superseded> => {
      // Per run, a leg each (#460, compose once): Effect's calls data-first, the steps statements. Its register
      // takes one parameter: given two, `Effect.callback` makes an `AbortController` for each call.
      const waited = Effect.callback<Frame.Frame<unknown> | Supersede.Superseded>((resume) => entered(fiber, lane, late, machine, sink, options, check, span, resume))
      let run = waited
      if (Predicate.isNotUndefined(span)) run = Effect.tap(waited, supersededOn(span))
      // The start log stays (ADR-0040), annotated with the run's attributes, when it would be kept.
      if (!logged) return run as Effect.Effect<F | Supersede.Superseded>
      return Effect.annotateLogs(Effect.andThen(Effect.logDebug(`${machine.span.name}: start`), run as Effect.Effect<F | Supersede.Superseded>), machine.span.attributes)
    }

    /**
     * A run's entry on `lane` (and in its token, given one), made as its fiber parks, `resume` the fiber's:
     * the entry, its resume and its canceler made in one step, so no entry is on the loop without its
     * resume. Then the burst, started for it from `fiber`, the run's, where none runs, whose first tick finds
     * it. Added in the Late window, it's on `late` too: its Late step is due (#680). Its canceler takes it off
     * the loop as its fiber is interrupted; every other end takes it off as it resumes the fiber.
     */
    const entered = <F extends Frame.Frame<unknown>>(
      fiber: Fiber.Fiber<unknown, unknown>,
      lane: Array<Entry>,
      late: Array<Entry>,
      machine: Machine.Machine<F>,
      sink: FrameLoop.Sink<F>,
      options: RunOptions | undefined,
      check: boolean,
      span: Tracer.Span | undefined,
      resume: (exit: Effect.Effect<Frame.Frame<unknown> | Supersede.Superseded>) => void,
    ): Effect.Effect<void> | undefined => {
      // A closed Environment takes no runs: nothing would tick them. Refused before anything is made.
      if (closed) {
        resume(Effect.interrupt)
        return undefined
      }
      let checkedSink: FrameLoop.Sink<F> = sink
      if (check) checkedSink = checked(sink)
      // What it owes of its first frames' lateness (#1026), where late frames are told and it isn't on the
      // frame timeline: its first step owed, made in a window or not.
      let owed = 0
      if (tellsLate && !onFrameTimeline(options)) owed = reader.madeOwing()
      // Its machine started before the entry is added: one whose `start()` throws is its run's defect, with
      // nothing on the loop (ADR-0074).
      const entry: Entry = {
        name: machine.span.name,
        step: machine.start(),
        sink: checkedSink as FrameLoop.Sink<Frame.Frame<unknown>>,
        settles: machine.settles,
        resume,
        removed: false,
        late: lateWindowOpen,
        span,
        owed,
      }
      lane.push(entry)
      if (entry.late) late.push(entry)
      if (Predicate.isNotUndefined(options) && Predicate.isNotUndefined(options.supersede)) joinSupersede(options.supersede, entry)
      // After the entry, so a burst whose Clock ticks as it's subscribed to steps it from that tick.
      if (!bursting) startBurst(fiber)
      return Effect.sync(() => {
        entry.removed = true
        entry.resume = RESUMED
      })
    }

    const inLateWindow = (): boolean => lateWindowOpen

    const shape = { run: runIn(entries, lateFirst), runLast: runIn(lastEntries, lateLast), afterTick, inLateWindow, tickCount, hint } satisfies Shape
    // Its `Reader`, carried beside the stable shape (#1028): a Batch keeps the rule per member by it.
    return FirstSteps.carrying(shape, reader)
  },
  (self) => traced(self, "wardic.frameloop.make"),
)
