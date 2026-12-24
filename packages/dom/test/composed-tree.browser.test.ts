// The composed tree's reads (#1167, `internal/measure.ts`): the tree as it's drawn, which the projection's walks step
// through once the page has crossed a shadow root.
//
// - MC1: `composedParentOf` steps from a shadow root's top element to its host, the root open or closed; from slotted
//   content to its slot in an open shadow root; past a closed shadow root's slot to the host; and elsewhere to the
//   `parentElement`. A plain fragment's top element has none.
// - MC2: once the page has crossed a shadow root, `contains` answers yes for an element in a shadow root inside
//   `outer`, and for slotted content under `outer` in its host's shadow root; no for elements outside `outer`.
// - MC3 (#1172): `shadowIncludingContains` (`internal/composed.ts`, what leaves the page with an element) answers yes
//   for an element in a shadow root inside `outer`, a closed one's too, and no for slotted content's host outside it;
//   for an element off the page under an `<a>`, whose `host` is its URL's, no, where it threw.
import { afterEach, describe, expect, it } from "vitest"
import { shadowIncludingContains } from "../src/internal/composed.ts"
import { composedParentOf, contains, crossedShadowRoot, noteCrossings } from "../src/internal/measure.ts"

const stages: Array<HTMLElement> = []
afterEach(() => {
  for (const el of stages.splice(0)) el.remove()
})

/** A `<div>` on the page, removed after the test. */
const stage = (): HTMLElement => {
  const el = document.createElement("div")
  document.body.append(el)
  stages.push(el)
  return el
}

/** A host in `parent` whose shadow root, `mode`, draws its light DOM in a `<slot>` inside a `<div>`. */
const hostIn = (parent: HTMLElement, mode: ShadowRootMode): { readonly host: HTMLElement; readonly top: HTMLElement; readonly slot: HTMLSlotElement } => {
  const host = document.createElement("div")
  parent.append(host)
  const root = host.attachShadow({ mode })
  root.innerHTML = "<div><slot></slot></div>"
  const top = root.firstElementChild as HTMLElement
  return { host, top, slot: top.firstElementChild as HTMLSlotElement }
}

describe("the composed tree (#1167)", () => {
  it("MC1: composedParentOf steps out of a shadow root to its host, into an open root's slot, and past a closed root's slot", () => {
    const page = stage()
    const open = hostIn(page, "open")
    const slotted = document.createElement("span")
    open.host.append(slotted)
    expect(composedParentOf(open.top), "an open root's top: its host").toBe(open.host)
    expect(composedParentOf(slotted), "slotted in an open root: its slot").toBe(open.slot)
    expect(composedParentOf(open.slot), "inside a shadow root: its parentElement").toBe(open.top)
    expect(composedParentOf(open.host), "in the document: its parentElement").toBe(page)

    const closed = hostIn(page, "closed")
    const hidden = document.createElement("span")
    closed.host.append(hidden)
    expect(composedParentOf(closed.top), "a closed root's top: its host").toBe(closed.host)
    expect(composedParentOf(hidden), "slotted in a closed root: its host").toBe(closed.host)

    const fragment = document.createDocumentFragment()
    const loose = document.createElement("div")
    fragment.append(loose)
    expect(composedParentOf(loose), "a fragment's top").toBeNull()
  })

  it("MC2: contains answers yes across a shadow root once the page has crossed one", () => {
    const page = stage()
    const outer = document.createElement("div")
    const beside = document.createElement("div")
    page.append(outer, beside)
    const { host, top } = hostIn(outer, "open")
    const slotted = document.createElement("span")
    host.append(slotted)
    noteCrossings(top, () => false)
    expect(crossedShadowRoot, "crossed").toBe(true)
    expect(contains(outer, top), "in a shadow root inside it").toBe(true)
    expect(contains(top, slotted), "slotted under it").toBe(true)
    expect(contains(beside, top), "in a shadow root outside it").toBe(false)
    expect(contains(top, outer), "above it").toBe(false)
    expect(contains(top, beside), "beside its host").toBe(false)
  })

  it("MC3: shadowIncludingContains steps out of shadow roots, open or closed, and never into a slot", () => {
    const page = stage()
    const outer = document.createElement("div")
    page.append(outer)
    const open = hostIn(outer, "open")
    const closed = hostIn(outer, "closed")
    expect(shadowIncludingContains(outer, open.top), "in an open shadow root inside it").toBe(true)
    expect(shadowIncludingContains(outer, closed.top), "in a closed one").toBe(true)
    const elsewhere = hostIn(page, "open")
    const slotted = document.createElement("span")
    elsewhere.host.append(slotted)
    expect(shadowIncludingContains(elsewhere.top, slotted), "slotted content: its host's, not its slot's").toBe(false)
    const link = document.createElement("a")
    link.href = "https://example.com/"
    const loose = document.createElement("span")
    link.append(loose)
    expect(shadowIncludingContains(outer, loose), "off the page under an <a>").toBe(false)
  })
})
