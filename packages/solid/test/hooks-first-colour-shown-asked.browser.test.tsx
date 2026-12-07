// A colour only the `colors` Feature reads, shown by an accessor only after its ward is made, on a ward that
// listens to nothing (#1106), in a real browser: the ward asks for `colors` as it first shows one, and its load
// starts there.
//
// - HC2: CL1's ward without its listener: plain at first, wide later, then plain again, eased.
//
// A file of its own: Features are the page's, so a test before it that loaded `colors` would have it pass
// whatever the hooks ask for. CL1 listens to `"ready"`, whose effect reads the ward's Features again, and
// that read started the load where the ask alone didn't (#1106).
import type { JSX } from "@solidjs/web"
import { createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { waitAtMost } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS = ".hc-piece{position:absolute;left:60px;top:60px;width:80px;height:80px}"

describe("a colour an accessor shows later, on a ward that listens to nothing (#1106)", () => {
  it("HC2: a colour only `colors` reads that an `animate` accessor shows only later starts its load, and the change back eases", async () => {
    const [wide, setWide] = createSignal(false)
    const colour = (): string => {
      if (wide()) return "oklch(0.7 0.15 250)"
      return "rgb(200, 80, 80)"
    }
    const Piece = (): JSX.Element => {
      const ward = createWard({ animate: () => ({ "background-color": colour() }), transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <section>
          <style>{CSS}</style>
          <div class="hc-piece" data-piece {...ward} />
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    await wait(200)
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    // The accessor shows the wide colour: the ward asks for `colors` here.
    setWide(true)
    flush()
    // Past the load of `colors`, and the first change's end.
    await wait(900)
    // Back to a plain colour, from the wide one: across two spaces, which only `colors` reads.
    setWide(false)
    flush()
    const seen = new Set<string>()
    await waitAtMost(700, () => {
      seen.add(getComputedStyle(piece).backgroundColor)
      return false
    })
    expect(seen.size, `colours drawn on the way: ${[...seen].join(" | ")}`).toBeGreaterThan(3)
  })
})
