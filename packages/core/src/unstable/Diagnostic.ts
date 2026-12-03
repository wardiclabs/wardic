/**
 * A coded diagnostic: a rule an app broke, reported with a stable code, `WARDIC_` and what happened
 * (`WARDIC_FEATURE_MISSING`), so a binding can put it where its framework reports its own, and a reader
 * or a coding agent can look the code up. Core gives the way to report one; each package keeps its own
 * codes, and each binding provides a `Reporter` that forwards a report to its framework's channel. With
 * none provided, a report is a warning in the log, its code first.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// solid-next: the skill grill's Q6, Q17, Q18 and Q21. A Context.Reference with its default, as
// `UnitScale` and `PressClaims` are, read from the runtime a report runs on, so no caller passes it.
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"

/** A diagnostic's code: `WARDIC_` and what happened, in Solid's style (`WARDIC_FEATURE_MISSING`). */
export type Code = `WARDIC_${string}`

/**
 * A code's entry in its package's registry: what the docs and the `wardic-diagnostics` skill say of
 * it, both generated from it. The message a report prints is the call site's own; the entry explains
 * it.
 */
export interface Entry {
  readonly code: Code
  /** Its group on the docs' index: "Features", "Presence", … */
  readonly group: string
  /** What happened, in a line: the title the docs give it. */
  readonly summary: string
  /** Why it's a problem. */
  readonly why: string
  /** How to fix it. */
  readonly repair: string
  /** A small before and after, where one shows the repair better than words. */
  readonly example?: { readonly before: string; readonly after: string } | undefined
  /** Where it came from (issues, ADRs): kept here, out of the message a reader sees. */
  readonly notes?: ReadonlyArray<string> | undefined
}

/** Where a coded report goes: a binding's own forwards it to its framework's channel. */
export interface Reporter {
  readonly report: (code: Code, message: string) => Effect.Effect<void>
}

/** A report's first line, and a thrown misuse's message: its code, then what happened and its fix. */
export const line = (code: Code, message: string): string => `[${code}] ${message}`

/** With no binding's: a warning in the log, its code first. */
const LOGGED: Reporter = { report: (code, message) => Effect.logWarning(line(code, message)) }

/** The Environment's reporter: the log's, unless a binding's Layer gives its own. */
export const Reporter: Context.Reference<Reporter> = /*#__PURE__*/ Context.Reference<Reporter>("@wardic/core/unstable/Diagnostic/Reporter", {
  defaultValue: () => LOGGED,
})

/** Reports `code` on the Environment's reporter, `message` saying what happened and how to fix it. */
export const report = (code: Code, message: string): Effect.Effect<void> => Effect.flatMap(Effect.service(Reporter), (reporter) => reporter.report(code, message))
