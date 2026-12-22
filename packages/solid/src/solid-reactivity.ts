/**
 * Solid 2's {@link Reactivity}, for the Solid-free modules the Solid 2 binding runs (#209), made
 * per ward under its owner.
 *
 * - A trigger's signal is written where Solid 2 allows a write: the flush gate's hooks, an effect's
 *   apply, an event. No internal signal is written in an owned scope but those that say why
 *   (`ownedWrite`, #257's audit; checked again in #618), among them a Variant child's registration, the gesture
 *   states a ward binds to its variant node at setup, a ward given its element in a component's body,
 *   a ward given its `.with()` props in a spread's run (#264), and two written in a cleanup, which
 *   Solid 2.0.5 counts as owned (#1163): a presence handle's `exiting` as its presence is torn down
 *   mid-exit, and an Atom's value `followAtom` follows as the ward the Atom reads is.
 * - A watch is an effect in a root of its own under the ward's owner, so it ends with the ward, or
 *   at its stop. Not under the computation it's made in: Solid 2 disposes a root with the
 *   computation it's made in (a 1.x root outlived it), and a `style` re-run must not end a Live
 *   value's watch. Nor detached: Solid 2 refuses a root with no owner inside an effect's apply,
 *   where a ward mounts.
 * - A scoped watch, one that lives as long as its ward, is an effect under the ward's owner itself, with
 *   no root and no stop: a re-run of the computation it's made in leaves it, as it leaves a root, and it
 *   ends as the ward's owner does.
 *
 * @module
 */
import * as Bool from "effect/Boolean"
import * as UndefinedOr from "effect/UndefinedOr"
import { createEffect, createMemo, createRoot, createSignal, createTrackedEffect, getOwner, type Owner, runWithOwner, type Setter, untrack } from "solid-js"
import type * as Reactivity from "@wardic/core/unstable/Reactivity"

/**
 * The options of every computation the binding makes (#209 PR 4a): transparent to Solid 2's
 * hydration ids. A memo or an effect otherwise takes its owner's next child id, and adopts the
 * server's serialized value while hydrating; the binding makes them on the client only (a server
 * ward is lean, ADR-0021), so the client's later ids would miss the server's markup.
 */
export const CLIENT_ONLY = { transparent: true } as const

/** A root's own owner. */
const ownerOfRoot = (): Owner | null => getOwner()

/**
 * An owner for what's made at a first call (#566), under the current one and disposed with it: made in a
 * maker's body, so a first call in a ref makes under it. Solid 2.0 runs a ref in its creating pass's
 * owner, the maker's own when its handle is given in the component that made it, and refuses a memo
 * or an effect made under that owner there. Client-only: it takes no hydration id.
 */
export const firstCallOwnerHere = (): Owner | null => createRoot(ownerOfRoot, CLIENT_ONLY)

/** An owner of {@link firstCallOwnerHere}'s, and what ends it sooner than the owner it's under does. */
export interface EndableOwner {
  readonly owner: Owner | null
  readonly end: () => void
}

/** {@link firstCallOwnerHere}, with what ends it sooner: a hooks ward's, a `layoutId` twin's, ended by the leaving ward that holds it. */
export const endableOwnerHere = (): EndableOwner => createRoot((end) => ({ owner: getOwner(), end }), CLIENT_ONLY)
/** {@link CLIENT_ONLY}, deferred: an effect that skips its first run. */
export const CLIENT_ONLY_DEFERRED = { transparent: true, defer: true } as const

/**
 * {@link CLIENT_ONLY} for a computation whose compute builds the value it returns, so it never
 * returns a promise: Solid 2 skips its check of each result's shape (`sync`, which it documents for
 * library code that returns sync values). Never for one that returns a value it was given, which an
 * app may make a promise of, and never for a waiter (`lifecycle.ts`), which returns one by design.
 */
// #618 (M2): a computation returning an object paid `handleAsync`'s probe each run (rc.20), 15-55 ns.
export const CLIENT_ONLY_SYNC = { transparent: true, sync: true } as const
/** {@link CLIENT_ONLY_SYNC}, deferred: an effect that skips its first run. */
export const CLIENT_ONLY_SYNC_DEFERRED = { transparent: true, sync: true, defer: true } as const

const SETTLED = { name: "onSettled", ...CLIENT_ONLY }

/**
 * `onSettled` for client-only code (#209 PR 4b): Solid 2's own, a tracked effect running `callback`
 * untracked once the render has settled, made {@link CLIENT_ONLY}. Solid's takes a hydration id,
 * and a server's `onSettled` takes the same one, but code that runs on the client only has no server
 * call to take it: the keys after it would miss the server's markup. A tracked effect's declared
 * options are only `name`; it passes them to its node, as every computation does, which reads
 * `transparent` (`@solidjs/signals` rc.15 to rc.18, dev and prod builds).
 */
export const onSettledClientOnly = (callback: () => void | (() => void)): void => createTrackedEffect(() => untrack(callback), SETTLED)

/** How many owners {@link withOwnIds} has made: each one's ids start with its own count, so no two give the same id. */
// Module state (#460, Q7): an id counter, only ever compared for distinctness.
let ownIds = 0

/**
 * `make` run under an owner that counts hydration ids of its own, so nothing made in it takes one of its
 * caller's: for what's made in a browser alone by code a server's page runs too, which can't be
 * {@link CLIENT_ONLY} there (a `show`'s memos, a list's rows, a wait), as a scene's are, made as a ward is
 * attached. One id the caller's owner hands out there, and every element after it asks the server for an
 * id it never wrote: Solid can't claim them, and the page is left with markup nothing drives. An owner
 * that's only transparent wouldn't do: what's made in it takes the ids of the nearest owner that counts.
 * Under the current owner, and disposed with it. Its ids start `wardic~`, as no id a server writes does.
 */
export const withOwnIds = <A>(make: () => A): A => createRoot(make, { id: `wardic~${ownIds++}~` })

/**
 * `read`, read untracked at each call: for a setting read as each animation starts (ADR-0029, #468),
 * often in an effect's apply, where Solid 2 reports a reactive read (STRICT_READ_UNTRACKED). A
 * `WardicConfig` prop from a signal is such a read: a one-time read, which this says. Allocates
 * nothing per call.
 */
export const untracked = <A>(read: () => A): (() => A) => () => untrack(read)

/**
 * Solid 2's `createSignal` of a value: a first value that's a function would make a derived signal, and
 * none of the binding-free modules' signals starts at one.
 */
const valueSignal = createSignal as unknown as <A>(value: A, options: { readonly ownedWrite: true }) => readonly [() => A, (next: () => A) => unknown]

/** Solid 2's memo under `owner`: client-only, `sync` where its options say so. */
// As the variant node made its own (#1124's 3b, Q8).
const memoIn =
  (owner: Owner | null): NonNullable<Reactivity.Reactivity["memo"]> =>
  (compute, options = {}) => {
    const base = Bool.match(options.sync === true, { onTrue: () => CLIENT_ONLY_SYNC, onFalse: () => CLIENT_ONLY })
    const made = UndefinedOr.match(options.equals, { onUndefined: () => base, onDefined: (equals) => ({ ...base, equals }) })
    return runWithOwner(owner, () => createMemo(compute, made))
  }

/** Solid 2's signal under `owner`, written where a ward's setup writes it, in a component's body: an owned scope, so said (#257's audit). */
const signalIn =
  (owner: Owner | null): NonNullable<Reactivity.Reactivity["signal"]> =>
  (initial) => {
    const [read, write] = runWithOwner(owner, () => valueSignal(initial, { ownedWrite: true }))
    return [read, (value) => void write(() => value)]
  }

/**
 * A trigger: a signal that's never the same. Written where a ward's own code tells it, an owned scope among
 * them, a ward made in a root and attached as its element is made there: so said. Its `notify` is a method,
 * called on it, so none is made for each trigger.
 */
// #1124's PR 4, the third speed pass (Q29): a closure a trigger, four a hooks ward, kept for its life.
class SolidTrigger implements Reactivity.Trigger {
  readonly track: () => undefined
  private readonly write: Setter<undefined>
  constructor() {
    const [track, write] = createSignal<undefined>(undefined, { equals: false, ownedWrite: true })
    this.track = track
    this.write = write
  }
  notify(): void {
    void this.write(undefined)
  }
}

const triggerOf = (): Reactivity.Trigger => new SolidTrigger()

/**
 * A watch in a root of its own under `owner`. What its `onChange` reads isn't followed, as a watch's never
 * is: read untracked, so said (Solid 2's dev build warns of a reactive read in an effect's apply).
 */
const watchIn =
  (owner: Owner | null): Reactivity.Reactivity["watch"] =>
  (accessor, onChange) =>
    runWithOwner(owner, () =>
      createRoot((dispose) => {
        createEffect(accessor, (value) => {
          untrack(() => onChange(value))
        }, CLIENT_ONLY_DEFERRED)
        return dispose
      }, CLIENT_ONLY))

/**
 * A watch under `owner` itself, no root of its own, ended with it: a ward's for its life. What its `onChange`
 * reads isn't followed, read untracked, as a watch's is.
 */
// #1124's PR 4, Q24: a root and its dispose a watch, kept for the ward's life, where nothing stops it sooner.
const watchScopedIn =
  (owner: Owner | null): Reactivity.ScopedWatch =>
  (accessor, onChange) => {
    runWithOwner(owner, () => {
      createEffect(accessor, (value) => {
        untrack(() => onChange(value))
      }, CLIENT_ONLY_DEFERRED)
    })
  }

/** Solid 2's reactive primitives, made under `owner`. */
export const reactivityIn = (owner: Owner | null): Reactivity.Reactivity => ({
  untrack,
  memo: memoIn(owner),
  signal: signalIn(owner),
  trigger: triggerOf,
  watch: watchIn(owner),
  watchScoped: watchScopedIn(owner),
})

/**
 * {@link reactivityIn}'s primitives, made under the owner current at each call: for what makes its memos
 * and signals at once, in its caller's owner, as a variant node does. One value, so a caller that makes
 * none, a plain node, allocates nothing.
 */
// #1124's 3b review (Q40): the variant node's, core's node made under each element's owner.
export const reactivityHere: Reactivity.Reactivity = {
  untrack,
  memo: (compute, options) => memoIn(getOwner())(compute, options),
  signal: (initial) => signalIn(getOwner())(initial),
  trigger: triggerOf,
  watch: (accessor, onChange) => watchIn(getOwner())(accessor, onChange),
}
