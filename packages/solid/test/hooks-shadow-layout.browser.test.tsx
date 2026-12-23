// Layout across shadow roots (#1167): the projection walks the composed tree, the tree as it's drawn. A shadow root's
// top steps out to its host, and slotted content steps into its `<slot>`, where `parentElement` stopped at the one and
// skipped the other. A ward in a shadow root here is drawn by a render root of its own, as a custom element draws its
// content, unless it leaves with a `<Presence>` child.
//
// - SR1: a `layout` child in a shadow root, inside a `layout` parent whose width animates 100 → 300, is drawn 40 px
//   wide every frame: corrected for its parent's scale.
// - SR2: a `layout` child in a host's light DOM, slotted into the host's shadow root and the animating `layout` parent
//   there, is drawn 40 px wide every frame.
// - SR3: a `layout` ward in a shadow root whose host is in a scrolled `layoutScroll` container, measured again after
//   the scroll, stays where it's scrolled to: no flight back by the scroll amount.
//
// SR5, a slotted ward under a scroller in a shadow root that holds no ward, is
// `hooks-shadow-layout-slotted.browser.test.tsx`: a page of its own, where no shadow root has been crossed before it.
import type { JSX } from "@solidjs/web"
import { domMax } from "@wardic/solid"
import { createSignal, flush } from "solid-js"
import { describe, expect, it } from "vitest"
import { makeWard } from "../src/hooks/index.ts"
import { raf, widthOf } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"
import { renderInto, staysWhereScrolled } from "./shadow-layout.tsx"

// Every Feature at once, so a load doesn't delay the first animation.
const { createWard } = makeWard({ features: domMax })

const SLOW = { type: "tween", duration: 0.6, ease: "linear" } as const

/** A `layout` parent whose width goes 100 → 300 px on `grown`, slow and linear, with `children` inside. */
const Parent = (props: { readonly grown: () => boolean; readonly children?: JSX.Element }): JSX.Element => {
  const width = (): string => `${String(100 + Number(props.grown()) * 200)}px`
  const parent = createWard({ layout: true, layoutDependency: () => props.grown(), transition: SLOW, style: { width, height: "80px", background: "#ccc", position: "relative" } })
  return <div data-part="parent" {...parent}>{props.children}</div>
}

/** A `layout` child, 40 px wide. */
const Child = (): JSX.Element => {
  const child = createWard({ layout: true, transition: SLOW, style: { width: "40px", height: "40px", background: "teal" } })
  return <div data-part="child" {...child} />
}

/** `child`'s drawn width each frame once `grow` is called, least and most. */
const widthsAsItGrows = async (child: HTMLElement, grow: () => void): Promise<{ readonly least: number; readonly most: number }> => {
  grow()
  flush()
  const widths: Array<number> = []
  for (let i = 0; i < 24; i++) {
    await raf()
    widths.push(widthOf(child))
  }
  return { least: Math.min(...widths), most: Math.max(...widths) }
}

describe("layout across shadow roots (#1167)", () => {
  it("SR1: a layout child in a shadow root inside an animating layout parent is drawn 40 px wide every frame", async () => {
    const [grown, setGrown] = createSignal(false)
    let inside!: HTMLElement
    mount(() => (
      <Parent grown={grown}>
        <div ref={(el: HTMLElement) => (inside = el)} />
      </Parent>
    ))
    const shadow = inside.attachShadow({ mode: "open" })
    renderInto(shadow, () => <Child />)
    await settle()
    const child = shadow.querySelector<HTMLElement>('[data-part="child"]') as HTMLElement
    const { least, most } = await widthsAsItGrows(child, () => setGrown(true))
    expect(least, "narrowest").toBeGreaterThan(38)
    expect(most, "widest").toBeLessThan(42)
  })

  it("SR2: a layout child slotted into an animating layout parent in its host's shadow root is drawn 40 px wide every frame", async () => {
    const [grown, setGrown] = createSignal(false)
    const { host } = mount(() => null)
    const shadow = host.attachShadow({ mode: "open" })
    renderInto(shadow, () => (
      <Parent grown={grown}>
        <slot />
      </Parent>
    ))
    renderInto(host, () => <Child />)
    await settle()
    const child = host.querySelector<HTMLElement>('[data-part="child"]') as HTMLElement
    const { least, most } = await widthsAsItGrows(child, () => setGrown(true))
    expect(least, "narrowest").toBeGreaterThan(38)
    expect(most, "widest").toBeLessThan(42)
  })

  it("SR3: a layout ward in a shadow root inside a scrolled layoutScroll container stays where it's scrolled to", async () => {
    const [dep, setDep] = createSignal(0)
    let inside!: HTMLElement
    const Scroller = (): JSX.Element => {
      const scroller = createWard({ layoutScroll: true, style: { position: "absolute", top: "0", left: "0", width: "120px", height: "80px", overflow: "auto" } })
      return (
        <div data-part="scroller" {...scroller}>
          <div style={{ position: "relative", height: "400px" }}>
            <div ref={(el: HTMLElement) => (inside = el)} style={{ position: "absolute", top: "150px", left: "10px" }} />
          </div>
        </div>
      )
    }
    const { host } = mount(() => <Scroller />)
    const shadow = inside.attachShadow({ mode: "open" })
    renderInto(shadow, () => {
      const item = createWard({ layout: true, layoutDependency: dep, style: { width: "50px", height: "30px", background: "teal" } })
      return <div data-part="item" {...item} />
    })
    await settle()
    const scroller = host.querySelector<HTMLElement>('[data-part="scroller"]') as HTMLElement
    const item = shadow.querySelector<HTMLElement>('[data-part="item"]') as HTMLElement
    await staysWhereScrolled(scroller, item, () => setDep(1))
  })
})
