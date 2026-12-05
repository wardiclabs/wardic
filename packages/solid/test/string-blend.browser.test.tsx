// The shared string blend on the page (#1086; core's complex tier with `@wardic/dom`'s tokens), on
// Solid 2. Every other pair is pinned by core's UN1–UN6 and DP16 and dom's CL22–CL24, CU1, CU2 and AN16.
//
// - SN1: a shadow whose colour is written by name, red → blue, fades through the colours between.
//   Before #1086 a name was text, so the lengths blended and the colour was blue from the first frame.
// - SN2: a blur in `em` going to one in `px` blends from the start's 16px to 4px, as the browser
//   blends it, through a `calc()` the browser resolves. Before #1086 the numbers blended as one,
//   written in the target's unit: `blur(1px)` to `blur(4px)`, never the start's 16px.
// - SN3: a shadow going to Tailwind's `shadow-none`, `0 0 #0000`, moves to it. Before #1086 the frames
//   wrote its bare zeros' numbers with no unit (`0 0.5 rgba(…)`), which the browser drops, so the
//   shadow held its start until the last frame.
// - SN4: the same shadow's blur, a length `0 0 #0000` doesn't write, blends to 0 with it, as the
//   browser blends it. Before #1086 the target's missing lengths weren't 0, as a start's were, so
//   the blur went at the first frame.
import { DomLive } from "@wardic/dom"
import { wardic, WardicProvider, type WardicTransition, type WardicValues } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import * as Option from "effect/Option"
import { createSignal, flush } from "solid-js"
import { describe, expect, it } from "vitest"
import { raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const LINEAR: WardicTransition = { type: "tween", duration: 1, ease: "linear" }

// A shadow isn't among the typed keys; the binding writes it as any CSS property.
const RED = { boxShadow: "4px 4px 0px red" } as WardicValues
const BLUE = { boxShadow: "8px 8px 8px blue" } as WardicValues
const RAISED = { boxShadow: "0 1px 3px rgba(0, 0, 0, 0.5)" } as WardicValues
const SHADOW_NONE = { boxShadow: "0 0 #0000" } as WardicValues

const BLUR_PX_RE = /^blur\(([\d.]+)px\)$/
const OFFSET_Y_RE = /\)\s+\S+\s+([\d.]+)px/
const BLUR_RE = /\)\s+\S+\s+\S+\s+([\d.]+)px/

/** The length a regex captures from a computed shadow (`rgba(…) x y blur spread`), or NaN for none. */
const lengthOf =
  (re: RegExp) =>
  (shadow: string): number =>
    Option.match(Option.fromNullishOr(re.exec(shadow)), { onNone: () => Number.NaN, onSome: ([, n]) => Number(n) })

/** A computed shadow's vertical offset. */
const offsetYOf = lengthOf(OFFSET_Y_RE)

/** A computed shadow's blur. */
const blurOf = lengthOf(BLUR_RE)

/** A computed filter's blur, `blur(…px)`. */
const filterBlurOf = lengthOf(BLUR_PX_RE)

const RGB_RE = /rgb\((\d+), (\d+), (\d+)\)/

/** A value's first `rgb()` channels, or `None` when it writes none. */
const rgbOf = (value: string): Option.Option<readonly [number, number, number]> =>
  Option.map(Option.fromNullishOr(RGB_RE.exec(value)), ([, r, g, b]) => [Number(r), Number(g), Number(b)] as const)

/** A colour strictly between red and blue: some red, some blue, no green. */
const isBetween = (value: string): boolean =>
  Option.match(rgbOf(value), { onNone: () => false, onSome: ([r, g, b]) => r > 0 && r < 255 && g === 0 && b > 0 && b < 255 })

describe("the shared string blend on the page (#1086)", () => {
  it("SN1: a shadow's named colour fades: 4px 4px 0px red → 8px 8px 8px blue", async () => {
    let el!: HTMLDivElement
    const [on, setOn] = createSignal(false)
    mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.div
          ref={(n: HTMLDivElement) => (el = n)}
          style={{ width: "40px", height: "40px" }}
          initial={RED}
          animate={Bool.match(on(), { onTrue: () => BLUE, onFalse: () => RED })}
          transition={LINEAR}
        />
      </WardicProvider>
    ))
    await raf()
    await raf()

    setOn(true)
    flush()
    const seen: Array<string> = []
    await until(() => {
      seen.push(getComputedStyle(el).boxShadow)
      return getComputedStyle(el).boxShadow === "rgb(0, 0, 255) 8px 8px 8px 0px"
    }, 3000)

    // The frames on the way paint a colour between the two, its red falling.
    const partway = seen.filter(isBetween)
    expect(partway.length, `frames: ${seen.join(" | ")}`).toBeGreaterThan(10)
    const reds = partway.map((value) => Option.match(rgbOf(value), { onNone: () => Number.NaN, onSome: ([r]) => r }))
    expect(reds).toEqual([...reds].sort((a, b) => b - a))
  })

  it("SN2: a blur in em going to one in px blends as the browser blends it: blur(1em) → blur(4px)", async () => {
    let el!: HTMLDivElement
    const [on, setOn] = createSignal(false)
    mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.div
          ref={(n: HTMLDivElement) => (el = n)}
          style={{ width: "40px", height: "40px", "font-size": "16px" }}
          initial={{ filter: "blur(1em)" }}
          animate={Bool.match(on(), { onTrue: () => ({ filter: "blur(4px)" }), onFalse: () => ({ filter: "blur(1em)" }) })}
          transition={LINEAR}
        />
      </WardicProvider>
    ))
    await raf()
    await raf()
    expect(getComputedStyle(el).filter).toBe("blur(16px)")

    setOn(true)
    flush()
    const seen: Array<string> = []
    await until(() => {
      seen.push(getComputedStyle(el).filter)
      return el.style.filter === "blur(4px)"
    }, 3000)

    // The frames on the way draw a blur between the two, falling: 16px to 4px, never under 4px.
    const blurs = seen.map(filterBlurOf).filter((blur) => blur > 4 && blur < 16)
    expect(blurs.length, `frames: ${seen.join(" | ")}`).toBeGreaterThan(10)
    expect(blurs).toEqual([...blurs].sort((a, b) => b - a))
    expect(seen.filter((value) => filterBlurOf(value) < 4), `frames: ${seen.join(" | ")}`).toEqual([])
  })

  it("SN3: a shadow going to Tailwind's shadow-none moves to it: 0 1px 3px rgba(0, 0, 0, 0.5) → 0 0 #0000", async () => {
    let el!: HTMLDivElement
    const [on, setOn] = createSignal(false)
    mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.div
          ref={(n: HTMLDivElement) => (el = n)}
          style={{ width: "40px", height: "40px" }}
          initial={RAISED}
          animate={Bool.match(on(), { onTrue: () => SHADOW_NONE, onFalse: () => RAISED })}
          transition={LINEAR}
        />
      </WardicProvider>
    ))
    await raf()
    await raf()
    expect(offsetYOf(getComputedStyle(el).boxShadow)).toBe(1)

    setOn(true)
    flush()
    const seen: Array<string> = []
    await until(() => {
      seen.push(getComputedStyle(el).boxShadow)
      return offsetYOf(getComputedStyle(el).boxShadow) === 0
    }, 3000)

    // The frames on the way draw an offset between the two, falling.
    const offsets = seen.map(offsetYOf).filter((y) => y > 0 && y < 1)
    expect(offsets.length, `frames: ${seen.join(" | ")}`).toBeGreaterThan(10)
    expect(offsets).toEqual([...offsets].sort((a, b) => b - a))
  })

  it("SN4: its blur, a length shadow-none doesn't write, blends to 0 with it: 0 1px 3px rgba(0, 0, 0, 0.5) → 0 0 #0000", async () => {
    let el!: HTMLDivElement
    const [on, setOn] = createSignal(false)
    mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.div
          ref={(n: HTMLDivElement) => (el = n)}
          style={{ width: "40px", height: "40px" }}
          initial={RAISED}
          animate={Bool.match(on(), { onTrue: () => SHADOW_NONE, onFalse: () => RAISED })}
          transition={LINEAR}
        />
      </WardicProvider>
    ))
    await raf()
    await raf()
    expect(blurOf(getComputedStyle(el).boxShadow)).toBe(3)

    setOn(true)
    flush()
    const seen: Array<string> = []
    await until(() => {
      seen.push(getComputedStyle(el).boxShadow)
      return offsetYOf(getComputedStyle(el).boxShadow) === 0
    }, 3000)

    // The frames on the way draw a blur between the two, falling.
    const blurs = seen.map(blurOf).filter((blur) => blur > 0 && blur < 3)
    expect(blurs.length, `frames: ${seen.join(" | ")}`).toBeGreaterThan(10)
    expect(blurs).toEqual([...blurs].sort((a, b) => b - a))
  })
})
