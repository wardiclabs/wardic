/**
 * A scene's Frame effects, wards first (the Stage API rethink's Q7, Q25): `createFrameEffect(compute, apply)`
 * runs in the frame of the Stage of the ward `compute` reads, with no Stage named.
 *
 *     createFrameEffect(vase.read("y"), (y) => shadow.scale.setScalar(1 - y))
 *     createFrameEffect(() => vase.read("y")() * 2, (y) => …)
 *     createFrameEffect(stage, () => props.speed(), (speed) => …)
 *
 * - **Its ward is found once, as it's made:** by the ward's own accessor (`ward.read(name)`,
 *   `ward.when(name)`), else by one untracked run of its compute. Nothing is looked up in a frame.
 * - **It's made on that ward's Stage as the ward is attached,** now where it is already.
 * - **A Stage's Frame effects run in the order they were made,** whichever wards they read and whenever
 *   each was attached: each is told when it was made, and takes its place by that (core's Frame effects).
 * - **One that reads no ward names its Stage first;** one that reads wards of two Stages is an error.
 *
 * Apart from `scene.ts`, so a scene with no Frame effect carries none of it.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"
import { getOwner, runWithOwner, untrack } from "solid-js"
import { stageFrameEffectMade } from "../frame-effect.tsx"
import type { Stage } from "../stage.ts"
import { collectingBy, type SceneInternal, WARD_OF } from "./scene.ts"

const NO_WARD_READ =
  "createFrameEffect(compute, apply): its compute read no ward, so it has no Stage to run on. Read a ward in it (`ward.read(name)`, `ward.when(name)`), or name its Stage first: `createFrameEffect(stage, compute, apply)`."
const TWO_STAGES = "createFrameEffect(compute, apply): its compute read wards of two Stages. A Frame effect runs in one Stage's frame: make one for each."

/** How many of a scene's Frame effects have been made: each one's place among its Stage's. */
// Module state (#460, Q7): a count alone, which only ever orders two Frame effects of one Stage.
let made = 0

/** `createFrameEffect`'s signatures in a scene (Q7): on the Stage of the ward it reads, or on the one named first. */
export interface SceneFrameEffectOf<St> {
  <T>(compute: () => T, apply: (value: T) => void | (() => void)): void
  <T>(stage: St, compute: () => T, apply: (value: T) => void | (() => void)): void
}

/** The wards a Frame effect's compute reads: the one whose accessor it is, else those one run of it reads. */
const wardsOf = (compute: () => unknown): ReadonlyArray<SceneInternal> => {
  if (Predicate.hasProperty(compute, WARD_OF)) return [(compute[WARD_OF] as () => SceneInternal)()]
  return collectingBy(() => void untrack(compute))
}

/**
 * `createFrameEffect(compute, apply)` in a scene: `apply` run in the frame of the Stage of the ward
 * `compute` reads, each time its value is new. See the module.
 */
export const createSceneFrameEffect = (first: unknown, second: unknown, third?: unknown): void => {
  made++
  const at = made
  if (Predicate.isNotUndefined(third)) return stageFrameEffectMade(first as Pick<Stage, "frameEffects">, second as () => unknown, third as (value: unknown) => void, at)
  const compute = first as () => unknown
  const apply = second as (value: unknown) => void
  const wards = wardsOf(compute)
  if (!Arr.isReadonlyArrayNonEmpty(wards)) throw new Error(NO_WARD_READ)
  // Its own owner's, wherever its ward is attached: it ends with what made it.
  const owner = getOwner()
  wards[0].whenAttached((to) => {
    const elsewhere = Arr.some(wards, (ward) => {
      const other = ward.now()
      return Predicate.isNotUndefined(other) && other.stage !== to.stage
    })
    if (elsewhere) throw new Error(TWO_STAGES)
    runWithOwner(owner, () => stageFrameEffectMade(to.stage, compute, apply, at))
  })
}
