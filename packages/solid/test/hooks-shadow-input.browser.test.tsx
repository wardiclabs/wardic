// Input across shadow roots (#1172), with the browser's own mouse and keyboard: a ward in a web component's shadow
// root, drawn by a render root of its own as a custom element draws its content, hears its presses and its focus as
// one in the light DOM does.
//
// - SI1: a `whileTap` ward in a shadow root, pressed and released over its centre, is told `tap`, not `tapCancel`.
// - SI2: the same ward, pressed and released on light-DOM content slotted into it, is told `tap`.
// - SI3: a `whileFocusWithin` ward in a shadow root: a Tab from one button slotted into it to the next tells no
//   `focusEnd`, and its look never heads back; a Tab out does both.
// - SI4: a ward in a shadow root whose focus is first read while focus is on a button slotted into it reads
//   `focusing({ within: true })` true: its watch begins with the focus already inside.
// - SI5: a Batch member in a shadow root that holds a `<slot>`: the pointer moving from the member's own content onto
//   content slotted into it keeps it hovered, with no `hoverEnd` between; moving off it ends the hover.
//
// A move between two elements in one shadow root never reaches the window: the DOM ends its path at the root, where its
// `relatedTarget` becomes the host, as its target does. Each test below moves between two elements in one open root.
//
// - SI6: a `whileFocus` ward: a Tab to it from a button beside it tells `focusStart` and turns `focusing()` on; a Tab
//   on to the next button tells `focusEnd`.
// - SI7: a `whileTap` ward tabbed to the same way: Enter tells `tap`, its keys heard from the focus.
// - SI8: a Reorder list: from the first row, a Tab to the second, Space lifts it, ArrowDown moves it a place down.
// - SI9: a Batch with `whileHover`: the pointer, come in from outside the component, moves from one member to the next;
//   the first's hover ends and the second's starts.
// - SI10: a Batch with `whileTap`, its members buttons: from the first, a Tab to the second, and Enter taps it.
//
// - SI11 (the review): a `whileTap` ward on a host, a custom element's, whose open shadow root holds the button that has
//   the focus: Enter taps it, as the host's own key, as it did before #1172. Its root's inside is its own.
import { createBatch, domMax } from "@wardic/solid"
import { createEffect, createSignal, For } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createReorder, createWards, makeWard, type Row } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, paintedReads, raf, until } from "./browser-helpers.ts"
import { centreOf, glide, mouse } from "./real-mouse.ts"
import { settle } from "./reorder-scene.tsx"
import { renderInto } from "./shadow-layout.tsx"

// Every Feature at once, so a load doesn't delay the first gesture.
const { createWard } = makeWard({ features: domMax })

type Ward = ReturnType<typeof createWard>

const hosts: Array<HTMLElement> = []
afterEach(() => {
  ;(document.activeElement as HTMLElement | null)?.blur()
  for (const host of hosts.splice(0)) host.remove()
})

/** A host on the page, 120 px in from its corner, and its open shadow root: removed after the test. */
const shadowHost = (): { readonly host: HTMLElement; readonly root: ShadowRoot } => {
  const host = document.createElement("div")
  host.style.cssText = "margin: 120px 0 0 120px"
  document.body.append(host)
  hosts.push(host)
  return { host, root: host.attachShadow({ mode: "open" }) }
}

/** Which of `names` `ward` is told first. */
const firstTold = (ward: Ward, names: ReadonlyArray<"tap" | "tapCancel">): Promise<string> =>
  Promise.race(names.map((name) => ward.next(name).then(() => name)))

const BOX = { width: "80px", height: "40px", background: "teal" } as const

const FAST = { type: "tween", duration: 0.15, ease: "linear" } as const

/** Tabs until `el` has the focus, the document's or its shadow root's: the first Tab may land on the test's own frame. */
const tabTo = async (el: Element): Promise<void> => {
  const focused = (): Element | null => (el.getRootNode() as unknown as DocumentOrShadowRoot).activeElement
  for (let i = 0; i < 8; i++) {
    if (focused() === el) return
    await commands.realKey("press", "Tab")
  }
  expect(focused(), "tabbed to it").toBe(el)
}

/** A block `width` by `height` px, of `background`. */
const blockOf = (width: number, height: number, background: string): HTMLElement => {
  const el = document.createElement("span")
  el.style.cssText = `display: block; width: ${width}px; height: ${height}px; background: ${background}`
  return el
}

/** Buttons named `names` in `host`'s light DOM, each slotted into its shadow root. */
const slottedButtons = (host: HTMLElement, names: ReadonlyArray<string>): ReadonlyArray<HTMLButtonElement> =>
  names.map((name) => {
    const button = document.createElement("button")
    button.textContent = name
    host.append(button)
    return button
  })

describe("input across shadow roots (#1172)", () => {
  it("SI1: a whileTap ward in a shadow root, pressed and released over its centre, is told tap", async () => {
    const { root } = shadowHost()
    let card!: Ward
    renderInto(root, () => {
      card = createWard({ whileTap: { opacity: 0.5 }, style: BOX })
      return <div data-card {...card} />
    })
    await raf()
    const el = root.querySelector<HTMLElement>("[data-card]")!
    const told = firstTold(card, ["tap", "tapCancel"])
    await mouse.down(centreOf(el))
    await mouse.up(centreOf(el))
    expect(await told).toBe("tap")
    await mouse.move({ x: 5, y: 5 })
  })

  it("SI2: a whileTap ward in a shadow root, pressed and released on content slotted into it, is told tap", async () => {
    const { host, root } = shadowHost()
    const slotted = document.createElement("span")
    slotted.style.cssText = "display: block; width: 60px; height: 30px; background: orange"
    host.append(slotted)
    let card!: Ward
    renderInto(root, () => {
      card = createWard({ whileTap: { opacity: 0.5 }, style: { padding: "10px", background: "teal", width: "fit-content" } })
      return (
        <div data-card {...card}>
          <slot />
        </div>
      )
    })
    await raf()
    const told = firstTold(card, ["tap", "tapCancel"])
    await mouse.down(centreOf(slotted))
    await mouse.up(centreOf(slotted))
    expect(await told).toBe("tap")
    await mouse.move({ x: 5, y: 5 })
  })

  it("SI3: a whileFocusWithin ward in a shadow root: a Tab between buttons slotted into it tells no focusEnd and never heads back", async () => {
    const { host, root } = shadowHost()
    const [first, second] = slottedButtons(host, ["first", "second"])
    const after = document.createElement("button")
    after.textContent = "after"
    document.body.append(after)
    hosts.push(after)
    let card!: Ward
    renderInto(root, () => {
      card = createWard({ initial: { opacity: 0.4 }, animate: { opacity: 0.4 }, whileFocusWithin: { opacity: 1 }, transition: FAST })
      return (
        <div data-card {...card}>
          <slot />
        </div>
      )
    })
    await raf()
    const el = root.querySelector<HTMLElement>("[data-card]")!
    const told: Array<string> = []
    card.on("focusStart", () => told.push("start"))
    card.on("focusEnd", () => told.push("end"))
    await tabTo(first!)
    await until(() => opacityOf(el) === 1, 2000, "lit by the Tab inside")
    await commands.realKey("press", "Tab")
    expect(document.activeElement, "on the second slotted button").toBe(second)
    const between = await paintedReads(() => opacityOf(el), 10)
    expect(Math.min(...between), "never headed back").toBe(1)
    expect(told, "one start, no end").toEqual(["start"])
    await commands.realKey("press", "Tab")
    expect(document.activeElement, "out, on the button after").toBe(after)
    await until(() => opacityOf(el) === 0.4, 2000, "back at rest")
    expect(told, "an end as focus leaves").toEqual(["start", "end"])
  })

  it("SI4: a ward whose focus is first read while a button slotted into it has the focus reads focusing({ within: true })", async () => {
    const { host, root } = shadowHost()
    const [inside] = slottedButtons(host, ["inside"])
    let card!: Ward
    renderInto(root, () => {
      card = createWard({ style: { padding: "10px" } })
      return (
        <div data-card {...card}>
          <slot />
        </div>
      )
    })
    await raf()
    await tabTo(inside!)
    // Its watch begins now, with the focus already inside.
    await until(() => card.focusing({ within: true }), 2000, "within from the start")
  })

  it("SI5: a Batch member in a shadow root stays hovered as the pointer moves from its own content onto content slotted into it", async () => {
    await mouse.move({ x: 5, y: 5 })
    const { host, root } = shadowHost()
    const slotted = blockOf(60, 30, "orange")
    host.append(slotted)
    const told: Array<string> = []
    renderInto(root, () => {
      const members = createBatch({ count: 1, initial: false, animate: () => ({ opacity: 1 }), whileHover: { opacity: 0.8 } })
      createEffect(members.when("hoverStart"), () => {
        told.push("start")
      })
      createEffect(members.when("hoverEnd"), () => {
        told.push("end")
      })
      return (
        <div {...members.at(0, { style: { width: "fit-content", padding: "10px", background: "teal" } })}>
          <span data-own style={{ display: "block", width: "60px", height: "30px", background: "navy" }} />
          <slot />
        </div>
      )
    })
    await raf()
    const own = root.querySelector<HTMLElement>("[data-own]")!
    await glide({ x: 5, y: 5 }, centreOf(own), 6)
    await until(() => told.length === 1, 2000, "hovered")
    await glide(centreOf(own), centreOf(slotted), 6)
    await paintedReads(() => undefined, 4)
    expect(told, "still hovered over the slotted content").toEqual(["start"])
    await glide(centreOf(slotted), { x: 5, y: 5 }, 6)
    await until(() => told.length === 2, 2000, "left")
    expect(told).toEqual(["start", "end"])
  })

  it("SI6: a whileFocus ward in a shadow root, tabbed to from a button beside it, is told focusStart, and focusEnd as focus moves on", async () => {
    const { root } = shadowHost()
    let card!: Ward
    renderInto(root, () => {
      card = createWard({ whileFocus: { opacity: 1 }, style: BOX })
      return (
        <>
          <button data-before>before</button>
          <div data-card tabindex="0" {...card} />
          <button data-next>next</button>
        </>
      )
    })
    await raf()
    const told: Array<string> = []
    card.on("focusStart", () => told.push("start"))
    card.on("focusEnd", () => told.push("end"))
    await tabTo(root.querySelector("[data-before]")!)
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the ward").toBe(root.querySelector("[data-card]"))
    await until(() => card.focusing(), 2000, "focusing")
    expect(told, "its focus").toEqual(["start"])
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the next button").toBe(root.querySelector("[data-next]"))
    await until(() => told.length === 2, 2000, "its blur")
    expect(told).toEqual(["start", "end"])
    expect(card.focusing(), "not focusing").toBe(false)
  })

  it("SI7: a whileTap ward in a shadow root, tabbed to from a button beside it, is told tap at Enter", async () => {
    const { root } = shadowHost()
    let card!: Ward
    renderInto(root, () => {
      card = createWard({ whileTap: { opacity: 0.5 }, style: BOX })
      return (
        <>
          <button data-before>before</button>
          <button data-card {...card}>card</button>
        </>
      )
    })
    await raf()
    let tapped = false
    void card.next("tap").then(() => {
      tapped = true
    })
    await tabTo(root.querySelector("[data-before]")!)
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the ward").toBe(root.querySelector("[data-card]"))
    await commands.realKey("press", "Enter")
    await until(() => tapped, 2000, "tapped by Enter")
  })

  it("SI8: a Reorder list in a shadow root: a Tab from the first row to the second, Space and ArrowDown move it", async () => {
    const { root } = shadowHost()
    const reorders: Array<string> = []
    renderInto(root, () => {
      const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d"])
      const list = createReorder({
        each: order,
        onReorder: (next) => {
          reorders.push(next.join(""))
          setOrder(next)
        },
      })
      const rows = createWards(order, (row: Row<string>) => list.item(row.item))
      return (
        <>
          <style>{".si-list{margin:0;padding:0;width:200px}.si-row{height:40px;list-style:none;background:#9cf}"}</style>
          <ul class="si-list" {...list}>
            <For each={rows()}>
              {(row) => (
                <li class="si-row" data-value={row.item} {...row}>
                  {row.item}
                </li>
              )}
            </For>
          </ul>
        </>
      )
    })
    await settle()
    const row = (value: string): HTMLElement => root.querySelector<HTMLElement>(`[data-value="${value}"]`)!
    await tabTo(row("a"))
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the second row").toBe(row("b"))
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await settle()
    expect(reorders, "moved a place down").toEqual(["acbd"])
    await commands.realKey("press", "Space")
    await settle()
  })

  it("SI9: a Batch in a shadow root: the pointer moving from one member to the next ends the first's hover and starts the second's", async () => {
    await mouse.move({ x: 5, y: 5 })
    const { root } = shadowHost()
    const told: Array<string> = []
    renderInto(root, () => {
      const members = createBatch({ count: 2, initial: false, animate: () => ({ opacity: 1 }), whileHover: { opacity: 0.8 } })
      createEffect(members.when("hoverStart"), ({ i }) => {
        told.push(`start ${i}`)
      })
      createEffect(members.when("hoverEnd"), ({ i }) => {
        told.push(`end ${i}`)
      })
      return (
        <div style={{ display: "flex" }}>
          <div data-member="0" {...members.at(0, { style: BOX })} />
          <div data-member="1" {...members.at(1, { style: BOX })} />
        </div>
      )
    })
    await raf()
    const member = (i: number): HTMLElement => root.querySelector<HTMLElement>(`[data-member="${i}"]`)!
    await glide({ x: 5, y: 5 }, centreOf(member(0)), 6)
    await until(() => told.length === 1, 2000, "the first hovered")
    await glide(centreOf(member(0)), centreOf(member(1)), 6)
    await until(() => told.length === 3, 2000, "the second hovered")
    expect(told).toEqual(["start 0", "end 0", "start 1"])
    await glide(centreOf(member(1)), { x: 5, y: 5 }, 6)
    await until(() => told.length === 4, 2000, "left")
  })

  it("SI10: a Batch in a shadow root: from one member, a Tab to the next, and Enter taps it", async () => {
    const { root } = shadowHost()
    const tapped: Array<number> = []
    renderInto(root, () => {
      const members = createBatch({ count: 2, initial: false, animate: () => ({ opacity: 1 }), whileTap: { opacity: 0.8 } })
      createEffect(members.when("tap"), ({ i }) => {
        tapped.push(i)
      })
      return (
        <div style={{ display: "flex" }}>
          <button data-member="0" {...members.at(0, { style: BOX })}>0</button>
          <button data-member="1" {...members.at(1, { style: BOX })}>1</button>
        </div>
      )
    })
    await raf()
    const member = (i: number): HTMLElement => root.querySelector<HTMLElement>(`[data-member="${i}"]`)!
    await tabTo(member(0))
    await commands.realKey("press", "Tab")
    expect(root.activeElement, "on the second member").toBe(member(1))
    await commands.realKey("press", "Enter")
    await until(() => tapped.length === 1, 2000, "tapped by Enter")
    expect(tapped).toEqual([1])
  })

  it("SI11: a whileTap ward on a host whose shadow root holds the focused button is told tap at Enter", async () => {
    const host = document.createElement("div")
    host.style.cssText = "margin: 120px 0 0 120px"
    document.body.append(host)
    hosts.push(host)
    let card!: Ward
    renderInto(host, () => {
      card = createWard({ whileTap: { opacity: 0.5 } })
      return <div data-card {...card} />
    })
    await raf()
    const el = host.querySelector<HTMLElement>("[data-card]")!
    el.attachShadow({ mode: "open" }).innerHTML = "<button>inside</button>"
    const inside = el.shadowRoot!.querySelector("button")!
    let tapped = false
    void card.next("tap").then(() => {
      tapped = true
    })
    await tabTo(inside)
    await commands.realKey("press", "Enter")
    await until(() => tapped, 2000, "tapped by Enter, as the host's own key")
  })
})
