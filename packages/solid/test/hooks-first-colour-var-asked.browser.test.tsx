// A colour only the `colors` Feature reads, given by a `var()`, on a ward that listens to nothing (#1106), in
// a real browser: the ward asks for `colors` as a leg resolves the `var()`, and its load starts there.
//
// - HC1: with nothing set up and nothing listened to, an `initial: false` ward easing its border between a
//   `var()` holding `oklch()` and one holding a hex eases from its second change on.
//
// A file of its own: Features are the page's, so a test before it that loaded `colors` would have it pass
// whatever the hooks ask for. VC1 listens to `"ready"`, whose effect reads the ward's Features again, and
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

const CSS = ".hc-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;border:8px solid}"

/** #1106's theme: a wide colour at rest, as Tailwind 4 writes one, and a hex to ease to. */
const THEME = { "--wide": "oklch(70% 0.1 250)", "--hot": "#f9bd09" } as const

/** The border colours `piece` draws, every frame for 700 ms after `change`: a 0.5 s leg and its landing. */
const drawnAfter = async (piece: HTMLElement, change: () => void): Promise<ReadonlySet<string>> => {
  change()
  flush()
  const seen = new Set<string>()
  await waitAtMost(700, () => {
    seen.add(getComputedStyle(piece).borderTopColor)
    return false
  })
  return seen
}

describe("a colour a var() gives, on a ward that listens to nothing (#1106)", () => {
  it("HC1: an `initial: false` ward's change between a var() holding oklch() and a hex starts the load of `colors`, and its later changes ease", async () => {
    const [hot, setHot] = createSignal(false)
    const colour = (): string => {
      if (hot()) return "var(--hot)"
      return "var(--wide)"
    }
    const Piece = (): JSX.Element => {
      const ward = createWard({ initial: false, animate: () => ({ "border-color": colour() }), transition: { type: "tween", duration: 0.5, ease: "linear" } })
      return (
        <section style={THEME}>
          <style>{CSS}</style>
          <div class="hc-piece" data-piece {...ward} />
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    await wait(200)
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    const toggle = (): void => {
      setHot((was) => !was)
    }
    // The first change resolves `var(--wide)` to a colour the page can't read yet, and asks for `colors`.
    await drawnAfter(piece, toggle)
    const back = await drawnAfter(piece, toggle)
    const again = await drawnAfter(piece, toggle)
    expect(back.size, `back: ${[...back].join(" | ")}`).toBeGreaterThan(3)
    expect(again.size, `again: ${[...again].join(" | ")}`).toBeGreaterThan(3)
  })
})
