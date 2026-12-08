/**
 * A ward's checks in development: what tells an app what it may want to know, and what changes nothing it
 * draws. A binding gives them to its wards' Environment in development alone, so a production build ships
 * none of them: core reads no development flag.
 *
 * - **One ward a Subject:** a second ward attached to a Subject that has one is told, as
 *   `WARDIC_SUBJECT_HAS_A_WARD`.
 * - **The spine's own checks,** handed on to each Subject's spine (`Spine.SpineDiagnostics`).
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// ADR-0078 decision 13 (#1124's 3a; PR 3's grill P3): as `Spine.makeSubjectSpine`'s `diagnostics` already is,
// an input a binding gives under its own flag (Solid's `DEV`), never a flag core reads.
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as Diagnostic from "./Diagnostic.ts"
import type * as Spine from "./Spine.ts"

/** How a check tells what it found: its code, and what it says. */
export type Report = (code: Diagnostic.Code, message: string) => void

/** A ward's checks in development. */
export interface WardDiagnostics {
  /**
   * `subject` taken by `ward`, as an attach takes it: told where another ward has it already. Hands back its
   * release, for the detach. `report` is how the ward tells, where these checks were given none.
   */
  readonly claim: (subject: object, ward: object, report: Report) => () => void
  /** What each Subject's spine is given: none where the binding gives none. */
  readonly spine?: Spine.SpineDiagnostics | undefined
}

/** What a second ward on a Subject is told. */
const HAS_A_WARD =
  "a ward was attached to a Subject that another ward has: two wards drawing one Subject write over each other. Give the Subject one ward, its runes joined, or attach the second once the first is detached."

/** A ward's checks: told through `report`, else through the Environment's `Diagnostic.Reporter`. */
export const make = (options: { readonly report?: Report | undefined; readonly spine?: Spine.SpineDiagnostics | undefined } = {}): WardDiagnostics => {
  // These checks' own: which ward has each Subject, held weakly by the Subject.
  const owners = new WeakMap<object, object>()
  return {
    spine: options.spine,
    claim: (subject, ward, fallback) => {
      const report = UndefinedOr.match(options.report, { onUndefined: () => fallback, onDefined: identity })
      const owner = owners.get(subject)
      if (Predicate.isNotUndefined(owner)) {
        if (owner !== ward) report("WARDIC_SUBJECT_HAS_A_WARD", HAS_A_WARD)
      }
      owners.set(subject, ward)
      return () => {
        if (owners.get(subject) === ward) owners.delete(subject)
      }
    },
  }
}
