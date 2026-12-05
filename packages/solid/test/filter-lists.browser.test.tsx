// Two filter lists on the page (#1085; `@wardic/dom`'s `filterLists` Key rule), on Solid 2: a start
// the binding reads from the element's computed style, in the browser's spelling, blends with an
// authored target function by function. Every other pair is pinned by dom's FL1–FL10.
//
// - FB1: a logo darkened by Tailwind's `brightness-0` (its CSS: `brightness(0%)`, computed as
//   `brightness(0)`) going to `brightness(0) invert(1)` grows the invert from 0. Before #1085 the
//   start had fewer numbers than the target, so the pair switched at the first frame.
import { DomLive } from "@wardic/dom"
import { wardic, WardicProvider, type WardicTransition } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import * as Option from "effect/Option"
import { createSignal, flush } from "solid-js"
import { describe, expect, it } from "vitest"
import { raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const LINEAR: WardicTransition = { type: "tween", duration: 1, ease: "linear" }

/** Tailwind 4's `brightness-0`, as its CSS writes it, on a box that paints. */
const CSS = ".fl-logo { filter: brightness(0%); width: 40px; height: 40px; background: rgb(255, 0, 0) }"

const INVERT_RE = /invert\(([\d.]+)\)/

/** The amount in a filter's `invert(…)`, or NaN when it has none. */
const invertOf = (filter: string): number =>
  Option.match(Option.fromNullishOr(INVERT_RE.exec(filter)), { onNone: () => Number.NaN, onSome: ([, amount]) => Number(amount) })

describe("two filter lists on the page (#1085)", () => {
  it("FB1: a start read from a stylesheet's brightness-0 grows the invert it lacks: brightness(0) → brightness(0) invert(1)", async () => {
    let el!: HTMLDivElement
    const [on, setOn] = createSignal(false)
    mount(() => (
      <WardicProvider env={DomLive}>
        <style>{CSS}</style>
        <wardic.div
          ref={(n: HTMLDivElement) => (el = n)}
          class="fl-logo"
          animate={Bool.match(on(), { onTrue: () => ({ filter: "brightness(0) invert(1)" }), onFalse: () => ({}) })}
          transition={LINEAR}
        />
      </WardicProvider>
    ))
    await raf()
    await raf()
    expect(getComputedStyle(el).filter).toBe("brightness(0)")

    setOn(true)
    flush()
    const seen: Array<string> = []
    await until(() => {
      seen.push(el.style.filter)
      return el.style.filter === "brightness(0) invert(1)"
    }, 3000)

    // Every frame on the way is the start's brightness and an invert between 0 and 1, rising.
    const partway = seen.filter((filter) => invertOf(filter) > 0 && invertOf(filter) < 1)
    expect(partway.length, `frames: ${seen.join(" | ")}`).toBeGreaterThan(10)
    partway.forEach((filter) => expect(filter).toMatch(/^brightness\(0\) invert\(/))
    expect(partway.map(invertOf)).toEqual([...partway.map(invertOf)].sort((a, b) => a - b))
  })
})
