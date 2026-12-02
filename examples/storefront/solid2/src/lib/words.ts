/**
 * A boolean's word, `"true"` or `"false"`: a state as an `aria-*` attribute takes it
 * (`aria-pressed={wordOf(open())}`), or the key of a `{ true, false }` record, such as a look by whether
 * something's open (`STATE[wordOf(open())]`).
 *
 * @module
 */
import * as Bool from "effect/Boolean"

/** `value` as its word, typed as the word, with nothing cast. */
export const wordOf = (value: boolean): "true" | "false" => Bool.match(value, { onFalse: (): "false" => "false", onTrue: (): "true" => "true" })
