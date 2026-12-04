/**
 * Where a binding's failure stops: `failure` logs it at Error and reports it to the Environment's
 * `ErrorReporter`s. Core's engine doesn't report: the Frame loop hands each run's failure to its
 * caller, and a Tier 2 caller may recover. A binding boundary that ends a fiber nobody observes calls
 * this, so a failure there reaches the console and an app's reporters instead of stopping its feature
 * with nothing said. So does what outlives one Subject's failure, so the others go on: the Flush gate's
 * flush, a Batch's run, on the services it runs with.
 *
 * An app installs its reporters on the Environment it hands the provider,
 * `ErrorReporter.layer([…])` merged into `env`; Wardic ships none. With none installed, a report
 * is one `getRef` and a size check, on the failure path only. A reporter built with
 * `ErrorReporter.make` dedupes a cause and its original error, so a failure that crosses two
 * boundaries reports once: pass the cause on as it came, never wrapped.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise. Binding authors import
 * `@wardic/dom/Report`, which re-exports it.
 *
 * @module
 */
// ADR-0030, decision 4 (the Frame loop's hand-off: ADR-0027, decision 7). Unstable: ADR-0071,
// decision 5. #672 (ADR-0030, *Amendment (#672)*): moved from dom's `internal/report.ts`, so the spine
// reports from core once it's lifted there.
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as LogLevel from "effect/LogLevel"
import * as Predicate from "effect/Predicate"
import * as References from "effect/References"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Diagnostic from "./Diagnostic.ts"

/** `message`, with `code` before it when there's one (`Diagnostic.line`). */
const codedOrNot = (message: string, code: Diagnostic.Code | undefined): string =>
  UndefinedOr.match(code, { onUndefined: () => message, onDefined: (given) => Diagnostic.line(given, message) })

/**
 * `cause` logged at Error as `message`, with the cause, and handed to the Environment's
 * `ErrorReporter`s. An interruption is neither: it's how a run is removed, by a retarget, an unmount or a
 * dispose. Annotate the log by piping `Effect.annotateLogs` onto it. With `code`, the message is logged
 * after it, `[CODE] message` (solid-next): what an app's callback that threw is logged with.
 */
export const failure = (message: string, cause: Cause.Cause<unknown>, code?: Diagnostic.Code): Effect.Effect<void> =>
  Bool.match(Cause.hasInterruptsOnly(cause), {
    onTrue: () => Effect.void,
    onFalse: () => Effect.logError(codedOrNot(message, code), cause).pipe(Effect.andThen(ErrorReporter.report(cause))),
  })

/**
 * {@link failure}, run where no fiber of a binding's is there to see it: on `context`, what the failing
 * code was built or started in, so an app's logger and reporters hear it, else on Effect's default
 * runtime. Forked, off the path that failed, with `annotations` on its log when given, and its
 * message after `code` when given, as {@link failure}'s.
 */
// #979 (ADR-0030, *Amendment (#979, groups D and G)*): a Live value's run, a scroll's reader, a pointer's
// value and a watch with no onDefect, each captured its context once and calls this only at a failure.
export const failureOn = (
  context: Context.Context<never> | undefined,
  message: string,
  cause: Cause.Cause<unknown>,
  annotations?: Readonly<Record<string, unknown>>,
  code?: Diagnostic.Code,
): void => {
  const report = UndefinedOr.match(annotations, { onUndefined: () => failure(message, cause, code), onDefined: (given) => Effect.annotateLogs(failure(message, cause, code), given) })
  UndefinedOr.match(context, {
    onUndefined: () => void Effect.runFork(report),
    onDefined: (given) => void Effect.runForkWith(given)(report),
  })
}

/** The code of an app's function that threw (solid-next): its label is logged after it. */
const CALLBACK_THREW: Diagnostic.Code = "WARDIC_CALLBACK_THREW"

/**
 * {@link failure} for a function the app gave Wardic that threw (a callback, a mixer, an easing, a
 * function variant): logged as `[WARDIC_CALLBACK_THREW] message`, with its cause, and handed to the
 * Environment's `ErrorReporter`s. Wardic's own failures are {@link failure}'s, uncoded.
 */
export const callbackFailed = (message: string, cause: Cause.Cause<unknown>): Effect.Effect<void> => failure(message, cause, CALLBACK_THREW)

/** {@link callbackFailed}, run where no fiber of a binding's is there to see it, as {@link failureOn} is. */
export const callbackFailedOn = (context: Context.Context<never> | undefined, message: string, cause: Cause.Cause<unknown>, annotations?: Readonly<Record<string, unknown>>): void =>
  failureOn(context, message, cause, annotations, CALLBACK_THREW)

/**
 * Whether a Debug log would be kept, as Effect's `MinimumLogLevel` says. Run it once (a runtime, a
 * build) and keep the answer, not once a log.
 */
// #618: the spine reads it alone, so an app that logs nothing else doesn't ship debugOf's log.
export const debugKept: Effect.Effect<boolean> = /*#__PURE__*/ Effect.map(References.MinimumLogLevel, (level) => Bool.not(LogLevel.isGreaterThan(level, "Debug")))

/**
 * A lifecycle debug log for `scope` (`wardic.projection`, say): `log(event, annotations?)` logs
 * `scope: event` at Debug, forked on `runner`, with the annotations. Whether a Debug log would be kept
 * is read once, here ({@link debugKept}): when it wouldn't, `on` is `false` and `log` returns at once,
 * forking nothing. A site that builds its annotations per Subject checks `on` first.
 */
// #618 (M4): each call forked a fiber whatever the level, 0.3-0.5 µs to log nothing (one per layout
// node's mount and unmount); core's Frame loop reads the level once as this does (frameLoop.ts).
export const debugOf = (runner: { readonly runSync: <A>(effect: Effect.Effect<A>) => A; readonly runFork: <A>(effect: Effect.Effect<A>) => unknown }, scope: string): DebugLog => {
  const on = runner.runSync(debugKept)
  const log = (event: string, annotations?: Record<string, unknown>): void => {
    if (!on) return
    const logged = Effect.logDebug(`${scope}: ${event}`)
    if (Predicate.isUndefined(annotations)) {
      runner.runFork(logged)
      return
    }
    runner.runFork(Effect.annotateLogs(logged, annotations))
  }
  return Object.assign(log, { on })
}

/** {@link debugOf}'s log: called with an event and its annotations, and `on` when a Debug log is kept. */
export interface DebugLog {
  (event: string, annotations?: Record<string, unknown>): void
  /** Whether a Debug log would be kept: when it's `false`, a call logs nothing. */
  readonly on: boolean
}
