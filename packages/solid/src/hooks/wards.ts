/**
 * `createWards(list, ...parts)` and `createPresence(ward, value)` (probe: hooks-first): wards made by a
 * hook for what comes and goes, and not by the `<For>` or `<Show>` that renders them, so a ward
 * outlives its item's place on the page. No `<AnimatePresence>`.
 *
 * **`createWards`**: a ward for each item of a list. An item that leaves the list stays in what it
 * returns, at its index, until its ward's exit has landed; one that comes back first carries on from
 * where it is.
 *
 * ```tsx
 * const rows = createWards(() => props.posts, { initial: { opacity: 0 }, animate: { opacity: 1 } })
 * <For each={rows()}>{(row) => <li {...row}>{row.item.title}</li>}</For>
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
 * The ward given is what's spread, and `shown()` is the value on the page. Underneath, each value
 * shown has a ward of its own, made of the parts the given one was made of, since each needs its own
 * element and its own entrance; the given ward forwards to the one whose value is showing (`ward.ts`'s
 * `redirect`). Throwaway code: a sensor or a listener made on the given ward reads the ward it
 * forwarded to as it was made, and doesn't follow the next value's.
 *
 * - **The list or the value** is an accessor; or `{ each, key, initial }` (`{ value, key, initial }`
 *   for `createPresence`). Items match by identity, as `<For>`'s, or by `key` for items made again (a
 *   refetch). `initial: false`: what's there at first has no entrance, and what comes later enters from
 *   its `initial`.
 * - **Each ward** is `createWard({ show }, ...parts)`, its `show` whether its item is there, with `item`
 *   (reactive: the latest under its key, and the last once it has gone) and `index()` (its place among
 *   what's rendered).
 * - **A row that pops** (`pop` in its parts) is measured before the change that takes it out reaches
 *   the page, with every other row leaving then, as a presence measures its leavers ahead.
 * - **A function among the parts** is called for each row, with its `item` and `index`, and gives that
 *   row's part.
 *
 * @module
 */
import { type PopBox, popBoxOf } from "@wardic/dom/unstable/PresenceController"
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo, createRoot, createSignal, getOwner, runWithOwner, untrack } from "solid-js"
import { sensedOf } from "../ward.tsx"
import type { Part } from "./part.ts"
import { type HookWard, type HookWardOf, partsOf, popAnchorsFor, redirect } from "./ward.ts"

/** A list for `createWards`, with how its items match. */
export interface WardsSource<T> {
  /** The list. */
  readonly each: Accessor<ReadonlyArray<T>>
  /** What an item is matched by, when the list's items are made again; left out, the item itself. */
  readonly key?: ((item: T) => unknown) | undefined
  /** `false`: the rows of the first list have no entrance. */
  readonly initial?: false | undefined
}

/** A value for `createPresence`, with how it's matched. */
export interface PresenceSource<T> {
  /** The value: `undefined`, `null` or `false` shows nothing. */
  readonly value: Accessor<T>
  /** What a value is matched by, when it's made again; left out, the value itself. */
  readonly key?: ((value: NonNullable<T>) => unknown) | undefined
  /** `false`: the value there at first has no entrance. */
  readonly initial?: false | undefined
}

/** What a row's function is handed: its item, and its place. */
export interface Row<T> {
  /** The row's item: the latest under its key, and its last once it has left the list. */
  readonly item: T
  /** Its place among the rows rendered, leaving ones counted. */
  readonly index: Accessor<number>
}

/** One row's ward. */
export type RowWard<T> = HookWard & Row<T>

/** A part for every row, or a function of each row that gives its part. */
export type RowPart<T> = Part | ((row: Row<T>) => Part)

/** `createWards(list, ...parts)`. */
export type HookWardsOf = <T>(source: Accessor<ReadonlyArray<T>> | WardsSource<T>, ...parts: ReadonlyArray<RowPart<T>>) => Accessor<ReadonlyArray<RowWard<T>>>

/** `createPresence(ward, value)`: the value on the page, the one leaving until it has gone. */
export type HookPresenceOf = <T>(ward: HookWard, source: Accessor<T> | PresenceSource<T>) => Accessor<NonNullable<T> | undefined>

const VERSION_SIGNAL = { equals: false, ownedWrite: true } as const

interface Kept<T> {
  readonly key: unknown
  readonly ward: RowWard<T>
  readonly dispose: () => void
  /** Where it was as it started to leave, measured before the list's change reached the page: its pop's place. */
  readonly popped: { box: PopBox | undefined; leaving: boolean }
}

/** How a list's rows are kept: how they match, whether the first have an entrance, and whether a new one waits. */
interface Keeping<T> {
  readonly key: (item: T) => unknown
  readonly initial: false | undefined
  /** A new item stays out while a row is still leaving: one thing at a time, `createPresence`'s. */
  readonly waits: boolean
}

/** The rows of `each`, a ward apiece from `ward`, a leaving one kept until its exit has landed. */
const rowsOf = <T>(ward: HookWardOf, each: Accessor<ReadonlyArray<T>>, keeping: Keeping<T>, parts: ReadonlyArray<RowPart<T>>): Accessor<ReadonlyArray<RowWard<T>>> => {
  /** What every row's ward takes of the list's own: where it was, if it pops, and no entrance for the first list's. */
  const listPart = (first: boolean, popped: Kept<T>["popped"]): Part => {
    const own: { enter?: false; popBox: () => PopBox | undefined } = { popBox: () => popped.box }
    if (first && keeping.initial === false) own.enter = false
    return own
  }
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
    for (const item of each()) byKey.set(keeping.key(item), item)
    return byKey
  })
  const kept = new Map<unknown, Kept<T>>()
  let order: ReadonlyArray<Kept<T>> = []
  // Written as a row's exit lands, from an effect's apply: the list is read again without it.
  const [dropped, drop] = createSignal(0, VERSION_SIGNAL)

  /** A row for `key`: its ward under a root of its own, owned where the hook was called. */
  const rowFor = (key: unknown, first: T, inFirstList: boolean): Kept<T> =>
    runWithOwner(owner, () =>
      createRoot((dispose) => {
        // Its item: the list's under its key, and the last one it had once it has left.
        let last = first
        const item = createMemo<T>(() => {
          const now = present()
          if (now.has(key)) last = now.get(key) as T
          return last
        })
        const index = (): number => positions().get(key) ?? -1
        const row: Row<T> = {
          get item() {
            return item()
          },
          index,
        }
        const popped: Kept<T>["popped"] = { box: undefined, leaving: false }
        const made = ward({ show: () => present().has(key) }, ...parts.map((part) => (Predicate.isFunction(part) ? part(row) : part)), listPart(inFirstList, popped))
        Object.defineProperty(made, "item", { get: item })
        Object.defineProperty(made, "index", { value: index })
        const entry: Kept<T> = { key, ward: made as RowWard<T>, dispose, popped }
        // Its exit landed: it leaves what's rendered, and its ward goes with it.
        createEffect(
          () => made.mounted(),
          (mounted) => {
            if (mounted) return
            if (untrack(present).has(key)) return
            kept.delete(key)
            order = order.filter((other) => other !== entry)
            dispose()
            drop(1)
          },
        )
        return entry
      }),
    ) as Kept<T>

  const rows = createMemo<ReadonlyArray<Kept<T>>>(() => {
    dropped()
    const now = present()
    // The rows this change takes out, measured now, while the page is still as it was and every one
    // of them is in the flow: each that pops is then pinned where it was, however many leave together
    // and whatever comes in beside them (a presence measures its leavers ahead the same way).
    for (const entry of order) {
      const leaving = !now.has(entry.key) && kept.has(entry.key)
      const anchors = popAnchorsFor(entry.ward)
      if (leaving && !entry.popped.leaving && Predicate.isNotUndefined(anchors)) {
        const el = untrack(() => sensedOf(entry.ward)?.element())
        entry.popped.box = Predicate.isUndefined(el) ? undefined : popBoxOf(el, anchors, undefined)
      }
      if (!leaving) entry.popped.box = undefined
      entry.popped.leaving = leaving
    }
    const next: Array<Kept<T>> = []
    // Waiting: while a row is still leaving, a new item stays out, and comes once the last has gone.
    const held = keeping.waits && order.some((entry) => !now.has(entry.key) && kept.has(entry.key))
    const inFirstList = !started
    started = true
    for (const [key, item] of now) {
      let entry = kept.get(key)
      if (Predicate.isUndefined(entry)) {
        if (held) continue
        entry = untrack(() => rowFor(key, item, inFirstList))
        kept.set(key, entry)
      }
      next.push(entry)
    }
    // The rows still leaving go back where they were, among the rows that stay.
    for (let at = 0; at < order.length; at++) {
      const entry = order[at] as Kept<T>
      if (now.has(entry.key)) continue
      if (!kept.has(entry.key)) continue
      next.splice(Math.min(at, next.length), 0, entry)
    }
    order = next
    return next
  })
  const positions = createMemo(() => {
    const places = new Map<unknown, number>()
    const list = rows()
    for (let at = 0; at < list.length; at++) places.set((list[at] as Kept<T>).key, at)
    return places
  })
  return createMemo<ReadonlyArray<RowWard<T>>>(() => rows().map((entry) => entry.ward))
}

/** `createWards` over a `createWard`: each row's ward is that function's. */
export const hookWardsOf =
  (ward: HookWardOf): HookWardsOf =>
  <T>(source: Accessor<ReadonlyArray<T>> | WardsSource<T>, ...parts: ReadonlyArray<RowPart<T>>) => {
    if (Predicate.isFunction(source)) return rowsOf(ward, source, { key: identity, initial: undefined, waits: false }, parts)
    return rowsOf(ward, source.each, { key: source.key ?? identity, initial: source.initial, waits: false }, parts)
  }

/** Whether `value` is something to show: not `undefined`, `null` or `false`. */
const isShown = <T>(value: T): value is NonNullable<T> => value !== undefined && value !== null && value !== false

/**
 * `source`'s value as a list of one, over the wards `ward` makes of `parts`: each new value's row waits
 * for the last one's to go. What a presence is underneath, whatever its wards are on: the page's
 * elements, or a Stage's Subjects (`stage.ts`).
 */
export const oneAtATime = <T>(ward: HookWardOf, source: Accessor<T> | PresenceSource<T>, parts: ReadonlyArray<RowPart<NonNullable<T>>>): Accessor<ReadonlyArray<RowWard<NonNullable<T>>>> => {
  const options: Partial<PresenceSource<T>> = Predicate.isFunction(source) ? {} : source
  const value = Predicate.isFunction(source) ? source : source.value
  const one = (): ReadonlyArray<NonNullable<T>> => {
    const now = value()
    if (isShown(now)) return [now]
    return []
  }
  return rowsOf(ward, one, { key: options.key ?? identity, initial: options.initial, waits: true }, parts)
}

const NOT_MADE = "createPresence(ward, value): its ward is one `createWard` made, and not a row's or another presence's."

/**
 * `createPresence` over the wards `ward` makes: a list of the one value, each new one waiting for the last
 * to go. Each value's ward is made of the parts `given` was made of, and `given` forwards to it while
 * its value is on the page.
 */
export const hookPresenceOf =
  (ward: HookWardOf): HookPresenceOf =>
  <T>(given: HookWard, source: Accessor<T> | PresenceSource<T>): Accessor<NonNullable<T> | undefined> => {
    const parts = partsOf(given)
    if (Predicate.isUndefined(parts)) throw new Error(NOT_MADE)
    const rows = oneAtATime(ward, source, parts)
    // The ward given is what's spread: it forwards to the ward of the value on the page, read as each
    // element is made, and untracked, so a spread already on the page never moves to the next one's.
    if (!redirect(given, () => untrack(rows)[0])) throw new Error(NOT_MADE)
    // One at a time: the value leaving, then the one that came.
    return () => rows()[0]?.item
  }
