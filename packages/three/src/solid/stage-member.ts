/**
 * `stage.member(config)` (the Stage round's Q8, Q16, Q20): an object's membership of the Stage's scene,
 * as a rune of its ward. Its object joins the scene once it's on show, its ward's `initial` drawn in its
 * first frame, and leaves once it's off show: its `show` has hidden it and its exit has landed, a list's
 * row has gone, or its owner has ended. A ward without it moves its object where it is: nothing joins or
 * leaves the scene, and nothing hides it.
 *
 * ```tsx
 * const card = stage.createWard(mesh, stage.member({ parent: board }), {
 *   show: () => props.open, initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 },
 * })
 * ```
 *
 * - **Its parent:** the one given, else the one it has (a node of a loaded model stays where it is, and
 *   leaves from there, to join it again), else the Stage's scene.
 * - **`dispose: true`** disposes its geometries and materials, and its descendants', once it has left.
 *
 * A material never joins a scene: a ward on one given it joins nothing. A rune's `ref` on a Stage is
 * handed any of its Subjects, so its types can't tell.
 *
 * @module
 */
// The Stage round's Q16: `createSceneObject`'s membership as a capability rune, which goes in its place at the cut (Q8).
import { constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import type { Material, Object3D } from "three"
import { leaveScene } from "../internal/leave-scene.ts"
import { isObject3D } from "../internal/lookup.ts"

/** A membership's config: the object it joins, and whether its object is disposed once it has left. */
export interface StageMemberConfig {
  /** The object it joins: else the parent it has, else the one it left, else the Stage's scene. */
  readonly parent?: Object3D | undefined
  /**
   * Dispose its geometries and materials, and its descendants', once it has left. Off: they're the app's.
   * A `dispose` or `removed` listener of the app's that throws is reported, and every part is still disposed.
   */
  readonly dispose?: boolean | undefined
}

/** A membership, as a rune: its `ref` handed its ward's Subject while that's on show, which joins the scene if it's an object. */
export interface StageMemberRune {
  readonly ref: (subject: Object3D | Material) => () => void
}

/** `stage.member(config)`: a membership of the Stage's scene, as a rune. */
export type StageMemberOf = (config?: StageMemberConfig) => StageMemberRune

/** The member every three.js Stage has beside the hooks' (the Stage round's Q19): its membership rune. */
export interface ThreeStageMembers {
  readonly member: StageMemberOf
}

/** Nowhere to join. */
const NO_PARENT =
  "stage.member(config): the object has no parent, and the Stage adopts a runtime with no scene of its own. Give it one: `stage.member({ parent: group })`."

/** The parent `object` joins: the one given, else the one it has, else the one it `left`, else `scene`. */
export const joiningParentOf = (object: Object3D, given: Object3D | undefined, left: Object3D | undefined, scene: Object3D | undefined, noParent: string): Object3D => {
  if (Predicate.isNotUndefined(given)) return given
  if (Predicate.isNotNull(object.parent)) return object.parent
  if (Predicate.isNotUndefined(left)) return left
  return UndefinedOr.match(scene, {
    onUndefined: () => {
      throw new Error(noParent)
    },
    onDefined: (root) => root,
  })
}

/**
 * `stage.member` over `scene`, a leave's throw (an app's `removed` or `dispose` listener) told to `onDefect`.
 * Each membership remembers the parent each of its objects left, which it joins again.
 */
export const memberOf =
  (scene: Object3D | undefined, onDefect: (defect: unknown) => void): StageMemberOf =>
  (config = {}) => {
    const left = new WeakMap<Object3D, Object3D>()
    return Object.freeze({
      ref: (given: Object3D | Material) => {
        if (!isObject3D(given)) return constVoid
        const subject = given as Object3D
        const parent = joiningParentOf(subject, config.parent, left.get(subject), scene, NO_PARENT)
        if (subject.parent !== parent) parent.add(subject)
        return () => {
          left.set(subject, parent)
          try {
            leaveScene(subject, config.dispose === true)
          } catch (defect) {
            onDefect(defect)
          }
        }
      },
    })
  }
