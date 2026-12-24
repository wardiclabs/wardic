// The trees a web component's elements sit in (#1172, ADR-0079). `parentElement` stops at a shadow root's top, skips
// a slot, and `contains` doesn't look into a shadow root, so a walk that should cross one steps here.
//
// The **Composed tree** is the tree as it's drawn: a shadow root's top element sits under the root's host, and an
// element slotted into an open shadow root under its `<slot>`. Geometry, scrolling and an event's path follow it, so
// the projection (#1167, through `measure.ts`, once its page has crossed a shadow root), the scroll walks and the
// input's checks step through it.
//
// The **Shadow-including tree** (the DOM standard's term) is what leaves the page with an element: a shadow root's top
// element sits under the root's host, and slotted content stays under its host, not its slot. Presence walks it for
// the wards a leaving child holds, since content slotted into a shadow root inside the child belongs to a host outside
// it, and stays on the page as the child goes.
//
// No page-wide state: a walk here steps through shadow roots on every page, and pays one `shadowRoot` read a step.
import * as Bool from "effect/Boolean"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"

/**
 * Whether `node` is a shadow root: a fragment with a host. A plain fragment has none, and an element off the page whose
 * top is an `<a>` has a `host` of another kind, its URL's.
 */
export const isShadowRoot = (node: Node): node is ShadowRoot =>
  Bool.and(node.nodeType === Node.DOCUMENT_FRAGMENT_NODE, Predicate.isNotUndefined((node as Partial<ShadowRoot>).host))

/** The host of the shadow root whose top node is `node`, or null: a plain fragment's top, and the document's, have none. */
export const hostOf = (node: Node): Element | null => {
  const root = node.parentNode
  if (Predicate.isNull(root)) return null
  if (Bool.not(isShadowRoot(root))) return null
  return (root as ShadowRoot).host
}

/** The shadow root `root` and those its host is in, innermost first, into `found`: none for a document. */
export const shadowRootsFrom = (root: Node, found: Array<ShadowRoot>): Array<ShadowRoot> => {
  if (Bool.not(isShadowRoot(root))) return found
  found.push(root as ShadowRoot)
  return shadowRootsFrom((root as ShadowRoot).host.getRootNode(), found)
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

/**
 * `el`'s parent in the shadow-including tree, what leaves the page with an element: its `parentElement`, and a shadow
 * root's top element's host. Slotted content's parent is its host, not its slot: it leaves with the host. It steps out
 * of a closed shadow root too, as an element can read its own root's host.
 */
export const shadowIncludingParentOf = (el: Element): Element | null => {
  const parent = el.parentElement
  if (Predicate.isNull(parent)) return hostOf(el)
  return parent
}

/**
 * Whether `inner` is `outer` or inside it in the shadow-including tree: the DOM's yes, else `inner` is in a shadow root
 * whose host is, open or closed.
 */
export const shadowIncludingContains = (outer: Node, inner: Node): boolean => {
  if (outer.contains(inner)) return true
  // The document, a plain fragment and an element off the page are no shadow root.
  const root = inner.getRootNode()
  if (Bool.not(isShadowRoot(root))) return false
  return shadowIncludingContains(outer, (root as ShadowRoot).host)
}

/**
 * `node` as a listener at `target` reads it as an event's target, the DOM's retargeting: out of each shadow root that
 * isn't `target`'s own or one `target` is inside, to its host.
 */
export const retargeted = (node: Node, target: Node): Node => {
  const root = node.getRootNode()
  if (Bool.not(isShadowRoot(root))) return node
  if (shadowIncludingContains(root, target)) return node
  return retargeted((root as ShadowRoot).host, target)
}

/**
 * Hands `visit` each element inside `el` in shadow-including tree order: an element, then what's in its open shadow
 * root, then its own children, `el`'s own shadow root first. A closed shadow root reads null from its host: what's in
 * it isn't visited.
 */
// Once per leaving child: one `shadowRoot` read an element.
export const eachShadowIncludingElement = (el: Element, visit: (inner: Element) => void): void => {
  inShadowRootOf(el, visit)
  Iter.forEach(el.getElementsByTagName("*"), (inner) => {
    visit(inner)
    inShadowRootOf(inner, visit)
  })
}

/** Hands `visit` what's in `el`'s open shadow root, in shadow-including tree order, if it has one. */
const inShadowRootOf = (el: Element, visit: (inner: Element) => void): void => {
  const root = el.shadowRoot
  if (Predicate.isNull(root)) return
  Iter.forEach(root.querySelectorAll("*"), (inner) => {
    visit(inner)
    inShadowRootOf(inner, visit)
  })
}
