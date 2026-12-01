// How a drag ended (#1042): each `"end"` sample says, as `endedBy`, and a drag the platform took away
// carries no velocity, so it doesn't fling. Fed pointer events by hand, inside their dispatch.
//
// - DE1: a release ends `"release"`, with its moves' velocity.
// - DE2: a pointer's cancel (the platform took it away: a touch taken to scroll) ends `"cancel"` at the
//   last move's point, with no velocity.
// - DE3: a Stale gesture ends `"lost"`, by either rule (ADR-0019): its owner moving with no button
//   pressed, or going down again.
// - DE4: drag controls' `stop()` ends `"release"`, with the moves' velocity; their `cancel()` ends
//   `"controls"`, with `cancelled` beside it, as before.
// - DE5: a start and a move say nothing of an end.
import { describe, expect, it } from "@effect/vitest"
import type * as Drag from "@wardic/core/Drag"
import * as DragRecognizer from "@wardic/core/DragRecognizer"
import * as InputFeed from "@wardic/core/InputFeed"
import * as InputSource from "@wardic/core/InputSource"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"

const TARGET = {}

type EventInit = Parameters<typeof InputSource.makePointerLikeEvent>[0]

/** An `InputSource` whose pointer events a test pushes to the target, each told inside its dispatch. */
const makeInput = () => {
  let emit: ((event: InputSource.PointerLikeEvent) => void) | undefined
  const input = InputSource.InputSource.of({
    pointer: () => (next) => {
      emit = next
      return () => {
        emit = undefined
      }
    },
    keyboard: () => InputFeed.empty,
    focus: () => InputFeed.empty,
    adoptPointer: () => Option.none(),
  })
  const push = (init: EventInit): void => {
    if (emit === undefined) throw new Error("the drag isn't watching its target")
    emit(InputSource.makePointerLikeEvent(init))
  }
  return { input, push }
}

/** A drag watched on the target, drag controls' ends beside it, and every sample it told. */
const watched = Effect.fnUntraced(function* (input: InputSource.InputSource["Service"]) {
  const samples: Array<Drag.Sample> = []
  const ends = yield* DragRecognizer.watchDrag(TARGET, { adoptable: true }, { on: (sample) => void samples.push(sample) }).pipe(
    Effect.provideService(InputSource.InputSource, input),
  )
  return { samples, ends }
})

/** Down at the origin, then three moves right, 10 ms apart: past the threshold, a drag moving at 1 px a ms. */
const dragRight = (push: (init: EventInit) => void): void => {
  push({ type: "down", x: 0, y: 0, timeStamp: 0 })
  push({ type: "move", x: 10, y: 0, timeStamp: 10 })
  push({ type: "move", x: 20, y: 0, timeStamp: 20 })
  push({ type: "move", x: 30, y: 0, timeStamp: 30 })
}

/** The drag's one `"end"`. */
const endOf = (samples: ReadonlyArray<Drag.Sample>): Drag.Sample => {
  const ends = Arr.filter(samples, (sample) => sample.phase === "end")
  expect(ends.length, "one end").toBe(1)
  return ends[0] as Drag.Sample
}

const STILL = { x: 0, y: 0 }

describe("how a drag ended (#1042)", () => {
  it.effect("DE1: a release ends release, with its moves' velocity", () =>
    Effect.gen(function* () {
      const { input, push } = makeInput()
      const { samples } = yield* watched(input)
      dragRight(push)
      push({ type: "up", x: 30, y: 0, timeStamp: 40 })
      const end = endOf(samples)
      expect(end.endedBy).toBe("release")
      expect(end.velocity.x, "moving right").toBeGreaterThan(0)
    }).pipe(Effect.scoped))

  it.effect("DE2: a pointer's cancel ends cancel, at the last move's point, with no velocity", () =>
    Effect.gen(function* () {
      const { input, push } = makeInput()
      const { samples } = yield* watched(input)
      dragRight(push)
      // A cancel's point needn't be the pointer's: an Environment may give (0, 0).
      push({ type: "cancel", x: 0, y: 0, timeStamp: 35 })
      const end = endOf(samples)
      expect(end.endedBy).toBe("cancel")
      expect(end.velocity, "no fling").toEqual(STILL)
      expect(end.point, "where its last move was").toEqual({ x: 30, y: 0 })
    }).pipe(Effect.scoped))

  it.effect("DE3: a Stale gesture ends lost, its owner moving with no button pressed, or going down again", () =>
    Effect.gen(function* () {
      const unpressed = makeInput()
      const byMove = yield* watched(unpressed.input)
      dragRight(unpressed.push)
      unpressed.push({ type: "move", x: 40, y: 0, timeStamp: 40, pressed: false })
      const lostByMove = endOf(byMove.samples)
      expect(lostByMove.endedBy, "rule A").toBe("lost")
      expect(lostByMove.velocity).toEqual(STILL)
      const again = makeInput()
      const byDown = yield* watched(again.input)
      dragRight(again.push)
      again.push({ type: "down", x: 50, y: 0, timeStamp: 50 })
      expect(endOf(byDown.samples).endedBy, "rule B").toBe("lost")
    }).pipe(Effect.scoped))

  it.effect("DE4: drag controls' stop ends release with the moves' velocity; their cancel ends controls, cancelled beside it", () =>
    Effect.gen(function* () {
      const stopped = makeInput()
      const byStop = yield* watched(stopped.input)
      dragRight(stopped.push)
      byStop.ends.stop()
      const stopEnd = endOf(byStop.samples)
      expect(stopEnd.endedBy).toBe("release")
      expect(stopEnd.velocity.x).toBeGreaterThan(0)
      expect(stopEnd.cancelled).toBeUndefined()
      const cancelled = makeInput()
      const byCancel = yield* watched(cancelled.input)
      dragRight(cancelled.push)
      byCancel.ends.cancel()
      const cancelEnd = endOf(byCancel.samples)
      expect(cancelEnd.endedBy).toBe("controls")
      expect(cancelEnd.cancelled).toBe(true)
      expect(cancelEnd.velocity).toEqual(STILL)
    }).pipe(Effect.scoped))

  it.effect("DE5: a start and a move say nothing of an end", () =>
    Effect.gen(function* () {
      const { input, push } = makeInput()
      const { samples } = yield* watched(input)
      dragRight(push)
      expect(Arr.map(samples, (sample) => sample.phase)).toEqual(["start", "move", "move"])
      expect(Arr.map(samples, (sample) => sample.endedBy)).toEqual([undefined, undefined, undefined])
    }).pipe(Effect.scoped))
})
