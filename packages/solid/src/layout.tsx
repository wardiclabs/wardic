/**
 * The **Layout group** around a ward on Solid 2 (#209, ADR-0009, #432): the namespace its `layoutId`
 * goes in. A ward's own layout node is registered at its mount (`ward.tsx`, through dom's
 * `unstable/LayoutMember`). `<LayoutGroup>` is the hooks' utility over `createLayoutGroup` now (probe:
 * behaviour-runes, the scopes round's Q44): `hooks/group.tsx`, and the group itself `hooks/layout-group.tsx`.
 *
 * @module
 */
import * as Option from "effect/Option"
import { createContext, useContext } from "solid-js"

/**
 * The id of the **Layout group** around (#432): the namespace a `layoutId` made here goes in. `null`
 * for none: Solid 2 reads a context made with `undefined` as having no value, and throws outside a provider.
 */
const LayoutGroupContext = createContext<string | null>(null)

/** The id of the **Layout group** a ward made here is in (#432), or none. Internal. */
export const useLayoutGroupId = (): string | undefined => Option.getOrUndefined(Option.fromNullishOr(useContext(LayoutGroupContext)))

/** What provides a group's id to what's built under it: a layout group's `within`. Internal. */
export const LayoutGroupProvider = LayoutGroupContext
