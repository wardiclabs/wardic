/**
 * A scene's grip, wards first (the Stage API rethink's Q15): `createGrip(row)`, a rune for a handle's own
 * ward. A press on its Subject starts `row`'s drag, and while it's on show `row` drags from its grips alone.
 *
 *     const crate = createWard({ drag: "x" })
 *     const handle = createWard(createGrip(crate))
 *     stage.attach(mesh, crate)
 *     stage.attach(knob, handle)
 *
 * Its row is read as the grip's Subject comes on show, so the two wards are attached in either order, the
 * row first where they're attached in one body. Apart from `scene.ts`, so a scene with no grip carries none of it.
 *
 * @module
 */
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import type { Accessor } from "solid-js"
import { GRIPS } from "../stage-ward.tsx"
import { type AttachStage, internalOf, type SceneRef } from "./scene.ts"
import { ON_SHOW, stageGripsOf } from "./stage.ts"

const GRIP_ROW_UNATTACHED = "createGrip(row): row isn't attached yet, so a press on this grip has no drag to start. Attach the row before its grips."

/** `createGrip(row)` in a scene: a rune whose `ref` puts its Subject among `row`'s grips while it's on show. */
export const createSceneGrip = (row: object): { readonly ref: SceneRef<AttachStage> } => ({
  ref: (subject, stage) => {
    const to = UndefinedOr.map(internalOf(row), (internal) => internal.now())
    if (Predicate.isUndefined(to)) throw new Error(GRIP_ROW_UNATTACHED)
    const grip = stageGripsOf(stage).createGrip(grippedOf(to.ward, to.onShow) as never)
    return UndefinedOr.map(grip.ref, (ref) => ref(subject) as (() => void) | undefined)
  },
})

/**
 * A row as its Stage's grips read it: where its Stage's ward keeps its grips, and its Subject while that's
 * on show. A row that doesn't drag keeps none, and is itself: its Stage says so in development.
 */
const grippedOf = (ward: object, onShow: Accessor<object | undefined>): object => {
  if (!Predicate.hasProperty(ward, GRIPS)) return ward
  return Object.defineProperties(
    {},
    {
      [GRIPS]: { get: () => ward[GRIPS] },
      [ON_SHOW]: { value: onShow },
    },
  )
}
