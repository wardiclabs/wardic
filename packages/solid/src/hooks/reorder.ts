/**
 * `createReorder(list)` (probe: hooks-first; behaviour-runes): a list its visitor drags into a new order,
 * or reorders from the keyboard, as one hook. It gives the list's group, spread on the list's element,
 * and `list.item(value)`, a behaviour rune for each item's row: the rows are the app's, plain
 * `createWard`s or `createWards`' rows (the behaviour-runes grill's Q3, Q10).
 *
 * ```tsx
 * const [items, setItems] = createSignal([{ name: "Linen" }, { name: "Wool" }])
 * const list = createReorder({ each: items, onReorder: setItems })
 * const rows = createWards(items, (row) => list.item(row.item), { whileDrag: { scale: 1.03 } })
 * <ul {...list}>
 *   <For each={rows()}>{(row) => <li {...row}>{row.item.name}</li>}</For>
 * </ul>
 * ```
 *
 * - **The list** is the app's: `each` is its order, and `onReorder` is handed the new one as an item
 *   is dragged past another or moved by the keys. Set the list from it.
 * - **`key`** is for a list the app makes again (a refetch, a store's copy): its items match by it, so an
 *   item made again keeps its place and its hold. Give the rows' `createWards` the same `key`.
 * - **`list.item(value)`** is a behaviour, a rune like any other (Q1, Q5): its row is a layout element,
 *   dragged along the group's axis, read at each drag's start (Q6), raised while it's held and until it
 *   lands (`lifted`, Q9), with the group's `touch-action`, and a tab stop for the keyboard reorder. What
 *   it does it does through `ward.drag` (`drag.ts`), which another library's reorder could listen to as
 *   well: nothing group-level is public (Q8).
 * - **The group's own** is what a Reorder group's is: `move(item, toIndex)`, its `axis()`, and `next`,
 *   `each` and `when` of `"holdStart"`, `"reorderEnd"` and `"holdEnd"`.
 * - **The list's Subject** moves by a ward of its own: give the ward the list as a rune beside its own,
 *   `createWard(fade, list)`, and spread that ward in the list's place. Alone, the list spreads as it is.
 *
 * It's the binding's `reorderGroup` underneath, a ref that carries its props already, as a ward is.
 *
 * @module
 */
import * as DomAnnouncer from "@wardic/dom/DomAnnouncer"
import type * as Box from "@wardic/core/Box"
import type * as CoreReorder from "@wardic/core/Reorder"
import * as Bool from "effect/Boolean"
import { constUndefined, constVoid } from "effect/Function"
import * as Match from "effect/Match"
import * as Option from "effect/Option"
import { isServer } from "@solidjs/web"
import { type Accessor, createEffect, createMemo, createSignal, onCleanup } from "solid-js"
import { type ReorderGroup, reorderGroup, type ReorderGroupConfigValues } from "../reorder.tsx"
import { CLIENT_ONLY, onSettledClientOnly } from "../solid-reactivity.ts"
import { type CarriedRune, carriedRune, createRune, type FunctionRuneOf } from "./rune.ts"

/** A list for `createReorder`: its order, and what's told of a new one. */
export interface ReorderSource<T> extends Omit<ReorderGroupConfigValues<T>, "values" | "onReorder"> {
  /** The list, in its order. Its items match by identity, or by `key`. */
  readonly each: Accessor<ReadonlyArray<T>>
  /** Handed the new order as an item is dragged past another, or moved by the keys: set the list from it. */
  readonly onReorder: (items: Array<T>) => void
  /**
   * What makes two items one, where the app makes its list again (a refetch, a store's copy): an item
   * made again keeps its place, its drag and its keyboard lift. Left out, items match by identity.
   */
  readonly key?: ((item: T) => unknown) | undefined
  /**
   * `false`: the rows made as the list mounts have no entrance, each item's behaviour giving it
   * `enter: false` until the list's first settle, a server's every one (the Reorder round's RW3, LI3).
   * `createWards`' rows take their own `initial`.
   */
  readonly initial?: false | undefined
}

/** What an item's behaviour gives its row: what `list.item(value)`'s rune is typed by. */
export interface ReorderItemGiven {
  readonly layout: true
  readonly drag: Accessor<true | "x" | "y">
  readonly lifted: Accessor<boolean>
  readonly ref: (subject: HTMLElement) => () => void
}

/** `list.item(value)`: an item's behaviour, a rune for its row. */
export type ReorderItemRune = FunctionRuneOf<ReorderItemGiven>

/**
 * What `createReorder` returns: the list's group, spread on its element, with `item(value)`, each item's
 * behaviour. A rune as it is too ({@link CarriedRune}): given to a ward beside its own runes,
 * `createWard(fade, list)`, it gives that ward the group's `ref` and style.
 */
export type ReorderList<T> = ReorderGroup<T> & CarriedRune & {
  /** `item`'s behaviour, a rune for its row: `createWard(list.item(item), ...)`, or a `createWards` row's. */
  readonly item: (item: T) => ReorderItemRune
}

/** `createReorder(list)`. */
export type HookReorderOf = <T>(source: ReorderSource<T>) => ReorderList<T>

/** An item's drag axis for its gesture's axis: a grid's `xy` is a free drag. Built once, at module load. */
const dragAxisFor: (axis: CoreReorder.Axis) => true | "x" | "y" = Match.type<CoreReorder.Axis>().pipe(
  Match.when("xy", (): true => true),
  Match.orElse((axis) => axis as "x" | "y"),
)

/**
 * A list its visitor reorders, by a drag or from the keyboard: the list's group, to spread on its
 * element, with `item(value)`, a behaviour rune for each item's row. See the module.
 *
 * @example
 * const [items, setItems] = createSignal([{ name: "Linen" }, { name: "Wool" }])
 * const list = createReorder({ each: items, onReorder: setItems })
 * const rows = createWards(items, (row) => list.item(row.item))
 * <ul {...list}>
 *   <For each={rows()}>{(row) => <li {...row}>{row.item.name}</li>}</For>
 * </ul>
 */
export const createReorder: HookReorderOf = <T>(source: ReorderSource<T>): ReorderList<T> => {
  // Each option read through the source where the group reads it, so one that changes is followed: a
  // component's props, `<Reorder.Group>`'s. `onReorder` as it is at each new order, and `key` once.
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
  // With `initial: false`, an item made before the list's first settle is the first list's, with no
  // entrance (RW3, LI3); on a server nothing settles, and every one is. Client-only, so it takes no
  // hydration id of the server's.
  let mounting = source.initial === false
  if (mounting) onSettledClientOnly(() => void (mounting = false))
  const item = (value: T): ReorderItemRune => itemOf(list, value, mounting)
  // Not enumerable, so a spread of the group never sees it, nor the mark that makes the list a rune.
  return carriedRune(Object.defineProperty(list, "item", { value: item })) as unknown as ReorderList<T>
}

/**
 * The instructions' id an item is described by, the group's (ADR-0037), derived, so its element is
 * rendered with it: the page's document's, until its Subject's own replaces it (an iframe's), and the
 * instructions element added by an effect that writes nothing. None on a server: it's the client's.
 */
const describedByOf = <T>(list: ReorderGroup<T>): { readonly describedBy: Accessor<string | undefined>; readonly seen: (subject: HTMLElement) => void } => {
  if (isServer) return { describedBy: constUndefined, seen: constVoid }
  const [document, setDocument] = createSignal<Document>(globalThis.document)
  const describedBy = createMemo(() => DomAnnouncer.instructionsIdOf(document(), list.instructions()), CLIENT_ONLY)
  createEffect(
    () => ({ doc: document(), text: list.instructions() }),
    ({ doc, text }) => DomAnnouncer.showInstructions(doc, text),
    CLIENT_ONLY,
  )
  return { describedBy, seen: (subject) => setDocument(DomAnnouncer.documentOf(subject)) }
}

/**
 * `value`'s behaviour in `list` (Q3): the group's item driver, fed from what the row's ward hears of its
 * drag (`ward.drag`), and the row given what an item is: a layout element, dragged along the group's
 * axis at each start, lifted while a keyboard lift holds it, with the group's `touch-action`, a tab stop
 * while the group's keyboard is on. Its handle is its row's box as its node measures it, registered as
 * it's made and let go as it ends.
 */
const itemOf = <T>(list: ReorderGroup<T>, value: T, unentered: boolean): ReorderItemRune =>
  createRune((ward) => {
    let shown: HTMLElement | undefined
    const [lifted, setLifted] = createSignal(false)
    const driver = list.controller.item(value, () => Option.fromUndefinedOr(shown), (on) => {
      setLifted(on)
    })
    // An item that ends mid-gesture gets no end sample: its end ends the gesture, and a lift.
    onCleanup(driver.dispose)
    const instructions = describedByOf(list)
    ward.drag.onSample(driver.onSample)
    ward.drag.onKey(driver.onKey, { describedBy: instructions.describedBy, tabStop: list.keyboard })
    ward.drag.onBlur(driver.onBlur)
    ward.drag.onPress(driver.onPress)
    const measured = ward.drag.measured()
    // Its box as core's group reads it, at every sample for every item: the same Option while the box is
    // the same one, so a drag's frames don't make one each.
    let lastBox: Box.Box | undefined
    let lastOption: Option.Option<Box.Box> = Option.none()
    const layoutBox = (): Option.Option<Box.Box> => {
      const box = measured.box()
      if (box !== lastBox) {
        lastBox = box
        lastOption = Option.fromUndefinedOr(box)
      }
      return lastOption
    }
    // Its lift's raise is its own `lifted`'s: the group's call to raise it does nothing more.
    onCleanup(driver.register({ layoutBox, dragOffset: measured.offset, layoutVersion: measured.version, setLifted: constVoid }))
    // Its drag's axis the group's, read at each start (Q6), and followed by its `touch-action`: none for
    // a grid's free drag, the other axis's panning for a column or a row, as the group's was.
    return {
      layout: true,
      drag: () => dragAxisFor(list.axis()),
      lifted,
      ...Bool.match(unentered, { onTrue: () => NO_ENTRANCE, onFalse: () => ({}) }),
      ref: (subject: HTMLElement) => {
        shown = subject
        instructions.seen(subject)
        return () => {
          if (shown === subject) shown = undefined
        }
      },
    }
  }) as unknown as ReorderItemRune

/** What an item made as a list with `initial: false` mounts gives its row: no entrance (RW3, LI3). */
const NO_ENTRANCE = { enter: false } as const
