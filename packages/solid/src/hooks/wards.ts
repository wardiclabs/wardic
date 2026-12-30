/**
 * `createWards(list, ...runes)` and `createPresence(ward, value)` (probe: hooks-first): wards made by a
 * hook for what comes and goes, and not by the `<For>` or `<Show>` that renders them, so a ward
 * outlives its item's place on the page. No `<AnimatePresence>`.
 *
 * **`createWards`**: a ward for each item of a list. An item that leaves the list stays in what it
 * returns, at its index, until its ward's exit has landed; one that comes back first carries on from
 * where it is.
 *
 * ```tsx
 * function Posts(props: { posts: ReadonlyArray<{ title: string }> }) {
 *   const rows = createWards(() => props.posts, { initial: { opacity: 0 }, animate: { opacity: 1 } })
 *   return <For each={rows()}>{(row) => <li {...row}>{row.item.title}</li>}</For>
 * }
 * ```
 *
 * **`createPresence`**: one ward at a time, for a value that changes. Its motion is a ward's, made by
 * `createWard` as any other, and given first. The ward of the value that was leaves, and only once it
 * has gone does the new value's ward enter. A value of `undefined`, `null` or `false` shows nothing.
 *
 * ```tsx
 * const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
 * const shown = createPresence(panel, tab)
 * <Show when={shown()} keyed>{(tab) => <div {...panel}><Panel tab={tab} /></div>}</Show>
 * ```
 *
 * The ward given is what's spread, and `shown()` is the value on the page. It's the one ward
 * throughout: the presence takes it (`ward.ts`'s `takenOf`) and says when its value is on the page, so
 * it leaves as a `show` ward does, and the next value's element, a new one, enters afresh from its
 * `initial`. A sensor or a listener made on it hears every value's element.
 *
 * - **The list or the value** is an accessor; or `{ each, key, initial }` (`{ value, key }` for
 *   `createPresence`). Items match by identity, as `<For>`'s, or by `key` for items made again (a
 *   refetch). `initial: false`: the list's first rows have no entrance, and what comes later enters from
 *   its `initial`. A presence's ward says the same of itself, with `enter: false`: it's made before its
 *   presence is, and a ward decides how it starts as it's made.
 * - **Each ward** is `createWard({ show }, ...runes)`, its `show` whether its item is there, with `item`
 *   (reactive: the latest under its key, and the last once it has gone) and `index()` (its place among
 *   what's rendered).
 * - **A row that pops** (`pop` in its runes) is measured before the change that takes it out reaches
 *   the page, with every other row leaving then, as a presence measures its leavers ahead.
 * - **A function among the runes** is called for each row, with its `item` and `index`, and gives that
 *   row's rune.
 *
 * @module
 */
import { type PopAnchors, type PopBox, popBoxOf } from "@wardic/dom/unstable/PresenceController"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constFalse, constTrue, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, createMemo, createRoot, createSignal, DEV, getOwner, latest, runWithOwner, untrack } from "solid-js"
import { makePresenceHandle } from "../presence-handle.ts"
import { misuse } from "../diagnostics.ts"
import { isStageWard, PRESENCE_ON_THE_PAGE } from "../stage-on-the-page.ts"
import { type DragIn, type FitRune, type FitTaggedRune, isFunctionRune, type OnThePage, type AnyRune, type RuneIn, type RunesTaken, type TagIn } from "./rune.ts"
import type { Drags } from "./drag.ts"
import { coreAttached, coreElementOf, coreExitsWhen, coreLeftAtOnce, isCoreHookWard } from "./core-ward.ts"
import { type ExitEvent, type ExitEvents, exitsNow, type HookWard, type HookWardOf, leaveCommitted, leavesNow, letGo, popAnchorsFor, rowInLayout, type TaggedWard, takenOf, whenLeft } from "./ward.ts"

/** A list for `createWards`, with how its items match. */
export interface WardsSource<T> {
  /** The list. */
  readonly each: Accessor<ReadonlyArray<T>>
  /** What an item is matched by, when the list's items are made again; left out, the item itself. */
  readonly key?: ((item: T) => unknown) | undefined
  /** `false`: the rows of the first list have no entrance. */
  readonly initial?: false | undefined
  /**
   * `true`: while a row is leaving, a new item waits off the page, and comes once the last has gone:
   * a set swapped for another, the old rows leaving before the new ones enter (the gap grill's Q10).
   * `createPresence`'s, for a list. Left out, a new item enters at once, beside the rows leaving.
   */
  readonly wait?: boolean | undefined
}

/**
 * One value for `createWards`, as the list of what's on the page for it: the value now, and the one
 * it took the place of until that one has gone. Both are there at once, as a list's rows are, where a
 * `createPresence` has its value wait for the last to go.
 */
export interface WardsValue<T> {
  /** The value, `T` when there is one: `undefined`, `null` or `false` is nothing on the page. */
  readonly value: Accessor<T | undefined | null | false>
  /** What a value is matched by, when it's made again; left out, the value itself. */
  readonly key?: ((value: T) => unknown) | undefined
  /** `false`: the value there at first has no entrance. */
  readonly initial?: false | undefined
}

/** A value for `createPresence`, with how it's matched. */
export interface PresenceSource<T> {
  /** The value: `undefined`, `null` or `false` shows nothing. */
  readonly value: Accessor<T>
  /** What a value is matched by, when it's made again; left out, the value itself. */
  readonly key?: ((value: NonNullable<T>) => unknown) | undefined
}

/**
 * What a list or a presence on the page says of the layout around it: a Stage has no layout to move.
 * `<Presence>`'s `affectsLayout`.
 */
export interface AffectsLayout {
  /**
   * `false`: a `layout` element beside it moves at once as what it shows comes, pops and goes, where it
   * would move into the space by animation (the gap grill's Q14). Left out, or `true`, it animates.
   */
  readonly affectsLayout?: boolean | undefined
}

/**
 * What a list or a presence value on the page says of what leaves it, as `<Presence inert>` says it of its
 * children. A Stage's Subjects take no clicks or focus: it's the page's alone.
 */
export interface LeavesInert {
  /**
   * `true`: a row or a value that leaves is inert while its exit runs: it takes no clicks, which pass to what's
   * beneath it, no focus, and isn't read out. Shown again, it's as it was: an `inert` of the app's own stays.
   * Read as the list or the presence is made. Return the focus yourself, as a dialog does to its button.
   */
  // #1109.
  readonly inert?: boolean | undefined
}


/** What a row's function is handed: its item, and its place. */
export interface Row<T> {
  /** The row's item: the latest under its key, and its last once it has left the list. */
  readonly item: T
  /** Its place among the rows rendered, leaving ones counted. */
  readonly index: Accessor<number>
}

/** One row's ward. */
export type RowWard<T, Tag = undefined> = TaggedWard<Tag> & Row<T>

/** The tag one of a list's runes names: a function of the row's, as what it gives. */
type RowTagIn<X> = X extends (...args: never) => infer Gives ? TagIn<Gives> : TagIn<X>

/** The tag a list's runes `A` name, which its rows' spreads are typed for, read over them as one union as a ward's is (`TagGiven`): none where none does. */
export type RowTagGiven<A extends ReadonlyArray<unknown>> = [RowTagIn<A[number]>] extends [never] ? undefined : RowTagIn<A[number]>

/**
 * A rune for every row, or a function of each row that gives its rune, before any check: what a
 * hook of an app's own takes to pass on to a list. `P` is a rune where its wards are: the page's,
 * unless a Stage's hooks say theirs.
 */
export type RowRune<T, P = AnyRune> = P | ((row: Row<T>) => P)

/**
 * One of a list's runes as it's given, where `Taken` is: a function of the row checked by the rune it
 * gives, and anything else as a ward's own rune is ({@link FitRune}). So a key its ward doesn't take
 * is an error here that names it, in a constant and in what a row's function gives, and so is a
 * value its ward doesn't animate, by its name. A transition's keys are checked by name there too:
 * the checker itself has no error for what's extra inside a transition a function gives back.
 *
 * Before the rune's own type is known it's the plain {@link RowRune}, which is where a row's function
 * gets its `row` from and an editor a rune's keys: both are asked for first.
 */
export type FitRowRune<T, X, Taken extends RunesTaken> = unknown extends X
  ? RowRune<T, RuneIn<Taken>>
  : X extends (...args: never) => infer Gives
    ? (row: Row<T>) => FitTaggedRune<Gives, Taken>
    : FitTaggedRune<X, Taken>

/** The runes a list is given, each checked as {@link FitRowRune}. */
export type RowRunesGiven<T, A extends ReadonlyArray<unknown>, Taken extends RunesTaken> = { readonly [I in keyof A]: FitRowRune<T, A[I], Taken> }

/**
 * `createWards(list, ...runes)`, its rows' runes checked as a ward's are where `Taken` is: the page,
 * unless a Stage's hooks say theirs. Over a list, or over one value (`{ value }`): a row for the value
 * now, and one for the value it replaced until that has gone.
 *
 * One signature for both. With an overload for each, the checker told only the last one's error, and
 * a key a row's ward doesn't take read as the list not being a `{ value }`.
 */
export type HookWardsOf<Taken extends RunesTaken = OnThePage> = <T, A extends ReadonlyArray<unknown>>(
  source: Accessor<ReadonlyArray<T>> | (WardsSource<T> & AffectsLayout & LeavesInert) | (WardsValue<T> & AffectsLayout & LeavesInert),
  ...runes: RowRunesGiven<T, A, Taken>
) => Accessor<ReadonlyArray<RowWard<T, RowTagGiven<A>> & RowDragsGiven<A>>> & Leaving

/** Whether one of a list's runes gives a `drag`: a function of the row's, as what it gives (probe: behaviour-runes, Q20). */
type RowDragIn<X> = X extends (...args: never) => infer Gives ? DragIn<Gives> : DragIn<X>

/** The mark of rows that drag, where one of `A`'s runes gives a `drag` (Q20): a Stage's rows' too (the Stage round's Q15). */
export type RowDragsGiven<A extends ReadonlyArray<unknown>> = [RowDragIn<A[number]>] extends [never] ? unknown : Drags

/** `createPresence(ward, value)`: the value on the page, the one leaving until it has gone. */
export type HookPresenceOf = <T>(ward: HookWard, source: Accessor<T> | (PresenceSource<T> & AffectsLayout & LeavesInert)) => Accessor<NonNullable<T> | undefined> & Leaving

/**
 * What a list or a presence says of its own leaving (the gap grill's Q13), in a ward's words for its
 * own exit: `"exitStart"` as something starts to leave with nothing leaving before, and
 * `"exitComplete"` once the last of what was leaving has gone, rows that left together counted as one
 * leave. A row hears its own beside it, through its ward or a function rune.
 *
 * ```tsx
 * const rows = createWards(items, fade)
 * createEffect(rows.when("exitComplete"), () => restoreFocus())
 * ```
 */
export interface Leaving {
  /** The next `name`, from the call on. */
  next<E extends ExitEvent>(name: E): Promise<ExitEvents[E]>
  /** Every `name`, as a memo for an effect: pending until the first. */
  when<E extends ExitEvent>(name: E): Accessor<ExitEvents[E]>
  /** Every `name` from the call on, to `fn` as it's told, until the stop it returns: as a ward's `on`. */
  on<E extends ExitEvent>(name: E, fn: (value: ExitEvents[E]) => void): () => void
}

const VERSION_SIGNAL = { equals: false } as const

interface Kept<T> {
  readonly key: unknown
  readonly ward: RowWard<T>
  readonly dispose: () => void
  /** Where it was as it started to leave, measured before the list's change reached the page: its pop's place. */
  readonly popped: { box: PopBox | undefined; leaving: boolean }
  /** Whether it has been out of the list, whether it's leaving with no way back, and whether its exit has landed: it's the list's no longer. */
  readonly fate: { away: boolean; over: boolean; gone: boolean }
  /**
   * Whether it's shown, for whether its item is in the list now. Asked by its own ward and by the list,
   * in whichever order Solid runs them: the same answer either way.
   */
  readonly shownFor: (here: boolean) => boolean
}

/** How a list's rows are kept: how they match, whether the first have an entrance, and whether a new one waits. */
export interface Keeping<T> {
  readonly key: (item: T) => unknown
  readonly initial: false | undefined
  /** A new item stays out while a row is still leaving: one thing at a time, `createPresence`'s. */
  readonly waits: boolean
  /** `false`: its rows coming and going tell the layout projection nothing ({@link AffectsLayout}). */
  readonly affectsLayout?: boolean | undefined
  /** `true`: its rows are inert while they leave ({@link LeavesInert}). */
  readonly inert?: boolean | undefined
  /** What makes one item's ward, where a row's is made of its item: a Reorder group's item. Left out, `ward` for all. */
  readonly wardFor?: ((item: T) => HookWardOf) | undefined
}

/** A row's own rune: what a function among the runes gives of it, or the rune as it is. A Reorder list's row made by hand takes its runes so too (`createReorder`'s `row`). */
export const runeFor = <T>(rune: RowRune<T>, row: Row<T>): AnyRune => {
  if (Predicate.isFunction(rune)) return rune(row)
  return rune
}

/**
 * Whether a list's rune may give its rows a `show` of their own, over the list's: it does, written
 * plainly, or it's a function, of the row or of its ward, which may.
 */
const mayShow = <T>(rune: RowRune<T>): boolean => {
  if (Predicate.isFunction(rune)) return true
  if (isFunctionRune(rune)) return true
  return "show" in rune
}

/**
 * How a list measures a row that pops as it starts to leave: where its Subject is now, pinned by its
 * anchors. The page's measures its element ({@link popBoxNow}); a Stage's rows don't pop, so a Stage's
 * lists hand none, and carry none of the page's measuring.
 */
export type PopMeasure = (ward: unknown, anchors: PopAnchors) => PopBox | undefined

/** Whether two lists by key hold the same items under the same keys, whatever their order. */
const sameMembers = <T>(before: ReadonlyMap<unknown, T>, now: ReadonlyMap<unknown, T>): boolean =>
  before.size === now.size && !Iter.some(before, ([key, item]) => !now.has(key) || now.get(key) !== item)

/** The rows of `each`, a ward apiece from `ward`, a leaving one kept until its exit has landed, measured by `measure` as it pops. */
export const rowsOf = <T>(ward: HookWardOf, each: Accessor<ReadonlyArray<T>>, keeping: Keeping<T>, runes: ReadonlyArray<RowRune<T>>, measure: PopMeasure): Accessor<ReadonlyArray<RowWard<T>>> => {
  // Known once for the list: whether any of its rows can be hidden with its item still in the list.
  const ownShow = Arr.some(runes, mayShow)
  /** The function a row's ward is made by: the list's, or its item's own. */
  const makerOf = (item: T): HookWardOf => {
    const own = keeping.wardFor
    if (Predicate.isUndefined(own)) return ward
    return own(item)
  }
  /** What every row's ward takes of the list's own: where it was, if it pops, and no entrance for the first list's. */
  const listRune = (first: boolean, popped: Kept<T>["popped"]): AnyRune => {
    const own: { enter?: false; popBox: () => PopBox | undefined } = { popBox: () => popped.box }
    if (first && keeping.initial === false) own.enter = false
    return own
  }
  // Each row's place among the rows rendered, made once the rows are (below): none while the first are made.
  let positions: Accessor<ReadonlyMap<object, number>> | undefined
  // The first list's rows: made before anything has been rendered.
  let started = false
  // The rows' owner: a root made here, where the hook is called, so each row's own root is its child
  // and none is the component's. A row made under the component's owner would take one of its
  // hydration ids, at whatever moment the list is first read, and a server and a client read it at
  // different moments: every key after it would miss.
  const owner = createRoot(() => getOwner())
  /** The list's items by key, as it is now. */
  const present = createMemo(() => {
    const byKey = new Map<unknown, T>()
    Arr.forEach(each(), (item) => void byKey.set(keeping.key(item), item))
    return byKey
  })
  /**
   * The list's items by key, whatever their order: told as an item comes or goes, or a key's item is made again,
   * and not by a reorder, which tells none of the rows.
   */
  // #1186: each row's `show`, and a keyed row's item, read `present`, so a reorder re-ran every row's watch and
  // item to the same answer, a thousand rows' a thousand times.
  const members = createMemo(present, { equals: sameMembers })
  const kept = new Map<unknown, Kept<T>>()
  let order: ReadonlyArray<Kept<T>> = []
  // Whether a row has landed since the order was last read: it's still in it, marked gone.
  let landed = false
  // Written as a row's exit lands, from an effect's apply: the list is read again without it.
  const [dropped, drop] = createSignal(0, VERSION_SIGNAL)

  /** A row's item: the list's under its key, and the last one it had once it has left. */
  const itemOf = (key: unknown, first: T): Accessor<T> => {
    // Matched by identity, it's the item its row was made for, always: no memo follows the list for it.
    if (keeping.key === identity) return () => first
    let last = first
    return createMemo<T>(() => {
      const now = members()
      if (now.has(key)) last = now.get(key) as T
      return last
    })
  }

  /** A row for `key`, made at `startAt` among the rows: its ward under a root of its own, owned where the hook was called. */
  const rowFor = (key: unknown, first: T, inFirstList: boolean, startAt: number): Kept<T> =>
    runWithOwner(owner, () =>
      createRoot((dispose) => {
        const item = itemOf(key, first)
        // Its ward once it's made: read as the row is made, by its row's function or by what reads its
        // accessors for their Features, its place is where it's being made, the list's places not yet there.
        let ward: object | undefined
        // By its ward, not its key: an item back beside the row it left has two rows under one key.
        const index = (): number => {
          const places = positions
          if (Predicate.isUndefined(places) || Predicate.isUndefined(ward)) return startAt
          const at = places().get(ward)
          if (Predicate.isUndefined(at)) return -1
          return at
        }
        const row: Row<T> = {
          get item() {
            return item()
          },
          index,
        }
        const popped: Kept<T>["popped"] = { box: undefined, leaving: false }
        const fate: Kept<T>["fate"] = { away: false, over: false, gone: false }
        // Read late: its ward isn't made yet as its `show` is.
        let committed: () => boolean = constFalse
        let release: () => void = constVoid
        // An item that comes back while its row leaves turns the row round, unless what the row held as
        // it left has ended, the twins it handed home: those don't come back on its element. That row
        // goes on leaving, shown no more, and the list makes the item a row of its own. The new row's
        // twins are the ones on the page from then on, so the old row waits for no handover: it's gone
        // as its own exit lands, and doesn't lie unseen over the row that took its place.
        const shownFor = (here: boolean): boolean => {
          if (fate.over) return false
          if (!here) {
            fate.away = true
            return false
          }
          if (fate.away && committed()) {
            fate.over = true
            // After this read: it may be a memo's, and letting go writes.
            queueMicrotask(release)
            return false
          }
          fate.away = false
          return true
        }
        const given = runes.map((rune) => runeFor(rune, row))
        // Its item in the list. As its ward is made, as it is in flight (`latest`): a ward core's ward runs reads its
        // `show` as it's made, in the flush that brought the item, where the list's settled answer is still the last.
        // From then on as it's settled, so an update held by what it waits for, a navigation waiting on its page's
        // data, takes a row out only as it lands: the row stays shown, not leaving, until then (#1124).
        let making = true
        const show = (): boolean => {
          if (making) return shownFor(latest(members).has(key))
          return shownFor(members().has(key))
        }
        const made = makerOf(first)({ show }, ...given, listRune(inFirstList, popped))
        making = false
        ward = made
        // A row that comes later pushes what's after it; the first are laid out with the page.
        const affects = keeping.affectsLayout !== false
        const inert = keeping.inert === true
        if (!inFirstList || !affects || inert) rowInLayout(made, !inFirstList, affects, inert)
        // Whether a function rune is among its runes: what it made of its own is under this root, and
        // hears its row's end only if the root outlasts the flush that end is told in (below).
        const listens = Arr.some(given, isFunctionRune)
        const core = isCoreHookWard(made)
        committed = () => leaveCommitted(made)
        release = () => letGo(made)
        Object.defineProperty(made, "item", { get: item })
        Object.defineProperty(made, "index", { value: index })
        const entry: Kept<T> = { key, ward: made as unknown as RowWard<T>, dispose, popped, fate, shownFor }
        // Its exit landed: it leaves what's rendered, and its ward goes with it.
        const left = (): void => {
          // Hidden with its item still in the list isn't gone, unless it's the row that went on leaving.
          if (!fate.over && untrack(present).has(key)) return
          if (kept.get(key) === entry) kept.delete(key)
          // Left out by the list in the change that took its item out (`goneAtOnce`): its ward ends, and
          // nothing is written for the list, which has it out already.
          const already = fate.gone
          // Marked, not taken out of the order here: the list's next read leaves it out, once for
          // every row that landed with it. Filtered out one row at a time, a list's leaving grew
          // with the square of its rows.
          fate.gone = true
          if (!already) landed = true
          // Its exit's end is told while it can still be heard: its ward ends with this root. Where a
          // function rune is among its runes, the root ends once this flush is done, not in it: what
          // the rune made of its own, an effect over `ward.mounted()`, is under this root too, and ended
          // here it never ran for the end it was made to hear. One core's ward runs is told it's gone as its
          // `exitComplete` is told, which every listener of its own hears first (#1124).
          exitsNow(made)
          Bool.match(Bool.or(listens, core), { onTrue: () => queueMicrotask(dispose), onFalse: dispose })
          if (!already) drop(1)
        }
        // Told by its ward, in the effect that ward has already for whether it's mounted: a row had
        // one of its own for it. Watched here for a ward that tells no such thing, a Stage's.
        // Whether it ends as it goes, with nowhere to rest: what its `animate` and its `style` ask as
        // they're read. A row whose only `show` is the list's always does: hidden, its item has left
        // or it went on leaving. Asked each time, a row read whether it's mounted for its style as
        // it was made, and the list every row's item, where nothing of either is wanted while the
        // row is shown: a list's first frame cost a tenth more for it. One with a `show` of its own
        // may be hidden with its item still there, and rests and is hidden then: that one is asked.
        let ends: () => boolean = constTrue
        if (ownShow) ends = () => fate.over || !untrack(present).has(key)
        if (!whenLeft(made, left, ends)) {
          createEffect(
            () => made.mounted(),
            (mounted) => {
              if (mounted) return
              left()
            },
          )
        }
        return entry
      }),
    ) as Kept<T>

  // How many rows have gone at once, as their items left: what the list's own exits are told of, start
  // and end together, where no row stays to leave. Counted up only, so a reader compares it.
  let goneAtOnceCount = 0

  /**
   * A row gone in the change that took its item out: it has nowhere to leave to and nothing inside it
   * or following it to wait for (`leavesNow`). Left to its own effect, it was dropped by a write in the
   * flush that took its item out, and the list read again in that flush: Solid's tear.
   */
  const goneAtOnce = (entry: Kept<T>): void => {
    entry.fate.gone = true
    if (kept.get(entry.key) === entry) kept.delete(entry.key)
    goneAtOnceCount += 1
    // One core's ward runs that's on no element, its item gone before it was on the page (#1124's Q13 (b)): its
    // leave begins and lands at once, as a ward's with nothing to move, and its ward ends with its root, out of
    // the read that took its item out.
    if (isCoreHookWard(entry.ward)) {
      if (!coreAttached(entry.ward)) {
        queueMicrotask(() => {
          coreLeftAtOnce(entry.ward)
          entry.dispose()
        })
      }
    }
  }

  /** Whether `entry` is on its way out: its item out of the list, or back in it with a row of its own. */
  const leavingIn = (entry: Kept<T>, now: ReadonlyMap<unknown, T>): boolean => {
    if (entry.fate.gone) return false
    if (entry.fate.over) return true
    return !now.has(entry.key) && kept.get(entry.key) === entry
  }

  const rows = createMemo<ReadonlyArray<Kept<T>>>(() => {
    dropped()
    const now = present()
    // The rows that have landed leave the order here, once for all of them, before anything goes by
    // it: a row still leaving goes back by its place in the order, and a landed row left in it
    // moved every leaving row after it a place down the list.
    if (landed) {
      order = Arr.filter(order, (entry) => !entry.fate.gone)
      landed = false
    }
    // A row whose item is back, and which can't turn round: it's the list's no longer under that key,
    // so the item gets a row of its own below. It stays among the rows until it has gone.
    Iter.forEach(now.keys(), (key) => {
      const back = kept.get(key)
      if (Predicate.isNotUndefined(back) && !back.shownFor(true)) kept.delete(key)
    })
    // The rows this change takes out, measured now, while the page is still as it was and every one
    // of them is in the flow: each that pops is then pinned where it was, however many leave together
    // and whatever comes in beside them (a presence measures its leavers ahead the same way).
    Arr.forEach(order, (entry) => {
      const leaving = leavingIn(entry, now)
      const anchors = popAnchorsFor(entry.ward)
      if (leaving && !entry.popped.leaving && Predicate.isNotUndefined(anchors)) entry.popped.box = measure(entry.ward, anchors)
      if (!leaving) entry.popped.box = undefined
      entry.popped.leaving = leaving
    })
    const next: Array<Kept<T>> = []
    // Waiting: while a row is still leaving, a new item stays out, and comes once the last has gone.
    const held = keeping.waits && order.some((entry) => leavingIn(entry, now))
    const inFirstList = !started
    started = true
    Iter.forEach(now, ([key, item]) => {
      const known = kept.get(key)
      if (Predicate.isNotUndefined(known)) {
        next.push(known)
        return
      }
      if (held) return
      const startAt = next.length
      const made = untrack(() => rowFor(key, item, inFirstList, startAt))
      kept.set(key, made)
      next.push(made)
    })
    // The rows still leaving go back where they were, among the rows that stay. One with nowhere to
    // leave to and nothing to wait for goes at once, here.
    Arr.forEach(order, (entry, at) => {
      if (!leavingIn(entry, now)) return
      if (!leavesNow(entry.ward)) {
        goneAtOnce(entry)
        return
      }
      next.splice(Math.min(at, next.length), 0, entry)
    })
    order = next
    return next
  })
  // eslint-disable-next-line solid/reactivity -- made once, after the rows' memo it reads; `index` reads it late
  positions = createMemo(() => {
    const places = new Map<object, number>()
    Arr.forEach(rows(), (entry, at) => places.set(entry.ward, at))
    return places
  })
  // Its own exits (Q13): told as its rows leaving go from none to some, and back to none. Rows gone at
  // once with none leaving are a leave begun and ended together, as a ward's with nowhere to leave to.
  const { handle, events } = makePresenceHandle()
  const leavingNow = createMemo(
    () => {
      const now = present()
      return { leaving: Arr.filter(rows(), (entry) => leavingIn(entry, now)).length, goneAtOnce: goneAtOnceCount }
    },
    { equals: (a, b) => a.leaving === b.leaving && a.goneAtOnce === b.goneAtOnce },
  )
  let leavingBefore = 0
  let goneAtOnceBefore = 0
  createEffect(leavingNow, (now) => {
    const atOnce = now.goneAtOnce !== goneAtOnceBefore
    goneAtOnceBefore = now.goneAtOnce
    if (leavingBefore === 0 && (now.leaving > 0 || atOnce)) {
      events.exitStart()
      events.exiting(true)
    }
    if (now.leaving === 0 && (leavingBefore > 0 || atOnce)) {
      events.exiting(false)
      events.exitComplete()
    }
    leavingBefore = now.leaving
  })
  const list = createMemo<ReadonlyArray<RowWard<T>>>(() => rows().map((entry) => entry.ward))
  // eslint-disable-next-line solid/reactivity -- the accessor itself handed back, read where the app reads it
  return Object.defineProperties(list, { next: { value: handle.next }, when: { value: handle.when }, on: { value: handle.on } }) as unknown as Accessor<ReadonlyArray<RowWard<T>>> & Leaving
}

/** How a source's items are matched: by its `key`, or each by itself. */
const keyOf = <T>(key: ((item: T) => unknown) | undefined): ((item: T) => unknown) => {
  if (Predicate.isUndefined(key)) return identity
  return key
}

/** Where `ward`'s element is now, pinned by `anchors`, as a list on the page measures a row that pops: nowhere for one on none. */
export const popBoxNow: PopMeasure = (ward, anchors) => {
  const el = untrack(() => UndefinedOr.map(coreElementOf(ward), (element) => element()))
  if (Predicate.isUndefined(el)) return undefined
  return popBoxOf(el, anchors, undefined)
}

/**
 * `createWards` over a `createWard`: each row's ward is that function's, a row that pops measured by
 * `measure` (the page's {@link popBoxNow}). `Taken` is where its wards are, for its rows' types.
 */
export const hookWardsOf = <Taken extends RunesTaken = OnThePage>(ward: HookWardOf, measure: PopMeasure): HookWardsOf<Taken> => {
  const wards = <T>(source: Accessor<ReadonlyArray<T>> | (WardsSource<T> & AffectsLayout & LeavesInert) | (WardsValue<T> & AffectsLayout & LeavesInert), ...runes: ReadonlyArray<RowRune<T>>): Accessor<ReadonlyArray<RowWard<T>>> => {
    if (Predicate.isFunction(source)) return rowsOf(ward, source, { key: identity, initial: undefined, waits: false }, runes, measure)
    const affectsLayout = source.affectsLayout
    const inert = source.inert
    // One value: the list of it alone, so the value it replaces is a row that leaves beside the one that comes.
    if ("value" in source) return rowsOf(ward, listOfOne(source.value) as Accessor<ReadonlyArray<T>>, { key: keyOf(source.key), initial: source.initial, waits: false, affectsLayout, inert }, runes, measure)
    return rowsOf(ward, source.each, { key: keyOf(source.key), initial: source.initial, waits: source.wait === true, affectsLayout, inert }, runes, measure)
  }
  return wards as HookWardsOf<Taken>
}

/** Whether `value` is something to show: not `undefined`, `null` or `false`. */
export const isShown = <T>(value: T): value is NonNullable<T> => Predicate.isNotNullish(value) && value !== false

/** `value` as a list: itself alone, or nothing for `undefined`, `null` or `false`. */
const listOfOne =
  <T>(value: Accessor<T>): Accessor<ReadonlyArray<NonNullable<T>>> =>
  () => {
    const now = value()
    if (isShown(now)) return [now]
    return []
  }

const NOT_MADE =
  "createPresence(ward, value): its ward is one `createWard` made, with no `show` of its own, and not a list's row. Make a ward for the presence alone, and let the presence show it, not a `show`."

/** What's on the page: what its value is matched by, and the latest value seen under that. */
interface On<T> {
  readonly key: unknown
  last: T
  /** Whether it's leaving with no way back: its value came back after what it held had ended. */
  over?: boolean
}

/** A presence's source as its value, and what a value is matched by: itself, with no `key`. */
const sourceOf = <T>(source: Accessor<T> | PresenceSource<T>): { readonly value: Accessor<T>; readonly key: (value: NonNullable<T>) => unknown } => {
  if (Predicate.isFunction(source)) return { value: source, key: identity }
  if (Predicate.isUndefined(source.key)) return { value: source.value, key: identity }
  return { value: source.value, key: source.key }
}

/**
 * `createPresence(ward, value)`: one value on the page at a time, on the one ward given. A new value
 * waits for the last one's exit to land; then it takes its place, on an element of its own, which the
 * ward enters afresh. A value that comes back before its exit has landed turns the ward round.
 *
 * All of it is derived, as Solid 2 would have it: what's on the page is a memo of the value and of the
 * last exit to land, and the ward's word a memo of that. The one write is the landing itself, made
 * where the ward's own is, as it settles. An effect that set these one from another re-ran on its own
 * writes, and took two flushes for one landing.
 */
export const hookPresence: HookPresenceOf = <T>(given: HookWard, source: Accessor<T> | (PresenceSource<T> & AffectsLayout & LeavesInert)): Accessor<NonNullable<T> | undefined> & Leaving => {
  const taken = takenOf(given)
  // A scene's ward (the Stage round's Q21): development points at the scene's own presence.
  if (DEV && Predicate.isUndefined(taken) && isStageWard(given)) throw misuse("WARDIC_STAGE_SUBJECT_ON_THE_PAGE", PRESENCE_ON_THE_PAGE)
  if (Predicate.isUndefined(taken)) throw misuse("WARDIC_PRESENCE_WARD_HAS_SHOW", NOT_MADE)
  const { value, key } = sourceOf(source)
  const state = taken.state
  if (!Predicate.isFunction(source)) {
    if (source.affectsLayout === false) state.affectsLayout = false
    // #1109: inert while it leaves, its element given back as its value returns.
    if (source.inert === true) state.inert = true
  }
  /** The value now, as what would be on the page: none for `undefined`, `null` or `false`. */
  const wanted = (): On<NonNullable<T>> | undefined => {
    const now = value()
    if (isShown(now)) return { key: key(now), last: now }
    return undefined
  }
  // A value that isn't there as the page opens enters when it comes, whatever `enter: false` says of the first.
  if (Predicate.isUndefined(untrack(wanted))) taken.fresh()
  // The one whose exit has landed: what lets the next take its place.
  const [left, setLeft] = createSignal<On<NonNullable<T>> | undefined>(undefined)
  // Bumped a flush after a value that came back has been taken off the page: its turn to come on again.
  const [again, setAgain] = createSignal(0)
  /** What's on the page: the value there, until another's turn comes and its own exit has landed. */
  const on = createMemo<On<NonNullable<T>> | undefined>((last) => {
    again()
    const next = wanted()
    if (Predicate.isUndefined(last)) return next
    const same = Predicate.isNotUndefined(next) && next.key === last.key
    // The same value, made again or come back before its exit landed: it stays, and the ward turns
    // round on the element it's on. Unless what it held as it left has ended, the twins it handed
    // home: those don't come back on these elements, and it turned round to a backdrop with no view
    // in it. Decided once for this leave, whatever the ward says later.
    if (same && !last.over && !state.committed) return last
    if (same) last.over = true
    // Another value, or none, or the same one with no way back: what's on the page leaves, and whatever
    // comes after it enters afresh.
    taken.fresh()
    if (state.leaves()) {
      if (left() !== last) return last
      if (!state.followersLanded()) return last
    }
    // Gone: what comes next, this value again included, can turn round as any other.
    state.committed = false
    if (!same) return next
    // The same value again: off the page for a flush, so the `<Show>` it's rendered by, keyed by a value
    // it has already, makes it a new element. It comes back on the bump.
    queueMicrotask(() => setAgain((turn) => turn + 1))
    return undefined
  })
  /** The ward's word: whether the value on the page is the one wanted. False from the moment it starts to leave. */
  const shown = createMemo<boolean>(() => {
    const now = on()
    if (Predicate.isUndefined(now)) return false
    // Leaving with no way back: it isn't shown again, though its value is wanted again.
    if (now.over === true) return false
    const next = wanted()
    return Predicate.isNotUndefined(next) && next.key === now.key
  })
  // The ward tells when it's gone: its exit landed, and the twins it gave back flown home. The one
  // write a value's leaving makes, in the same call as the ward's own.
  state.gone = () => {
    if (untrack(shown)) return
    setLeft(untrack(on))
  }
  // eslint-disable-next-line solid/reactivity -- the accessor handed to the ward, which reads it where it's tracked
  taken.drive(shown)
  state.shown = shown
  // eslint-disable-next-line solid/reactivity -- an accessor, read where the ward's `mounted` is, which tracks it
  state.mounted = () => Predicate.isNotUndefined(on())
  // What's on the page is the value itself: one that takes another's place leaves `mounted` as it was.
  state.onPage = on
  const onThePage = createMemo(() => {
    const now = on()
    if (Predicate.isUndefined(now)) return undefined
    // The latest value under its key: one made again (a refetch) is shown without leaving, and is
    // what's shown still as it leaves.
    const latest = wanted()
    if (Predicate.isNotUndefined(latest) && latest.key === now.key) now.last = latest.last
    return now.last
  })
  // Its own exits (Q13) are its one ward's: the value leaving is that ward's to leave by.
  // eslint-disable-next-line solid/reactivity -- the accessor itself handed back, read where the app reads it
  return Object.defineProperties(onThePage, {
    next: { value: <E extends ExitEvent>(name: E) => given.next(name) },
    when: { value: exitsWhenOf(given) },
    on: { value: <E extends ExitEvent>(name: E, fn: (value: ExitEvents[E]) => void) => given.on(name, fn) },
  }) as unknown as Accessor<NonNullable<T> | undefined> & Leaving
}

/**
 * A presence's `when` of its ward's exits: heard on its ward's own, since the ward's own `when` takes no exits.
 * Its effect is the presence's, made where the presence is, whose component the leaving value doesn't end.
 * Pending on a server, where nothing leaves.
 */
const exitsWhenOf =
  (given: HookWard) =>
  <E extends ExitEvent>(name: E): Accessor<ExitEvents[E]> =>
    coreExitsWhen(given)(name) as Accessor<ExitEvents[E]>
