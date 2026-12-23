// Layout across shadow roots on Solid 2 (#1167): the projection walks the composed tree, the tree as it's drawn. A
// shadow root's top steps out to its host, and slotted content steps into its `<slot>`, where `parentElement` stopped at
// the one and skipped the other. A ward in a shadow root here is put there by a `<Portal>` under the page's one
// `WardicProvider`: a render root of its own would make a provider of its own, and so a projection tree of its own.
//
// - SR1: a `layout` child in a shadow root, inside a `layout` parent whose width animates 100 → 300, is drawn 40 px
//   wide every frame: corrected for its parent's scale.
// - SR2: a `layout` child in a host's light DOM, slotted into the host's shadow root and the animating `layout` parent
//   there, is drawn 40 px wide every frame.
// - SR3: a `layout` ward in a shadow root whose host is in a scrolled `layoutScroll` container, measured again after
//   the scroll, stays where it's scrolled to: no flight back by the scroll amount.
//
// SR5, a slotted ward under a scroller in a shadow root that holds no ward, is `shadow-layout-slotted.browser.test.tsx`:
// a page of its own, where no shadow root has been crossed before it.
import { type JSX, Portal } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { wardic, WardicProvider } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import { createSignal, flush } from "solid-js"
import { describe, expect, it } from "vitest"
import { raf, widthOf } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"
import { staysWhereScrolled } from "./shadow-layout.tsx"

const SLOW = { type: "tween", duration: 0.6, ease: "linear" } as const

/** `children` drawn in the open shadow root of a `<div>` of their own, as a web component draws its content. */
const Shadowed = (props: { readonly children: JSX.Element }): JSX.Element => {
  const host = document.createElement("div")
  host.dataset.part = "shadow-host"
  const shadow = host.attachShadow({ mode: "open" })
  return (
    <>
      {host}
      <Portal mount={shadow}>{props.children}</Portal>
    </>
  )
}

/** A host whose shadow root draws `shadow`, and whose light DOM holds `children`, drawn at the shadow root's slots. */
const Slotted = (props: { readonly shadow: JSX.Element; readonly children: JSX.Element }): JSX.Element => {
  const host = document.createElement("div")
  host.dataset.part = "shadow-host"
  const shadow = host.attachShadow({ mode: "open" })
  return (
    <>
      {host}
      <Portal mount={shadow}>{props.shadow}</Portal>
      <Portal mount={host}>{props.children}</Portal>
    </>
  )
}

/** A `layout` parent whose width goes 100 → 300 px on `grown`, slow and linear, with `children` inside. */
const Parent = (props: { readonly grown: boolean; readonly children?: JSX.Element }): JSX.Element => (
  <wardic.div
    data-part="parent"
    layout
    layoutDependency={props.grown}
    transition={SLOW}
    style={{ width: Bool.match(props.grown, { onTrue: () => "300px", onFalse: () => "100px" }), height: "80px", background: "#ccc", position: "relative" }}
  >
    {props.children}
  </wardic.div>
)

/** A `layout` child, 40 px wide. */
const Child = (): JSX.Element => <wardic.div data-part="child" layout transition={SLOW} style={{ width: "40px", height: "40px", background: "teal" }} />

/** The open shadow root `host` draws, by the `<Shadowed>` or `<Slotted>` inside it. */
const shadowIn = (host: HTMLElement): ShadowRoot => host.querySelector<HTMLElement>('[data-part="shadow-host"]')!.shadowRoot!

/** `child` drawn 40 px wide each frame once `grow` is called: corrected for its parent's scale, not stretched with it. */
const staysFortyWide = async (child: HTMLElement, grow: () => void): Promise<void> => {
  grow()
  flush()
  const widths: Array<number> = []
  for (let i = 0; i < 24; i++) {
    await raf()
    widths.push(widthOf(child))
  }
  expect(Math.min(...widths), "narrowest").toBeGreaterThan(38)
  expect(Math.max(...widths), "widest").toBeLessThan(42)
}

describe("layout across shadow roots (#1167)", () => {
  it("SR1: a layout child in a shadow root inside an animating layout parent is drawn 40 px wide every frame", async () => {
    const [grown, setGrown] = createSignal(false)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Parent grown={grown()}>
          <Shadowed>
            <Child />
          </Shadowed>
        </Parent>
      </WardicProvider>
    ))
    await settle()
    const child = shadowIn(host).querySelector<HTMLElement>('[data-part="child"]')!
    await staysFortyWide(child, () => setGrown(true))
  })

  it("SR2: a layout child slotted into an animating layout parent in its host's shadow root is drawn 40 px wide every frame", async () => {
    const [grown, setGrown] = createSignal(false)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Slotted
          shadow={
            <Parent grown={grown()}>
              <slot />
            </Parent>
          }
        >
          <Child />
        </Slotted>
      </WardicProvider>
    ))
    await settle()
    const child = host.querySelector<HTMLElement>('[data-part="child"]')!
    await staysFortyWide(child, () => setGrown(true))
  })

  it("SR3: a layout ward in a shadow root inside a scrolled layoutScroll container stays where it's scrolled to", async () => {
    const [dep, setDep] = createSignal(0)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.div data-part="scroller" layoutScroll style={{ position: "absolute", top: "0", left: "0", width: "120px", height: "80px", overflow: "auto" }}>
          <div style={{ position: "relative", height: "400px" }}>
            <div style={{ position: "absolute", top: "150px", left: "10px" }}>
              <Shadowed>
                <wardic.div data-part="item" layout layoutDependency={dep()} style={{ width: "50px", height: "30px", background: "teal" }} />
              </Shadowed>
            </div>
          </div>
        </wardic.div>
      </WardicProvider>
    ))
    await settle()
    const scroller = host.querySelector<HTMLElement>('[data-part="scroller"]')!
    const item = shadowIn(host).querySelector<HTMLElement>('[data-part="item"]')!
    await staysWhereScrolled(scroller, item, () => setDep(1))
  })
})
