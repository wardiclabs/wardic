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
import type { Component } from "solid-js"
import { BatchGroup, BatchItem } from "./batch-reorder-group.tsx"
import { reorderElementsOf } from "./hooks/reorder-elements.tsx"
import type { ReorderElementTag, ReorderGroupComponentProps, ReorderItemComponentProps } from "./reorder.tsx"
import { w } from "./w.tsx"

const { Group, Item } = reorderElementsOf(w as unknown as Readonly<Record<string, Component<Record<string, unknown>>>>)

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
// ADR-0020; the Batch pair, ADR-0072 (#712).
export const Reorder = {
  Group: Group as <V, Tag extends ReorderElementTag = "ul">(props: ReorderGroupComponentProps<V, Tag>) => JSX.Element,
  Item: Item as <V, Tag extends ReorderElementTag = "li", C = {}>(props: ReorderItemComponentProps<V, Tag, C>) => JSX.Element,
  BatchGroup,
  BatchItem,
} as const
