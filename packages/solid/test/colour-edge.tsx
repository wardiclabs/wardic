// What HC1 and HC4 share (#1106): an edge easing between a wide colour and a hex, on a ward that listens to
// nothing. Each test keeps a file of its own, as Features and colour spaces are the page's.
import type { JSX } from "@solidjs/web"
import { createSignal, flush } from "solid-js"
import { createWard } from "../src/hooks/index.ts"
import { waitAtMost } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { wait } from "./reorder-scene.tsx"

/** #1106's theme: a wide colour at rest, as Tailwind 4 writes one, and a hex to ease to. */
const THEME = { "--wide": "oklch(70% 0.1 250)", "--hot": "#f9bd09" } as const

const CSS = ".hc-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;border:8px solid}"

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

/** An edge on the page, at rest on `var(--wide)`; each `toggle` changes it to the other end and gives the colours it drew. */
export interface Edge {
  readonly toggle: () => Promise<ReadonlySet<string>>
}

/**
 * A piece whose `initial: false` ward eases its border between `var(--wide)` and `var(--hot)`, a 0.5 s
 * linear tween, listening to nothing: mounted, and given 200 ms to settle.
 */
export const mountEdge = async (): Promise<Edge> => {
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
  return {
    toggle: () =>
      drawnAfter(piece, () => {
        setHot((was) => !was)
      }),
  }
}
