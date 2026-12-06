/**
 * How an Environment reads a value that names a variable it resolves when it draws (**Variable
 * value**): whether a value is one, and a Subject's Key rule, which blends a pair with one at either
 * end by what it resolves to there. One of the Environment's optional members. An Environment other than `@wardic/dom`'s gives
 * one (`@wardic/test`'s `TestLive` a headless one); a binding on `@wardic/dom` falls back to
 * `@wardic/dom/unstable/DomValues`' when its Environment gives none, so an app that never reads it
 * ships none of that code.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672 (PR2-Q1, PR2-Q2; ADR-0071's *Amendment (#672)*): a port, so the
// spine reads its Environment's variables through it, not through dom (#55, ADR-0035).
import * as Context from "effect/Context"
import type * as InterpolatorRegistry from "../InterpolatorRegistry.ts"

/** An Environment's reads of its Subjects' Variable values. */
export interface Shape {
  /** Whether `value` names a variable the Environment resolves when it draws. */
  readonly isValue: (value: unknown) => boolean
  /**
   * `subject`'s Key rule for its Variable values: it takes a pair with one at either end, and one with a
   * value at either end its Environment can't read yet (`isUnread`), and declines every other.
   */
  readonly values: (subject: object) => InterpolatorRegistry.KeyRule
  /**
   * Whether `value` is one the Environment can't read yet, but will once something it loads arrives: a
   * change with one at either end runs through `values` too, as one with a Variable value does. None
   * when it's left out.
   */
  // #1106: `@wardic/dom`'s, a colour only its `colors` Feature reads, read off the page as a leg starts as
  // often as written; its rule tells the binding, which loads it.
  readonly isUnread?: ((value: unknown) => boolean) | undefined
}

/** The Environment's member that reads its Subjects' Variable values. */
export class VariableValues extends /*#__PURE__*/ Context.Service<VariableValues, Shape>()("@wardic/core/unstable/VariableValues") {}
