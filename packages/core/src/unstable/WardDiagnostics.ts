/**
 * A ward's checks in development: what tells an app what it may want to know, and what changes nothing it
 * draws. A binding gives them to its wards' Environment in development alone, so a production build ships
 * none of them: core reads no development flag.
 *
 * - **One ward a Subject:** a second ward attached to a Subject that has one is told, as
 *   `WARDIC_SUBJECT_HAS_A_WARD`.
 * - **The spine's own checks,** handed on to each Subject's spine (`Spine.SpineDiagnostics`).
 * - **An exit still loading:** a ward a presence takes that leaves with its `exit` still loading, so with none, is
 *   told to the binding (`Options.exitStillLoading`), which says so in its own words.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// ADR-0078 decision 13 (#1124's 3a; PR 3's grill P3): as `Spine.makeSubjectSpine`'s `diagnostics` already is,
// an input a binding gives under its own flag (Solid's `DEV`), never a flag core reads.
import * as Context from "effect/Context"
import { constUndefined, identity } from "effect/Function"
import * as Layer from "effect/Layer"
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
  /** Told that a ward a presence takes left with its `exit` still loading, so with none: none where the binding says nothing of it. */
  // #1124's PR 4, Q70; the binding's words since the review's Q74, as `DomWard.LayerOptions.missing` is (ADR-0078
  // decision 13): core names no framework.
  readonly exitStillLoading?: (() => void) | undefined
}

/** What a second ward on a Subject is told. */
const HAS_A_WARD =
  "a ward was attached to a Subject that another ward has: two wards drawing one Subject write over each other. Give the Subject one ward, its runes joined, or attach the second once the first is detached."

/** What a binding's checks are made with. */
export interface Options {
  /** How a check tells what it found: else through its Environment's `Diagnostic.Reporter`. */
  readonly report?: Report | undefined
  /** What each Subject's spine is given. */
  readonly spine?: Spine.SpineDiagnostics | undefined
  /**
   * Told each time a ward a presence takes leaves with its `exit` still loading, so with none: the binding's to say,
   * in its own words. Nothing is said where it isn't given.
   */
  readonly exitStillLoading?: (() => void) | undefined
}

/** A ward's checks: told through `report`, else through the Environment's `Diagnostic.Reporter`. */
export const make = (options: Options = {}): WardDiagnostics => {
  // These checks' own: which ward has each Subject, held weakly by the Subject.
  const owners = new WeakMap<object, object>()
  return {
    spine: options.spine,
    exitStillLoading: options.exitStillLoading,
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

/**
 * The binding's checks, as a service: none, unless a development build provides them ({@link layer}), once
 * for every Environment it runs. Each Environment's layer reads them as it builds. Its key and its shape
 * share this name.
 */
// #1124's L1 (2026-12-08): a reference, so a production build that provides none ships none.
export const WardDiagnostics: Context.Reference<WardDiagnostics | undefined> = /*#__PURE__*/ Context.Reference<WardDiagnostics | undefined>(
  "@wardic/core/unstable/WardDiagnostics",
  { defaultValue: constUndefined },
)

/**
 * The checks made once, as a layer: what a binding's development build provides.
 *
 * @example
 * const binding = Layer.merge(Layer.succeed(Reactivity.Reactivity, reactivity), WardDiagnostics.layer())
 */
export const layer = (options: Options = {}): Layer.Layer<never> => Layer.succeed(WardDiagnostics, make(options))
