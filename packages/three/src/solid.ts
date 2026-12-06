/**
 * `@wardic/three/solid` (ADR-0073 decision 20): a three.js scene for Solid 2's hooks. `createStage` makes
 * the Stage that runs a scene for its owner; under `<WardicStage value={stage}>`, `ward`, `createBatch`,
 * `createFrameEffect` and the sensors run in that scene, and `createSceneObject` adds an object to it,
 * with an exit as it leaves. Its hooks are a scene's alone, with none of the page's code (#927):
 * `@wardic/solid`'s own take a mesh too, for a page that has both. Importing it types three's objects as
 * a Stage's Subjects, so `ward(mesh, config)` and `ward(material, config)` typecheck.
 *
 * @example
 * import { createStage, ward, WardicStage } from "@wardic/three/solid"
 *
 * const stage = createStage({ renderer: () => new WebGLRenderer({ antialias: true }), scene, camera })
 * <WardicStage value={stage}>
 *   <div class="viewport" ref={stage} />
 *   <Crate />
 * </WardicStage>
 *
 * @module
 */
// #885 (ADR-0073, *Amendment (#885)*): step 4 of #564, Solid 2 only.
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
import type { ColourValue } from "./ThreeColours.ts"
import type { ColourKey, SceneKey } from "./WardicThree.ts"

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

// A scene's hooks alone (#927): `@wardic/solid`'s Stage halves under the hooks' own names, so a scene with
// no page wards carries none of the page's ward, Batch or gesture Features (57.6 KB gzipped for `ward`).
export {
  createBatchOnStage as createBatch,
  createDragOnStage as createDrag,
  createFrameEffect,
  createHoverOnStage as createHover,
  createPressOnStage as createPress,
  wardOnStage as ward,
  WardicStage,
} from "@wardic/solid"
// A scene's hooks as its Stage's members (the Stage round, Q2): its runes are imports, a Stage's by their
// types; `createWard`, `createFrameEffect` and its features' members are the Stage's own.
export {
  createRuneOnStage as createRune,
  createRuneWithOnStage as createRuneWith,
  type StageGripMembers,
  type StageGripRune,
  type StageHookWard,
  type StageListMembers,
  type StageMembers,
  type StageRowWard,
} from "@wardic/solid"
export type { StageFeature, StageParts, StageView } from "./solid/feature.ts"
export type { StageMemberConfig, StageMemberOf, StageMemberRune, ThreeStageMembers } from "./solid/stage-member.ts"
export { createSceneObject, type SceneObject, type SceneObjectConfig } from "./solid/scene-object.ts"
export { stageBatches } from "./solid/stage-batches.ts"
export { stageDrag } from "./solid/stage-drag.ts"
export { stageLists } from "./solid/stage-lists.ts"
export { type AdoptOptions, createStage, isThreeSubject, type RendererLike, type StageOptions, type ThreeStage } from "./solid/stage.ts"
export * as TestStage from "./solid/test-stage.ts"

// A Stage's Subjects, for `ward`'s types: three's objects and materials (Q2), and their values (#934); and its
// drag's plane (#885's PR 4).
declare module "@wardic/solid" {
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
