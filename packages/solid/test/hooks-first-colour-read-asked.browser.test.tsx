// A colour only the `colors` Feature reads, read off the page as a leg starts, on wards that listen to
// nothing (#1106), in a real browser: no target names it, so only the leg sees it.
//
// - HC3: two pieces whose class gives them a Tailwind 4 `oklch()`, each eased to a hex by its ward: the
//   first's leg, from the colour read off the page, starts the load of `colors`, and the second's eases.
//
// A file of its own: Features are the page's, so a test before it that loaded `colors` would have it pass
// whatever the hooks ask for.
import type { JSX } from "@solidjs/web"
import { createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { waitAtMost } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS = ".hc-piece{width:80px;height:80px;background-color:oklch(0.7 0.15 250)}"

/** A piece its class colours, eased to a hex once `hot` says so: its ward names no colour until then. */
const Piece = (props: { readonly hot: () => boolean; readonly name: string }): JSX.Element => {
  const target = (): Readonly<Record<string, string>> => {
    if (props.hot()) return { "background-color": "#f9bd09" }
    return {}
  }
  const ward = createWard({ animate: target, transition: { type: "tween", duration: 0.4, ease: "linear" } })
  return <div class="hc-piece" data-piece={props.name} {...ward} />
}

describe("a colour read off the page, on wards that listen to nothing (#1106)", () => {
  it("HC3: a leg from a class's oklch() starts the load of `colors`, and a later leg from one eases", async () => {
    const [first, setFirst] = createSignal(false)
    const [second, setSecond] = createSignal(false)
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Piece hot={first} name="first" />
        <Piece hot={second} name="second" />
      </section>
    ))
    await wait(200)
    // From the class's colour, which no target names: the leg sees it, and asks for `colors`.
    setFirst(true)
    flush()
    // Past the load of `colors`, and the first leg's end.
    await wait(900)
    setSecond(true)
    flush()
    const piece = host.querySelector<HTMLElement>("[data-piece=second]")!
    const seen = new Set<string>()
    await waitAtMost(600, () => {
      seen.add(getComputedStyle(piece).backgroundColor)
      return false
    })
    expect(seen.size, `colours drawn on the way: ${[...seen].join(" | ")}`).toBeGreaterThan(3)
  })
})
