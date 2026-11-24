/**
 * `wards(source, ...parts)` (probe: hooks-first): a ward for each item of a list, made by the hook and
 * not by the `<For>` that renders them, so a ward outlives its item's place in the list. An item that
 * leaves the list stays in what `wards` returns, at its index, until its ward's exit has landed; one
 * that comes back first carries on from where it is. No `<AnimatePresence>`.
 *
 * ```tsx
 * const rows = wards(() => props.posts, { initial: { opacity: 0 }, animate: { opacity: 1 } })
 * <For each={rows()}>{(row) => <li {...row}>{row.item.title}</li>}</For>
 * ```
 *
 * - **`source`** is the list's accessor, or `{ each, key, mode, initial }`: items match by identity, as
 *   `<For>`'s, or by `key` for items made again (a refetch).
 * - **`mode`**: `"popLayout"` takes each leaving row out of the flow as it starts to leave, so the rows
 *   after it take its place at once (each row's ward's own `mode`); `"wait"` keeps a new item out of
 *   the list until every leaving row has gone, so a list of one switches one thing for another.
 * - **`initial: false`**: the rows of the first list start at their `animate`, with no entrance; a row
 *   that comes later enters from its `initial`.
 * - **Each ward** is `ward({ show }, ...parts)`, its `show` whether its item is in the list, with
 *   `item` (reactive: the latest item under its key) and `index()` (its place among what's rendered).
 * - **A function among the parts** is called for each row, with its `item` and `index`, and gives that
 *   row's part.
 *
 * @module
 */
import { type PopAnchors, type PopBox, popBoxOf } from "@wardic/dom/unstable/PresenceController"
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo, createRoot, createSignal, getOwner, runWithOwner, untrack } from "solid-js"
import { sensedOf } from "../ward.tsx"
import type { Part } from "./part.ts"
import type { HookWard, HookWardOf } from "./ward.ts"

/** A list for `wards`, with how its items match. */
export interface WardsSource<T> {
  /** The list. */
  readonly each: Accessor<ReadonlyArray<T>>
  /** What an item is matched by, when the list's items are made again; left out, the item itself. */
  readonly key?: ((item: T) => unknown) | undefined
  /** How a row leaves beside the others: popped out of the flow, or waited for before a new one comes. */
  readonly mode?: "popLayout" | "wait" | undefined
  /** `false`: the rows of the first list have no entrance. */
  readonly initial?: false | undefined
  /** Which edges a popped row is pinned by (Motion's `anchorX`, `anchorY`). */
  readonly anchorX?: "left" | "right" | undefined
  readonly anchorY?: "top" | "bottom" | undefined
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

/** `wards(source, ...parts)`. */
export type HookWardsOf = <T>(source: Accessor<ReadonlyArray<T>> | WardsSource<T>, ...parts: ReadonlyArray<RowPart<T>>) => Accessor<ReadonlyArray<RowWard<T>>>

const VERSION_SIGNAL = { equals: false, ownedWrite: true } as const

interface Kept<T> {
  readonly key: unknown
  readonly ward: RowWard<T>
  readonly dispose: () => void
  /** Where it was as it started to leave, measured before the list's change reached the page: its pop's place. */
  readonly popped: { box: PopBox | undefined; leaving: boolean }
}

/** `wards` over `ward`: each row's ward is that function's. */
export const hookWardsOf =
  (ward: HookWardOf): HookWardsOf =>
  <T>(source: Accessor<ReadonlyArray<T>> | WardsSource<T>, ...parts: ReadonlyArray<RowPart<T>>) => {
    const each = Predicate.isFunction(source) ? source : source.each
    const options: Partial<WardsSource<T>> = Predicate.isFunction(source) ? {} : source
    const keyOf: (item: T) => unknown = options.key ?? identity
    const waits = options.mode === "wait"
    /** What every row's ward takes of the list's own: its pop, its anchors, and no entrance for the first list's. */
    const pops = options.mode === "popLayout"
    const anchors: PopAnchors = { x: options.anchorX ?? "left", y: options.anchorY ?? "top" }
    const listPart = (first: boolean, popped: Kept<T>["popped"]): Part => {
      const own: { mode?: "popLayout"; anchorX?: "left" | "right"; anchorY?: "top" | "bottom"; enter?: false; popBox?: () => PopBox | undefined } = {}
      if (pops) {
        own.mode = "popLayout"
        own.popBox = () => popped.box
      }
      if (Predicate.isNotUndefined(options.anchorX)) own.anchorX = options.anchorX
      if (Predicate.isNotUndefined(options.anchorY)) own.anchorY = options.anchorY
      if (first && options.initial === false) own.enter = false
      return own
    }
    // The first list's rows: made before anything has been rendered.
    let started = false
    // The rows' owner: a root made here, where `wards` is called, so each row's own root is its child
    // and none is the component's. A row made under the component's owner would take one of its
    // hydration ids, at whatever moment the list is first read, and a server and a client read it at
    // different moments: every key after it would miss.
    const owner = createRoot(() => getOwner())
    /** The list's items by key, as it is now. */
    const present = createMemo(() => {
      const byKey = new Map<unknown, T>()
      for (const item of each()) byKey.set(keyOf(item), item)
      return byKey
    })
    const kept = new Map<unknown, Kept<T>>()
    let order: ReadonlyArray<Kept<T>> = []
    // Written as a row's exit lands, from an effect's apply: the list is read again without it.
    const [dropped, drop] = createSignal(0, VERSION_SIGNAL)

    /** A row for `key`: its ward under a root of its own, owned where `wards` was called. */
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
          const made = ward({ show: () => present().has(key) }, ...parts.map((each) => (Predicate.isFunction(each) ? each(row) : each)), listPart(inFirstList, popped))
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
      // of them is in the flow: each is then pinned where it was, however many leave together and
      // whatever comes in beside them (a presence measures its leavers ahead the same way).
      if (pops) {
        for (const entry of order) {
          const leaving = !now.has(entry.key) && kept.has(entry.key)
          if (leaving && !entry.popped.leaving) {
            const el = untrack(() => sensedOf(entry.ward)?.element())
            entry.popped.box = Predicate.isUndefined(el) ? undefined : popBoxOf(el, anchors, undefined)
          }
          if (!leaving) entry.popped.box = undefined
          entry.popped.leaving = leaving
        }
      }
      const next: Array<Kept<T>> = []
      // Waiting: while a row is still leaving, a new item stays out, and comes once the last has gone.
      const held = waits && order.some((entry) => !now.has(entry.key) && kept.has(entry.key))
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
    const list = createMemo<ReadonlyArray<RowWard<T>>>(() => rows().map((entry) => entry.ward))
    return list
  }
