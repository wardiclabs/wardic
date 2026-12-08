/**
 * A Subject's place in the scene while its ward has it on show (the Stage API rethink's Q5): what
 * `stage.attach(ward, subject, { parent, dispose })` asks for. Its object joins the scene once it's on
 * show, its ward's `initial` drawn in its first frame, and leaves once it's off show: its `show` has
 * hidden it and its exit has landed, a list's row has gone, or its owner has ended.
 *
 * - **Its parent:** the one given, else the one it has (a node of a loaded model stays where it is, and
 *   leaves from there, to join it again), else the one it left, else the Stage's scene.
 * - **`dispose: true`** disposes its geometries and materials, and its descendants', once it has left.
 *
 * A material never joins a scene: a ward on one joins nothing.
 *
 * @module
 */
// The Stage round's Q16 made this a Stage's member, a rune (`stage.member(config)`); the Stage API rethink's
// step 7 moved it here from `@wardic/three/solid`, an attach's own, with no rune an app writes.
import { constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import { DEV } from "solid-js"
import type { Object3D } from "three"
import { misuse } from "../diagnostics.ts"
import type { AttachPlace } from "../hooks/scene.ts"
import { leaveScene } from "./leave-scene.ts"

/** Where an attached Subject sits in the scene (Q3, Q5). */
export interface AttachOptions {
  /**
   * The object its Subject joins while it's on show, and leaves once its exit has landed. With neither it
   * nor `dispose`, the scene's graph is left alone, and a Subject that goes is hidden.
   */
  readonly parent?: Object3D | undefined
  /**
   * Dispose its geometries and materials, and its descendants', once it has left. Off: they're the app's.
   * Given with no `parent`, its Subject joins the parent it has, else the one it left, else the scene.
   * A `dispose` or `removed` listener of the app's that throws is reported, and every part is still disposed.
   */
  readonly dispose?: boolean | undefined
}

/** Nowhere to join. */
const NO_PARENT =
  "stage.attach(ward, subject, { dispose }): its Subject has no parent, and the Stage adopts a runtime with no scene of its own. Say where it joins: `stage.attach(ward, subject, { parent: group })`."

/** Whether `value` is an object in three's graph: what joins a scene and can be hidden. */
export const isObject3D = (value: unknown): value is Object3D => Predicate.isObject(value) && (value as { readonly isObject3D?: unknown }).isObject3D === true

/** The parent `object` joins: the one given, else the one it has, else the one it `left`, else `scene`. None with nowhere to join. */
const joiningParentOf = (object: Object3D, given: Object3D | undefined, left: Object3D | undefined, scene: Object3D | undefined): Object3D | undefined => {
  if (Predicate.isNotUndefined(given)) return given
  if (Predicate.isNotNull(object.parent)) return object.parent
  if (Predicate.isNotUndefined(left)) return left
  return scene
}

/**
 * A ward's Subject's place in the scene, as its attach's options make it (`AttachPlace`): what joins it
 * while it's on show and takes it out after, and the parent it joins, before it has. Over `scene`, a leave's
 * throw (an app's `removed` or `dispose` listener) told to `onDefect`. It remembers the parent each object
 * left, which it joins again. No parent for a Subject outside the graph, or with nowhere to join.
 */
export const joining = (scene: Object3D | undefined, options: AttachOptions, onDefect: (defect: unknown) => void): AttachPlace => {
  const left = new WeakMap<Object3D, Object3D>()
  return {
    join: (subject) => {
      if (!isObject3D(subject)) return constVoid
      const parent = joiningParentOf(subject, options.parent, left.get(subject), scene)
      if (Predicate.isUndefined(parent)) {
        // Coded in development alone, as a scene's misuses are (`hooks/scene.ts`).
        if (DEV) throw misuse("WARDIC_SUBJECT_NOWHERE_TO_JOIN", NO_PARENT)
        throw new Error(NO_PARENT)
      }
      if (subject.parent !== parent) parent.add(subject)
      return () => {
        left.set(subject, parent)
        try {
          leaveScene(subject, options.dispose === true)
        } catch (defect) {
          onDefect(defect)
        }
      }
    },
    under: (subject) => {
      if (!isObject3D(subject)) return undefined
      return joiningParentOf(subject, options.parent, left.get(subject), scene)
    },
  }
}
