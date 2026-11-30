/**
 * `<Presence>` (probe: hooks-first): the hooks' one boundary, for what its author doesn't take away
 * themselves. A hook covers a thing whose coming and going its author writes (`show`, `createWards`,
 * `createPresence(ward, value)`): the ward is made where the decision is. A router's page, children
 * handed to a component, another library's component are ended by someone else, and everything made
 * inside them with it, so what keeps them on the page while they leave has to be above them.
 *
 * ```tsx
 * // The layout: a navigation ends the page it hands over.
 * <Presence pop>{props.children}</Presence>
 *
 * // A page: its motion is its own, a ward on its own root.
 * const page = createWard(fade)
 * <ul {...page}>…</ul>
 * ```
 *
 * A utility over {@link createPresenceScope}, and built from the hooks' public names alone, as an app
 * could write it (the gap grill's Q6, HU1): its props are the scope's options. A ward under it, a
 * hook's or a component's, leaves by its own `exit`.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import * as Predicate from "effect/Predicate"
import { untrack } from "solid-js"
import { createPresenceScope, type PresenceRef, type PresenceScope, type PresenceScopeOptions } from "./presence-scope.tsx"

/** {@link Presence}'s props: a presence scope's options, its children, and a `ref` for its exits. */
export type PresenceProps = PresenceScopeOptions & {
  readonly children?: JSX.Element
  /** Its exits, heard: a `createPresenceRef()` handle, or a callback handed the boundary's own. Read once. */
  readonly ref?: ((presence: PresenceRef) => void) | undefined
  /**
   * A scope made elsewhere, a module's for one: this boundary is its `within`, and its options are its
   * own, so the ones here go unread. Read once.
   *
   * ```tsx
   * // src/lib/pages.ts
   * export const pages = createPresenceScope({ pop: true })
   * // The layout:
   * <Presence scope={pages}>{props.children}</Presence>
   * ```
   */
  readonly scope?: PresenceScope | undefined
}

/** The scope a `<Presence>` is the boundary of: the one it's given, else one of its own, by its props. */
const scopeOf = (props: PresenceProps): PresenceScope => {
  const given = untrack(() => props.scope)
  if (Predicate.isNotUndefined(given)) return given
  return createPresenceScope(props)
}

/**
 * The boundary round what its author doesn't take away: each child that leaves stays until its
 * wards' exits have landed. See the module.
 *
 * @example
 * <Presence pop>{props.children}</Presence>
 */
export function Presence(props: PresenceProps): JSX.Element {
  const scope = scopeOf(props)
  const ref = untrack(() => props.ref)
  if (Predicate.isNotUndefined(ref)) ref(scope)
  // eslint-disable-next-line solid/reactivity -- its children read under the scope as they're made, which Solid tracks as any children
  return scope.within(() => props.children)
}
