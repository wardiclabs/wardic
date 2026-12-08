/**
 * A scene's grip, wards first (the Stage API rethink's Q15): `createGrip(row)`, a rune for the grip's own
 * ward. A press on its Subject starts `row`'s drag, and while it's on show `row` drags from its grips alone.
 *
 *     const crate = createWard({ drag: "x" })
 *     const grip = createWard(createGrip(crate))
 *     stage.attach(crate, mesh)
 *     stage.attach(grip, knob)
 *
 * Its row is read as the grip's Subject comes on show: attach the row before its grips. Apart from
 * `scene.ts`, so a scene with no grip carries none of it.
 *
 * @module
 */
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, DEV } from "solid-js"
import { misuse } from "../diagnostics.ts"
import { GRIPS } from "../stage-ward.tsx"
import { type AttachStage, internalOf, type SceneRef } from "./scene.ts"
import { ON_SHOW, stageGrip } from "./stage.ts"

const GRIP_ROW_UNATTACHED = "createGrip(row): row isn't attached yet, so a press on this grip has no drag to start. Attach the row before its grips."

/** `createGrip(row)` in a scene: a rune whose `ref` puts its Subject among `row`'s grips while it's on show. */
export const createSceneGrip = (row: object): { readonly ref: SceneRef<AttachStage> } => ({
  ref: (subject, stage) => {
    const to = UndefinedOr.map(internalOf(row), (internal) => internal.now())
    // Coded in development alone, as a scene's misuses are (`scene.ts`).
    if (DEV && Predicate.isUndefined(to)) throw misuse("WARDIC_GRIP_ROW_NOT_ATTACHED", GRIP_ROW_UNATTACHED)
    if (Predicate.isUndefined(to)) throw new Error(GRIP_ROW_UNATTACHED)
    const grip = stageGrip(stage, grippedOf(to.ward, to.onShow))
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
