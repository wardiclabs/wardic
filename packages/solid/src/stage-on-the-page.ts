/**
 * A scene's Subject or ward handed to the page's hooks or `animate` (the Stage round's Q21): what
 * development says of it, pointing at the scene's own hook, the one of that name from the entry its
 * `createWard` came from. Called under `DEV` alone, so a build drops it and its messages.
 *
 * @internal
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import { lifecycleOf, sensedOf } from "./ward.tsx"

/** A three.js-style flag's key: `is` and a capital, as `isMesh` and `isObject3D`. */
const FLAG = /^is[A-Z]/

/** Whether `key` of `record` is a flag set `true`. */
const flagged =
  (record: Readonly<Record<string, unknown>>) =>
  (key: string): boolean => {
    if (Bool.not(FLAG.test(key))) return false
    return record[key] === true
  }

/**
 * Whether `value` carries a three.js-style flag, an own `is…` key set `true`: a scene's Subject, which a
 * Stage moves. A page's hooks are handed one by mistake where a scene's were meant.
 */
export const isSceneSubject = (value: unknown): boolean => {
  if (Bool.not(Predicate.isObject(value))) return false
  const record = value as Readonly<Record<string, unknown>>
  return Arr.some(Rec.keys(record), flagged(record))
}

/** Whether `value` is a ward a Stage made: one with a lifecycle of its own and none of a page ward's state. */
export const isStageWard: Predicate.Predicate<unknown> = Predicate.and(
  (value: unknown) => Predicate.isNotUndefined(lifecycleOf(value)),
  (value: unknown) => Predicate.isUndefined(sensedOf(value)),
)

/** A page `createWard`'s rune that's a scene's Subject. */
export const RUNE_ON_THE_PAGE =
  "createWard: a rune is a scene's Subject (an object with an `is…` flag, as three.js's are), which the page's hooks don't move. Make its ward with its scene's own `createWard` (`@wardic/solid/three`'s, for three.js), and give it its Subject where it's attached: `stage.attach(ward, mesh)`."

/** A page ward's `subject` that's a scene's Subject. */
export const SUBJECT_ON_THE_PAGE =
  "createWard: its `subject` is a scene's Subject (an object with an `is…` flag, as three.js's are), not an element. Make its ward with its scene's own `createWard` (`@wardic/solid/three`'s, for three.js), which takes no `subject`, and attach it: `stage.attach(ward, mesh)`, or a list's rows with `stage.attach(rows, (row) => mesh)`."

/** A page presence given a Stage's ward. */
export const PRESENCE_ON_THE_PAGE =
  "createPresence(ward, value): its ward is a scene's, which the page's presence doesn't show. Use its scene's own `createPresence(ward, value)`, from the entry its `createWard` came from (`@wardic/solid/three`, for three.js)."

/** A page grip of a Stage's ward. */
export const GRIP_ON_THE_PAGE =
  "createGrip(row): its row is a scene's ward, which a page grip can't drag. Use its scene's own `createGrip(row)`, from the entry its `createWard` came from (`@wardic/solid/three`, for three.js)."

/** The page's `animate` given a scene's Subject or a Stage's ward. */
export const RUN_ON_THE_PAGE =
  "animate: it was given a scene's Subject (an object with an `is…` flag, as three.js's are) or a scene's ward, which the page's `animate` doesn't move, so the run starts nothing. Run its ward with its scene's own `animate(ward, target)`, from the entry its `createWard` came from (`@wardic/solid/three`, for three.js)."
