/**
 * `<LayoutGroup>` (probe: behaviour-runes, the scopes round, the gap grill's Q44): a utility over
 * `createLayoutGroup`, built from the hooks' public names alone (HU1), as an app could write it. Its `id`
 * and `inherit` are read once, as it mounts; its `layoutDependency` is followed; what it's around is built
 * inside the group's `within`.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import { untrack } from "solid-js"
import { createLayoutGroup, type LayoutGroupOptions } from "./layout-group.tsx"

/** `<LayoutGroup>`'s props, as Solid 1's. */
export interface LayoutGroupProps {
  readonly children?: JSX.Element
  /**
   * An id put before every `layoutId` made under it: under `<LayoutGroup id="tabs">`, a
   * `layoutId="underline"` is `tabs-underline`, so two copies of a component that uses a `layoutId`
   * keep their own. Read once, as it mounts.
   */
  readonly id?: string | undefined
  /**
   * Whether it joins the id of the group it's in: `true` (the default) and `"id"` both do, making
   * `outer-inner`, or taking the outer id when it has none of its own; `false` starts afresh. Read
   * once, as it mounts.
   */
  // Motion's `true` also joins the outer group's re-measure, which every Measure pass here already is:
  // it reads the whole tree.
  readonly inherit?: LayoutGroupOptions["inherit"]
  /** A value whose change has every layout element measured again, for a change nothing else sees. */
  readonly layoutDependency?: unknown
}

/**
 * Puts an id before every `layoutId` made under it, so two copies of a component that uses a
 * `layoutId` keep their own: under `<LayoutGroup id="tabs">`, `layoutId="underline"` is
 * `tabs-underline`. Its `layoutDependency` has every layout element measured again when it changes.
 * Motion's `LayoutGroup`.
 *
 * A ward is in the group it's made under: one made in a component body, and given to an element
 * inside a `<LayoutGroup>` there, is outside it. Make it in a component under the group, or give it
 * the group as a rune (`createLayoutGroup`).
 *
 * @example
 * <LayoutGroup id="tabs">
 *   <Tabs />
 * </LayoutGroup>
 * @see https://wardic.dev/reference/solid/layout/layout-group
 */
export function LayoutGroup(props: LayoutGroupProps): JSX.Element {
  // Its id and `inherit`, read once as it mounts; its dependency read where the group follows it.
  const group = untrack(() => createLayoutGroup(props.id, { inherit: props.inherit, layoutDependency: () => props.layoutDependency }))
  // eslint-disable-next-line solid/reactivity -- read inside `within`'s JSX, where it tracks, as today's `{props.children}` was
  return group.within(() => props.children)
}
