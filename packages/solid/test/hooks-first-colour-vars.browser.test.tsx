// A colour only the `colors` Feature reads, given by a `var()` (#1092's cause 2), in a real browser: what
// the hooks ask for is read from a ward's config as written, and a `var()` names no colour space.
//
// - VC1: with nothing set up, a ward animating between two theme variables, one holding Tailwind 4's
//   `oklch()` text, asks for `colors` when its leg resolves that variable, so a later change between them
//   is animated, where without it each change is the one jump.
//
// A file of its own: Features are the page's, so a test before it that loaded `colors` (CL1's does) would
// have it pass whatever the hooks ask for.
//
// It listens to `"ready"`, to know its ward is there, and that listener's effect reads the ward's Features
// again as they grow: before #1106 that read was what started the load. HC1 is a ward that listens to nothing.
import type { JSX } from "@solidjs/web"
import { createEffect, createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { until, waitAtMost } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS = ".vc-piece{position:absolute;left:60px;top:60px;width:80px;height:80px}"

/** #1092's theme: a plain colour at rest, and a focus colour as Tailwind 4 writes its theme, in oklch. */
const THEME = { "--color-edge": "rgb(200, 80, 80)", "--color-focus": "oklch(0.7 0.15 250)" } as const

/** A piece on the ward `made` gives, under the theme's variables, its `"ready"` counted. */
const mountPiece = (made: () => HookWard): { readonly piece: () => HTMLElement; readonly told: () => number } => {
  let told = 0
  const Piece = (): JSX.Element => {
    const ward = made()
    createEffect(ward.when("ready"), () => {
      told += 1
    })
    return (
      <section style={THEME}>
        <style>{CSS}</style>
        <div class="vc-piece" data-piece {...ward} />
      </section>
    )
  }
  const { host } = mount(() => <Piece />)
  return { piece: () => host.querySelector<HTMLElement>("[data-piece]")!, told: () => told }
}

describe("a colour a var() gives (#1092)", () => {
  it("VC1: with nothing set up, a var() resolving to a colour only `colors` reads asks for it as its leg resolves it, and is animated after", async () => {
    const [focused, setFocused] = createSignal(false)
    const colour = (): string => {
      if (focused()) return "var(--color-focus)"
      return "var(--color-edge)"
    }
    const scene = mountPiece(() => createWard({ animate: () => ({ "background-color": colour() }), transition: { type: "tween", duration: 0.4, ease: "linear" } }))
    await until(() => scene.told() === 1, 5000, "ready")
    // To the focus colour: the leg resolves `var(--color-focus)` to an oklch() the page can't read yet, and
    // asks for `colors`. This change is resolved without it, so it may jump.
    setFocused(true)
    flush()
    // Past the load of `colors`, and the first change's end.
    await wait(900)
    // Back to the edge colour, from the focus colour: across two spaces, which only `colors` reads.
    setFocused(false)
    flush()
    const seen = new Set<string>()
    await waitAtMost(700, () => {
      seen.add(getComputedStyle(scene.piece()).backgroundColor)
      return false
    })
    expect(seen.size, `colours drawn on the way: ${[...seen].join(" | ")}`).toBeGreaterThan(3)
  })
})
