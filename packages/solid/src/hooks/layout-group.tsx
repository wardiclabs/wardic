/**
 * `createLayoutGroup(id, options)` (probe: behaviour-runes, the scopes round, the gap grill's Q44): a
 * **Layout group** as a value an app holds, a namespace for the `layoutId`s of its wards, so two copies
 * of a component that uses one keep their own. One value is two things:
 *
 * - **A rune.** Given to a ward, it puts that ward's `layoutId` in the group: a ward made in the same
 *   body as the group can't be inside its `within`, and takes it this way.
 * - **`within(build)`**, which builds `build()` in it: every ward made there, at any depth, is in it, as
 *   one under today's `<LayoutGroup>` is.
 *
 * ```tsx
 * function TabBar() {
 *   const tabs = createLayoutGroup("tabs")
 *   // This ward's `layoutId` is `tabs-underline`; and every ward made in `within` is in the group.
 *   const underline = createWard(tabs, { layoutId: "underline" })
 *   return (
 *     <nav>
 *       {tabs.within(() => <Tabs />)}
 *       <span {...underline} />
 *     </nav>
 *   )
 * }
 * ```
 *
 * The value is the only way into a group: no key names one. Its id is joined to the group around where
 * it's used, a ward's where that ward is made and `within`'s where it's called, as `inherit` says.
 * Page-only: a Stage's ward takes none.
 *
 * @module
 */
import { isServer, type JSX } from "@solidjs/web"
import type * as DomLayoutGroup from "@wardic/dom/unstable/LayoutGroup"
import * as Bool from "effect/Boolean"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo } from "solid-js"
import { LayoutGroupProvider, useLayoutGroupId } from "../layout.tsx"
import { useWardicProjection } from "../layout-projection.tsx"
import { CLIENT_ONLY, CLIENT_ONLY_DEFERRED } from "../solid-reactivity.ts"
import { type Group, idHere, keepGroup } from "./layout-group-of.ts"
import { type CarriedRune, createRuneWith, type PageOnly } from "./rune.ts"

/** How a layout group is made, beside its id. */
export interface LayoutGroupOptions {
  /**
   * Whether it joins the id of the group it's in: `true` (the default) and `"id"` both do, making
   * `outer-inner`, or taking the outer id when it has none of its own; `false` starts afresh.
   */
  readonly inherit?: DomLayoutGroup.LayoutGroupInherit | undefined
  /**
   * A value whose change has every layout element measured again, for a change nothing else sees: an
   * accessor, followed inside `within`, as `<LayoutGroup layoutDependency>` is.
   */
  readonly layoutDependency?: Accessor<unknown> | undefined
}

/** What a layout group carries beside its rune. */
export interface LayoutGroupApi {
  /** Builds `build()` in the group: every ward made there is in it. */
  readonly within: (build: () => JSX.Element) => JSX.Element
}

/** A layout group: a rune, the page's alone, that carries {@link LayoutGroupApi}. */
export type HookLayoutGroup = CarriedRune & PageOnly & LayoutGroupApi

const NO_OPTIONS: LayoutGroupOptions = {}

/**
 * Every layout element measured again as `dependency`'s value changes, from where it's called: today's
 * `<LayoutGroup layoutDependency>`'s. A server render has no projection system to re-measure (ADR-0021).
 * Not at mount: nodes measure themselves as they register.
 */
const remeasuredOn = (dependency: Accessor<unknown>): void => {
  if (isServer) return
  const projection = useWardicProjection()
  // Compared before it measures, as Motion's is: an effect never compares (#618).
  const value = createMemo(dependency, CLIENT_ONLY)
  createEffect(
    value,
    () => {
      projection.notify()
    },
    CLIENT_ONLY_DEFERRED,
  )
}

/** `build()` in `group`: today's `<LayoutGroup>`'s body, so its markup and hydration keys are the same. */
const withinOf =
  (group: Group, dependency: Accessor<unknown> | undefined) =>
  (build: () => JSX.Element): JSX.Element => {
    const outer = useLayoutGroupId()
    const id = idHere(group)
    if (Predicate.isNotUndefined(dependency)) remeasuredOn(dependency)
    // What it builds is read in JSX, where it tracks. A group that keeps the id around provides none,
    // so its markup and hydration keys are as they were (#432).
    return Bool.match(id === outer, {
      onTrue: () => <>{build()}</>,
      onFalse: () => <LayoutGroupProvider value={Option.getOrNull(Option.fromUndefinedOr(id))}>{build()}</LayoutGroupProvider>,
    })
  }

/**
 * A **Layout group**, `id` put before every `layoutId` in it: a rune for a ward made beside it, and
 * `within` for every ward made inside what it builds. With no `id`, it keeps the one around. See the module.
 */
export const createLayoutGroup = (id?: string, options: LayoutGroupOptions = NO_OPTIONS): HookLayoutGroup => {
  const group: Group = { id, inherit: options.inherit }
  const made = createRuneWith({}, { within: withinOf(group, options.layoutDependency) }) as unknown as HookLayoutGroup
  keepGroup(made, group)
  return made
}
