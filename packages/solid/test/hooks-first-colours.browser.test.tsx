// A colour only the `colors` Feature reads, shown by an accessor only after its ward is made (probe:
// behaviour-runes, the scopes round's CL1, the gap grill's Q46), in a real browser.
//
// - CL1: with nothing set up, a ward whose `animate` accessor gives a plain colour at first and a wide
//   one later asks for `colors` the first time it shows one, so a later change across two colour spaces
//   is animated, where without it there's the one jump.
//
// A file of its own: Features are the page's, so a test before it that loaded `colors` (HY6 does) would
// have it pass whatever the hooks ask for.
//
// It listens to `"ready"`, to know its ward is there, and that listener's effect reads the ward's Features
// again as they grow: before #1106 that read was what started the load. HC2 is a ward that listens to nothing.
import type { JSX } from "@solidjs/web"
import { createEffect, createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { until, waitAtMost } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS = ".cl-piece{position:absolute;left:60px;top:60px;width:80px;height:80px}"

/** A piece on the ward `made` gives, its `"ready"` counted. */
const mountPiece = (made: () => HookWard): { readonly piece: () => HTMLElement; readonly told: () => number } => {
  let told = 0
  const Piece = (): JSX.Element => {
    const ward = made()
    createEffect(ward.when("ready"), () => {
      told += 1
    })
    return (
      <section>
        <style>{CSS}</style>
        <div class="cl-piece" data-piece {...ward} />
      </section>
    )
  }
  const { host } = mount(() => <Piece />)
  return { piece: () => host.querySelector<HTMLElement>("[data-piece]")!, told: () => told }
}

describe("a colour an accessor shows later (probe: behaviour-runes)", () => {
  it("CL1: with nothing set up, a colour only `colors` reads that an `animate` accessor shows only later asks for it then, and is animated after", async () => {
    // Plain at first, so nothing the ward is made with names a colour `colors` reads; wide later.
    const [wide, setWide] = createSignal(false)
    const colour = (): string => {
      if (wide()) return "oklch(0.7 0.15 250)"
      return "rgb(200, 80, 80)"
    }
    const scene = mountPiece(() => createWard({ animate: () => ({ "background-color": colour() }), transition: { type: "tween", duration: 0.4, ease: "linear" } }))
    await until(() => scene.told() === 1, 5000, "ready")
    // The accessor shows the wide colour: the ward asks for `colors` here, and may jump to it once.
    setWide(true)
    flush()
    // Past the load of `colors`, and the first change's end.
    await wait(900)
    // Back to a plain colour, from the wide one: across two spaces, which only `colors` reads.
    setWide(false)
    flush()
    const seen = new Set<string>()
    await waitAtMost(700, () => {
      seen.add(getComputedStyle(scene.piece()).backgroundColor)
      return false
    })
    expect(seen.size, `colours drawn on the way: ${[...seen].join(" | ")}`).toBeGreaterThan(3)
  })
})
