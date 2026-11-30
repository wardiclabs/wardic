/**
 * A pair of numbers that core's number blend takes is computed in a blend machine's own loop, with no blend to
 * call (#1036, ADR-0030 *Amendment (#1036)*). What it draws is that blend's, and a pair a kind an app registers
 * ahead reads, or a Key rule takes, keeps its blend.
 *
 * - NL1: `animateValues`' (tweened, and repeating in reverse), `keyframesValues`' (and mirrored) and
 *   `springBlend`'s frames on core's registry are, value for value (`Object.is`), those of a registry where a
 *   copy of core's number kind, registered ahead, blends every pair: over seeded random ends, and NaN,
 *   ±Infinity, −0, a difference past 1e308 and denormals.
 * - NL2: a number kind an app registers ahead (`t²`) blends every pair of numbers, in all three.
 * - NL3: a Key rule that takes a pair of numbers keeps its blend, a tween's and each keyframes Interval's.
 * - NL4: a registry an app makes from core's with a `resolve` of its own blends every pair through that.
 */
import type * as Frame from "@wardic/core/Frame"
import * as Interpolator from "@wardic/core/Interpolator"
import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Machine from "@wardic/core/Machine"
import type * as Values from "@wardic/core/Values"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import { describe, expect, it } from "@effect/vitest"
import { seeded } from "./seeded.ts"

/** A frame's time step: 60 a second. */
const FRAME = 1 / 60

/** How many frames each machine is stepped: past every run's end. */
const FRAMES = 240

/** A registry with `entry` registered ahead of core's kinds. */
const registeredAhead = (entry: Interpolator.Entry<number, number>): Layer.Layer<InterpolatorRegistry.InterpolatorRegistry> =>
  Layer.effect(InterpolatorRegistry.InterpolatorRegistry)(Effect.tap(InterpolatorRegistry.make(), (registry) => registry.register(entry)))

/** Core's number kind, copied: the same reading and blend, but not core's own, so every pair blends through it. */
const COPY_OF_NUMBER: Interpolator.Entry<number, number> = { ...Interpolator.number }

/** A number kind of an app's own, blending along `t²`. */
const SQUARED: Interpolator.Entry<number, number> = {
  ...Interpolator.number,
  name: "squared",
  blend: (from, to) => Option.some((t) => from + (to - from) * t * t),
}

/** A value as `Object.is` tells it apart: −0 and NaN by name. */
const named = (value: unknown): string => {
  if (Object.is(value, -0)) return "-0"
  return String(value)
}

/** Every key's value, by name, at each of `FRAMES` frames from `machine`'s start, and each frame's `done`. */
const drawn = (machine: Machine.Machine<Frame.Frame<Values.Values>>, keys: ReadonlyArray<string>): ReadonlyArray<string> => {
  const step = machine.start()
  const out: Array<string> = []
  for (let frame = 0; frame < FRAMES; frame++) {
    const { value, done } = step(FRAME)
    for (const key of keys) out.push(`${key}=${named(value[key])}`)
    out.push(`done=${done}`)
  }
  return out
}

/** Ends where a computed blend could draw what the number blend doesn't. */
const EDGES: ReadonlyArray<readonly [number, number]> = [
  [Number.NaN, 1],
  [0, Number.NaN],
  [Number.POSITIVE_INFINITY, 0],
  [0, Number.POSITIVE_INFINITY],
  [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY],
  [-0, -0],
  [-0, 0],
  [1e308, -1e308],
  [-1e308, 1e308],
  [5e-324, -5e-324],
  [0.1, 0.3],
  [1, 1],
]

/** `count` seeded pairs of ends, across magnitudes from 1e-4 to 1e7, then the edges. */
const pairsOf = (count: number): ReadonlyArray<readonly [number, number]> => {
  const random = seeded(1036)
  const end = (): number => (random() - 0.5) * 10 ** Math.floor(random() * 12 - 4)
  return [...Array.from({ length: count }, () => [end(), end()] as const), ...EDGES]
}

/** The bags `pairs` make: `from`, `to` and keyframes stops through the middle and back, keyed `k0`, `k1`, … */
const bagsOf = (pairs: ReadonlyArray<readonly [number, number]>) => {
  const from: Record<string, number> = {}
  const to: Record<string, number> = {}
  const stops: Record<string, ReadonlyArray<number>> = {}
  pairs.forEach(([a, b], i) => {
    from[`k${i}`] = a
    to[`k${i}`] = b
    stops[`k${i}`] = [a, (a + b) / 2, b, a]
  })
  return { from, to, stops, keys: Object.keys(to) }
}

/** Each blend machine built from `bags`, by name. */
const machinesOf = (bags: ReturnType<typeof bagsOf>) => ({
  tween: Machine.animateValues(bags.from, bags.to, { duration: 2, ease: "easeInOut" }),
  reversing: Machine.animateValues(bags.from, bags.to, { duration: 1, ease: "linear", repeat: 2, repeatType: "reverse" }),
  keyframes: Machine.keyframesValues(bags.stops, { duration: 2, ease: "easeInOut" }),
  mirrored: Machine.keyframesValues(bags.stops, { duration: 1, repeat: 2, repeatType: "mirror" }),
  spring: Machine.springBlend(bags.from, bags.to, { stiffness: 120, damping: 8 }),
})

describe("a pair of numbers core's number blend takes (#1036)", () => {
  it.effect("NL1: draws what core's number blend draws, value for value, in every blend machine", () =>
    Effect.gen(function* () {
      const bags = bagsOf(pairsOf(200))
      for (const [name, machine] of Object.entries(machinesOf(bags))) {
        const computed = yield* Effect.provide(machine, InterpolatorRegistry.layer)
        const blended = yield* Effect.provide(machine, registeredAhead(COPY_OF_NUMBER))
        expect(drawn(computed, bags.keys), name).toEqual(drawn(blended, bags.keys))
      }
    }))

  it.effect("NL2: a number kind an app registers ahead blends every pair of numbers", () =>
    Effect.gen(function* () {
      const squared = registeredAhead(SQUARED)
      // Linear runs from 0 to 100, read halfway, at the 30th frame: t is 0.5, so t² draws 25 where core's
      // blend draws 50.
      const tween = (yield* Effect.provide(Machine.animateValues({ x: 0 }, { x: 100 }, { duration: 1, ease: "linear" }), squared)).start()
      const keyframes = (yield* Effect.provide(Machine.keyframesValues({ x: [0, 100] }, { duration: 1, ease: "linear" }), squared)).start()
      for (let frame = 0; frame < 29; frame++) {
        tween(FRAME)
        keyframes(FRAME)
      }
      expect(tween(FRAME).value.x).toBeCloseTo(25, 10)
      expect(keyframes(FRAME).value.x).toBeCloseTo(25, 10)
      // A spring's progress p, read from core's blend of 0 to 1, draws p² through the app's kind.
      const linear = (yield* Effect.provide(Machine.springBlend({ x: 0 }, { x: 1 }), InterpolatorRegistry.layer)).start()
      const spring = (yield* Effect.provide(Machine.springBlend({ x: 0 }, { x: 1 }), squared)).start()
      for (let frame = 0; frame < 12; frame++) {
        const p = linear(FRAME).value.x as number
        expect(spring(FRAME).value.x, `frame ${frame}`).toBeCloseTo(p * p, 12)
      }
    }))

  it.effect("NL3: a Key rule that takes a pair of numbers keeps its blend", () =>
    Effect.gen(function* () {
      const held: InterpolatorRegistry.KeyRule = {
        name: "held",
        blend: (key, from, to) => {
          if (key !== "x") return Option.none()
          return Option.some(
            Effect.succeed((_t: number, done: boolean) => {
              if (done) return to
              return from
            }),
          )
        },
      }
      const ruled = Layer.effect(InterpolatorRegistry.InterpolatorRegistry)(InterpolatorRegistry.make(Interpolator.defaults, [held]))
      const tween = (yield* Effect.provide(Machine.animateValues({ x: 0, y: 0 }, { x: 100, y: 100 }, { duration: 1, ease: "linear" }), ruled)).start()
      const keyframes = (yield* Effect.provide(Machine.keyframesValues({ x: [0, 40, 100] }, { duration: 1, ease: "linear" }), ruled)).start()
      for (let frame = 0; frame < 30; frame++) {
        tween(FRAME)
        keyframes(FRAME)
      }
      const mid = tween(FRAME).value
      expect([mid.x, mid.y]).toEqual([0, expect.closeTo(51.67, 1)])
      // Past the first Interval, at 40: the second Interval's rule holds its own start.
      expect(keyframes(FRAME).value.x).toBe(40)
    }))

  it.effect("NL4: a registry made from core's with a resolve of its own blends every pair through that", () =>
    Effect.gen(function* () {
      // Core's registry, copied with a `resolve` that blends a pair of numbers along t², as an app might wrap it.
      const wrapped = Layer.effect(InterpolatorRegistry.InterpolatorRegistry)(
        Effect.map(InterpolatorRegistry.make(), (registry): InterpolatorRegistry.InterpolatorRegistry["Service"] => ({
          ...registry,
          resolve: <From, To>(from: From, to: To) => {
            if (!Predicate.isNumber(from)) return registry.resolve(from, to)
            if (!Predicate.isNumber(to)) return registry.resolve(from, to)
            return Effect.succeed((t: number) => (from + (to - from) * t * t) as From | To)
          },
        })),
      )
      const tween = (yield* Effect.provide(Machine.animateValues({ x: 0 }, { x: 100 }, { duration: 1, ease: "linear" }), wrapped)).start()
      for (let frame = 0; frame < 29; frame++) tween(FRAME)
      // Halfway, at the 30th frame: t² draws 25 where core's blend draws 50.
      expect(tween(FRAME).value.x).toBeCloseTo(25, 10)
    }))
})
