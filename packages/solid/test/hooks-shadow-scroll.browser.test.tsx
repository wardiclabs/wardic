// Scrolling across shadow roots (#1172), with the browser's own mouse and keyboard: a ward in a web component's shadow
// root, or slotted into one, sees the scrollers that move it on screen, whichever side of the shadow root they're on.
//
// - SS1: a `drag` ward in a shadow root inside a scroller outside the component: the scroller scrolls mid-drag, and
//   the ward stays under the pointer.
// - SS2: a `drag` ward slotted into a component whose shadow root scrolls it, a scroller between the slot and the host:
//   that scroller scrolls mid-drag, and the ward stays under the pointer.
// - SS3: a Reorder list in a shadow root inside a scroller outside it: the first row, lifted by Space and moved down by
//   ArrowDown past the scroller's bottom edge, is scrolled into view in it.
// - SS4: the same list: its first row, dragged to the scroller's bottom edge and held there, scrolls the scroller.
// - SS5: `createScroll({ target })` with its target in a shadow root inside its container reads the progress a twin in
//   the light DOM reads, at the same scroll.
import type { JSX } from "@solidjs/web"
import { createScroll, domMax } from "@wardic/solid"
import { type Accessor, createSignal, flush, For } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createReorder, createWards, makeWard, type Row } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { add, centreOf, glide, mouse, type Pt } from "./real-mouse.ts"
import { settle } from "./reorder-scene.tsx"
import { renderInto } from "./shadow-layout.tsx"

// Every Feature at once, so a load doesn't delay the first gesture.
const { createWard } = makeWard({ features: domMax })

const placed: Array<HTMLElement> = []
afterEach(async () => {
  for (const el of placed.splice(0)) el.remove()
  await mouse.move({ x: 5, y: 5 })
})

const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await raf()
}

/** A scroller on the page, 200 px high, 120 px in from its corner, holding `inside` above 600 px of room to scroll: removed after the test. */
const scrollerAround = (inside: HTMLElement): HTMLElement => {
  const scroller = document.createElement("div")
  scroller.style.cssText = "margin: 120px 0 0 120px; width: 240px; height: 200px; overflow: auto; background: #eee"
  const room = document.createElement("div")
  room.style.cssText = "height: 600px"
  scroller.append(inside, room)
  document.body.append(scroller)
  placed.push(scroller)
  return scroller
}

/** A `drag` ward, 60 px square. */
const Dragged = (): JSX.Element => {
  const card = createWard({ drag: true, style: { width: "60px", height: "60px", background: "teal", "touch-action": "none" } })
  return <div data-card {...card} />
}

/** A Reorder list of six rows, 40 px high, a to f, its reorders recorded in `reorders`. */
const List = (props: { readonly reorders: Array<string> }): JSX.Element => {
  const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d", "e", "f"])
  const list = createReorder({
    each: order,
    onReorder: (next) => {
      props.reorders.push(next.join(""))
      setOrder(next)
    },
  })
  const rows = createWards(order, (row: Row<string>) => list.item(row.item))
  return (
    <>
      <style>{".ss-list{margin:0;padding:0;width:200px}.ss-row{height:40px;box-sizing:border-box;border:1px solid #333;list-style:none;background:#9cf}"}</style>
      <ul class="ss-list" {...list}>
        <For each={rows()}>
          {(row) => (
            <li class="ss-row" data-value={row.item} {...row}>
              {row.item}
            </li>
          )}
        </For>
      </ul>
    </>
  )
}

/**
 * A box on the page that scrolls, 200 by 100 px, and the place 400 px down its 1,000 px of content where a target
 * goes, 50 by 80 px: removed after the test.
 */
const scrollBox = (): { readonly box: HTMLElement; readonly place: HTMLElement } => {
  const box = document.createElement("div")
  box.style.cssText = "position: relative; width: 200px; height: 100px; overflow: auto; margin: 20px"
  const content = document.createElement("div")
  content.style.cssText = "position: relative; height: 1000px"
  const place = document.createElement("div")
  place.style.cssText = "position: absolute; top: 400px; width: 50px; height: 80px"
  content.append(place)
  box.append(content)
  document.body.append(box)
  placed.push(box)
  return { box, place }
}

/** Whether `el` is drawn wholly inside `scroller`'s box. */
const shownIn = (el: Element, scroller: Element): boolean => {
  const box = el.getBoundingClientRect()
  const view = scroller.getBoundingClientRect()
  return box.top >= view.top - 1 && box.bottom <= view.bottom + 1
}

/** `card` held by the mouse and dragged 20 px right, then `scroller` scrolled 100 px: it stays under the pointer. */
const staysUnderPointer = async (card: HTMLElement, scroller: HTMLElement): Promise<void> => {
  const start = centreOf(card)
  await mouse.down(start)
  const held: Pt = add(start, 20, 0)
  await glide(start, held, 5)
  await frames(3)
  expect(centreOf(card).x - held.x, "dragged with the pointer").toBeCloseTo(0, -1)
  scroller.scrollTop = 100
  await frames(4)
  const at = centreOf(card)
  await mouse.up(held)
  expect(Math.abs(at.y - held.y), "still under the pointer after the scroll").toBeLessThan(4)
}

describe("scrolling across shadow roots (#1172)", () => {
  it("SS1: a drag ward in a shadow root inside a scroller outside it stays under the pointer as the scroller scrolls", async () => {
    const host = document.createElement("div")
    const scroller = scrollerAround(host)
    const root = host.attachShadow({ mode: "open" })
    renderInto(root, () => <Dragged />)
    await frames(2)
    await staysUnderPointer(root.querySelector<HTMLElement>("[data-card]")!, scroller)
  })

  it("SS2: a drag ward slotted into a scroller in its host's shadow root stays under the pointer as that scroller scrolls", async () => {
    const host = document.createElement("div")
    host.style.cssText = "margin: 120px 0 0 120px"
    document.body.append(host)
    placed.push(host)
    const root = host.attachShadow({ mode: "open" })
    root.innerHTML = `<div data-scroller style="width: 240px; height: 200px; overflow: auto; background: #eee"><slot></slot><div style="height: 600px"></div></div>`
    renderInto(host, () => <Dragged />)
    await frames(2)
    await staysUnderPointer(host.querySelector<HTMLElement>("[data-card]")!, root.querySelector<HTMLElement>("[data-scroller]")!)
  })

  it("SS3: a Reorder list in a shadow root inside a scroller outside it: a row moved by the keys past its edge is scrolled into view", async () => {
    const host = document.createElement("div")
    const scroller = scrollerAround(host)
    scroller.style.height = "120px"
    const root = host.attachShadow({ mode: "open" })
    const reorders: Array<string> = []
    renderInto(root, () => <List reorders={reorders} />)
    await settle()
    const row = root.querySelector<HTMLElement>('[data-value="a"]')!
    row.focus()
    await commands.realKey("press", "Space")
    for (let i = 0; i < 4; i++) await commands.realKey("press", "ArrowDown")
    await settle()
    expect(reorders.at(-1), "moved four places down").toBe("bcdeaf")
    expect(scroller.scrollTop, "the scroller scrolled").toBeGreaterThan(0)
    await until(() => shownIn(row, scroller), 2000, "the row in view")
    await commands.realKey("press", "Space")
    await settle()
  })

  it("SS4: a Reorder list in a shadow root inside a scroller outside it: a row dragged to its bottom edge scrolls it", async () => {
    allowDiagnostic("WASTED_RECOMPUTE", "its drag passes five rows in about a third of a second: the list checks its rows at each reorder, and finds the same rows (#1186)")
    const host = document.createElement("div")
    const scroller = scrollerAround(host)
    scroller.style.height = "120px"
    const root = host.attachShadow({ mode: "open" })
    const reorders: Array<string> = []
    renderInto(root, () => <List reorders={reorders} />)
    await settle()
    const row = root.querySelector<HTMLElement>('[data-value="a"]')!
    const start = centreOf(row)
    const view = scroller.getBoundingClientRect()
    await mouse.down(start)
    await glide(start, { x: start.x, y: view.bottom - 6 }, 12)
    await until(() => scroller.scrollTop > 0, 2000, "the scroller scrolled")
    await mouse.up({ x: start.x, y: view.bottom - 6 })
    await settle()
  })

  it("SS5: createScroll's target in a shadow root inside its container reads the progress its light-DOM twin reads", async () => {
    const twin = scrollBox()
    const shadowed = scrollBox()
    const root = shadowed.place.attachShadow({ mode: "open" })
    root.innerHTML = `<div style="width: 50px; height: 80px"></div>`
    const inside = root.firstElementChild as HTMLElement
    let light!: Accessor<number>
    let shadow!: Accessor<number>
    const host = document.createElement("div")
    document.body.append(host)
    placed.push(host)
    renderInto(host, () => {
      light = createScroll({ container: () => twin.box, target: () => twin.place, offset: ["start end", "end start"] }).scrollYProgress
      shadow = createScroll({ container: () => shadowed.box, target: () => inside, offset: ["start end", "end start"] }).scrollYProgress
      return null
    })
    await frames(2)
    // "start end" → "end start": 300 → 480.
    for (const box of [twin.box, shadowed.box]) {
      box.scrollTop = 390
      box.dispatchEvent(new Event("scroll"))
    }
    flush()
    expect(light(), "the light-DOM twin, halfway").toBeCloseTo(0.5, 6)
    expect(shadow(), "in the shadow root, as its twin").toBeCloseTo(0.5, 6)
  })
})
