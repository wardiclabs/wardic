// #1107: a key's Discrete pair, one end of which an interpolator reads on its own, says so in development
// (`WARDIC_CANT_BLEND`), once per key and pair on the page: a keyword beside a length, `currentColor` beside a
// colour, a `<Presence>` leaver's exit too. A pair neither end of which is read, such as `display` from `flex`
// to `grid`, switches by design, with no word. A file of its own: what's been said is the page's.
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import * as Bool from "effect/Boolean"
import { createSignal, flush, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { makeWard, Presence } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

const LINEAR = { type: "tween", duration: 0.05, ease: "linear" } as const

/** The `WARDIC_CANT_BLEND` lines the gate saw that name `key`. */
const saidOf = (key: string): ReadonlyArray<string> =>
  seenDiagnostics()
    .filter((seen) => seen.code === "WARDIC_CANT_BLEND" && seen.line.includes(`\`${key}\``))
    .map((seen) => seen.line)

/** A frame, twice: what a leg built is said by then. */
const frames = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

/** `margin-left` at 10px, or `auto`. */
const marginOf = (right: boolean): string => Bool.match(right, { onTrue: () => "10px", onFalse: () => "auto" })

describe("a Discrete pair's word", () => {
  it("DW1: margin-left from auto to 10px says so once, across two legs and a second ward; its way back once; margin-right's own once", async () => {
    allowDiagnostic("WARDIC_CANT_BLEND", "DW1 eases margins from a keyword to a length on purpose")
    const [right, setRight] = createSignal(true)
    const Pair = (): JSX.Element => {
      const one = createWard({ initial: { "margin-left": "auto" }, animate: () => ({ "margin-left": marginOf(right()) }), transition: LINEAR })
      const two = createWard({ initial: { "margin-left": "auto", "margin-right": "auto" }, animate: { "margin-left": "10px", "margin-right": "10px" }, transition: LINEAR })
      return (
        <section>
          <p data-one {...one} />
          <p data-two {...two} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Pair />)
    const one = (): HTMLElement => host.querySelector<HTMLElement>("[data-one]")!
    await until(() => one() !== null && one().style.marginLeft === "10px", 2000, "the first leg landed")
    setRight(false)
    flush()
    await until(() => one().style.marginLeft === "auto", 2000, "back to auto")
    setRight(true)
    flush()
    await until(() => one().style.marginLeft === "10px", 2000, "to 10px again")
    await frames()
    const left = saidOf("margin-left")
    expect(left.filter((line) => line.includes("`auto` into `10px`")), "auto to 10px, once for both wards and both legs").toHaveLength(1)
    expect(left.filter((line) => line.includes("`10px` into `auto`")), "its way back, once").toHaveLength(1)
    expect(left[0], "naming what to do").toContain('transition: { "margin-left": { duration: 0 } }')
    expect(saidOf("margin-right").filter((line) => line.includes("`auto` into `10px`")), "the same pair on another key, its own").toHaveLength(1)
    unmount()
  })

  it("DW2: color from currentColor to a hex says so", async () => {
    allowDiagnostic("WARDIC_CANT_BLEND", "DW2 eases color from currentColor on purpose")
    const Piece = (): JSX.Element => {
      const piece = createWard({ initial: { color: "currentColor" }, animate: { color: "#ff0000" }, transition: LINEAR })
      return <p data-piece {...piece} />
    }
    const { host, unmount } = mount(() => <Piece />)
    await until(() => host.querySelector<HTMLElement>("[data-piece]")?.style.color === "rgb(255, 0, 0)", 2000, "landed")
    await frames()
    expect(saidOf("color").filter((line) => line.includes("`currentColor` into `#ff0000`"))).toHaveLength(1)
    unmount()
  })

  it("DW3: display from flex to grid, neither end read, says nothing", async () => {
    const Piece = (): JSX.Element => {
      const piece = createWard({ initial: { display: "flex" }, animate: { display: "grid" }, transition: LINEAR })
      return <p data-piece {...piece} />
    }
    const { host, unmount } = mount(() => <Piece />)
    await until(() => host.querySelector<HTMLElement>("[data-piece]")?.style.display === "grid", 2000, "landed")
    await frames()
    expect(saidOf("display")).toEqual([])
    unmount()
  })

  it("DW4: a <Presence> leaver's exit from 10px to auto says so, its component ended", async () => {
    allowDiagnostic("WARDIC_CANT_BLEND", "DW4 exits a margin to a keyword on purpose")
    const [open, setOpen] = createSignal(true)
    const Leaver = (): JSX.Element => {
      const leaver = createWard({ initial: { "margin-right": "10px" }, animate: { "margin-right": "10px" }, exit: { "margin-right": "auto" }, transition: LINEAR })
      return <p data-leaver {...leaver} />
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={open()}>
          <Leaver />
        </Show>
      </Presence>
    ))
    await until(() => host.querySelector("[data-leaver]") !== null, 2000, "on the page")
    setOpen(false)
    flush()
    await until(() => host.querySelector("[data-leaver]") === null, 2000, "gone")
    await frames()
    expect(saidOf("margin-right").filter((line) => line.includes("`10px` into `auto`"))).toHaveLength(1)
    unmount()
  })
})
