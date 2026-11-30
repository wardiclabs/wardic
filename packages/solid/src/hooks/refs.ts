/**
 * A rune's `ref` at work (probe: hooks-first): each rune's `ref` handed its ward's Subject while that's
 * on show, and undone once it isn't (`RuneRef`, `rune.ts`). The same for every Environment: what its
 * hooks give is the Subject on show, the page's an element and a Stage's what its Environment draws.
 *
 * - **A memo of the Subject on show, and one effect over it,** made only for a ward whose runes give a
 *   `ref` and that goes by a `show` or a presence's word. The memo is what makes the same Subject,
 *   still on show, no change: an effect runs again whenever what it reads does, whatever the answer,
 *   and a `ref` would run again on a Subject it has.
 * - **The effect's own cleanup is the refs' undoing.** Solid runs it before the next Subject's refs,
 *   and as the owner the ward was made under ends.
 * - **Once the Subject is on show:** the page's in the page by then, where Solid's own `ref` has it
 *   before. A page ward with no `show` has its binding run them as it mounts its element, its first
 *   target written, and undo them as it lets the element go, with nothing of their own made for them
 *   (`ward.ts`'s cheap `ref`, probe: behaviour-runes), until a presence takes it. A `show` ward's, and
 *   a taken one's, run after the flush that put the Subject on show, as an effect is. So within one
 *   flush the first kind's run before the second's, whatever their order on the page (the owner's yes,
 *   2026-11-30); a ward's own runes' are in the order they were given, either way.
 * - **Each `ref` is called as it is, and so is its undoing.** A signal either one reads as it runs is
 *   read once, and Solid reports it (`STRICT_READ_UNTRACKED`), as it reports one read in a `ref` of
 *   its own: the read won't update. The hooks called both under `untrack` at first, which kept a
 *   row's `ref` that read its `item` quiet, and kept as quiet a `ref` that meant to follow a signal
 *   and never would. A value read once on purpose is read outside the `ref`, or under `untrack`
 *   there, by whoever means it.
 * - **Wherever its Subject is on show.** The page's hooks call this in a browser alone, nothing being
 *   on show on a server, and once the page has settled (`ward.ts`'s `refsAtWork`), or as a presence
 *   takes a ward whose binding ran them till then; a Stage's as its ward is made, wherever its Stage
 *   runs, which needn't be a browser. What's made here takes none of Solid's hydration ids.
 * - **Nothing here writes a signal.** A memo derives, and an effect's callback calls the refs: what a
 *   `ref` writes is its own author's, from a listener.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as MutableRef from "effect/MutableRef"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, createMemo, onCleanup } from "solid-js"
import { CLIENT_ONLY } from "../solid-reactivity.ts"
import type { RuneRef } from "./rune.ts"

/** A `ref` of any rune's, whatever its Subject: its ward's hooks hand it the Subject it's typed for. */
export type AnyRef = RuneRef<never>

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

/** `refs` on a Subject, and what undoes them: what `attending` hands over from its first run. */
export interface Attended<Subject> {
  readonly subject: Subject
  readonly undo: () => void
}

/** Each of `refs` run on `subject` in turn, and what undoes them: what they gave back, in the reverse. */
export const refsRun = <Subject extends object>(refs: ReadonlyArray<AnyRef>, subject: Subject): (() => void) => {
  const undoings = Arr.filter(
    Arr.map(refs as ReadonlyArray<RuneRef<Subject>>, (ref) => ref(subject)),
    isUndoing,
  )
  return () => Arr.forEach(Arr.reverse(undoings), undo)
}

/**
 * `refs` run on what `subjectOnShow` gives, each time it gives another: the Subject its ward is on
 * while that's on show, and nothing while it's hidden or gone. Each `ref` in turn, and what they gave
 * back in the reverse once the Subject is on show no more.
 *
 * `already`, where they're on a Subject already, run there by its ward's mount (the cheap `ref`, `ward.ts`)
 * until a presence took the ward: kept, not run again, while that's the Subject on show, and undone once
 * it isn't. Undone too where the ward ends before this has run.
 */
export const attending = <Subject extends object>(refs: ReadonlyArray<AnyRef>, subjectOnShow: Accessor<Subject | undefined>, already: Option.Option<Attended<Subject>> = Option.none()): void => {
  if (Arr.isReadonlyArrayEmpty(refs)) return
  // Held till the effect's first run takes it.
  const handed = MutableRef.make(already)
  if (Option.isSome(already)) onCleanup(() => void Option.map(MutableRef.getAndSet(handed, Option.none()), undoAttended))
  const subject = createMemo(subjectOnShow, CLIENT_ONLY)
  createEffect(subject, (now) => onShowFrom(refs, MutableRef.getAndSet(handed, Option.none()), now), CLIENT_ONLY)
}

const undoAttended = <Subject>(attended: Attended<Subject>): void => attended.undo()

/**
 * `refs` on `now`, the Subject on show, and what undoes them: kept as they are where `handed` has them
 * on it already, else what `handed` has undone first. Nothing with nothing on show.
 */
const onShowFrom = <Subject extends object>(refs: ReadonlyArray<AnyRef>, handed: Option.Option<Attended<Subject>>, now: Subject | undefined): (() => void) | undefined =>
  Option.match(handed, {
    onNone: () => refsOn(refs, now),
    onSome: (was) =>
      Bool.match(now === was.subject, {
        onTrue: () => was.undo,
        onFalse: () => {
          was.undo()
          return refsOn(refs, now)
        },
      }),
  })

/** `refs` run on `now`, where something's on show. */
const refsOn = <Subject extends object>(refs: ReadonlyArray<AnyRef>, now: Subject | undefined): (() => void) | undefined => UndefinedOr.map(now, (subject) => refsRun(refs, subject))
