// Core's runes on Solid's hooks (#1124, ADR-0078), in a real browser: a rune `Rune` makes, joins or
// derives is one `createWard` takes, and a joined one reads as the runes given apart.
//
// - CR1: `Rune.join(a, b)` given to a ward draws as `a, b` given apart: `b`'s target wins a key both
//   give, and their targets merge.
// - CR2: a joined rune keeps a function rune in its place: it runs once for the ward, and the key it
//   gives is joined among the others in their order.
// - CR3: `Rune.transition` and `Rune.named` as a ward reads them: the transition laid over, and a
//   follower taking its leader's names from the targets `named` moved.
// - CR4: the page's own words join by the DOM's rules: two runes' `style` merge their keys.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createRune, type HookWard, makeWard, Rune } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { leftOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { resetScene, settle } from "./reorder-scene.tsx"

afterEach(resetScene)

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

// A square at left 60 and top 60: inside the test iframe.
const CSS = ".cr-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"

const QUICK = { type: "tween", duration: 0.05, ease: "linear" } as const

/** A piece on the ward `made` makes, mounted: how far it's drawn from where it began, and the piece. */
const mountPiece = (made: () => HookWard): { readonly moved: () => number; readonly piece: () => HTMLElement } => {
  const Piece = (): JSX.Element => {
    const ward = made()
    return (
      <section>
        <style>{CSS}</style>
        <div class="cr-piece" data-piece {...ward} />
      </section>
    )
  }
  const { host } = mount(() => <Piece />)
  const piece = (): HTMLElement => host.querySelector<HTMLElement>("[data-piece]")!
  const from = leftOf(piece())
  return { moved: () => leftOf(piece()) - from, piece }
}

describe("core's runes on the hooks (#1124)", () => {
  it("CR1: a joined rune draws as its runes given apart", async () => {
    const slides = createRune({ initial: { x: 0, opacity: 0.5 }, animate: { x: 30, opacity: 0.5 }, transition: QUICK })
    const further = createRune({ animate: { x: 50 } })
    const scene = mountPiece(() => createWard(slides.pipe(Rune.join(further))))
    await settle()
    await until(() => Math.abs(scene.moved() - 50) < 1, 2000, "the later rune's x wins")
    expect(getComputedStyle(scene.piece()).opacity, "the earlier rune's opacity kept").toBe("0.5")
  })

  it("CR2: a function rune joined among others runs once, in its place", async () => {
    let runs = 0
    const [x, setX] = createSignal(20)
    const follows = createRune(() => {
      runs += 1
      return { animate: () => ({ x: x() }) }
    })
    const base = createRune({ initial: { x: 0 }, animate: { x: 90 }, transition: QUICK })
    const scene = mountPiece(() => createWard(Rune.joinAll([base, follows])))
    await settle()
    await until(() => Math.abs(scene.moved() - 20) < 1, 2000, "the function rune's later key wins")
    setX(45)
    flush()
    await until(() => Math.abs(scene.moved() - 45) < 1, 2000, "its accessor followed")
    expect(runs, "once for the ward").toBe(1)
  })

  it("CR3: transition and named, as a ward reads them", async () => {
    const risesIn = createRune({ initial: { x: 0 }, animate: { x: 40 } })
    const [state, setState] = createSignal<"closed" | "open">("closed")
    const scene = mountPiece(() => {
      const leader = createWard({ initial: "closed", animate: state, variants: { closed: {}, open: {} } })
      return createWard({ follow: leader }, risesIn.pipe(Rune.named({ initial: "closed", animate: "open" }), Rune.transition(QUICK)))
    })
    await settle()
    expect(Math.abs(scene.moved()), "closed: at its initial").toBeLessThan(1)
    setState("open")
    flush()
    await until(() => Math.abs(scene.moved() - 40) < 1, 2000, "open: at its animate, by the leader's name")
  })

  it("CR4: two runes' style merge their keys, by the DOM's words", async () => {
    const tinted = createRune({ style: { opacity: 0.25, color: "rgb(0, 0, 255)" } })
    const red = createRune({ style: { color: "rgb(255, 0, 0)" } })
    const scene = mountPiece(() => createWard(Rune.join(tinted, red)))
    await settle()
    expect(getComputedStyle(scene.piece()).color, "the later rune's color").toBe("rgb(255, 0, 0)")
    expect(getComputedStyle(scene.piece()).opacity, "and the earlier's opacity").toBe("0.25")
  })
})
