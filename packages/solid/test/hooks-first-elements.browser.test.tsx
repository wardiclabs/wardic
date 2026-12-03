// What a component did for an element that the hooks do too, in a browser (probe: hooks-first, the gap
// grill's elements, Q26 to Q33).
//
// - DW1: a ward spread on a component that never calls its `ref` warns once in development, by the
//   time its owner has settled (Q29): today's `create(Component)` fails such a component loudly.
// - DW2: one spread on a component that forwards its `ref`, or on an element, warns nothing.
// - DW3: one spread on a component that renders its element only later, behind a `<Show>` that opens
//   after the page has settled, warns nothing, before or after it opens: its `style` isn't read until
//   then, as a closed dialog's isn't.
// - DY1: a ward spread on a dynamic element (`dynamic()`, and the deprecated `<Dynamic>`) moves to the
//   new element as its tag changes, at the values it landed at, and doesn't enter again (Q31). Written
//   after the code it pins, and seen to fail with that code broken.
// - VF1: a follower's own gesture name passes to its own followers (Q26): a card that follows a grid
//   and names `whileHover: "lift"` hands `lift` to the photo that follows it, as a `w.*` child does.
// - VF2: that card still follows the grid: it enters by the grid's names, resolved against its own
//   variants, at its place in the grid's stagger.
// - VF4: a card with no variants of its own hands its `lift` on too (the follow grill's review). It
//   passed with the hooks' old empty `variants` and passes without it: a pin of that shape, which the
//   empty set's removal was asked about, not a fix.
import { Dynamic, dynamic, type JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createSignal, flush, Show } from "solid-js"
import { describe, expect, it, type MockInstance, vi } from "vitest"
import { makeWard } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

/** The props a component takes a ward's spread by. */
interface Spreadable {
  readonly ref?: unknown
  readonly style?: JSX.CSSProperties | string
}

/** The warnings for a `ref` that wasn't forwarded, given to `warn` so far. */
const unforwardedIn = (warn: MockInstance<typeof console.warn>): ReadonlyArray<string> =>
  warn.mock.calls.map((call) => String(call[0])).filter((message) => /props\.ref/.test(message))

/** A few frames: long past the page's settling. */
const aFewFrames = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 100))

describe("a hook ward on what a component renders, in a browser (probe: hooks-first)", () => {
  it("DW1: a ward spread on a component that never calls its ref warns once in development, once its owner has settled", async () => {
    allowDiagnostic("WARDIC_REF_NOT_CALLED", "DW1 makes it on purpose")
    const warn = vi.spyOn(console, "warn")
    try {
      // It renders the element and gives it the spread's style, but keeps the ref to itself.
      const Dropping = (props: Spreadable): JSX.Element => <div class="dropping" style={props.style} />
      const Card = (): JSX.Element => {
        const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return <Dropping {...card} />
      }
      const { unmount } = mount(() => <Card />)
      await until(() => unforwardedIn(warn).length > 0, 1000, "a warning for the ref it dropped")
      await aFewFrames()
      expect(unforwardedIn(warn).length, "one").toBe(1)
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  it("DW2: a ward spread on a component that forwards its ref, or on an element, warns nothing", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const Forwarding = (props: Spreadable): JSX.Element => <div class="forwarding" ref={props.ref as (el: HTMLDivElement) => void} style={props.style} />
      const Cards = (): JSX.Element => {
        const forwarded = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        const plain = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return (
          <section>
            <Forwarding {...forwarded} />
            <div class="plain" {...plain} />
          </section>
        )
      }
      const { host, unmount } = mount(() => <Cards />)
      await aFewFrames()
      expect(unforwardedIn(warn), "nothing").toEqual([])
      expect(host.querySelector(".forwarding"), "the forwarded ward is on its element").not.toBeNull()
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  it("DW3: a ward spread on a component that renders its element only after the page has settled warns nothing, before or after", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const [open, setOpen] = createSignal(false)
      // A dialog's content: nothing while closed, its element, ref forwarded, once open.
      const Later = (props: Spreadable): JSX.Element => (
        <Show when={open()}>
          <div class="later" ref={props.ref as (el: HTMLDivElement) => void} style={props.style} />
        </Show>
      )
      const Dialog = (): JSX.Element => {
        const content = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.1 } })
        return <Later {...content} />
      }
      const { host, unmount } = mount(() => <Dialog />)
      await aFewFrames()
      expect(unforwardedIn(warn), "nothing while it's closed").toEqual([])
      setOpen(true)
      flush()
      const later = host.querySelector<HTMLElement>(".later")!
      await until(() => Number(getComputedStyle(later).opacity) > 0.99, 1000, "its ward on it, entered")
      await aFewFrames()
      expect(unforwardedIn(warn), "nor once it's open").toEqual([])
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  /** The lowest opacity and the furthest `x` `el` shows over the next `ms`, a frame at a time. */
  const across = async (el: HTMLElement, ms: number): Promise<{ readonly opacity: number; readonly x: number }> => {
    let opacity = 1
    let x = 0
    const until = performance.now() + ms
    while (performance.now() < until) {
      const style = getComputedStyle(el)
      opacity = Math.min(opacity, Number(style.opacity))
      x = Math.max(x, Math.abs(new DOMMatrix(style.transform).m41))
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    return { opacity, x }
  }

  it("DY1: a ward spread on a dynamic element moves to the new one as its tag changes, at its landed values, and doesn't enter again", async () => {
    const [tag, setTag] = createSignal<"div" | "section">("div")
    // `<Dynamic>` is deprecated for `dynamic()`, the same primitive; the grill named it, so both.
    const makers: ReadonlyArray<readonly [string, (props: JSX.HTMLAttributes<HTMLElement>) => JSX.Element]> = [
      ["dynamic()", (props) => dynamic(tag)(props)],
      ["<Dynamic>", (props) => <Dynamic component={tag()} {...props} />],
    ]
    for (const [name, Made] of makers) {
      setTag("div")
      flush()
      const Box = (): JSX.Element => {
        const box = createWard({ initial: { opacity: 0, x: 40 }, animate: { opacity: 1, x: 0 }, transition: { type: "tween", duration: 0.3 } })
        return <Made class="box" {...box} />
      }
      const { host, unmount } = mount(() => <Box />)
      const first = host.querySelector<HTMLElement>("div.box")!
      await until(() => Number(getComputedStyle(first).opacity) > 0.99, 2000, `${name}: entered`)
      await new Promise((resolve) => setTimeout(resolve, 100))
      setTag("section")
      flush()
      const next = host.querySelector<HTMLElement>("section.box")
      expect(next, `${name}: on the new element`).not.toBeNull()
      expect(host.querySelector("div.box"), `${name}: the old one gone`).toBeNull()
      const shown = await across(next!, 400)
      expect(shown.opacity, `${name}: at its landed opacity throughout, no entrance`).toBeGreaterThan(0.99)
      expect(shown.x, `${name}: at its landed x throughout`).toBeLessThan(0.5)
      unmount()
    }
  })

  const QUICK = { type: "tween", duration: 0.1 } as const
  const BOX = { style: { display: "inline-block", width: "40px", height: "40px" } } as const
  const matrixOf = (el: HTMLElement): DOMMatrix => new DOMMatrix(getComputedStyle(el).transform)
  /** Hovers `el` until `held()` says its hover has taken. */
  const hover = async (el: HTMLElement, held: () => boolean): Promise<void> => {
    await until(
      () => {
        el.dispatchEvent(new PointerEvent("pointerenter", { pointerId: 1, pointerType: "mouse", bubbles: true }))
        return held()
      },
      2000,
      "its hover taken",
    )
  }

  it("VF1: a card that follows a grid and names whileHover lift hands lift to the photo that follows it", async () => {
    const Grid = (): JSX.Element => {
      const grid = createWard({ variants: { hidden: {}, shown: {} }, initial: "hidden", animate: "shown" })
      const card = createWard(BOX, { follow: grid, variants: { hidden: { opacity: 0 }, shown: { opacity: 1 }, lift: { y: -8 } }, whileHover: "lift", transition: QUICK })
      const photo = createWard(BOX, { follow: card, variants: { lift: { scale: 1.2 } }, transition: QUICK })
      return (
        <div {...grid}>
          <div class="card" {...card}>
            <span class="photo" {...photo} />
          </div>
        </div>
      )
    }
    const { host, unmount } = mount(() => <Grid />)
    const card = host.querySelector<HTMLElement>(".card")!
    const photo = host.querySelector<HTMLElement>(".photo")!
    await until(() => Number(getComputedStyle(card).opacity) > 0.99, 2000, "the card in, by the grid's names")
    await hover(card, () => matrixOf(card).m42 < -7.5)
    await until(() => matrixOf(photo).a > 1.19, 1000, "the photo at the card's lift")
    card.dispatchEvent(new PointerEvent("pointerleave", { pointerId: 1, pointerType: "mouse", bubbles: true }))
    await until(() => matrixOf(photo).a < 1.01, 1000, "and back as the hover ends")
    unmount()
  })

  it("VF4: a card that follows a grid and names whileHover lift with no variants of its own still hands lift to the photo that follows it", async () => {
    const Grid = (): JSX.Element => {
      const grid = createWard({ variants: { hidden: {}, shown: {} }, initial: "hidden", animate: "shown" })
      // A Variant child by its own word (Q26), naming a gesture and drawing nothing of its own.
      const card = createWard(BOX, { follow: grid, whileHover: "lift" })
      const photo = createWard(BOX, { follow: card, variants: { lift: { scale: 1.2 } }, transition: QUICK })
      return (
        <div {...grid}>
          <div class="card" {...card}>
            <span class="photo" {...photo} />
          </div>
        </div>
      )
    }
    const { host, unmount } = mount(() => <Grid />)
    const card = host.querySelector<HTMLElement>(".card")!
    const photo = host.querySelector<HTMLElement>(".photo")!
    await hover(card, () => matrixOf(photo).a > 1.19)
    card.dispatchEvent(new PointerEvent("pointerleave", { pointerId: 1, pointerType: "mouse", bubbles: true }))
    await until(() => matrixOf(photo).a < 1.01, 1000, "and back as the hover ends")
    unmount()
  })

  it("VF2: a card that follows a grid and names its own gesture enters by the grid's names, at its place in the grid's stagger", async () => {
    const Grid = (): JSX.Element => {
      const grid = createWard({ variants: { hidden: {}, shown: {} }, initial: "hidden", animate: "shown", followers: { stagger: 0.2 } })
      const card = { follow: grid, variants: { hidden: { opacity: 0 }, shown: { opacity: 1 }, lift: { y: -8 } }, whileHover: "lift", transition: { type: "tween", duration: 0.2 } } as const
      const first = createWard(BOX, card)
      const second = createWard(BOX, card)
      return (
        <div {...grid}>
          <div class="first" {...first} />
          <div class="second" {...second} />
        </div>
      )
    }
    const { host, unmount } = mount(() => <Grid />)
    const first = host.querySelector<HTMLElement>(".first")!
    const second = host.querySelector<HTMLElement>(".second")!
    expect([Number(getComputedStyle(first).opacity), Number(getComputedStyle(second).opacity)], "both start at the grid's initial, hidden").toEqual([0, 0])
    // When each passes halfway in: the second a stagger after the first.
    const halfway: Record<"first" | "second", number | undefined> = { first: undefined, second: undefined }
    const start = performance.now()
    await until(
      () => {
        const now = performance.now() - start
        if (halfway.first === undefined && Number(getComputedStyle(first).opacity) > 0.5) halfway.first = now
        if (halfway.second === undefined && Number(getComputedStyle(second).opacity) > 0.5) halfway.second = now
        return halfway.second !== undefined
      },
      2000,
      "both in",
    )
    expect(halfway.first, "the first in").toBeDefined()
    expect(halfway.second! - halfway.first!, "the second a stagger behind").toBeGreaterThan(120)
    unmount()
  })
})
