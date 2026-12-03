// `createRuneWith(rune, api)` (probe: behaviour-runes, the rune-with grill): one value that's a rune and
// carries an API, as an app's own utility hands one back, with real frames.
//
// - CW1: a plain rune with an API, a carousel's: a ward of it alone moves as its API changes what its getter
//   gives, read live; a ward of it beside the app's own rune, the same; a spread of the value is its rune's
//   keys alone.
// - CW2: a behaviour with an API, a swipe's: its ward hears the drag through `ward.drag`, as any behaviour's
//   does, and its API reads what it heard; a spread of it gives nothing.
// - CW3: development refuses an API member named like one of its rune's keys, naming it, and a second API on
//   a value that carries one; a rune given twice is never changed, each call giving a value of its own.
import * as Bool from "effect/Boolean"
import { createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createRune, createRuneWith, createWard } from "../src/hooks/index.ts"
import { raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle } from "./reorder-scene.tsx"

afterEach(resetScene)

const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await raf()
}

/** A carousel, as an app writes one: its track's offset a rune, read through a getter; its moves an API. */
const createCarousel = (count: number) => {
  const [index, setIndex] = createSignal(0)
  return createRuneWith(
    {
      get animate() {
        return { x: -index() * 100 }
      },
      transition: { type: "tween" as const, duration: 0.05 },
    },
    {
      index,
      next: (): void => {
        setIndex((i) => Math.min(i + 1, count - 1))
      },
      prev: (): void => {
        setIndex((i) => Math.max(i - 1, 0))
      },
    },
  )
}

/** Its element's `x`, as its transform paints it. */
const xOf = (el: HTMLElement): number => new DOMMatrix(getComputedStyle(el).transform).m41

describe("createRuneWith (probe: behaviour-runes, the rune-with grill)", () => {
  it("CW1: a plain rune with an API moves as its API says, alone and composed, and its API never reaches the element", async () => {
    const alone = createCarousel(3)
    const shared = createCarousel(3)
    const { host } = mount(() => {
      const track = createWard(alone)
      const composed = createWard({ style: { width: "40px", height: "20px" } }, shared)
      return (
        <div>
          <div data-id="alone" {...track} />
          <div data-id="composed" {...composed} />
        </div>
      )
    })
    const el = (id: string): HTMLElement => host.querySelector<HTMLElement>(`[data-id="${id}"]`) as HTMLElement
    await frames(3)
    expect(xOf(el("alone")), "where it starts").toBe(0)
    alone.next()
    shared.next()
    shared.next()
    flush()
    await until(() => Math.abs(xOf(el("alone")) + 100) < 0.5 && Math.abs(xOf(el("composed")) + 200) < 0.5)
    expect(alone.index(), "its API's own read").toBe(1)
    expect(el("composed").style.width, "the app's own rune beside it").toBe("40px")
    // A spread of the value, and its keys, are its rune's alone: its API is there to call, and nowhere else.
    expect(Object.keys({ ...alone }), "a spread of it").toEqual(["animate", "transition"])
  })

  it("CW2: a behaviour with an API hears its ward's drag, and its API reads what it heard", async () => {
    const createSwipe = () => {
      const [swiped, setSwiped] = createSignal(0)
      return createRuneWith(
        createRune((ward) => {
          ward.drag.onSample((sample) => {
            if (sample.phase === "end") setSwiped(sample.offset.x)
          })
          return { drag: "x" as const, dragMomentum: false }
        }),
        { swiped },
      )
    }
    const swipe = createSwipe()
    const { host } = mount(() => {
      const card = createWard({ style: { position: "absolute", left: "40px", top: "40px", width: "80px", height: "40px", background: "#9cf" } }, swipe)
      return <div data-id="card" {...card} />
    })
    await settle()
    const card = host.querySelector<HTMLElement>('[data-id="card"]') as HTMLElement
    const g = centreOf(card)
    await mouse.down(g)
    await glide(g, add(g, 60, 0), 8)
    await mouse.up(add(g, 60, 0))
    await settle()
    expect(swipe.swiped(), "what its behaviour heard, read through its API").toBeCloseTo(60, -1)
    expect(Object.keys({ ...swipe }), "a spread of it: a behaviour has no keys of its own, and its API is none").toEqual([])
  })

  it("CW3: development refuses a clash, a second API and a bare function, a ref's API is read-only, and a rune given twice is never changed", () => {
    allowDiagnostic("WARDIC_RUNE_WITH_INVALID", "CW3 makes it on purpose")
    const TRACK = { transition: { type: "tween" as const, duration: 0.05 } }
    // Development's word, checked through a call the types don't see: for a plain rune they refuse a clash and
    // a second API, and a bare function anywhere, before any of them runs.
    const untyped = createRuneWith as unknown as (rune: object, api: object) => object
    expect(() => untyped(TRACK, { transition: (): void => undefined }), "an API member named like one of its rune's keys").toThrow(/"transition"/)
    const first = createRuneWith(TRACK, { next: (): void => undefined })
    const second = createRuneWith(TRACK, { prev: (): void => undefined })
    expect(Object.keys(TRACK), "the rune given twice, as it was").toEqual(["transition"])
    expect(Bool.or("next" in TRACK, "prev" in TRACK), "no API put on it").toBe(false)
    expect(Object.isFrozen(TRACK), "nor frozen").toBe(false)
    expect(Bool.and("next" in first, Bool.not("prev" in first)), "each call's value its own").toBe(true)
    expect("prev" in second).toBe(true)
    expect(() => untyped(first, { prev: (): void => undefined }), "a second API on a value that carries one").toThrow(/already carries an API/)
    // A function that's no ref carrying its props: a behaviour written without `createRune`, which would do nothing.
    expect(() => untyped((): object => ({ drag: "x" }), { swiped: (): number => 0 }), "a bare function").toThrow(/isn't a rune/)
    // A ref carrying its props, as a Reorder group is: given its API as it is, each member read-only.
    const ref = Object.defineProperty((_element: unknown): void => undefined, "ref", { value: (): void => undefined, enumerable: true })
    const given = untyped(ref, { item: (): number => 1 })
    const item = Object.getOwnPropertyDescriptor(given, "item")
    expect(given, "the ref itself, still a ref").toBe(ref)
    expect(Bool.or(item?.writable === true, item?.configurable === true), "its API read-only").toBe(false)
  })
})
