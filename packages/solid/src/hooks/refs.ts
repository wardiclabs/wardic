/**
 * A rune's `ref` at work (probe: hooks-first): each rune's `ref` handed its ward's Subject while that's
 * on show, and undone once it isn't (`RuneRef`, `rune.ts`). The same for every Environment: what its
 * hooks give is the Subject on show, the page's an element and a Stage's what its Environment draws.
 *
 * - **A memo of the Subject on show, and one effect over it,** made only for a ward whose runes give a
 *   `ref`. The memo is what makes the same Subject, still on show, no change: an effect runs again
 *   whenever what it reads does, whatever the answer, and a `ref` would run again on a Subject it has.
 * - **The effect's own cleanup is the refs' undoing.** Solid runs it before the next Subject's refs,
 *   and as the owner the ward was made under ends.
 * - **After the flush that put the Subject on show,** as an effect is: the page's is in the page by
 *   then, where Solid's own `ref` has it before.
 * - **Each `ref` is called as it is, and so is its undoing.** A signal either one reads as it runs is
 *   read once, and Solid reports it (`STRICT_READ_UNTRACKED`), as it reports one read in a `ref` of
 *   its own: the read won't update. The hooks called both under `untrack` at first, which kept a
 *   row's `ref` that read its `item` quiet, and kept as quiet a `ref` that meant to follow a signal
 *   and never would. A value read once on purpose is read outside the `ref`, or under `untrack`
 *   there, by whoever means it.
 * - **Wherever its Subject is on show.** The page's hooks call this in a browser alone, nothing being
 *   on show on a server, and once the page has settled (`ward.ts`'s `refsAtWork`); a Stage's as its
 *   ward is made, wherever its Stage runs, which needn't be a browser. What's made here takes none
 *   of Solid's hydration ids.
 * - **Nothing here writes a signal.** A memo derives, and an effect's callback calls the refs: what a
 *   `ref` writes is its own author's, from a listener.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo } from "solid-js"
import { CLIENT_ONLY } from "../solid-reactivity.ts"
import type { RuneRef } from "./rune.ts"

/** A `ref` of any rune's, whatever its Subject: its ward's hooks hand it the Subject it's typed for. */
type AnyRef = RuneRef<never>

const isRef = (value: unknown): value is AnyRef => Predicate.isFunction(value)

/** What a `ref` gave back to undo it: nothing, for one with nothing to undo. */
const isUndoing = (value: void | (() => void)): value is () => void => Predicate.isFunction(value)

const undo = (undoing: () => void): void => undoing()

/** Every rune's `ref` among a ward's `configs`, in the order its runes were given. */
export const runeRefsOf = (configs: ReadonlyArray<object>): ReadonlyArray<AnyRef> =>
  Arr.filter(
    Arr.map(configs, (config) => (config as { readonly ref?: unknown }).ref),
    isRef,
  )

/**
 * `refs` run on what `subjectOnShow` gives, each time it gives another: the Subject its ward is on
 * while that's on show, and nothing while it's hidden or gone. Each `ref` in turn, and what they gave
 * back in the reverse once the Subject is on show no more.
 */
export const attending = <Subject extends object>(refs: ReadonlyArray<AnyRef>, subjectOnShow: Accessor<Subject | undefined>): void => {
  if (Arr.isReadonlyArrayEmpty(refs)) return
  const subject = createMemo(subjectOnShow, CLIENT_ONLY)
  createEffect(
    subject,
    (now) => {
      if (Predicate.isUndefined(now)) return undefined
      const undoings = Arr.filter(
        Arr.map(refs as ReadonlyArray<RuneRef<Subject>>, (ref) => ref(now)),
        isUndoing,
      )
      return () => Arr.forEach(Arr.reverse(undoings), undo)
    },
    CLIENT_ONLY,
  )
}
