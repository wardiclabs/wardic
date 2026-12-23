// Layout across shadow roots on Solid 2 (#1167), slotted content alone: a page of its own, where no shadow root has
// been crossed before it. A `layout` ward in a host's light DOM is slotted under a plain scroller in the host's shadow
// root, which holds no ward, so only the ward's own slot tells the projection the page has a shadow root to walk
// through. SR1–SR3 are `shadow-layout.browser.test.tsx`.
//
// - SR5: the slotted ward, measured again after the scroller in the shadow root scrolls, stays where it's scrolled to:
//   no flight back by the scroll amount.
import { type JSX, Portal } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { wardic, WardicProvider } from "@wardic/solid"
import { createSignal } from "solid-js"
import { describe, it } from "vitest"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"
import { staysWhereScrolled } from "./shadow-layout.tsx"

/** A host whose shadow root holds a plain scroller, no ward, and draws `children`, its light DOM, at a slot inside it. */
const ScrollerPanel = (props: { readonly children: JSX.Element }): JSX.Element => {
  const host = document.createElement("div")
  host.dataset.part = "shadow-host"
  const shadow = host.attachShadow({ mode: "open" })
  shadow.innerHTML = `
    <div data-part="scroller" style="width: 120px; height: 80px; overflow: auto">
      <div style="position: relative; height: 400px"><slot></slot></div>
    </div>`
  return (
    <>
      {host}
      <Portal mount={host}>{props.children}</Portal>
    </>
  )
}

describe("layout across shadow roots, slotted content alone (#1167)", () => {
  it("SR5: a layout ward slotted under a scroller in a shadow root with no ward stays where it's scrolled to", async () => {
    const [dep, setDep] = createSignal(0)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <ScrollerPanel>
          <wardic.div data-part="item" layout layoutDependency={dep()} style={{ position: "absolute", top: "150px", left: "10px", width: "50px", height: "30px", background: "teal" }} />
        </ScrollerPanel>
      </WardicProvider>
    ))
    await settle()
    const scroller = host.querySelector<HTMLElement>('[data-part="shadow-host"]')!.shadowRoot!.querySelector<HTMLElement>('[data-part="scroller"]')!
    const item = host.querySelector<HTMLElement>('[data-part="item"]')!
    await staysWhereScrolled(scroller, item, () => setDep(1))
  })
})
