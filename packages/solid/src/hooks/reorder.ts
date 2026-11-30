/**
 * `createReorder(list, ...runes)` (probe: hooks-first): a list its visitor drags into a new order, or
 * reorders from the keyboard, as one hook. `createWards` with a drag: it gives the list's own ward,
 * and a row for each item.
 *
 * ```tsx
 * const [items, setItems] = createSignal([{ name: "Linen" }, { name: "Wool" }])
 * const list = createReorder({ each: items, onReorder: setItems }, { whileDrag: { scale: 1.03 } })
 * <ul {...list}>
 *   <For each={list.rows()}>{(row) => <li {...row}>{row.item.name}</li>}</For>
 * </ul>
 * ```
 *
 * - **The list** is the app's: `each` is its order, and `onReorder` is handed the new one as an item
 *   is dragged past another or moved by the keys. Set the list from it.
 * - **`key`** is for a list the app makes again (a refetch, a store's copy): its items match by it, the
 *   rows' and the group's alike, so an item made again keeps its row and its hold. Left out, they match
 *   by identity.
 * - **What it returns** is the group, spread on the list's element, with `rows()`: a ward for each
 *   item, in the list's order, each with its `item` and its `index()`, as `createWards` gives. A row is
 *   a layout element the group drags along its axis, raised while it's held, and a tab stop for the
 *   keyboard reorder.
 * - **The runes** are every row's, and a function among them is called for each row, as a list's are.
 * - **Rows made by hand:** `list.row(item, ...runes)` in the app's own `<For>`, for runes that differ by
 *   item: the list's runes, then the item's own. `rows()` is made only once it's read.
 * - **The group's own** is what a Reorder group's is: `move(item, toIndex)`, its `axis()`, and
 *   `next`, `each` and `when` of `"holdStart"`, `"reorderEnd"` and `"holdEnd"`.
 * - **The list's Subject** moves by a ward of its own: give the ward the list as a rune beside its
 *   own, `createWard(fade, list)`, and spread that ward in the list's place. Alone, the list spreads
 *   as it is.
 *
 * It's the binding's `reorderGroup` and `reorderItem` underneath, which are refs that carry their
 * props already, as a ward is, with no context between them: the group is handed to each item. This
 * adds the rows, the runes and the name.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { identity } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, getOwner, runWithOwner, untrack } from "solid-js"
import { type ReorderGroup, reorderGroup, type ReorderGroupConfigValues, type ReorderItemConfig, reorderItemWith } from "../reorder.tsx"
import { onSettledClientOnly } from "../solid-reactivity.ts"
import { SLIM, type Ward, type WardConfig } from "../ward.tsx"
import type { PropKeys } from "./props.ts"
import { auto, fixed, type HookWardOf, rawWardOf } from "./ward.ts"
import { type CarriedRune, carriedRune, type OnThePage, type Rune } from "./rune.ts"
import { type Row, type RowRune, type RowRunesGiven, runeFor, rowsOf, type RowTagGiven, type RowWard } from "./wards.ts"

/** A list for `createReorder`: its order, and what's told of a new one. */
export interface ReorderSource<T> extends Omit<ReorderGroupConfigValues<T>, "values" | "onReorder"> {
  /** The list, in its order. Its items match by identity, or by `key`. */
  readonly each: Accessor<ReadonlyArray<T>>
  /** Handed the new order as an item is dragged past another, or moved by the keys: set the list from it. */
  readonly onReorder: (items: Array<T>) => void
  /**
   * What makes two items one, where the app makes its list again (a refetch, a store's copy): an item
   * made again keeps its row, its place, its drag and its keyboard lift, and the row's `item` is the
   * latest. Left out, items match by identity, as `<For>`'s do.
   */
  readonly key?: ((item: T) => unknown) | undefined
  /** `false`: the rows of the first list have no entrance. */
  readonly initial?: false | undefined
}

/**
 * What `createReorder` returns: the list's group, spread on its element, with a row for each item. A
 * rune as it is too ({@link CarriedRune}): given to a ward beside its own runes, `createWard(fade, list)`,
 * it gives that ward the group's `ref` and style, and the list's Subject moves by the ward.
 */
export type ReorderList<T, Tag = undefined> = ReorderGroup<T> & CarriedRune & {
  /**
   * A ward for each item, in the list's order: spread each on its item's Subject, the element its runes'
   * `tag` names. Made the first time it's read, so a list whose rows the app makes by hand makes none.
   */
  readonly rows: Accessor<ReadonlyArray<RowWard<T, Tag>>>
  /**
   * One item's row, made where it's rendered, for an app that makes its rows by hand: a ward of the
   * list's runes and then `runes`, the item's own (a rune one item alone has, a `<Reorder.Item>`'s
   * props). Made under the owner it's called in, an app's `<For>` row's, so it ends with what renders it.
   */
  readonly row: <A extends ReadonlyArray<unknown>>(item: T, ...runes: RowRunesGiven<T, A, OnThePage>) => RowWard<T, [RowTagGiven<A>] extends [undefined] ? Tag : RowTagGiven<A>>
}

/** `createReorder(list, ...runes)`: its rows' runes checked as a list's are, key by key, and its rows typed for their runes' `tag`. */
export type HookReorderOf = <T, A extends ReadonlyArray<unknown>>(source: ReorderSource<T>, ...runes: RowRunesGiven<T, A, OnThePage>) => ReorderList<T, RowTagGiven<A>>

/**
 * The two attributes a Reorder item's binding sets itself, for its keyboard reorder: the binding's
 * own list (`KEYBOARD_ATTRIBUTES`, `reorder.tsx`), which it doesn't export. Each takes its item's
 * own config's, a `tabindex` in its default's place and an `aria-describedby` before the group's
 * instructions.
 */
const KEYBOARD_ATTRIBUTES: ReadonlyArray<string> = ["tabindex", "aria-describedby"]

/** The rune a first list's row made by hand takes with `initial: false`: no entrance (RW3). */
const NO_ENTRANCE: ReadonlyArray<Rune> = [Object.freeze({ enter: false as const })]
/** None beside a row's own. */
const NONE: ReadonlyArray<Rune> = []

/**
 * `config` as its item's in the group: the hook's own config, joined from the row's runes, with
 * `item` as its value there. And with what those runes' `props` say of the item's two keyboard
 * attributes (`propKeys`), as the item's own config for them: so a rune's `tabindex` is the row's,
 * and what it's described by joins the group's.
 */
const itemConfigOf = <T>(config: WardConfig, item: T, propKeys: PropKeys): ReorderItemConfig<T> =>
  Object.defineProperties(config, {
    value: { value: item, enumerable: true },
    ...Rec.filter(propKeys, (_, name) => Arr.contains(KEYBOARD_ATTRIBUTES, name)),
  }) as unknown as ReorderItemConfig<T>

/**
 * A list its visitor reorders, by a drag or from the keyboard: the list's group, to spread on its
 * element, with `rows()`, a ward for each item to spread on that item's. See the module.
 *
 * @example
 * const [items, setItems] = createSignal([{ name: "Linen" }, { name: "Wool" }])
 * const list = createReorder({ each: items, onReorder: setItems }, { whileDrag: { scale: 1.03 } })
 * <ul {...list}>
 *   <For each={list.rows()}>{(row) => <li {...row}>{row.item.name}</li>}</For>
 * </ul>
 */
export const createReorder: HookReorderOf = <T>(source: ReorderSource<T>, ...runes: ReadonlyArray<RowRune<T>>): ReorderList<T> => {
  const { list, itemOf, key } = piecesOf(source, runes)
  const owner = getOwner()
  // The rows once they're read (the Reorder round's RW1): made the first time, under the hook's owner and
  // untracked, as they were made with the hook, so a list whose rows the app makes by hand makes none.
  // Every row's ward is its own item's (`wardFor`): the list's own maker is never called.
  let made: Accessor<ReadonlyArray<RowWard<T>>> | undefined
  const rows = (): ReadonlyArray<RowWard<T>> => {
    if (Predicate.isUndefined(made)) made = untrack(() => runWithOwner(owner, () => rowsOf<T>(rawWardOf(fixed(SLIM)), source.each, { key, initial: source.initial, waits: false, wardFor: itemOf }, runes)))
    return made()
  }
  // Not enumerable, so a spread of the group never sees it.
  return Object.defineProperty(list, "rows", { value: rows }) as ReorderList<T>
}

/** A Reorder list whose rows are all made by hand: its group, its `row` and the mark that makes it a rune, and no `rows()`. */
export type ReorderListByHand<T> = ReorderGroup<T> & CarriedRune & Pick<ReorderList<T>, "row">

/**
 * A list with no `rows()`, for one whose rows are all made by hand (`list.row`): `<Reorder.Group>`'s, the
 * main entry's. Its rows' code is `createReorder`'s alone, so an app of it doesn't ship it (the Reorder
 * round's size: `s2-reorder`). Not the hooks' export: the one thing the main entry's utility has that an
 * app building it doesn't (the owner's word).
 */
export const reorderListOf = <T>(source: ReorderSource<T>): ReorderListByHand<T> => piecesOf<T>(source, []).list

/** What a list is made of but its rows: the list, its group with its `row` and its mark; each item's ward; and how its items match. */
interface ListPieces<T> {
  readonly list: ReorderListByHand<T>
  readonly itemOf: (item: T) => HookWardOf
  readonly key: (item: T) => unknown
}

/** A list's pieces but its rows ({@link ListPieces}), of `source`, its rows' runes `runes`. */
const piecesOf = <T>(source: ReorderSource<T>, runes: ReadonlyArray<RowRune<T>>): ListPieces<T> => {
  // Each option read through the source where the group reads it, so one that changes is followed: a
  // component's props, `<Reorder.Group>`'s (the Reorder round's utilities). `onReorder` as it is at each
  // new order, and `key` once, as the group reads it.
  const list = reorderGroup<T>({
    values: source.each,
    onReorder: (items) => source.onReorder(items),
    key: source.key,
    get axis() {
      return source.axis
    },
    get keyboard() {
      return source.keyboard
    },
    get announcements() {
      return source.announcements
    },
    get instructions() {
      return source.instructions
    },
    get style() {
      return source.style
    },
  })
  /**
   * A row's ward: the group's item for `item`, of the config its runes join into. Its Features are a
   * hooks ward's (`auto`): what its config uses is asked for, and it hears its own events, `"ready"`
   * among them, where a row once had none (the Reorder round's RF3). What a Reorder item drags and
   * lays out by, the binding brings itself.
   */
  const itemOf = (item: T) =>
    rawWardOf(() => ({
      ...auto(),
      // With every internal the hooks gave its ward: the parent it follows, the tag a rune names (the gap
      // grill's Q22) as `Reorder.Item`'s `as`, what every ward they make tells them, and a function rune's
      // shared lifecycle (the Reorder round's RF1).
      make: (config, internal, propKeys): Ward => reorderItemWith(list, itemConfigOf(config, item, propKeys), internal),
    }))
  // Its rows match as its group's items do: by `key`, so an item made again keeps its row, or each by itself.
  const key = UndefinedOr.match(source.key, { onUndefined: () => identity, onDefined: identity })
  /** `item`'s place in the list now, found as the rows match theirs; -1 once it has left. */
  const indexOf = (item: T): number => Option.getOrElse(Arr.findFirstIndex(source.each(), (each) => key(each) === key(item)), () => -1)
  /** One item's row, made by hand where it's rendered: its own item's ward, of the list's runes and then its own, each function among them handed the row. */
  // With `initial: false`, a row made by hand before the hook's first settle is the first list's, and has no
  // entrance, as `rows()`'s first rows have none (the Reorder round's RW3). On a server nothing settles:
  // every row is the first list's there. Client-only, so it takes no hydration id of the server's.
  let mounting = source.initial === false
  if (mounting) onSettledClientOnly(() => void (mounting = false))
  const row = (item: T, ...own: ReadonlyArray<RowRune<T>>): RowWard<T> => {
    const handMade: Row<T> = { item, index: () => indexOf(item) }
    const given = Arr.map(Arr.appendAll(runes, own), (rune) => runeFor(rune, handMade))
    const ward = itemOf(item)(...given, ...Bool.match(mounting, { onTrue: () => NO_ENTRANCE, onFalse: () => NONE }))
    return Object.defineProperties(ward, { item: { value: item }, index: { value: handMade.index } }) as RowWard<T>
  }
  // Not enumerable, so a spread of the group never sees it, nor the mark that makes the list a rune.
  return { list: carriedRune(Object.defineProperty(list, "row", { value: row })) as unknown as ReorderListByHand<T>, itemOf, key }
}
