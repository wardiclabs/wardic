// A colour only the `colors` Feature reads at an end of a leg (#1106), through the DOM's Variable values
// rule: told to the leg's `UnreadColor` whatever its source, and, while `colors` is on its way, held at its
// start for up to 100 ms of the leg's frames, then eased from the leg's progress once the page reads it.
//
// - UC1: nothing coming: told, and it switches at its first frame, as a Discrete pair does.
// - UC2: coming and not arriving: its start held for 100 ms of the leg's frames, then switched.
// - UC3: a var() at each end, held, lands on its target as written.
// - UC4: the spaces registered inside the hold: from then on, the blend at the leg's progress, then its end.
//
// In this order, in a file of its own: culori's spaces are the page's, and once UC4 registers them, nothing
// here can read a colour as one it can't.
import * as Clock from "@wardic/core/Clock"
import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Color from "@wardic/dom/Color"
import * as DomInterpolators from "@wardic/dom/DomInterpolators"
import * as Feature from "@wardic/dom/unstable/Feature"
import * as Variables from "@wardic/dom/Variables"
import * as Effect from "effect/Effect"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Option from "effect/Option"
import * as Stream from "effect/Stream"
import { afterAll, afterEach, describe, expect, it } from "vitest"

// The DOM's registry, kept for the file: it forgets the pairs it resolved as the spaces register only
// while its scope is open, as an app's does for its page.
const runtime = ManagedRuntime.make(DomInterpolators.layer)
afterAll(() => runtime.dispose())

const mounted: Array<Element> = []
afterEach(() => {
  for (const el of mounted.splice(0)) el.remove()
})

/** An element in the document, under a parent that defines `vars`. */
const elementUnder = (vars: Record<string, string>): HTMLElement => {
  const parent = document.createElement("div")
  for (const [name, value] of Object.entries(vars)) parent.style.setProperty(name, value)
  const child = document.createElement("div")
  parent.append(child)
  document.body.append(parent)
  mounted.push(parent)
  return child
}

/** A Clock whose time the test moves: each frame of the leg is drawn at `at()`. */
const clockAt = (start: number): { readonly clock: Clock.Clock["Service"]; readonly moveTo: (ms: number) => void } => {
  let at = start
  return {
    clock: { ticks: Stream.empty, tick: () => Effect.void, now: () => at, frameAt: () => at },
    moveTo: (ms) => {
      at = ms
    },
  }
}

/** What the leg told, and the answer it gave. */
const telling = (coming: boolean): { readonly told: Array<readonly [string, string, string]>; readonly tell: Feature.TellUnreadColor } => {
  const told: Array<readonly [string, string, string]> = []
  return {
    told,
    tell: (key, colour, written) => {
      told.push([key, colour, written])
      return coming
    },
  }
}

/** The blend the rule builds for a leg of `key` on `el`, told by `tell`, on `clock`. */
const legBlend = (el: Element, key: string, from: string, to: string, tell: Feature.TellUnreadColor, clock: Clock.Clock["Service"]): InterpolatorRegistry.KeyBlend =>
  runtime.runSync(
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      const rule = registry.keyBlendOf(key, from, to)
      expect(Option.isSome(rule), "the rule takes the pair").toBe(true)
      return yield* Option.getOrThrow(rule)
    }).pipe(
      InterpolatorRegistry.withKeyRules([Variables.values(el)]),
      Effect.provideService(Feature.UnreadColor, tell),
      Effect.provideService(Clock.Clock, clock),
    ),
  )

const WIDE = "oklch(0.7 0.15 250)"
const HOT = "#f9bd09"

describe("a colour the page can't read yet, at an end of a leg (#1106)", () => {
  it("UC1: with nothing coming, it's told, and switches at its first frame, as a Discrete pair does", () => {
    expect(Color.spacesRegistered(), "nothing has registered the spaces yet").toBe(false)
    const { told, tell } = telling(false)
    const { clock, moveTo } = clockAt(1000)
    // Read off the page as the leg starts: no target names it, and no var() gives it.
    const blend = legBlend(elementUnder({}), "background-color", WIDE, HOT, tell, clock)
    expect(told).toEqual([["background-color", WIDE, WIDE]])
    expect(blend(0, false)).toBe(WIDE)
    moveTo(1016)
    expect(blend(0.03, false)).toBe(HOT)
  })

  it("UC2: with `colors` coming and not arriving, its start is held for 100 ms of the leg's frames, then it switches", () => {
    const { tell } = telling(true)
    const { clock, moveTo } = clockAt(1000)
    const blend = legBlend(elementUnder({}), "background-color", WIDE, HOT, tell, clock)
    expect(blend(0, false)).toBe(WIDE)
    moveTo(1050)
    expect(blend(0.1, false)).toBe(WIDE)
    moveTo(1099)
    expect(blend(0.2, false)).toBe(WIDE)
    moveTo(1100)
    expect(blend(0.2, false)).toBe(HOT)
    moveTo(1116)
    expect(blend(0.23, false)).toBe(HOT)
  })

  it("UC3: a var() at each end, held, is told as written, and lands on its target as written", () => {
    const { told, tell } = telling(true)
    const { clock, moveTo } = clockAt(1000)
    const el = elementUnder({ "--wide": WIDE, "--hot": HOT })
    const blend = legBlend(el, "border-color", "var(--wide)", "var(--hot)", tell, clock)
    expect(told).toEqual([["border-color", WIDE, "var(--wide)"]])
    expect(blend(0, false)).toBe(WIDE)
    moveTo(1050)
    expect(blend(0.1, false), "held").toBe(WIDE)
    moveTo(1066)
    expect(blend(1, true)).toBe("var(--hot)")
  })

  it("UC4: once the spaces register inside the hold, it's the blend at the leg's progress from then on, then its end", () => {
    const { tell } = telling(true)
    const { clock, moveTo } = clockAt(1000)
    const blend = legBlend(elementUnder({}), "background-color", WIDE, HOT, tell, clock)
    expect(blend(0, false)).toBe(WIDE)
    moveTo(1040)
    expect(blend(0.08, false)).toBe(WIDE)
    // `colors` arrives: what the Feature's build does.
    Color.registerSpaces()
    moveTo(1056)
    // The pair as the DOM's registry blends it now, at the same progress: a colour between the two.
    const at = (t: number): unknown => runtime.runSync(Effect.flatMap(InterpolatorRegistry.InterpolatorRegistry, (registry) => registry.interpolate(WIDE, HOT, t)))
    expect(at(0.5), "the registry reads the wide colour now").not.toBe(HOT)
    expect(blend(0.5, false)).toBe(at(0.5))
    moveTo(1500)
    expect(blend(1, true)).toBe("rgb(249, 189, 9)")
  })
})
