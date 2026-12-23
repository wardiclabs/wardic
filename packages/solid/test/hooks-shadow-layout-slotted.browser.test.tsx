// Layout across shadow roots (#1167), slotted content alone: a page of its own, where no shadow root has been crossed
// before it. A `layout` ward in a host's light DOM is slotted under a plain scroller in the host's shadow root, which
// holds no ward, so only the ward's own slot tells the projection the page has a shadow root to walk through. SR1–SR4
// are `hooks-shadow-layout.browser.test.tsx`.
//
// - SR5: the slotted ward, measured again after the scroller in the shadow root scrolls, stays where it's scrolled to:
//   no flight back by the scroll amount.
import { domMax } from "@wardic/solid"
import { createSignal } from "solid-js"
import { describe, it } from "vitest"
import { makeWard } from "../src/hooks/index.ts"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"
import { renderInto, staysWhereScrolled } from "./shadow-layout.tsx"

// Every Feature at once, so a load doesn't delay the first animation.
const { createWard } = makeWard({ features: domMax })

describe("layout across shadow roots, slotted content alone (#1167)", () => {
  it("SR5: a layout ward slotted under a scroller in a shadow root with no ward stays where it's scrolled to", async () => {
    const [dep, setDep] = createSignal(0)
    const { host } = mount(() => null)
    const shadow = host.attachShadow({ mode: "open" })
    shadow.innerHTML = `
      <div data-part="scroller" style="width: 120px; height: 80px; overflow: auto">
        <div style="position: relative; height: 400px"><slot></slot></div>
      </div>`
    renderInto(host, () => {
      const item = createWard({ layout: true, layoutDependency: dep, style: { position: "absolute", top: "150px", left: "10px", width: "50px", height: "30px", background: "teal" } })
      return <div data-part="item" {...item} />
    })
    await settle()
    const scroller = shadow.querySelector<HTMLElement>('[data-part="scroller"]') as HTMLElement
    const item = host.querySelector<HTMLElement>('[data-part="item"]') as HTMLElement
    await staysWhereScrolled(scroller, item, () => setDep(1))
  })
})
