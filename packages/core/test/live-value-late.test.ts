// The Live values that report the frames' time keep it through a frame a long task delayed (#1046, ADR-0027
// *Amendment (#1046)*): `time` counts every frame's time and `eachFrame` gets the frames' time and delta, on
// the frame timeline; `velocity` reads a change over the time it took, the wall time between its reads.
//
// - LVL1: `time` made in a long task, its first frame told late by its lag (Chromium's, stamped when it
//   was due): it counts what the ticks' timestamps advanced, the task's time in the frame after included.
// - LVL2: `time` made at a long task's end while the loop runs, its frame late by its gap (WebKit's,
//   stamped when it ran): it counts the whole gap.
// - LVL3: `eachFrame` made in a long task, its frame told late by its lag: its time at the frame after is
//   that frame's own, and its delta that frame's, held to 40 ms.
// - LVL4: `eachFrame` made at a long task's end, its frame late by its gap: its first delta is the gap's.
// - LVL5: a velocity whose source changes after a frame told late by its lag ran: over the 16.67 ms the
//   change took, though the frame after's stamp is 116.67 ms after the late one's.
// - LVL6: a velocity whose source changes at a long task's end, its frame late by its gap: over the gap.
import * as LiveValue from "@wardic/core/LiveValue"
import { it as effect } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { describe, expect } from "vitest"
import { lateLoop } from "./late-loop.ts"

/** A 60 Hz frame, in seconds. */
const F = 1 / 60

/** A 60 Hz frame, in ms. */
const F_MS = 1000 / 60

/** `lateLoop`'s loop with an AtomRegistry beside it, built in the test's Scope. */
const lateLiveLoop = Effect.fnUntraced(function* () {
  const late = yield* lateLoop()
  const context = yield* Layer.build(Layer.merge(late.loop, AtomRegistry.layer))
  return { ...late, context }
})

/**
 * The loop running at 60 Hz, frames stamped when they run (WebKit's), from `from` ms: `n` frames, so
 * its interval is timed. Returns the last frame's stamp.
 */
const runningAt60 = (advance: (dt: number, stamp: number, ran: number) => Effect.Effect<boolean>, from: number, n: number) =>
  Effect.gen(function* () {
    for (let k = 0; k < n; k++) yield* advance(F, from + k * F_MS, from + k * F_MS)
    return from + (n - 1) * F_MS
  })

describe("the Live values that report the frames' time keep it through a late frame (#1046)", () => {
  effect.effect("LVL1: time made in a long task counts the frame after's whole dt, its first frame told late by its lag", () =>
    Effect.gen(function* () {
      const { advance, at, context } = yield* lateLiveLoop()
      // Made in a long task, at 1010 ms.
      at.ran = 1010
      const time = yield* Effect.provide(LiveValue.time(), context)
      const registry = Context.get(context, AtomRegistry.AtomRegistry)
      // The frame the task delayed: due at 1000, run at 1100. The next, at 1116.67, its dt the task's time.
      yield* advance(F, 1000, 1100)
      yield* advance(0.11667, 1116.67, 1116.67)
      expect(registry.get(time), "the ticks' dt, the task's time among them").toBeCloseTo((F + 0.11667) * 1000, 3)
    }).pipe(Effect.scoped))

  effect.effect("LVL2: time made at a long task's end counts the whole gap of a frame late by it", () =>
    Effect.gen(function* () {
      const { advance, at, context } = yield* lateLiveLoop()
      // The loop running: a `time` from the start, ticking at 60 Hz.
      yield* Effect.provide(LiveValue.time(), context)
      const last = yield* runningAt60(advance, 1000, 6)
      // A 50 ms task; made at its end. Its frame stamped when it ran, 50.67 ms after the last.
      at.ran = last + 50
      const time = yield* Effect.provide(LiveValue.time(), context)
      const registry = Context.get(context, AtomRegistry.AtomRegistry)
      yield* advance(0.05067, last + 50.67, last + 50.67)
      yield* advance(F, last + 50.67 + F_MS, last + 50.67 + F_MS)
      expect(registry.get(time), "the gap and the frame after").toBeCloseTo((0.05067 + F) * 1000, 3)
    }).pipe(Effect.scoped))

  effect.effect("LVL3: eachFrame made in a long task: at the frame after, its time is that frame's own, its delta held to 40 ms", () =>
    Effect.gen(function* () {
      const { advance, at, context } = yield* lateLiveLoop()
      const calls: Array<readonly [number, number]> = []
      at.ran = 1010
      yield* Effect.provide(LiveValue.eachFrame((time, delta) => calls.push([time, delta])), context)
      yield* advance(F, 1000, 1100)
      yield* advance(0.11667, 1116.67, 1116.67)
      expect(calls.length).toBe(2)
      expect(calls[1]![0], "its time: the frame after's dt, the task's time in it").toBeCloseTo(116.67, 2)
      expect(calls[1]![1], "its delta, held to 40 ms").toBe(40)
    }).pipe(Effect.scoped))

  effect.effect("LVL4: eachFrame made at a long task's end: its first delta is the whole gap of a frame late by it", () =>
    Effect.gen(function* () {
      const { advance, at, context } = yield* lateLiveLoop()
      yield* Effect.provide(LiveValue.time(), context)
      const last = yield* runningAt60(advance, 1000, 6)
      at.ran = last + 30
      const calls: Array<readonly [number, number]> = []
      yield* Effect.provide(LiveValue.eachFrame((time, delta) => calls.push([time, delta])), context)
      // A 30 ms task: a gap of 30.67 ms, under the 40 ms its delta is held to.
      yield* advance(0.03067, last + 30.67, last + 30.67)
      expect(calls.length).toBe(1)
      expect(calls[0]![1], "the gap's").toBeCloseTo(30.67, 2)
    }).pipe(Effect.scoped))

  effect.effect("LVL5: a velocity whose source changes after a frame told late by its lag ran reads the change over the time it took", () =>
    Effect.gen(function* () {
      const { advance, at, context } = yield* lateLiveLoop()
      const source = Atom.make(0)
      const registry = Context.get(context, AtomRegistry.AtomRegistry)
      const speed = yield* Effect.provide(LiveValue.velocity(source), context)
      // Moving in a long task, at 1010 ms: 10 by the frame the task delayed, due at 1000 and run at 1100.
      at.ran = 1010
      registry.set(source, 10)
      yield* advance(F, 1000, 1100)
      // 20 more by the frame after, run 16.67 ms later, its stamp 116.67 ms after the late frame's.
      registry.set(source, 30)
      yield* advance(0.11667, 1116.67, 1116.67)
      expect(registry.get(speed), "20 over the 16.67 ms it took").toBeCloseTo(20 / 0.01667, 0)
    }).pipe(Effect.scoped))

  effect.effect("LVL6: a velocity whose source changes at a long task's end reads the change over the whole gap of a frame late by it", () =>
    Effect.gen(function* () {
      const { advance, at, context } = yield* lateLiveLoop()
      yield* Effect.provide(LiveValue.time(), context)
      const source = Atom.make(0)
      const registry = Context.get(context, AtomRegistry.AtomRegistry)
      const speed = yield* Effect.provide(LiveValue.velocity(source), context)
      const last = yield* runningAt60(advance, 1000, 6)
      at.ran = last + 50
      registry.set(source, 25)
      yield* advance(0.05067, last + 50.67, last + 50.67)
      expect(registry.get(speed), "25 over the gap").toBeCloseTo(25 / 0.05067, 1)
    }).pipe(Effect.scoped))
})
