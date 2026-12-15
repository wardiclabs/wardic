// A hooks ward's drag, through its release (#1124's PR 4): the drag holds its translate keys from its start until
// its release hands them back (ADR-0004), and a change of `animate` that gives one of them a new target takes them
// from the release (#340), as `wardWith`'s did.
//
// - DR1: a ward whose drag snaps back to its origin, its `animate` turned at its `dragEnd` to a name that moves `x`,
//   flies on from where it was let go and stays where it landed: the snap back, which that name took `x` from, never
//   shows. (The storefront's notifications: on core's ward the card came back home unseen once its fly-out landed,
//   the snap back having run on under it.)
// - DR2: a ward whose drag glides on its release, its `animate` holding `x` where it is, is left where the release
//   takes it until the release hands `x` back: no spring of its own toward its `animate` under the glide.
import { createEffect, createSignal, flush } from "solid-js"
import { describe, expect, it } from "vitest"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import { raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const pointer = (at: EventTarget, type: string, x: number, y: number, buttons = 0): void => {
  at.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y, buttons, button: 0, bubbles: true }))
}

/**
 * Swipe `el` by `dx` from its middle in four moves a frame apart, released on the page: a real gesture's pace, so
 * its velocity is the pointer's.
 */
const swipe = async (el: HTMLElement, dx: number): Promise<void> => {
  const box = el.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  pointer(el, "pointerdown", x, y, 1)
  for (const k of [1, 2, 3, 4]) {
    await raf()
    pointer(el, "pointermove", x + (dx * k) / 4, y, 1)
  }
  await raf()
  pointer(document.body, "pointerup", x + dx, y)
}

/** The x `el` is drawn at, from its transform: 0 with none. */
const xOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform).m41

const CARD = { width: "120px", height: "40px", "margin-left": "200px", "margin-top": "120px" }

// The storefront's fly-out: a spring that rests coarse, faded out first.
const FLY_OUT = { x: { type: "spring", stiffness: 300, damping: 35, restDelta: 1, restSpeed: 20 }, opacity: { type: "tween", duration: 0.2 } } as const
const SIDES = { shown: { x: 0, opacity: 1 }, right: { x: 420, opacity: 0, transition: FLY_OUT } } as const

describe("a hooks ward's drag, through its release", () => {
  it("DR1: a fly-out its dragEnd starts takes x from the snap back: on out from the release, and it stays where it landed", async () => {
    const [out, setOut] = createSignal(false)
    let card!: HookWard
    const Card = () => {
      card = createWard({ drag: "x", dragSnapToOrigin: true, variants: SIDES, initial: "shown", animate: () => (out() && "right") || "shown" })
      createEffect(card.when("dragEnd"), (release) => {
        if (release.offset.x > 100) setOut(true)
      })
      return <article data-card {...card.with({ style: CARD })} />
    }
    const { host } = mount(() => <Card />)
    const el = host.querySelector<HTMLElement>("[data-card]")!
    // Its drag's code on the page.
    await card.next("ready")
    await swipe(el, 200)
    flush()
    const released = xOf(el)
    const xs: Array<number> = []
    // Landed: its spring rests within a pixel of 420.
    await until(
      () => {
        xs.push(xOf(el))
        return xOf(el) >= 419
      },
      3000,
      "the fly-out landed",
    )
    expect(released, "let go off to the right").toBeGreaterThan(150)
    expect(Math.min(...xs), "never back toward its slot as it flies").toBeGreaterThanOrEqual(released - 10)
    // Landed: it stays there, frame after frame, where the snap back it took x from would bring it home.
    const after: Array<number> = []
    for (let i = 0; i < 20; i++) {
      await raf()
      after.push(xOf(el))
    }
    expect(Math.min(...after), "stays where it landed").toBeGreaterThan(415)
  })

  it("DR2: a release that glides keeps x until it hands it back: no spring toward its animate under the glide", async () => {
    let card!: HookWard
    const Card = () => {
      // Its `animate` holds `x` at its slot: a Retarget at the release, whileDrag going off, gives `x` no new target.
      card = createWard({ drag: "x", animate: { x: 0 }, whileDrag: { scale: 1.05 }, transition: { type: "tween", duration: 0.05 } })
      return <article data-card {...card.with({ style: CARD })} />
    }
    const { host } = mount(() => <Card />)
    const el = host.querySelector<HTMLElement>("[data-card]")!
    // Its drag's code on the page.
    await card.next("ready")
    await swipe(el, 200)
    const released = xOf(el)
    const xs: Array<number> = []
    for (let i = 0; i < 12; i++) {
      await raf()
      xs.push(xOf(el))
    }
    expect(released, "let go off to the right").toBeGreaterThan(150)
    // The glide carries it on out, at the release's speed: never back toward its slot while it glides.
    expect(Math.min(...xs), "glides on, never sprung back under the glide").toBeGreaterThanOrEqual(released - 2)
  })
})
