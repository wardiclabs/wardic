import * as Easing from "@wardic/core/Easing"
import type * as Frame from "@wardic/core/Frame"
import * as FrameLoop from "@wardic/core/FrameLoop"
import * as Machine from "@wardic/core/Machine"
import type * as Values from "@wardic/core/Values"
import { TestClock, testLayer } from "@wardic/test"
import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { kept } from "./kept.ts"

/**
 * A Frame handed to a sink is the run's until the next tick (ADR-0030, decision 11; #111): a
 * step may rewrite its Frame in place, as `springValues`', a tween's and the blends' do (*Amendment
 * (#895)*). `Machine.toStream` copies every Frame before it emits, so a Stream consumer owns each
 * emission, and `Machine.run`'s settled Frame is stable.
 *
 * - IP1 (#895): a tween's emissions are each their own Frame, with each tick's value.
 * - IP2 (#895): `animateValues`' emissions' records are each their own, with each tick's values.
 * - IP3 (#1031): `keyframesValues`' emissions' records are each their own, with each tick's values.
 */

/** A machine that rewrites one Frame per run, its `value` and `velocity` records too, settling on its third step. */
const rewriting = (): Machine.Machine<Frame.MultiPhysics> =>
  Machine.make({
    settles: true,
    span: { name: "test.rewriting", attributes: {} },
    start: () => {
      const frame = { value: { x: 0 }, velocity: { x: 0 }, done: false }
      let steps = 0
      return () => {
        steps++
        frame.value.x = steps
        frame.velocity.x = -steps
        frame.done = steps === 3
        return frame
      }
    },
  })

/** `machine`'s Frames through `Machine.toStream`, on a Clock fed `dts`. */
const collect = <F extends Frame.Frame<unknown>>(machine: Machine.Machine<F>, dts: ReadonlyArray<number>) =>
  Stream.runCollect(Machine.toStream(machine)).pipe(
    Effect.provide(TestClock.layer(dts)),
    Effect.map((frames) => Array.from(frames)),
  )

describe("Machine.toStream hands each consumer its own Frame", () => {
  it.effect("a record Frame rewritten in place: each emission keeps its values, in objects of its own", () =>
    Effect.gen(function* () {
      const frames = yield* collect(rewriting(), [1 / 60, 1 / 60, 1 / 60])
      expect(frames).toEqual([
        { value: { x: 1 }, velocity: { x: -1 }, done: false },
        { value: { x: 2 }, velocity: { x: -2 }, done: false },
        { value: { x: 3 }, velocity: { x: -3 }, done: true },
      ])
      expect(new Set(frames).size).toBe(3)
      expect(new Set(frames.map((frame) => frame.value)).size).toBe(3)
      expect(new Set(frames.map((frame) => frame.velocity)).size).toBe(3)
    }))

  it.effect("a number Frame is copied too: each emission its own, with its tick's values", () =>
    Effect.gen(function* () {
      const dts = [1 / 60, 1 / 30, 1 / 60, 1 / 60]
      const machine = Machine.spring(10, { stiffness: 400 })
      const step = machine.start()
      const frames = yield* collect(machine, dts)
      expect(frames).toEqual(dts.map((dt) => step(dt)))
      expect(new Set(frames).size).toBe(dts.length)
    }))
})

const TARGET = { x: 100, y: -40 }
const FROM = { x: 0, y: 0 }

describe("springValues steps in place", () => {
  it.effect("on the Frame loop, its sink gets one Frame per run, rewritten each tick", () =>
    Effect.gen(function* () {
      const clock = yield* TestClock.pushable()
      yield* Effect.gen(function* () {
        const frames: Array<Frame.MultiPhysics> = []
        const values: Array<Record<string, number>> = []
        const run = yield* Machine.springValues(TARGET, {}, { from: FROM }).pipe(
          Machine.run((frame) => {
            frames.push(frame)
            values.push({ ...frame.value })
            return undefined
          }),
          Effect.forkChild({ startImmediately: true }),
        )
        for (const dt of [1 / 60, 1 / 60, 1 / 60]) yield* clock.advance(dt)
        yield* Fiber.interrupt(run)
        expect(frames).toHaveLength(3)
        expect(new Set(frames).size).toBe(1)
        expect(frames[0]?.value).toEqual(values[2])
        expect(values[0]).not.toEqual(values[2])
      }).pipe(Effect.provide(FrameLoop.layer.pipe(Layer.provide(clock.layer))))
    }))

  it.effect("its settled Frame is stable: nothing steps after a settle", () =>
    Effect.gen(function* () {
      const clock = yield* TestClock.pushable()
      yield* Effect.gen(function* () {
        const run = yield* Machine.springValues(TARGET, { stiffness: 400, damping: 40 }, { from: FROM }).pipe(
          Machine.run(() => undefined),
          Effect.forkChild({ startImmediately: true }),
        )
        for (let i = 0; i < 240; i++) yield* clock.advance(1 / 60)
        const settled = yield* Fiber.join(run)
        const atSettle = {
          value: { ...settled.value },
          velocity: { ...settled.velocity },
          done: settled.done,
          keys: [...settled.keys],
          positions: [...settled.positions],
          velocities: [...settled.velocities],
        }
        for (let i = 0; i < 10; i++) yield* clock.advance(1 / 60)
        // Its records, and the same by index (#663).
        expect(atSettle).toEqual({ value: TARGET, velocity: { x: 0, y: 0 }, done: true, keys: ["x", "y"], positions: [TARGET.x, TARGET.y], velocities: [0, 0] })
        expect(settled).toEqual(atSettle)
      }).pipe(Effect.provide(FrameLoop.layer.pipe(Layer.provide(clock.layer))))
    }))

  it.effect("through Machine.toStream, each emission is its own, as before", () =>
    Effect.gen(function* () {
      const frames = yield* collect(Machine.springValues(TARGET, {}, { from: FROM }), Array.from({ length: 30 }, () => 1 / 60))
      expect(frames).toHaveLength(30)
      expect(new Set(frames).size).toBe(30)
      expect(new Set(frames.map((frame) => frame.value)).size).toBe(30)
      expect(new Set(frames.map((frame) => frame.velocity)).size).toBe(30)
      expect(frames[0]?.value).not.toEqual(frames[29]?.value)
    }))
})

const LINEAR = { duration: 1, ease: Easing.linear }
const EIGHTHS = Array.from({ length: 8 }, () => 0.125)

/** `machine`'s Frames through `Machine.toStream`, each a Frame of values. */
const streamedValues = (machine: Machine.Machine<Frame.Frame<Values.Values>>) =>
  Stream.runCollect(Machine.toStream(machine)).pipe(Effect.map((emitted) => Array.from(emitted) as ReadonlyArray<Frame.Frame<Values.Values>>))

/** A run's Frames stepped by hand over `EIGHTHS`, each kept as it was that tick. */
const steppedOf = <F extends Frame.Frame<unknown>>(machine: Machine.Machine<F>): ReadonlyArray<F> => {
  const step = machine.start()
  return EIGHTHS.map((dt) => kept(step(dt)))
}

describe("the tween leaf, the blends and the keyframes step in place (#895, #1031)", () => {
  it.effect("IP1: a tween's emissions are each their own Frame, with each tick's value", () =>
    Effect.gen(function* () {
      const tween = Machine.tween(0, 100, LINEAR)
      const frames = yield* collect(tween, EIGHTHS)
      expect(frames).toEqual(steppedOf(tween))
      expect(frames.map((frame) => frame.value)).toEqual([12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100])
      expect(new Set(frames).size, "each emission its own").toBe(frames.length)
    }))

  it.effect("IP2: animateValues' emissions' records are each their own, with each tick's values", () =>
    Effect.gen(function* () {
      const machine = yield* Machine.animateValues({ x: 0, y: 10 }, { x: 80, y: 0 }, LINEAR)
      const frames = yield* streamedValues(machine)
      expect(frames).toEqual(steppedOf(machine))
      expect(frames.map((frame) => frame.value.x)).toEqual([10, 20, 30, 40, 50, 60, 70, 80])
      expect(new Set(frames.map((frame) => frame.value)).size, "each emission's record its own").toBe(frames.length)
    }).pipe(Effect.provide(testLayer(EIGHTHS))))

  it.effect("IP3: keyframesValues' emissions' records are each their own, with each tick's values", () =>
    Effect.gen(function* () {
      const machine = yield* Machine.keyframesValues({ x: [0, 40, 80] }, LINEAR)
      const frames = yield* streamedValues(machine)
      expect(frames).toEqual(steppedOf(machine))
      expect(frames.map((frame) => frame.value.x)).toEqual([10, 20, 30, 40, 50, 60, 70, 80])
      expect(new Set(frames).size, "each emission its own").toBe(frames.length)
      expect(new Set(frames.map((frame) => frame.value)).size, "each emission's record its own").toBe(frames.length)
    }).pipe(Effect.provide(testLayer(EIGHTHS))))
})
