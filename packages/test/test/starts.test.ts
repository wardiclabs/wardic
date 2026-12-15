// Gesture starts with no Effect run (#1124's PR 4, the fifth speed pass, Q33): each recognizer's `start…` form,
// `@wardic/core/unstable/WatchStart`'s and `DragStart`'s since the review's Q73, which a binding whose runtime is
// quiet (`Quiet.quietOn`) starts its gestures through, against its watch, over
// the Test Environment's pushable Input feeds.
//
// - ST1: each start hears what its watch hears, inside the push: a hover's, a press's, a focus's, an in-view's
//   and a pan's.
// - ST2: closing its Scope stops it, a pan's count in the Drag activity given back; started in a Scope closed
//   already, it hears nothing, and its feed is stopped at once.
// - ST3: a throw from its handler goes to `onDefect`, and it goes on; with none, the throw is reported on the
//   context it was given, the runtime's, and nothing goes up the push.
// - ST4: `Quiet.quietOn`: Effect's defaults are quiet, and a tracer with no `Spans.layer` (no span of Wardic's
//   opens); `Spans.layer`, with a tracer or without, isn't, nor are Debug logs, or every log; logs from Warn up are.
// - ST5: a start opens no span and writes no log, where its watch, traced and logging at Debug, opens its span
//   and writes its log.
import type * as Drag from "@wardic/core/Drag"
import * as DragActivity from "@wardic/core/DragActivity"
import * as DragRecognizer from "@wardic/core/DragRecognizer"
import * as InputFeed from "@wardic/core/InputFeed"
import * as InputSource from "@wardic/core/InputSource"
import type * as Probe from "@wardic/core/Probe"
import * as Recognizer from "@wardic/core/Recognizer"
import * as DragStart from "@wardic/core/unstable/DragStart"
import * as Quiet from "@wardic/core/unstable/Quiet"
import * as WatchStart from "@wardic/core/unstable/WatchStart"
import * as Spans from "@wardic/core/Spans"
import { TestInput, TestProbe } from "@wardic/test"
import { expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as References from "effect/References"
import * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"

/** A primary mouse's event, pressed except at the release or a leave. */
const ev = (type: InputSource.PointerLikeEvent["type"], x = 0, t = 0): InputSource.PointerLikeEvent =>
  InputSource.makePointerLikeEvent({ type, x, y: 0, pressed: type !== "up" && type !== "cancel" && type !== "leave", timeStamp: t, onTarget: true })

/** How a gesture is begun: its watch run in its Scope, or its start, with no Effect run. */
type Form = "watch" | "start"

/** A gesture begun in `scope` by `form`: `watch` run in it, or `start` called with the running context. */
const begin = <R>(form: Form, scope: Scope.Scope, watch: Effect.Effect<void, never, Scope.Scope | R>, start: (context: Context.Context<R>) => void) =>
  Effect.gen(function* () {
    if (form === "watch") {
      yield* watch.pipe(Scope.provide(scope))
      return
    }
    start(yield* Effect.context<R>())
  })

/** A gesture begun by `form` in a Scope of its own: the Scope, to close. */
const begun = <R>(form: Form, watch: Effect.Effect<void, never, Scope.Scope | R>, start: (context: Context.Context<R>, scope: Scope.Scope) => void) =>
  Effect.gen(function* () {
    const scope = yield* Scope.make()
    yield* begin(form, scope, watch, (context: Context.Context<R>) => start(context, scope))
    return scope
  })

/** What a hover, a press, a focus and a pan begun by `form` on "el" hear of the same pushes. */
const pointerHeard = (form: Form) =>
  Effect.gen(function* () {
    const input = yield* TestInput.pushable()
    const heard: Array<string> = []
    yield* Effect.gen(function* () {
      const source = yield* InputSource.InputSource
      const hover: Recognizer.HoverHandlers = { on: (edge) => heard.push(`hover ${edge.active}`), onMove: (event) => heard.push(`move ${event.x}`) }
      yield* begun(form, Recognizer.watchHover("el", hover), (context, scope) => WatchStart.startHover("el", hover, source, context, scope))
      const press = { on: (event: Recognizer.PressEvent) => heard.push(`press ${event.phase}`) }
      yield* begun(form, Recognizer.watchPress("el", press), (context, scope) => WatchStart.startPress("el", undefined, press, source, context, scope))
      const focus = { on: (focused: boolean) => heard.push(`focus ${focused}`) }
      yield* begun(form, Recognizer.watchFocus("el", {}, focus), (context, scope) => WatchStart.startFocus("el", {}, focus, source, context, scope))
      const pan = { on: (sample: DragRecognizer.PanSample) => heard.push(`pan ${sample.phase}`) }
      yield* begun(form, DragRecognizer.watchPan("el", pan), (context, scope) => DragStart.startPan("el", undefined, pan, source, context, scope))
      yield* input.push(ev("enter"))
      yield* input.push(ev("move", 1, 8))
      yield* input.push(ev("down", 1, 16))
      yield* input.pushFocus({ type: "focus", timeStamp: 20 })
      yield* input.push(ev("move", 30, 32))
      yield* input.push(ev("up", 30, 48))
      yield* input.pushFocus({ type: "blur", timeStamp: 50 })
      yield* input.push(ev("leave", 30, 64))
    }).pipe(Effect.provide(input.layer))
    return heard
  })

/** What an in-view begun by `form` on "el" hears of the same intersections, with `once` and without. */
const viewHeard = (form: Form) =>
  Effect.gen(function* () {
    const probe = yield* TestProbe.pushable()
    const heard: Array<string> = []
    yield* Effect.gen(function* () {
      const once = { on: (edge: Recognizer.ViewEdge) => heard.push(`once ${edge.active}`) }
      yield* begun(form, Recognizer.watchInView("el", { once: true }, once), (context: Context.Context<Probe.Probe>, scope) =>
        WatchStart.startInView("el", { once: true }, once, context, scope))
      const every = { on: (edge: Recognizer.ViewEdge) => heard.push(`every ${edge.active}`) }
      yield* begun(form, Recognizer.watchInView("el", {}, every), (context: Context.Context<Probe.Probe>, scope) => WatchStart.startInView("el", {}, every, context, scope))
      yield* Effect.forEach([false, true, false, true], probe.pushIntersection, { discard: true })
    }).pipe(Effect.provide(probe.layer))
    return heard
  })

it.effect("ST1: each start hears what its watch hears, inside the push: a hover's, a press's, a focus's, an in-view's and a pan's", () =>
  Effect.gen(function* () {
    const watched = yield* pointerHeard("watch")
    expect(watched, "the watches hear each gesture").toEqual(expect.arrayContaining(["hover true", "press start", "focus true", "pan start", "focus false", "hover false"]))
    expect(yield* pointerHeard("start")).toEqual(watched)
    const viewed = yield* viewHeard("watch")
    expect(viewed).toEqual(["once true", "every true", "every false", "every true"])
    expect(yield* viewHeard("start")).toEqual(viewed)
  }))

it.effect("ST2: closing its Scope stops it, a pan's count given back; started in a closed Scope, it hears nothing and its feed stops at once", () =>
  Effect.gen(function* () {
    const input = yield* TestInput.pushable()
    yield* Effect.gen(function* () {
      const source = yield* InputSource.InputSource
      const activity = yield* DragActivity.DragActivity
      const heard: Array<string> = []
      const hover = { on: (edge: Recognizer.Edge) => heard.push(`hover ${edge.active}`) }
      const hovering = yield* begun("start", Recognizer.watchHover("el", hover), (context, scope) => WatchStart.startHover("el", hover, source, context, scope))
      const pan = { on: (sample: DragRecognizer.PanSample) => heard.push(`pan ${sample.phase}`) }
      const panning = yield* begun("start", DragRecognizer.watchPan("el", pan), (context, scope) => DragStart.startPan("el", undefined, pan, source, context, scope))
      yield* input.push(ev("enter"))
      yield* input.push(ev("down", 0, 0))
      yield* input.push(ev("move", 20, 16))
      expect(activity.isDragActive(), "a pan under way counts").toBe(true)
      yield* Scope.close(panning, Exit.void)
      expect(activity.isDragActive(), "given back at the close").toBe(false)
      yield* Scope.close(hovering, Exit.void)
      yield* input.push(ev("leave"))
      expect(heard, "nothing after the close").toEqual(["hover true", "pan session", "pan start"])
      const closed = yield* Scope.make()
      yield* Scope.close(closed, Exit.void)
      const context = yield* Effect.context<never>()
      const late: Array<boolean> = []
      WatchStart.startHover("el", { on: (edge) => late.push(edge.active) }, source, context, closed)
      yield* input.push(ev("enter"))
      expect(late, "a closed Scope's start hears nothing").toEqual([])
      const stops: Array<string> = []
      const feed: InputFeed.InputFeed<InputSource.PointerLikeEvent> = () => () => void stops.push("stopped")
      WatchStart.startHover("el", { on: () => undefined }, { ...source, pointer: () => feed }, context, closed)
      expect(stops, "its feed stopped as it started").toEqual(["stopped"])
    }).pipe(Effect.provide(input.layer))
  }))

it.effect("ST3: a throw goes to onDefect and it goes on; with none, it's reported on the context it was given, and nothing goes up the push", () =>
  Effect.gen(function* () {
    const input = yield* TestInput.pushable()
    const logged: Array<string> = []
    const logger = Logger.make(({ message }) => void logged.push(String((message as ReadonlyArray<unknown>)[0])))
    const defects: Array<Cause.Cause<never>> = []
    const heard: Array<string> = []
    yield* Effect.gen(function* () {
      const source = yield* InputSource.InputSource
      const context = yield* Effect.context<never>()
      const scope = yield* Scope.make()
      const throwing = {
        on: (edge: Recognizer.Edge) => {
          heard.push(`own ${edge.active}`)
          if (edge.active) throw new Error("its handler threw")
        },
        onDefect: (cause: Cause.Cause<never>) => defects.push(cause),
      }
      WatchStart.startHover("el", throwing, source, context, scope)
      const unreported = {
        on: (edge: Recognizer.Edge) => {
          heard.push(`none ${edge.active}`)
          if (edge.active) throw new Error("its handler threw")
        },
      }
      WatchStart.startHover("el", unreported, source, context, scope)
      const exit = yield* Effect.exit(input.push(ev("enter")))
      expect(Exit.isSuccess(exit), "nothing up the push").toBe(true)
      yield* input.push(ev("leave"))
      yield* Effect.yieldNow
    }).pipe(Effect.provide(input.layer), Effect.provide(Logger.layer([logger])))
    expect(heard, "both go on to the next event").toEqual(["own true", "none true", "own false", "none false"])
    expect(defects.length).toBe(1)
    expect(Cause.hasDies(defects[0]!), "a die").toBe(true)
    expect(logged.filter((message) => message === "[WARDIC_CALLBACK_THREW] wardic.input: a watch's handler failed"), "reported on its context").toHaveLength(1)
  }))

/** A tracer that records each span's name, then opens it as Effect's default does. */
const recording = (names: Array<string>): Tracer.Tracer =>
  Tracer.make({
    span(options) {
      names.push(options.name)
      return Tracer.nativeTracer.span(options)
    },
  })

it.effect("ST4: Quiet.quietOn: Effect's defaults are quiet, and a tracer with no Spans.layer; Spans.layer isn't, with a tracer or without, nor are Debug logs; logs from Warn up are", () =>
  Effect.gen(function* () {
    const quiet = (layer: Layer.Layer<never>) => Effect.map(Effect.context<never>(), Quiet.quietOn).pipe(Effect.provide(layer))
    expect(yield* quiet(Layer.empty), "Effect's defaults").toBe(true)
    const tracer = Layer.succeed(Tracer.Tracer, recording([]))
    expect(yield* quiet(tracer), "a tracer, no Spans.layer: no span of Wardic's opens").toBe(true)
    expect(yield* quiet(Layer.merge(tracer, Spans.layer)), "a tracer and Spans.layer").toBe(false)
    expect(yield* quiet(Spans.layer), "Spans.layer, no tracer").toBe(false)
    expect(yield* quiet(Layer.succeed(References.MinimumLogLevel, "Debug")), "Debug logs").toBe(false)
    expect(yield* quiet(Layer.succeed(References.MinimumLogLevel, "All")), "every log").toBe(false)
    expect(yield* quiet(Layer.succeed(References.MinimumLogLevel, "Warn")), "logs from Warn up").toBe(true)
  }))

it.effect("ST5: a start opens no span and writes no log, where its watch, traced and logging at Debug, opens its span and writes its log", () =>
  Effect.gen(function* () {
    /** The spans opened and the logs written as a hover and a press are begun by `form`, traced and logging at Debug. */
    const said = (form: Form) =>
      Effect.gen(function* () {
        const input = yield* TestInput.pushable()
        const names: Array<string> = []
        const logged: Array<string> = []
        const logger = Logger.make(({ message }) => {
          const said = String((message as ReadonlyArray<unknown>)[0])
          if (said.endsWith(": watch")) logged.push(said)
        })
        yield* Effect.gen(function* () {
          const source = yield* InputSource.InputSource
          const on = { on: () => undefined }
          yield* begun(form, Recognizer.watchHover("el", on), (context, scope) => WatchStart.startHover("el", on, source, context, scope))
          yield* begun(form, Recognizer.watchPress("el", on), (context, scope) => WatchStart.startPress("el", undefined, on, source, context, scope))
        }).pipe(
          Effect.provide(Layer.mergeAll(input.layer, Spans.layer, Logger.layer([logger]), Layer.succeed(References.MinimumLogLevel, "Debug"))),
          Effect.withTracer(recording(names)),
        )
        return { names: names.filter((name) => name.startsWith("wardic.")), logged }
      })
    expect(yield* said("watch")).toEqual({ names: ["wardic.hover", "wardic.press"], logged: ["wardic.hover: watch", "wardic.press: watch"] })
    expect(yield* said("start")).toEqual({ names: [], logged: [] })
  }))

// A drag track's starts (#1124's PR 4, the sixth speed pass, Q39): `DragStart.startDrag` and `WatchStart.startFeed`,
// what a binding whose runtime is quiet starts a drag's track through, against `watchDrag` and `InputFeed.watch`.
//
// - ST6: each start hears what its watch hears, inside the push: a drag's samples, its claim held from its start to
//   its end, the plain pointer feed a track's grabs hear, and an adoptable drag, begun by an adopted down and ended
//   from outside its pointer.
// - ST7: closing its Scope stops it and gives its claim back, an adoptable drag's ends doing nothing after; started
//   in a Scope closed already, each hears nothing, and its feed is stopped at once.
// - ST8: a drag's start opens no span and writes no log, where its watch, traced and logging at Debug, does; a
//   throw from a plain feed's handler goes to `onDefect`, or with none is reported on the context it was given.

/** What a drag, a plain pointer watch and an adoptable drag begun by `form` hear of the same pushes. */
const dragHeard = (form: Form) =>
  Effect.gen(function* () {
    const input = yield* TestInput.pushable()
    const heard: Array<string> = []
    yield* Effect.gen(function* () {
      const source = yield* InputSource.InputSource
      const activity = yield* DragActivity.DragActivity
      const drag = { on: (sample: Drag.Sample) => heard.push(`drag ${sample.phase} ${sample.offset.x} ${activity.isDragActive()}`) }
      yield* begun(form, DragRecognizer.watchDrag("el", { axis: "x" }, drag), (context, scope) => void DragStart.startDrag("el", { axis: "x" }, drag, source, context, scope))
      const plain = { on: (event: InputSource.PointerLikeEvent) => heard.push(`pointer ${event.type}`) }
      yield* begun(form, InputFeed.watch(source.pointer("el"), plain), (context, scope) => WatchStart.startFeed(source.pointer("el"), plain, context, scope))
      const ends: Array<DragRecognizer.AdoptableDrag> = []
      const adopted = { on: (sample: Drag.Sample) => heard.push(`adopted ${sample.phase} ${sample.endedBy}`) }
      const options = { adoptable: true, listen: false, claim: false } as const
      yield* begun(
        form,
        Effect.map(DragRecognizer.watchDrag("other", options, adopted), (made) => void ends.push(made)),
        (context, scope) => void ends.push(DragStart.startDrag("other", options, adopted, source, context, scope)),
      )
      yield* input.push(ev("down", 0, 0))
      yield* input.push(ev("move", 20, 16))
      yield* input.push(ev("move", 30, 32))
      yield* input.push(ev("up", 30, 48))
      heard.push(`between ${activity.isDragActive()}`)
      source.adoptPointer("other", ev("down", 0, 64))
      yield* input.push(ev("move", 20, 80))
      ends[0]!.cancel()
      yield* input.push(ev("up", 20, 96))
      heard.push(`after ${activity.isDragActive()}`)
    }).pipe(Effect.provide(input.layer))
    return heard
  })

it.effect("ST6: a drag's start, and a plain feed's, hear what their watches hear, inside the push: its samples, its claim from its start to its end, an adoptable one ended from outside", () =>
  Effect.gen(function* () {
    const watched = yield* dragHeard("watch")
    expect(watched, "the watches hear each").toEqual(
      expect.arrayContaining(["drag start 20 true", "drag move 30 true", "drag end 30 false", "pointer up", "between false", "adopted start undefined", "adopted end controls"]),
    )
    expect(watched.indexOf("drag start 20 true"), "the samples before the plain feed, as they subscribed").toBeLessThan(watched.indexOf("pointer move"))
    expect(yield* dragHeard("start")).toEqual(watched)
  }))

it.effect("ST7: closing its Scope stops it and gives its claim back, an adoptable drag's ends doing nothing after; started in a closed Scope, it hears nothing and its feed stops at once", () =>
  Effect.gen(function* () {
    const input = yield* TestInput.pushable()
    yield* Effect.gen(function* () {
      const source = yield* InputSource.InputSource
      const activity = yield* DragActivity.DragActivity
      const heard: Array<string> = []
      const drag = { on: (sample: Drag.Sample) => heard.push(`drag ${sample.phase}`) }
      const dragging = yield* begun("start", DragRecognizer.watchDrag("el", {}, drag), (context, scope) => void DragStart.startDrag("el", {}, drag, source, context, scope))
      const plain = { on: (event: InputSource.PointerLikeEvent) => heard.push(`pointer ${event.type}`) }
      const watching = yield* begun("start", InputFeed.watch(source.pointer("el"), plain), (context, scope) => WatchStart.startFeed(source.pointer("el"), plain, context, scope))
      yield* input.push(ev("down", 0, 0))
      yield* input.push(ev("move", 20, 16))
      expect(activity.isDragActive(), "a drag under way holds its claim").toBe(true)
      yield* Scope.close(dragging, Exit.void)
      expect(activity.isDragActive(), "given back at the close").toBe(false)
      yield* Scope.close(watching, Exit.void)
      yield* input.push(ev("up", 20, 32))
      // An adoptable drag, over an input of its own, begun by an adopted down and closed mid-gesture.
      const own = yield* TestInput.pushable()
      const ownSource = yield* Effect.provide(Effect.service(InputSource.InputSource), own.layer)
      const scope = yield* Scope.make()
      const context = yield* Effect.context<never>()
      const ends = DragStart.startDrag("other", { adoptable: true, listen: false, claim: false }, { on: (sample) => heard.push(`adopted ${sample.phase}`) }, ownSource, context, scope)
      ownSource.adoptPointer("other", ev("down", 0, 0))
      yield* own.push(ev("move", 20, 16))
      yield* Scope.close(scope, Exit.void)
      ends.cancel()
      ends.stop()
      expect(activity.isDragActive(), "its count given back at the close").toBe(false)
      expect(heard, "nothing after the close").toEqual(["pointer down", "drag start", "pointer move", "adopted start"])
      const closed = yield* Scope.make()
      yield* Scope.close(closed, Exit.void)
      const late: Array<string> = []
      DragStart.startDrag("el", {}, { on: (sample) => late.push(sample.phase) }, source, context, closed)
      WatchStart.startFeed(source.pointer("el"), { on: (event) => late.push(event.type) }, context, closed)
      yield* input.push(ev("down", 0, 48))
      yield* input.push(ev("move", 20, 64))
      expect(late, "a closed Scope's starts hear nothing").toEqual([])
      const stops: Array<string> = []
      const feed: InputFeed.InputFeed<InputSource.PointerLikeEvent> = () => () => void stops.push("stopped")
      DragStart.startDrag("el", {}, { on: () => undefined }, { ...source, pointer: () => feed }, context, closed)
      WatchStart.startFeed(feed, { on: () => undefined }, context, closed)
      expect(stops, "each feed stopped as it started").toEqual(["stopped", "stopped"])
    }).pipe(Effect.provide(input.layer))
  }))

it.effect("ST8: a drag's start opens no span and writes no log where its watch, traced and logging at Debug, does; a plain feed's throw goes to onDefect, else it's reported on its context", () =>
  Effect.gen(function* () {
    /** The spans opened and the logs written as a drag is begun by `form`, traced and logging at Debug. */
    const said = (form: Form) =>
      Effect.gen(function* () {
        const input = yield* TestInput.pushable()
        const names: Array<string> = []
        const logged: Array<string> = []
        const logger = Logger.make(({ message }) => {
          const said = String((message as ReadonlyArray<unknown>)[0])
          if (said.endsWith(": watch")) logged.push(said)
        })
        yield* Effect.gen(function* () {
          const source = yield* InputSource.InputSource
          const on = { on: () => undefined }
          yield* begun(form, DragRecognizer.watchDrag("el", {}, on), (context, scope) => void DragStart.startDrag("el", {}, on, source, context, scope))
        }).pipe(
          Effect.provide(Layer.mergeAll(input.layer, Spans.layer, Logger.layer([logger]), Layer.succeed(References.MinimumLogLevel, "Debug"))),
          Effect.withTracer(recording(names)),
        )
        return { names: names.filter((name) => name.startsWith("wardic.")), logged }
      })
    expect(yield* said("watch")).toEqual({ names: ["wardic.drag"], logged: ["wardic.drag: watch"] })
    expect(yield* said("start")).toEqual({ names: [], logged: [] })
    const input = yield* TestInput.pushable()
    const logged: Array<string> = []
    const logger = Logger.make(({ message }) => void logged.push(String((message as ReadonlyArray<unknown>)[0])))
    const defects: Array<Cause.Cause<never>> = []
    const heard: Array<string> = []
    yield* Effect.gen(function* () {
      const source = yield* InputSource.InputSource
      const context = yield* Effect.context<never>()
      const scope = yield* Scope.make()
      const throwing = (name: string) => (event: InputSource.PointerLikeEvent) => {
        heard.push(`${name} ${event.type}`)
        if (event.type === "down") throw new Error("its handler threw")
      }
      WatchStart.startFeed(source.pointer("el"), { on: throwing("own"), onDefect: (cause) => defects.push(cause) }, context, scope)
      WatchStart.startFeed(source.pointer("el"), { on: throwing("none") }, context, scope)
      const exit = yield* Effect.exit(input.push(ev("down", 0, 0)))
      expect(Exit.isSuccess(exit), "nothing up the push").toBe(true)
      yield* input.push(ev("up", 0, 16))
      yield* Effect.yieldNow
    }).pipe(Effect.provide(input.layer), Effect.provide(Logger.layer([logger])))
    expect(heard, "both go on to the next event").toEqual(["own down", "none down", "own up", "none up"])
    expect(defects.length).toBe(1)
    expect(logged.filter((message) => message === "[WARDIC_CALLBACK_THREW] wardic.input: a watch's handler failed"), "reported on its context").toHaveLength(1)
  }))
