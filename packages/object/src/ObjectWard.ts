/**
 * A ward's Environment over a runtime's plain objects: what core's `Ward` runs on for `@wardic/object`'s
 * Subjects. Its layer reads the binding's pieces, its reactivity and, in development, its checks, which a
 * binding provides once for every Environment it runs:
 *
 * ```ts
 * const binding = Layer.succeed(Reactivity.Reactivity, reactivity)
 * const context = yield* Layer.build(ObjectWard.layer(wardic).pipe(Layer.provide(binding)))
 * Ward.attachUnsafe(Ward.makeUnsafe(fadesIn, context), mesh)
 * ```
 *
 * A binding that builds by hand gives them to {@link make}.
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
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as Rune from "@wardic/core/unstable/Rune"
import * as Spine from "@wardic/core/unstable/Spine"
import * as Ward from "@wardic/core/unstable/Ward"
import * as WardDiagnostics from "@wardic/core/unstable/WardDiagnostics"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as WardicObject from "./WardicObject.ts"

/** A plain object's words: core's, any other key the later rune's, an accessor read where it's read. */
export const words: Rune.Words = /*#__PURE__*/ Rune.declare({}, Rune.later)

/** What the Environment's own say about its Subjects: none, where a Subject off show is still drawn. */
export interface LayerOptions {
  /** What "off show" means for a Subject. */
  readonly leave?: ((subject: object) => void) | undefined
  /** What "on show again" means. */
  readonly enter?: ((subject: object) => void) | undefined
}

/** What a binding that builds the Environment by hand gives it: its own pieces, and the Environment's. */
export interface Options extends LayerOptions {
  /** The binding's reactivity. */
  readonly reactivity: Reactivity.Reactivity
  /** Development's checks: given there alone. */
  readonly diagnostics?: WardDiagnostics.WardDiagnostics | undefined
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
    setup: (subject) => ({ links: Spine.heldOnce(stage.startLinksOf(subject), stage.ownValues) }),
    animate: (subject, values, transition) => runtime.animate(subject, values, transition),
    leave: options.leave,
    enter: options.enter,
    diagnostics: options.diagnostics,
  }
}

/**
 * The ward's Environment over `runtime`'s objects, as a layer: built from the binding's reactivity and, where
 * a development build provides them, its checks.
 */
// #1124's L1 (2026-12-08): read once as the layer builds, so a ward's make still reads one service.
export const layer = (runtime: WardicObject.WardicObject, options: LayerOptions = {}): Layer.Layer<Ward.Environment, never, Reactivity.Reactivity> =>
  Layer.effect(
    Ward.Environment,
    Effect.gen(function* () {
      const reactivity = yield* Reactivity.Reactivity
      const diagnostics = yield* WardDiagnostics.WardDiagnostics
      return make(runtime, { reactivity, diagnostics, leave: options.leave, enter: options.enter })
    }),
  )
