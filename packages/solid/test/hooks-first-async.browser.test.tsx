// The hooks with nothing set up, given a config whose value is still loading as the ward is made
// (probe: hooks-first), in a real browser. In a file of its own: what a page has set up is its module's
// state, and these use the hooks that need none, which work out a ward's Features from its config.
//
// - AS1: a ward whose `animate` reads an async value still pending as it's made, under `<Loading>`, as
//   the storefront's stock meters are when their demo is replayed, is made without throwing, and
//   animates to the value once it lands. Working out its Features read the value in the component's
//   body, where Solid halts on a pending read.
// - AS2: the same where the value that lands names a wide-gamut colour: the `colors` Feature, which
//   nothing could ask for as the ward was made, is asked for as it lands, with no word of it missing,
//   and the next change blends through it. The landing's own flight holds its start while the Feature's
//   code loads, at most 100 ms, then eases from its progress or switches: the owner's choice in #1106's
//   grill, where it jumped before (HY6's accessor is the same).
// - LL1: a `layout` ward made outside a `<Loading>`, its element inside it, as the storefront's add-to-cart
//   button is: once the data lands and the page lays out again, the element doesn't grow from the top
//   left. Its ward, not held by the boundary, measured its element while the boundary held it off the
//   page, at 0x0 on the viewport's origin, and the next pass animated from there.
// - LL2: after that, a real layout change of the element still animates, from where it was revealed: its
//   label grows, as the add-to-cart button's does, and its width animates from the revealed one.
// - BR1: a list's rows entering in a task that then runs on for 60 ms, as a filter's mount of nine cards
//   and their layout did, fade in smoothly: no step between frames more than 0.15 of opacity. The frame
//   after such a task carried its time, and the rows took it on their second frame, from 0.04 to a third.
import type { JSX } from "@solidjs/web"
import { createMemo, createSignal, flush, For, Loading } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createWard, createWards } from "../src/hooks/index.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

describe("the hooks with nothing set up, over a value still loading (probe: hooks-first)", () => {
  it("AS1: a ward whose animate reads a value still pending as it's made is made without throwing, and animates to it once it lands", async () => {
    let land!: (value: number) => void
    const level = new Promise<number>((resolve) => {
      land = resolve
    })
    const Meter = () => {
      const share = createMemo(() => level)
      const fill = createWard({ initial: { opacity: 0 }, animate: () => ({ opacity: share() }), transition: { type: "tween", duration: 0.2 } })
      return <span data-fill {...fill} />
    }
    const { host, unmount } = mount(() => (
      <Loading fallback={<p data-waiting />}>
        <Meter />
      </Loading>
    ))
    expect(host.querySelector("[data-waiting]"), "waiting for the value, the page still running").not.toBe(null)
    land(0.5)
    await until(
      () => {
        const fill = host.querySelector<HTMLElement>("[data-fill]")
        return fill !== null && Math.abs(opacityOf(fill) - 0.5) < 0.02
      },
      2000,
      "at the value once it landed",
    )
    unmount()
  })

  it("AS2: the same where the value that lands names a wide-gamut colour: the colors Feature is asked for then, unwarned, and the next change blends through it", async () => {
    let land!: (value: string) => void
    const colour = new Promise<string>((resolve) => {
      land = resolve
    })
    const [plain, setPlain] = createSignal(false)
    const warn = vi.spyOn(console, "warn")
    try {
      const Swatch = () => {
        const tint = createMemo(() => colour)
        // The colour that lands, then a plain one: from a colour in one space to a colour in another,
        // only `colors` reads both, and without it there's the one jump.
        const now = (): string => {
          if (plain()) return "rgb(200, 80, 80)"
          return tint()
        }
        const swatch = createWard({ initial: { "background-color": "rgb(0, 0, 255)" }, animate: () => ({ "background-color": now() }), transition: { type: "tween", duration: 0.4, ease: "linear" } })
        return <span data-swatch class="as-swatch" {...swatch} />
      }
      const { host, unmount } = mount(() => (
        <>
          <style>{".as-swatch{display:block;width:10px;height:10px}"}</style>
          <Loading fallback={<p data-waiting />}>
            <Swatch />
          </Loading>
        </>
      ))
      land("oklch(0.7 0.2 30)")
      await until(() => host.querySelector("[data-swatch]") !== null, 2000, "the swatch on the page")
      const swatch = host.querySelector<HTMLElement>("[data-swatch]")!
      await until(() => getComputedStyle(swatch).backgroundColor !== "rgb(0, 0, 255)", 2000, "on its way to the colour that landed")
      // Past the load of `colors`, asked for as the colour landed, and its flight's 0.4 s: held a moment, then
      // eased or switched, it ends on the colour as `colors` writes it, or as written, by how soon it came.
      await new Promise((resolve) => setTimeout(resolve, 900))
      setPlain(true)
      flush()
      const seen = new Set<string>()
      const started = performance.now()
      await until(
        () => {
          seen.add(getComputedStyle(swatch).backgroundColor)
          return performance.now() - started > 700
        },
        2000,
        "the next change watched",
      )
      expect(seen.size, `colours drawn on the way: ${Array.from(seen).join(" | ")}`).toBeGreaterThan(3)
      const missing = warn.mock.calls.map((call) => String(call[0])).filter((message) => /colors/.test(message))
      expect(missing, "no word of a missing colors Feature").toEqual([])
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  /** Its transform each frame for `ms`: scale and translate, as they change. */
  const transformsOf = async (el: HTMLElement, ms: number): Promise<ReadonlyArray<{ readonly scale: number; readonly x: number; readonly y: number }>> => {
    const out: Array<{ readonly scale: number; readonly x: number; readonly y: number }> = []
    const end = performance.now() + ms
    while (performance.now() < end) {
      const matrix = new DOMMatrix(getComputedStyle(el).transform)
      out.push({ scale: matrix.a, x: matrix.m41, y: matrix.m42 })
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    return out
  }

  /** A `layout` ward made outside a `<Loading>`, its button inside it, waiting for a name; and how to land it and move it. */
  const mountHeldButton = () => {
    let land!: (value: string) => void
    const landing = new Promise<string>((resolve) => {
      land = resolve
    })
    const name = createMemo(() => landing)
    const [above, setAbove] = createSignal(0)
    const [label, setLabel] = createSignal<string>()
    const Page = (): JSX.Element => {
      const button = createWard({ layout: true, transition: { layout: { type: "tween", duration: 0.3 } } })
      return (
        <Loading fallback={<p>loading</p>}>
          <div style={{ "padding-top": `${200 + above()}px`, "padding-left": "200px", "white-space": "nowrap" }}>
            <button data-held {...button}>
              {label() ?? name()}
            </button>
          </div>
        </Loading>
      )
    }
    const { host, unmount } = mount(() => <Page />)
    return { host, unmount, land, setAbove, setLabel, button: () => host.querySelector<HTMLElement>("[data-held]") }
  }

  it("LL1: a layout ward made outside a Loading, its element inside, doesn't grow its element from the top left once the data lands", async () => {
    const page = mountHeldButton()
    await new Promise((resolve) => setTimeout(resolve, 300))
    page.land("Add to cart")
    flush()
    await until(() => page.button() !== null, 1000, "revealed")
    await new Promise((resolve) => setTimeout(resolve, 50))
    // The page lays out again: a block above it grows by a pixel, as the storefront's code block landing moved it.
    page.setAbove(1)
    flush()
    const seen = await transformsOf(page.button()!, 500)
    const grown = seen.filter((frame) => Math.abs(frame.scale - 1) > 0.01)
    expect(grown, "never drawn smaller than its box").toEqual([])
    page.unmount()
  })

  it("LL2: after that, a real layout change of the element animates from where it was revealed", async () => {
    const page = mountHeldButton()
    await new Promise((resolve) => setTimeout(resolve, 300))
    page.land("Add")
    flush()
    await until(() => page.button() !== null, 1000, "revealed")
    await new Promise((resolve) => setTimeout(resolve, 200))
    const before = page.button()!.getBoundingClientRect().width
    // Its label grows, and it with it, as the add-to-cart button's does.
    page.setLabel("Added to your cart, thank you")
    flush()
    const after = page.button()!.getBoundingClientRect().width
    const seen = await transformsOf(page.button()!, 450)
    const resizing = seen.filter((frame) => Math.abs(frame.scale - 1) > 0.01)
    expect(resizing.length, "it animated the change").toBeGreaterThan(3)
    expect(resizing[0]!.scale, "from its revealed width").toBeGreaterThan((before / after) * 0.8)
    expect(resizing[0]!.scale, "and not from nothing").toBeLessThan(0.95)
    expect(Math.abs(seen[seen.length - 1]!.scale - 1), "landed").toBeLessThan(0.01)
    page.unmount()
  })

  it("BR1: a list's rows entering in a task that runs on for 60 ms fade in smoothly, no step between frames more than 0.15", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<number>>([1, 2, 3])
    const List = (): JSX.Element => {
      const rows = createWards(
        { each: items, key: (item) => item, initial: false },
        { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.3, ease: "linear" } },
      )
      return (
        <ul>
          <For each={rows()}>{(row) => <li data-row={String(row.item)} {...row} />}</For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    // Long past the page's own frames: the loop goes idle, as it was on the shelf before a filter.
    await new Promise((resolve) => setTimeout(resolve, 400))
    // The new rows, mounted and their entrances begun, then 60 ms more of the same task.
    setItems([1, 2, 3, 4, 5, 6])
    flush()
    const until60 = performance.now() + 60
    while (performance.now() < until60) {
      // A long task: the rest of the mount's work.
    }
    const row = host.querySelector<HTMLElement>("[data-row='5']")!
    const seen: Array<number> = []
    const end = performance.now() + 450
    while (performance.now() < end) {
      seen.push(Number(getComputedStyle(row).opacity))
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    const steps = seen.slice(1).map((value, i) => value - seen[i]!)
    expect(Math.max(...steps), `no jump between frames: ${seen.map((value) => value.toFixed(2)).join(" ")}`).toBeLessThan(0.15)
    expect(seen.at(-1), "in").toBeGreaterThan(0.99)
    unmount()
  })
})
