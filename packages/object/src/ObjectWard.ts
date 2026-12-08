/**
 * A ward's Environment over a runtime's plain objects: what core's `Ward` runs on for `@wardic/object`'s
 * Subjects. A binding makes it once, with its own reactivity and, in development, its checks:
 *
 * ```ts
 * const wardic = WardicObject.make()
 * const environment = ObjectWard.make(wardic, { reactivity })
 * const ward = Ward.makeUnsafe(fadesIn, Context.make(Ward.Environment, environment))
 * Ward.attachUnsafe(ward, mesh)
 * ```
 *
 * - **Its words** are core's alone ({@link words}): a plain object takes no word of its own.
 * - **Where a key starts** is its own value, read once, before the ward first moves it: an object's
 *   property read again is where the ward left it, so a gesture would have nothing to return to.
 * - **Off show,** a plain object is still drawn: a scene says what hides one, through `leave`.
 *
 * @module
 */
// ADR-0078 decisions 13 and 14 (#1124's 3a; PR 3's grill P8, P12). The Own value read once is the Stage
// ward's too (`Spine.heldOnce`), whose Stage moves onto this in #1125.
import * as Rune from "@wardic/core/unstable/Rune"
import type * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as Spine from "@wardic/core/unstable/Spine"
import * as Ward from "@wardic/core/unstable/Ward"
import type * as WardDiagnostics from "@wardic/core/unstable/WardDiagnostics"
import * as Layer from "effect/Layer"
import type * as WardicObject from "./WardicObject.ts"

/** A plain object's words: core's, any other key the later rune's, an accessor read where it's read. */
export const words: Rune.Words = /*#__PURE__*/ Rune.declare({}, Rune.later)

/** What a binding gives the Environment it makes. */
export interface Options {
  /** The binding's reactivity. */
  readonly reactivity: Reactivity.Reactivity
  /** Development's checks: given there alone. */
  readonly diagnostics?: WardDiagnostics.WardDiagnostics | undefined
  /** What "off show" means for a Subject: none, where one off show is still drawn. */
  readonly leave?: ((subject: object) => void) | undefined
  /** What "on show again" means. */
  readonly enter?: ((subject: object) => void) | undefined
}

/** The ward's Environment over `runtime`'s objects, with the binding's own pieces. */
export const make = (runtime: WardicObject.WardicObject, options: Options): Ward.EnvironmentShape => {
  const stage = runtime.stageEnvironment
  return {
    runtime: stage.runtime,
    gate: stage.gate,
    reducedMotion: stage.reducedMotion,
    skipAnimations: stage.skipAnimations,
    positionalKeys: stage.positionalKeys,
    defaultTransition: stage.defaultTransition,
    ownValues: stage.ownValues,
    measuredPairs: stage.measuredPairs,
    variableValues: stage.variableValues,
    words,
    reactivity: options.reactivity,
    startLinksOf: (subject) => Spine.heldOnce(stage.startLinksOf(subject), stage.ownValues),
    animate: (subject, values, transition) => runtime.animate(subject, values, transition),
    leave: options.leave,
    enter: options.enter,
    diagnostics: options.diagnostics,
  }
}

/** The same, as the ward's Environment service. */
export const layer = (runtime: WardicObject.WardicObject, options: Options): Layer.Layer<Ward.Environment> => Layer.succeed(Ward.Environment, make(runtime, options))
