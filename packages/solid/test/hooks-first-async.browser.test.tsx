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
//   and the next change blends through it. The landing's own flight jumps, the Feature's code loading as
//   it's asked for: the owner's choice over holding the flight for it (HY6 records the same of an accessor).
import { createMemo, createSignal, flush, Loading } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createWard } from "../src/hooks/index.ts"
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
      await until(() => getComputedStyle(swatch).backgroundColor === "oklch(0.7 0.2 30)", 2000, "at the colour that landed")
      // Past the load of `colors`, asked for as the colour landed: its own flight jumped, before it was there.
      await new Promise((resolve) => setTimeout(resolve, 400))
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
})
