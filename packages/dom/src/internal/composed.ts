// The trees a web component's elements sit in (#1172, ADR-0079). `parentElement` stops at a shadow root's top, skips
// a slot, and `contains` doesn't look into a shadow root, so a walk that should cross one steps here.
//
// The **Composed tree** is the tree as it's drawn: a shadow root's top element sits under the root's host, and an
// element slotted into an open shadow root under its `<slot>`. Geometry, scrolling and an event's path follow it, so
// the projection (#1167, through `measure.ts`, once its page has crossed a shadow root), the scroll walks and the
// input's checks step through it.
//
// No page-wide state: a walk here steps through shadow roots on every page, and pays one `shadowRoot` read a step.
import * as Predicate from "effect/Predicate"

/** The host of the shadow root whose top node is `node`, or null: a plain fragment's top, and the document's, have none. */
export const hostOf = (node: Node): Element | null => {
  const root = node.parentNode
  if (Predicate.isNull(root)) return null
  if (root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return null
  // A plain fragment has no host.
  const host = (root as Partial<ShadowRoot>).host
  if (Predicate.isUndefined(host)) return null
  return host
}

/**
 * `el`'s parent in the composed tree, the tree as it's drawn: its `parentElement`, except that slotted content's parent
 * is its `<slot>`, and a shadow root's top element's is its host. A closed shadow root's slots can't be read, so its
 * slotted content steps to the host.
 */
export const composedParentOf = (el: Element): HTMLElement | null => {
  const parent = el.parentElement
  if (Predicate.isNull(parent)) return hostOf(el) as HTMLElement | null
  // A host with an open shadow root draws each of its children at the slot it's assigned to.
  if (Predicate.isNull(parent.shadowRoot)) return parent
  const slot = el.assignedSlot
  if (Predicate.isNull(slot)) return parent
  return slot
}

/** Whether `outer` is `at` or above it in the composed tree. */
const composedFrom = (outer: Node, at: HTMLElement | null): boolean => {
  if (Predicate.isNull(at)) return false
  if (at === outer) return true
  return composedFrom(outer, composedParentOf(at))
}

/** Whether `inner` is `outer` or inside it in the composed tree, the tree as it's drawn: the DOM's yes, else a walk up from `inner`. */
export const composedContains = (outer: Node, inner: Node): boolean => {
  if (outer.contains(inner)) return true
  // Under one root, the document or a shadow root, the composed tree's answer is the DOM's: a walk that leaves the
  // root by a slot comes back to it at the slot's host, `inner`'s own ancestor.
  if (inner.getRootNode() === outer.getRootNode()) return false
  return composedFrom(outer, composedParentOf(inner as Element))
}
