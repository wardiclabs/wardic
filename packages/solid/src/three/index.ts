/**
 * `@wardic/solid/three`: a three.js scene for Solid 2's hooks, wards first (the Stage API rethink's grills
 * of 2026-12-06). A scene's wards and runes are data, made with no Stage and no Subject, as a page's are,
 * and its Stage's `attach` is the one place a ward meets its Subject:
 *
 * ```tsx
 * import { createFrameEffect, createRune, createStage, createWard } from "@wardic/solid/three"
 *
 * const lifts = createRune({ whileHover: { y: 0.12 } })
 *
 * function Scene() {
 *   const vase = createWard(lifts)
 *   const stage = createStage({ renderer: () => new WebGLRenderer({ antialias: true }), scene, camera })
 *   stage.attach(vase, piece)
 *   createFrameEffect(vase.read("y"), (y) => shadow.scale.setScalar(1 - y))
 *   return <div class="viewport" ref={stage} />
 * }
 * ```
 *
 * - **Before a ward is attached** nothing moves: a read gives its runes' `initial` for that name, else the
 *   key's identity, else `undefined`; `next`, `each`, `when` and `on` wait; and `animate(ward, …)` starts
 *   nothing, resolves at once and says so once in development.
 * - **`stage.attach(ward, subject, options?)`** gives a ward its Subject, and
 *   `stage.attach(rows, (row) => subject, options?)` a list's rows each their own: one call, what's
 *   attached first (`./stage.ts`).
 * - **Its hooks are imports,** with no feature to give for them: `createWards`, `createPresence`,
 *   `createFrameEffect`, `animate`, `createGrip`. A scene carries the code of those it imports.
 * - **A ward's `drag` is its Stage's `stageDrag`:** `createStage({ …, features: [stageDrag] })`. A scene
 *   that drags nothing carries none of it.
 *
 * - **A scene's Batches** are as they were until their own round: `createBatch({ object | instances, … })`
 *   under a `<WardicStage value={stage}>`, on a Stage given `stageBatches`.
 *
 * Importing it types three's objects as a Stage's Subjects. It stands on `@wardic/three`, the Environment's
 * binding, alone: its runtime, its input, its drag and its test Stage.
 *
 * @module
 */
// The Stage API rethink's step 7: what lives on of `@wardic/three/solid` is here (Q16, Q21): `createStage`,
// `TestStage`, `stageDrag`, the Batch pieces, and the typing of three's objects as a Stage's Subjects.
import type { ColourValue } from "@wardic/three/ThreeColours"
import type { ColourKey, SceneKey } from "@wardic/three/WardicThree"
import type { Context } from "solid-js"
import type {
  AmbientLight,
  BufferGeometry,
  DirectionalLight,
  HemisphereLight,
  Line,
  LineDashedMaterial,
  Material,
  Mesh,
  MeshLambertMaterial,
  MeshMatcapMaterial,
  MeshPhongMaterial,
  MeshPhysicalMaterial,
  MeshToonMaterial,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  PointLight,
  Points,
  PointsMaterial,
  RectAreaLight,
  SpotLight,
  Sprite,
} from "three"
import type { Drags } from "../hooks/drag.ts"
import { createSceneWard, sceneAnimate, type SceneAnimateOf, type SceneRef, type SceneRuneOf, type SceneRuneWithOf, type SceneWard, type SceneWardOf } from "../hooks/scene.ts"
import { createSceneGrip } from "../hooks/scene-grip.ts"
import { createSceneFrameEffect, type SceneFrameEffectOf } from "../hooks/scene-frame.ts"
import { createScenePresence, createSceneWards, type ScenePresenceOf, type SceneWardsOf } from "../hooks/scene-lists.ts"
import { createRuneOnStage, createRuneWithOnStage } from "../hooks/stage.ts"
import { WardicStage as StageContext } from "../stage.ts"
import { createBatchOnStage } from "../stage-hooks.ts"
import type { ThreeStage } from "./stage.ts"

export type { StageFeature, StageParts, StageView } from "./feature.ts"
export type { AdoptOptions, RendererLike, StageOptions } from "./host.ts"
export type { AttachOf, AttachOptions, ThreeStage } from "./stage.ts"
export { createStage } from "./stage.ts"
export { stageBatches } from "./stage-batches.ts"
export { stageDrag } from "./stage-drag.ts"
export * as TestStage from "./test-stage.ts"

/**
 * `createBatch({ object | instances, … })`: a scene's Batch, its members moved as one run, under a
 * `<WardicStage>` whose Stage was given `stageBatches`.
 */
export const createBatch = createBatchOnStage

/** A scene's Stage given to its tree, for its Batches: `<WardicStage value={stage}>`. A test's Stage is one too. */
export const WardicStage = StageContext as unknown as Context<Pick<ThreeStage, "attach"> | null>

/** A scene's ward: read and waited on before it has a Subject, and `stage()`, its Stage once it's attached. */
export type StageWard<A extends ReadonlyArray<unknown> = ReadonlyArray<unknown>> = SceneWard<A, ThreeStage>

/** `createWard(...runes)`: a scene's ward of its runes, with no Stage and no Subject until its Stage gives it both. */
export const createWard = createSceneWard as unknown as SceneWardOf<ThreeStage>

/** `createRune(config)`, or `createRune((ward) => config)`: a scene's rune, its `ref` handed its Subject and its Stage. */
export const createRune = createRuneOnStage as unknown as SceneRuneOf<ThreeStage>

/** `createRuneWith(rune, api)`: a scene's rune carrying an API, its keys a scene's ward's and its `ref` handed its Stage. */
export const createRuneWith = createRuneWithOnStage as unknown as SceneRuneWithOf<ThreeStage>

/**
 * Runes as core makes them, the same module the page's hooks give: `Rune.join`, `Rune.transition`,
 * `Rune.named`, `Rune.withApi`. A scene's rune joined with them is a rune a scene's `createWard` takes.
 */
// ADR-0078, decision 14 (#1124): every binding's entry gives the one module.
export * as Rune from "@wardic/core/unstable/Rune"

/** `animate(ward, target, options?)`, or `animate(sequence, options?)`: a ward's Subject to a target, on its Stage. */
export const animate: SceneAnimateOf = sceneAnimate

/**
 * `createFrameEffect(compute, apply)`: `apply` run in the frame of the Stage of the ward `compute` reads,
 * each time its value is new, a Stage's Frame effects in the order they were made.
 * `createFrameEffect(stage, compute, apply)` for one that reads no ward.
 */
export const createFrameEffect = createSceneFrameEffect as SceneFrameEffectOf<Pick<ThreeStage, "attach">>

/** `createWards(list, ...runes)`: a list's rows, each a ward, attached by `stage.attach(rows, (row) => subject)`. */
export const createWards = createSceneWards as unknown as SceneWardsOf<ThreeStage>

/**
 * `createPresence(ward, value)`: one value at a time on `ward`, the last one gone before the next one comes.
 * It returns the value on show, `undefined` while nothing is, for the ward's Subject to follow:
 * `stage.attach(ward, () => meshOf(shown()))`.
 */
export const createPresence: ScenePresenceOf = createScenePresence

/**
 * `createGrip(row)`: a rune for the grip's own ward. A press on its Subject starts `row`'s drag, and while
 * it's on show `row` drags from its grips alone. Its Subject is `row`'s or below it in the scene's graph.
 */
export const createGrip = createSceneGrip as unknown as (row: StageWard & Drags) => { readonly ref: SceneRef<ThreeStage> }

/**
 * The Subjects whose keys a scene's ward takes: a mesh of each of three's materials (the physical one's
 * keys hold the standard's), points, a dashed line, a sprite, the cameras and the lights. A union of
 * meshes, not a mesh of a union of materials, whose keys would be the materials' common ones alone.
 */
type SceneSubject =
  | Mesh<BufferGeometry, MeshPhysicalMaterial>
  | Mesh<BufferGeometry, MeshPhongMaterial>
  | Mesh<BufferGeometry, MeshLambertMaterial>
  | Mesh<BufferGeometry, MeshToonMaterial>
  | Mesh<BufferGeometry, MeshMatcapMaterial>
  | Points<BufferGeometry, PointsMaterial>
  | Line<BufferGeometry, LineDashedMaterial>
  | Sprite
  | PerspectiveCamera
  | OrthographicCamera
  | AmbientLight
  | DirectionalLight
  | HemisphereLight
  | PointLight
  | SpotLight
  | RectAreaLight

/**
 * What each of a three Subject `S`'s values takes in a target, by name: a number for each of its
 * number keys, a colour for each colour key, either for a name that's both (a uniform's).
 */
type SceneValues<S> = { readonly [K in SceneKey<S> | ColourKey<S>]: K extends ColourKey<S> ? (K extends SceneKey<S> ? number | ColourValue : ColourValue) : number }

/** Every value three's `animate` takes on its Subjects, each with what it takes: what a rune written with no Subject can name, and a ward's config on a Stage's. */
type EverySceneValue = SceneValues<SceneSubject>

/** What a three Subject's keys read as (#939): its own numbers, its vectors' axes and its material's, each a number. A colour animates by its channels, which read as numbers. */
type SceneReads<S> = { readonly [K in SceneKey<S>]: number }

/** The material a mesh's `material` gives it: each of an array of them. None for what has none. */
type MaterialIn<S> = S extends { readonly material: infer M } ? (M extends ReadonlyArray<infer Each> ? Each : M) : never

/**
 * Whether `S`'s type doesn't say what it is: a bare `Object3D` (a loaded model's node), a bare
 * `Material`, or a mesh whose material is one. It has more at run time than its type says.
 */
type SaysNothing<S> = Object3D extends S ? true : Material extends S ? true : [MaterialIn<S>] extends [never] ? false : Material extends MaterialIn<S> ? true : false

/**
 * What a Subject `S` takes in a target (probe: hooks-first), for a rune's targets on it: its own
 * values, by its type; any of three's for one whose type doesn't say what it is, which three's own
 * error covers as it runs; none for a Subject that isn't three's.
 */
type SceneTargetValues<S> = S extends Object3D | Material ? (SaysNothing<S> extends true ? EverySceneValue : SceneValues<S>) : {}

// A Stage's Subjects, for a ward's types: three's objects and materials (Q2), and their values (#934); and its
// drag's plane (#885's PR 4). In the entry's own module, as `@wardic/three/solid`'s were, so importing it is
// what types them.
declare module "../stage.ts" {
  interface StageSubjects {
    readonly three: Object3D | Material
  }
  // Their values beyond an element's (#934): a material's `roughness`, a light's `intensity`, a camera's `fov`,
  // each with what it takes (probe: hooks-first): a number, or a colour.
  interface StageValues extends EverySceneValue {}
  // What each Subject takes in a target (probe: hooks-first), so a rune on a light can't name `roughness`.
  interface StageTargetValues<S> {
    readonly three: SceneTargetValues<S>
  }
  // What each of a Subject's keys reads as (#939), so a ward's `read` gives a mesh's `y` or a light's `intensity` as a number.
  interface StageReads<S> {
    readonly three: SceneReads<S>
  }
  interface StageDragConfig {
    /** A fixed plane, in world space, to drag on: the ground's, `new Plane(new Vector3(0, 1, 0), 0)`. */
    readonly dragPlane?: Plane | undefined
  }
}
