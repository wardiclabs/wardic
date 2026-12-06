/**
 * A Stage's Subject or ward handed to the page's hooks or `animate` (the Stage round's Q21): what
 * development says of it, pointing at the Stage's own member. Called under `DEV` alone, so a build
 * drops it and its messages.
 *
 * @internal
 */
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import { lifecycleOf, sensedOf } from "./ward.tsx"

/**
 * Whether `value` carries a three.js-style flag, an own `is…` key set `true`: a scene's Subject, which a
 * Stage moves. A page's hooks are most often handed one by mistake, as a Stage's `createWard` takes it first.
 */
export const isSceneSubject = (value: unknown): boolean =>
  Predicate.isObject(value) && Arr.some(Rec.keys(value as Readonly<Record<string, unknown>>), (key) => /^is[A-Z]/.test(key) && (value as Readonly<Record<string, unknown>>)[key] === true)

/** Whether `value` is a ward a Stage made: one with a lifecycle of its own and none of a page ward's state. */
export const isStageWard = (value: unknown): boolean => Predicate.isNotUndefined(lifecycleOf(value)) && Predicate.isUndefined(sensedOf(value))

/** A page `createWard`'s rune that's a scene's Subject. */
export const RUNE_ON_THE_PAGE =
  "createWard: a rune is a scene's Subject (an object with an `is…` flag, as three.js's are), which the page's hooks don't move. Make its ward on its Stage, where its Subject comes first: `stage.createWard(mesh, …)`."

/** A page ward's `subject` that's a scene's Subject. */
export const SUBJECT_ON_THE_PAGE =
  "createWard: its `subject` is a scene's Subject (an object with an `is…` flag, as three.js's are), not an element. Make its ward on its Stage: `stage.createWard(mesh, …)`, or a list's rows with `stage.createWards(list, …)`."

/** A page presence given a Stage's ward. */
export const PRESENCE_ON_THE_PAGE =
  "createPresence(ward, value): its ward is a Stage's, which the page's presence doesn't show. Use its Stage's own, `stage.createPresence(ward, value)`, which the Stage's lists feature brings."

/** A page grip of a Stage's ward. */
export const GRIP_ON_THE_PAGE =
  "createGrip(row): its row is a Stage's ward, which a page grip can't drag. Use its Stage's own, `stage.createGrip(row)`, which the Stage's drag feature brings."

/** The page's `animate` given a scene's Subject or a Stage's ward. */
export const RUN_ON_THE_PAGE =
  "animate: it was given a scene's Subject (an object with an `is…` flag, as three.js's are) or a ward a Stage made, which the page's `animate` doesn't move, so the run starts nothing. Run it with its Stage's own: `stage.animate(subject, target)`."
