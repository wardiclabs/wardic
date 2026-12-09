/**
 * `Reorder` (probe: hooks-first, the Reorder round's utilities): Motion's `Reorder.Group` and
 * `Reorder.Item` as the hooks' utilities over `createReorder` (`hooks/reorder-elements.tsx`), each group's
 * element `w`'s; the Batch pair as it was, parked with the `createBatch` rework (the gap grill's Q34).
 * Their props are the components' they replace, but the forms the round dropped (Q6): a group made with
 * `reorderGroup` given to `groupRef`, and an item made with `reorderItem` given to `wardRef`.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import * as Predicate from "effect/Predicate"
import type { Component } from "solid-js"
import { BatchGroup, BatchItem } from "./batch-reorder-group.tsx"
import { type ListMaker, type ReorderElements, reorderElementsOf } from "./hooks/reorder-elements.tsx"
import { createReorder } from "./hooks/reorder.ts"
import { fixed, rawElementWardOf } from "./hooks/ward.ts"
import { ITEM_BRINGS, type ReorderElementTag, type ReorderGripComponentProps, type ReorderGroupComponentProps, type ReorderItemComponentProps } from "./reorder.tsx"
import { w } from "./w.tsx"

/**
 * The two components, made at the first one's first use: nothing is made as the module loads, so an app
 * that renders the Batch pair alone doesn't ship them, as it shipped none of the components they
 * replace (the Reorder round's size: `s2-reorder-batch`).
 */
// Module state (#460, Q7): the components, the same for every group and item.
let made: ReorderElements | undefined
const elements = (): ReorderElements => {
  // Their lists `createReorder`'s, each item a plain ward of `list.item`'s behaviour (probe: behaviour-runes).
  // Their wards the hooks' maker without its module's default page, which `make-ward.ts` sets up as it
  // loads: imported here, it gave the whole main entry a page outside any provider. A list's row's maker,
  // as `createWards`' rows are made and as an item's was before: one no presence takes, which `wardWith` runs,
  // as the 2.x forms keep it (#1124's Q10 (b)). Bringing an item's
  // Features at once, as today's item did (`ITEM_BRINGS`): loaded as each row asked, a key pressed as the
  // list mounted came before the row's input, and its lift was missed (DG5).
  if (Predicate.isUndefined(made)) made = reorderElementsOf(w as unknown as Readonly<Record<string, Component<Record<string, unknown>>>>, createReorder as ListMaker, rawElementWardOf(fixed({ brings: ITEM_BRINGS })))
  return made
}

const Group = (props: Record<string, unknown>): JSX.Element => elements().Group(props)
const Item = (props: Record<string, unknown>): JSX.Element => elements().Item(props)
const Grip = (props: Record<string, unknown>): JSX.Element => elements().Grip(props)

/**
 * A list put in order by dragging its items, or from the keyboard: `Reorder.Group` and `Reorder.Item`.
 * Your app owns the order: the group takes it as `values`, and `onReorder` hands each new one back.
 * Motion's `Reorder`. A long list of items of one size reorders as one Batch: `Reorder.BatchGroup` and
 * `Reorder.BatchItem`.
 *
 * @example
 * <Reorder.Group values={items()} onReorder={setItems}>
 *   <For each={items()}>{(item) => <Reorder.Item value={item}>{item}</Reorder.Item>}</For>
 * </Reorder.Group>
 * @see https://wardic.dev/reference/solid/reorder/reorder
 */
// ADR-0020; the Batch pair, ADR-0072 (#712); the grip, probe: behaviour-runes (Q29).
// The three going at 3.0 are `@deprecated` until then (the 3.0 bar's Q10 and Q13); the Batch pair is the Batch round's.
export const Reorder = {
  /** @deprecated `<Reorder.Group>` goes at 3.0: `createReorder({ each, onReorder })` from `@wardic/solid/hooks`, spread on the list. */
  Group: Group as <V, Tag extends ReorderElementTag = "ul">(props: ReorderGroupComponentProps<V, Tag>) => JSX.Element,
  /** @deprecated `<Reorder.Item>` goes at 3.0: `list.item(value)`, a rune of the row's ward (`createReorder` from `@wardic/solid/hooks`). */
  Item: Item as <V, Tag extends ReorderElementTag = "li">(props: ReorderItemComponentProps<V, Tag>) => JSX.Element,
  /** @deprecated `<Reorder.Grip>` goes at 3.0: `createGrip(row)` from `@wardic/solid/hooks`, a rune of the grip's own ward. */
  Grip: Grip as <Tag extends ReorderElementTag = "button">(props: ReorderGripComponentProps<Tag>) => JSX.Element,
  BatchGroup,
  BatchItem,
} as const
