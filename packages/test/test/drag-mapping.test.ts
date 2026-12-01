// A gesture's point mapping (`mapPoint`, an app's `transformPagePoint`, #443) that throws (#1000, ADR-0074):
// - DM1: a drag whose mapping throws at its release ends there, at its last mapped point with its moves'
//   velocity, as a release (#1042): nothing active, its claim given back, the throw reported once a run.
// - DM2: a pan's the same: its end told at the release, and its count in the Drag activity given back.
// - DM3: a pointercancel isn't mapped, its point never read: a mapping that throws at (0, 0), where
//   Chromium's pointercancel lands, doesn't keep the gesture going, and reports nothing.
// - DM4: only a gesture's own points are mapped, its down's, its moves' and its release's: the moves over
//   the target with no button pressed after it, and its enters and leaves, call the mapping not once.
// - DM5: a press whose mapping throws, its owner's gesture left open by a lost release: that gesture ends,
//   as a lost release does, at its last point with no velocity; the press starts nothing.
import type * as Drag from "@wardic/core/Drag"
import * as DragActivity from "@wardic/core/DragActivity"
import * as DragRecognizer from "@wardic/core/DragRecognizer"
import * as InputSource from "@wardic/core/InputSource"
import type * as Point from "@wardic/core/Point"
import { TestInput } from "@wardic/test"
import { expect, it } from "@effect/vitest"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Scope from "effect/Scope"

/** A primary mouse's event at `x` on the target, pressed on a down or a move unless `pressed` says otherwise. */
const ev = (type: InputSource.PointerLikeEvent["type"], x: number, t: number, pressed = type === "down" || type === "move"): InputSource.PointerLikeEvent =>
  InputSource.makePointerLikeEvent({ type, x, y: 0, pressed, timeStamp: t, onTarget: true })

/** Run `watch` in a Scope of its own: the Scope, to close. */
const opened = <R>(watch: Effect.Effect<unknown, never, Scope.Scope | R>) =>
  Effect.gen(function* () {
    const scope = yield* Scope.make()
    yield* watch.pipe(Scope.provide(scope))
    return scope
  })

/** A mapping that leaves a point as it is, and throws where `broken` says, as an app's broken `transformPagePoint` would. */
const breaksWhere = (broken: (point: Point.Point) => boolean): (() => Option.Option<(point: Point.Point) => Point.Point>) => {
  const mapping = Option.some((point: Point.Point): Point.Point => {
    if (broken(point)) throw new Error("its mapping broke")
    return point
  })
  return () => mapping
}

/** A mapping that throws from `limit` on. */
const breaksFrom = (limit: number) => breaksWhere((point) => point.x >= limit)

/** A sample as the tests read it: its phase and its point's x. */
const said = (sample: { readonly phase: string; readonly point: Point.Point }): string => `${sample.phase} ${sample.point.x}`

/** What `TestInput.pushable` gives: events to push, and the layer they reach the watches through. */
type Pushable = Effect.Success<ReturnType<typeof TestInput.pushable>>

/** `body` with a pushable input and a fresh Drag activity, so no test's claims or counts reach another's. */
const withInput = <A>(body: (input: Pushable, activity: DragActivity.Shape) => Effect.Effect<A, never, Scope.Scope | InputSource.InputSource>) =>
  Effect.gen(function* () {
    const input = yield* TestInput.pushable()
    const activity = DragActivity.make()
    return yield* body(input, activity).pipe(Effect.provide(input.layer), Effect.provideService(DragActivity.DragActivity, activity), Effect.scoped)
  })

it.effect("DM1: a drag whose mapping throws at its release ends there, at its last mapped point with its moves' velocity: nothing active, and the throw reported once", () =>
  withInput((input, activity) =>
    Effect.gen(function* () {
      const told: Array<Drag.Sample> = []
      const defects: Array<Cause.Cause<never>> = []
      yield* opened(DragRecognizer.watchDrag("a", { mapPoint: breaksFrom(60) }, { on: (sample) => told.push(sample), onDefect: (cause) => defects.push(cause) }))
      yield* input.push(ev("down", 0, 0))
      yield* input.push(ev("move", 20, 16))
      yield* input.push(ev("move", 40, 32))
      // The mapping throws from here on: this move is left out, and the release can't be mapped.
      yield* input.push(ev("move", 65, 48))
      yield* input.push(ev("up", 70, 64))
      expect(told.map(said), "its end told at the release, at the last mapped point").toEqual(["start 20", "move 40", "end 40"])
      expect(told[2].velocity.x, "the moves' velocity: 40 px in 32 ms").toBeCloseTo(1250, 6)
      expect(told[2].velocity.y).toBe(0)
      expect(told[2].endedBy, "let go, not taken away (#1042)").toBe("release")
      expect(activity.isDragActive(), "nothing active after the release").toBe(false)
      expect(Option.isSome(activity.claim("b", "xy")), "its claim given back: another target takes it").toBe(true)
      expect(defects, "the move's throw and the release's, one run, reported once").toHaveLength(1)
    })
  ))

it.effect("DM2: a pan whose mapping throws at its release ends there: its end told, and its count given back", () =>
  withInput((input, activity) =>
    Effect.gen(function* () {
      const told: Array<DragRecognizer.PanSample> = []
      const defects: Array<Cause.Cause<never>> = []
      yield* opened(DragRecognizer.watchPan("a", { on: (sample) => told.push(sample), onDefect: (cause) => defects.push(cause) }, { mapPoint: breaksFrom(60) }))
      yield* input.push(ev("down", 0, 0))
      yield* input.push(ev("move", 20, 16))
      yield* input.push(ev("move", 40, 32))
      yield* input.push(ev("up", 70, 48))
      expect(told.map(said), "its end told at the release, at the last mapped point").toEqual(["session 0", "start 20", "move 40", "end 40"])
      expect(activity.isDragActive(), "its count given back").toBe(false)
      expect(defects).toHaveLength(1)
    })
  ))

it.effect("DM3: a pointercancel isn't mapped: a mapping that throws at its point ends nothing early and reports nothing", () =>
  withInput((input, activity) =>
    Effect.gen(function* () {
      const told: Array<Drag.Sample> = []
      const defects: Array<Cause.Cause<never>> = []
      yield* opened(DragRecognizer.watchDrag("a", { mapPoint: breaksWhere((point) => point.x < 5) }, { on: (sample) => told.push(sample), onDefect: (cause) => defects.push(cause) }))
      yield* input.push(ev("down", 10, 0))
      yield* input.push(ev("move", 30, 16))
      yield* input.push(ev("move", 50, 32))
      yield* input.push(ev("cancel", 0, 48))
      expect(told.map(said), "its end told at the cancel, at the last move's point").toEqual(["start 30", "move 50", "end 50"])
      expect(activity.isDragActive()).toBe(false)
      expect(defects, "nothing mapped, nothing thrown").toHaveLength(0)
    })
  ))

it.effect("DM4: a gesture's points are mapped, and the hover moves, enters and leaves after it aren't", () =>
  withInput((input) =>
    Effect.gen(function* () {
      const told: Array<Drag.Sample> = []
      let calls = 0
      const doubled = Option.some((point: Point.Point): Point.Point => {
        calls++
        return { x: point.x * 2, y: point.y }
      })
      yield* opened(DragRecognizer.watchDrag("a", { mapPoint: () => doubled }, { on: (sample) => told.push(sample) }))
      yield* input.push(ev("down", 0, 0))
      yield* input.push(ev("move", 10, 16))
      yield* input.push(ev("move", 20, 32))
      yield* input.push(ev("up", 20, 48))
      expect(told.map(said), "the gesture's points, mapped").toEqual(["start 20", "move 40", "end 40"])
      const mapped = calls
      yield* input.push(ev("move", 30, 64, false))
      yield* input.push(ev("move", 40, 80, false))
      yield* input.push(ev("leave", 50, 96, false))
      yield* input.push(ev("enter", 40, 112, false))
      expect(calls, "the hover after it calls the mapping not once").toBe(mapped)
    })
  ))

it.effect("DM5: a press whose mapping throws ends the gesture a lost release left open, and starts none", () =>
  withInput((input, activity) =>
    Effect.gen(function* () {
      const told: Array<Drag.Sample> = []
      const defects: Array<Cause.Cause<never>> = []
      let broken = false
      yield* opened(DragRecognizer.watchDrag("a", { mapPoint: breaksWhere(() => broken) }, { on: (sample) => told.push(sample), onDefect: (cause) => defects.push(cause) }))
      yield* input.push(ev("down", 0, 0))
      yield* input.push(ev("move", 20, 16))
      yield* input.push(ev("move", 40, 32))
      // Its release lost (let go outside the window): the gesture is still open, and its mapping breaks.
      broken = true
      yield* input.push(ev("down", 10, 200))
      expect(told.map(said), "the open gesture's end, at its last point").toEqual(["start 20", "move 40", "end 40"])
      expect(told[2].velocity, "a lost release carries no velocity").toEqual({ x: 0, y: 0 })
      expect(activity.isDragActive(), "nothing active").toBe(false)
      yield* input.push(ev("move", 30, 216))
      yield* input.push(ev("move", 50, 232))
      yield* input.push(ev("up", 50, 248))
      expect(told, "the press whose mapping threw starts nothing").toHaveLength(3)
      expect(defects).toHaveLength(1)
    })
  ))
