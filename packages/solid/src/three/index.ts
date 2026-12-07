/**
 * `@wardic/solid/three`: a three.js scene for Solid 2's hooks, wards first (the Stage API rethink's grills
 * of 2026-12-06). A scene's wards and runes are data, made with no Stage and no Subject, as a page's are:
 *
 * ```tsx
 * import { animate, createRune, createWard } from "@wardic/solid/three"
 *
 * const lifts = createRune({ whileHover: { y: 0.12 } })
 *
 * function Scene() {
 *   const vase = createWard(lifts)
 *   // … its Stage gives it its Subject …
 * }
 * ```
 *
 * - **Before a ward is attached** nothing moves: a read gives its runes' `initial` for that name, else the
 *   key's identity, else `undefined`; `next`, `each`, `when` and `on` wait; and `animate(ward, …)` starts
 *   nothing, resolves at once and says so once in development.
 * - **`animate(ward, target, options?)`** takes a ward, or a sequence whose steps are wards.
 *
 * Importing it types three's objects as a Stage's Subjects. `@wardic/three/solid` stays as it is beside
 * this until it's deleted: this entry is built up in steps.
 *
 * @module
 */
import type {} from "@wardic/three/solid"
import type { Drags } from "../hooks/drag.ts"
import { createSceneWard, sceneAnimate, type SceneAnimateOf, type SceneRef, type SceneRuneOf, type SceneWard, type SceneWardOf } from "../hooks/scene.ts"
import { createSceneGrip } from "../hooks/scene-grip.ts"
import { createSceneFrameEffect, type SceneFrameEffectOf } from "../hooks/scene-frame.ts"
import { createScenePresence, createSceneWards, type ScenePresenceOf, type SceneWardsOf } from "../hooks/scene-lists.ts"
import { createRuneOnStage, createRuneWithOnStage } from "../hooks/stage.ts"
import type { ThreeStage } from "./stage.ts"

export { stageDrag } from "@wardic/three/solid"
export type { RendererLike, StageOptions } from "@wardic/three/solid"
export type { AttachEachOf, AttachOf, AttachOptions, ThreeStage } from "./stage.ts"
export { createStage } from "./stage.ts"
export * as TestStage from "./test-stage.ts"

/** A scene's ward: read and waited on before it has a Subject, and `stage()`, its Stage once it's attached. */
export type StageWard<A extends ReadonlyArray<unknown> = ReadonlyArray<unknown>> = SceneWard<A, ThreeStage>

/** `createWard(...runes)`: a scene's ward of its runes, with no Stage and no Subject until its Stage gives it both. */
export const createWard = createSceneWard as unknown as SceneWardOf<ThreeStage>

/** `createRune(config)`, or `createRune((ward) => config)`: a scene's rune, its `ref` handed its Subject and its Stage. */
export const createRune = createRuneOnStage as unknown as SceneRuneOf<ThreeStage>

/** `createRuneWith(rune, api)`: a scene's rune carrying an API. */
export const createRuneWith = createRuneWithOnStage

/** `animate(ward, target, options?)`, or `animate(sequence, options?)`: a ward's Subject to a target, on its Stage. */
export const animate: SceneAnimateOf = sceneAnimate

/**
 * `createFrameEffect(compute, apply)`: `apply` run in the frame of the Stage of the ward `compute` reads,
 * each time its value is new, a Stage's Frame effects in the order they were made.
 * `createFrameEffect(stage, compute, apply)` for one that reads no ward.
 */
export const createFrameEffect = createSceneFrameEffect as SceneFrameEffectOf<Pick<ThreeStage, "attach">>

/** `createWards(list, ...runes)`: a list's rows, each a ward, attached by `stage.attachEach(rows, (row) => subject)`. */
export const createWards = createSceneWards as unknown as SceneWardsOf<ThreeStage>

/**
 * `createPresence(ward, value)`: one value at a time on `ward`, the last one gone before the next one comes.
 * It returns the value on show, for the ward's Subject to follow: `stage.attach(() => SHAPES[shown()], ward)`.
 */
export const createPresence: ScenePresenceOf = createScenePresence

/**
 * `createGrip(row)`: a rune for a handle's own ward. A press on its Subject starts `row`'s drag, and while
 * it's on show `row` drags from its grips alone. Its Subject is `row`'s or below it in the scene's graph.
 */
export const createGrip = createSceneGrip as unknown as (row: StageWard & Drags) => { readonly ref: SceneRef<ThreeStage> }
