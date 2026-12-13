/**
 * The pointer's drags and pans. `drag` is a Stream of `Drag.Sample`s as a pointer drags `target`, kept
 * to its axis, and refused when another Subject holds that axis; `pan` gives the same samples with a
 * session's start at each down, moves nothing, and stops no drag. `watchDrag` and `watchPan` call you
 * with each sample inside its pointer event's dispatch while a Scope is open, with no fiber of their own:
 * a binding's drags run on these. They're apart from `Recognizer`'s gestures, so an app that never drags
 * ships none of this.
 *
 * @example
 * import * as DragRecognizer from "@wardic/core/DragRecognizer"
 *
 * yield* DragRecognizer.watchDrag(card, { axis: "x" }, {
 *   on: (sample) => {
 *     if (sample.phase === "end") fling(sample.velocity.x)
 *     else moveTo(sample.offset.x)
 *   },
 * })
 */
// #548, ADR-0067 *Amendment (#548)*: apart from `Recognizer`, so an app ships it only where it drags. `drag` and `pan` share one fold: a gesture's owner, its threshold, and its velocity over the last
// 100 ms. The watches are #318's (ADR-0055); the Streams are built over them. Tier 2 (ADR-0008), for
// binding authors. Their fold and their watches' bodies are `internal/dragRecognizer.ts`'s, which
// `unstable/DragStart`'s starts share (#1124's PR 4, the review's Q73).
import * as Bool from "effect/Boolean"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { identity, type LazyArg } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import type * as Stream from "effect/Stream"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as Drag from "./Drag.ts"
import * as DragActivity from "./DragActivity.ts"
import * as InputFeed from "./InputFeed.ts"
import * as InputSource from "./InputSource.ts"
import type * as Point from "./Point.ts"
import { addNow, finishing } from "./internal/feedWatch.ts"
import { tracedScoped } from "./internal/tracing.ts"
import { type AmongHandlers, amongFeed, streamOf, watchFeed } from "./internal/watch.ts"
import { DRAG_ATTRIBUTES, dragFeedOf, dragOf, endsOf, PAN_ATTRIBUTES, panOf } from "./internal/dragRecognizer.ts"

/** `drag`'s and `watchDrag`'s options. */
// ADR-0019, *Amendment (#29)*.
export interface DragOptions {
  /**
   * The axes the drag moves on, and claims: `"xy"` by default. A one-axis drag's samples have their other
   * axis's `offset`, `delta` and `velocity` at 0; `point` and `phase` are left as they are. A function is
   * read at each gesture's start and holds to its end, as a Reorder item's axis is decided per gesture.
   */
  // ADR-0020.
  readonly axis?: Drag.Axis | LazyArg<Drag.Axis> | undefined
  /**
   * `false`: the drag claims no axis and is never refused, as Motion's `dragPropagation`. It still counts
   * as an active drag, so no hover or press starts while it's on. Default `true`.
   */
  // A **Drag claim**; the **Drag activity**.
  readonly claim?: boolean | undefined
  /**
   * A direction lock, as Motion's `dragDirectionLock`: the gesture starts only once it's moved 10 px on one
   * axis, y first, as Motion's, and moves on that axis alone, so a parent that drags the other axis keeps
   * its gesture. A lock on an axis the drag doesn't move on, `axis: "y"` swiped sideways, refuses it.
   * Default `false`.
   */
  // #273, ADR-0047. Motion's drag starts at 3 px, claiming both axes, and locks after.
  readonly lock?: boolean | undefined
  /**
   * `false`: a press on the target starts no gesture, only a down handed to it does, as Motion's
   * `dragListener={false}` with drag controls. Default `true`: both do. A predicate is asked of each
   * down, which it hears: a target whose presses drag it only where they land, on a part of it.
   */
  // #431, **Drag controls**; a predicate: probe: behaviour-runes, a binding's handles inside the target.
  readonly listen?: boolean | ((down: InputSource.PointerLikeEvent) => boolean) | undefined
  /**
   * `true`: the target was given drag controls, so the drag reads the pointer feed that also delivers the
   * downs they hand it (`InputSource.adoptablePointerOf`), and its `WatchedDrag` ends a gesture from
   * outside. Default `false`: the plain feed, and a `stop` and `cancel` that do nothing.
   */
  // #431, #507, #539: **Drag controls**.
  readonly adoptable?: boolean | undefined
  /**
   * How far, in px, a gesture from `down` moves before it starts, read at the down, as Motion's
   * `distanceThreshold`: none, or no function given, is 3. A direction lock still waits for its 10 px
   * on one axis.
   */
  // #431; an `Option` (#618, A1).
  readonly threshold?: ((down: InputSource.PointerLikeEvent) => Option.Option<number>) | undefined
  /**
   * Where each pointer point is for the gesture, as Motion's `transformPagePoint`: read at each down, and
   * applied to the points the gesture is made of, its down's, each pressed move's and its release's. A
   * cancel, a move with no button pressed, an enter and a leave aren't mapped. None, or no function given,
   * leaves the points as they are. It's handed the point on the screen and gives one; the scroll a hold
   * counts in is added back after. A caller gives back the same `Some` while its mapping is the same, so
   * a down allocates nothing.
   *
   * A mapping that throws is reported through `onDefect`, once a run of throws, and the gesture goes on
   * without that point: a move is left out; a release ends the gesture at its last point, with its moves'
   * velocity, a release all the same (`endedBy: "release"`); a down starts nothing, and ends a gesture its
   * pointer had left open.
   */
  // #443; an `Option` (#618, A1). #1000 (ADR-0074): the points mapped, and a throw's.
  readonly mapPoint?: LazyArg<Option.Option<PointMap>> | undefined
}

/** A point mapped, as Motion's `transformPagePoint`: the Environment's coordinates in, the gesture's out. */
// #443.
export type PointMap = (point: Point.Point) => Point.Point

/** `watchPan`'s options. */
// #443.
export interface PanOptions {
  /** Where each pointer point is for the gesture, as `DragOptions`' `mapPoint`: the same points, and a throw the same way. */
  readonly mapPoint?: LazyArg<Option.Option<PointMap>> | undefined
}

/** A drag's watch, as one with no drag controls gives it back: its Scope ends it, and nothing else does. */
// #618 (F3): a plain watch's type has no `stop` or `cancel`, which did nothing on it.
export interface WatchedDrag {}

/**
 * An `adoptable` drag's watch, a target given drag controls: it can end its gesture from outside its
 * pointer, as Motion's drag controls' `stop` and `cancel` do. Each tells its `"end"` inside the call, and
 * does nothing when no gesture has started.
 */
// #431, #539.
export interface AdoptableDrag extends WatchedDrag {
  /** Ends the gesture as its pointer's release would: an `"end"` at its last point, with its moves' velocity. */
  readonly stop: () => void
  /** Ends the gesture where it is: an `"end"` with no velocity, `endedBy: "controls"` (and the deprecated `cancelled`). */
  readonly cancel: () => void
}

// A host global in every environment Wardic runs on, which core's own `lib` doesn't declare (Microtask.ts).
declare const queueMicrotask: (callback: () => void) => void

/** A press's release: its pointer let go or cancelled, or a lost release (an unpressed move). */
const isRelease = (event: InputSource.PointerLikeEvent): boolean =>
  Bool.or(Bool.or(event.type === "up", event.type === "cancel"), Bool.and(event.type === "move", Bool.not(event.pressed)))

/** A pressed member's own drag watch: its Scope, the pointer that pressed it, and whether its gesture started. */
interface PressedMember {
  readonly scope: Scope.Closeable
  pointerId: number
  started: boolean
}

/**
 * Watches drags among many members while the Scope is open, from one feed over them (`pointerAmong`):
 * a member's down starts `watchDrag` on that member alone, handed the down as drag controls hand one
 * (`adoptPointer`), so it drags as its own press would, with the same threshold, claim, samples and
 * velocity. `handlers.on` hears each sample with its member. No member listens until it's pressed.
 * - **A gesture that started** ends its member's watch at its `"end"`, which the member's own feed hears.
 * - **A press that never started** ends it at that pointer's release, a lost one too: there's nothing
 *   to tell, and no claim to give back. Another pointer's release on the member ends nothing.
 * - **A down on a member pressed but not started** is handed to its watch, as the gesture's new press.
 *
 * @example
 * yield* DragRecognizer.watchDragAmong(memberOf, { axis: "y" }, { on: (member, sample) => follow(member, sample) })
 */
// #712, ADR-0072 decision 7: a Batch Reorder group's members, where a drag watch each would cost a listener
// set each. Over the feed `watchHoverAmong` and `watchPressAmong` watch (ADR-0055, *Amendment (#665)*).
// Held strongly, not weakly as their states are: each pressed member's entry is a Scope to close, gone at
// its gesture's end. A trusted event runs the page's microtasks between its listeners, and this feed's run
// before the member's own, so a started gesture's watch isn't touched at the release: it ends at its own
// `"end"`. Tier 2, for bindings.
export const watchDragAmong: (
  memberOf: (node: unknown) => Option.Option<unknown>,
  options: Omit<DragOptions, "listen" | "adoptable">,
  handlers: AmongHandlers<Drag.Sample>,
) => Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> = /*#__PURE__*/ Effect.fnUntraced(
  function* (memberOf: (node: unknown) => Option.Option<unknown>, options: Omit<DragOptions, "listen" | "adoptable">, handlers: AmongHandlers<Drag.Sample>) {
    yield* Effect.logDebug("wardic.drag: watch among")
    const input = yield* InputSource.InputSource
    const pointer = yield* amongFeed(input.pointerAmong, "pointerAmong")
    const scope = yield* Effect.scope
    const run = Effect.runSyncWith(yield* Effect.context<InputSource.InputSource>())
    const pressed = new Map<unknown, PressedMember>()
    /** `member`'s watch ended: after this event's dispatch, which its own feed may still be hearing. */
    const end = (member: unknown, own: PressedMember): void => {
      if (pressed.get(member) !== own) return
      pressed.delete(member)
      queueMicrotask(() => run(Scope.close(own.scope, Exit.void)))
    }
    /** `told`'s down handed to `member`'s watch, as drag controls hand one: the event's own platform event, else the event. */
    const hand = (member: unknown, own: PressedMember, told: InputSource.PointerLikeEvent): void => {
      own.pointerId = told.pointerId
      const raw = UndefinedOr.match(told.raw, { onUndefined: () => told, onDefined: identity })
      // A down that isn't a pressed pointer's starts nothing.
      if (Option.isNone(input.adoptPointer(member, raw))) end(member, own)
    }
    /** `member`'s down: handed to its watch while one is open and hasn't started, else to a new one. */
    const press = (member: unknown, told: InputSource.PointerLikeEvent): void => {
      const open = pressed.get(member)
      if (Predicate.isNotUndefined(open)) {
        if (open.started) return
        return hand(member, open, told)
      }
      const own: PressedMember = { scope: Scope.forkUnsafe(scope, "sequential"), pointerId: told.pointerId, started: false }
      pressed.set(member, own)
      // #979 group I, row 28 (ADR-0074, group A's *Order first*): the watch ended before the app hears the
      // end, so a handler that throws at it can't leave the member pressed, its next press starting nothing.
      // The end closes the watch after this dispatch, so the handler still hears this sample.
      const on = (sample: Drag.Sample): void => {
        if (sample.phase === "start") own.started = true
        if (sample.phase === "end") end(member, own)
        handlers.on(member, sample)
      }
      run(watchDrag(member, { ...options, listen: false, adoptable: true }, { on, onDefect: handlers.onDefect }).pipe(Scope.provide(own.scope)))
      hand(member, own, told)
    }
    /** A release by the pointer that pressed `member`, its gesture never started: its watch ends. */
    const released = (member: unknown, told: InputSource.PointerLikeEvent): void => {
      const own = pressed.get(member)
      if (Predicate.isUndefined(own)) return
      if (own.started) return
      if (own.pointerId !== told.pointerId) return
      end(member, own)
    }
    const onPointer = (): ((told: InputSource.TargetEvent<InputSource.PointerLikeEvent>) => boolean) => ({ target, event }) => {
      if (event.type === "down") press(target, event)
      if (isRelease(event)) released(target, event)
      return true
    }
    yield* InputFeed.watchWith(pointer(memberOf), onPointer, { onDefect: handlers.onDefect, onEnd: handlers.onEnd, onStop: handlers.onStop })
  },
  (self) => tracedScoped(self, "wardic.drag"),
)

/**
 * A drag on `target`, as a Stream of samples kept to its `axis`, with `watchDrag`'s rules: each sample
 * arrives inside its pointer event's dispatch, and the Stream ends when the input does, as a test's
 * script does.
 *
 * @example
 * DragRecognizer.drag(card, { axis: "x" }).pipe(Drag.withinBounds({ x: { min: 0, max: 200 } }))
 */
// A Stream over `watchDrag` (#379); each sample offered and flushed inside its event (ADR-0032).
export const drag = (target: unknown, options: DragOptions = {}): Stream.Stream<Drag.Sample, never, InputSource.InputSource> =>
  streamOf<Drag.Sample, InputSource.InputSource>((handlers) => watchDrag(target, options, handlers))

/**
 * Watches drags on `target` while the Scope is open: `handlers.on` hears each of a gesture's samples, kept
 * to its `axis`, inside its pointer event's dispatch.
 * - **It starts** once the pointer has moved `threshold` px, 3 by default, from its down.
 * - **Its axis is claimed** at its `"start"`, before `on` hears it, and counts as an active drag, so no
 *   hover or press starts elsewhere while it's on. Every watch on one target shares the claim. When
 *   another Subject holds an axis it needs, the gesture is refused: it tells nothing until its end, as a
 *   tap tells nothing, and doesn't retry. Of nested drags, the innermost claims first. With `claim: false`
 *   it only counts.
 * - **Its claim is given back** at its `"end"`, before `on` hears it, or when the Scope closes mid-drag,
 *   so a throw from `on` can't keep it.
 * - **Velocity** is the pointer's on each axis over the last 100 ms, read from the events' times.
 *
 * A down handed to the target starts a gesture as its own press does; with `listen: false`, only those
 * do. An `adoptable` watch gives back an `AdoptableDrag`, which ends a gesture from outside; a plain
 * one, a `WatchedDrag`. With `adoptable` known only when it runs, an `AdoptableDrag` whose ends do
 * nothing unless it is.
 *
 * @example
 * const watched = yield* DragRecognizer.watchDrag(slider, { axis: "x", adoptable: true }, { on: move })
 * watched.cancel() // ends the gesture where it is
 */
// #379, ADR-0055: no fiber and no Stream, a scoped subscription to the target's pointer feed, folded as
// `pan`'s is. Tier 2, for bindings. The claim is the target's **Drag claim**, which counts it in the
// runtime's **Drag activity** (ADR-0019, *Amendment (#29)*). Innermost first: a pointer's moves reach the
// targets it went down on innermost first, and each is handled inside its event (ADR-0032). A Stale
// gesture's end is the one cold-path log: `wardic.drag: stale gesture` with its rule. Velocity: Motion's
// `getVelocity`, `Velocity.trailing`, on every sample; the `"end"` sample counts the release point too
// (ADR-0004, *Amendment (#139)*); from event `timeStamp`s, so it needs no `Clock`, only `InputSource`.
// Adopted downs: #431 (`InputSource.adoptPointer`); an `AdoptableDrag`'s ends do nothing once the Scope has
// closed, and any other watch's nothing at all (#539). Its overloads are types alone (#618, F3). `Effect.fnUntraced`, as
// `watchPan` is, not a function returning `Effect.gen` (#618, H1; the review of #1124's PR 4).
export const watchDrag: {
  (target: unknown, options: DragOptions & { readonly adoptable: true }, handlers: InputFeed.Handlers<Drag.Sample>): Effect.Effect<AdoptableDrag, never, Scope.Scope | InputSource.InputSource>
  (target: unknown, options: DragOptions & { readonly adoptable?: false | undefined }, handlers: InputFeed.Handlers<Drag.Sample>): Effect.Effect<WatchedDrag, never, Scope.Scope | InputSource.InputSource>
  (target: unknown, options: DragOptions, handlers: InputFeed.Handlers<Drag.Sample>): Effect.Effect<AdoptableDrag, never, Scope.Scope | InputSource.InputSource>
} = /*#__PURE__*/ Effect.fnUntraced(
  function* (target: unknown, options: DragOptions, handlers: InputFeed.Handlers<Drag.Sample>) {
    const input = yield* InputSource.InputSource
    const scope = yield* Scope.Scope
    // The context, to log a Stale gesture's end inside its event.
    const context = yield* Effect.context<never>()
    const drag = dragOf(target, options, handlers, Context.get(context, DragActivity.DragActivity), context)
    // Added first, so it runs last: after the feed has stopped.
    addNow(scope, finishing(drag.release))
    yield* watchFeed("wardic.drag", DRAG_ATTRIBUTES, dragFeedOf(input, target, drag.adoptable), drag.make, handlers)
    return endsOf(drag, scope)
  },
)

/**
 * A pan's sample: a drag's, or its session's start, `"session"`, as Motion's `onPanSessionStart`: at the
 * primary pointer's down on the target, at its point, with no offset, delta or velocity.
 */
// #273, ADR-0047.
export interface PanSample extends Omit<Drag.Sample, "phase"> {
  /** `"session"` at the down, then a drag's: `"start"` past the threshold, `"move"`, `"end"`. */
  readonly phase: "session" | Drag.Sample["phase"]
}

/**
 * A pan on `target`, as Motion's pan gesture: its session's start at the primary pointer's down, then a
 * drag's `"start"` past its threshold, a `"move"` at each move, and an `"end"` at the release, a cancel
 * or a lost release. It moves nothing.
 *
 * A pan claims no axis, so it never stops a drag, nested or not, and no drag stops it. Once started it
 * counts as an active drag until its end, so a press it took over ends as neither a tap nor a cancel,
 * and no hover starts meanwhile: that's Wardic's, not Motion's, whose swipe let go over a tappable
 * Subject taps it too.
 */
// #273, ADR-0047: no **Drag claim**; counted in the **Drag activity**. Motion's pan is invisible to its
// drag lock.
export const pan = (target: unknown): Stream.Stream<PanSample, never, InputSource.InputSource> =>
  streamOf<PanSample, InputSource.InputSource>((handlers) => watchPan(target, handlers))

/**
 * Watches pans on `target` while the Scope is open: `handlers.on` hears each of `pan`'s samples inside the
 * pointer event's dispatch. A started pan counts as an active drag from its `"start"` to its `"end"`, or
 * until the Scope closes on one still going.
 */
// #318, ADR-0055: its count in the **Drag activity**. Tier 2. #618 (H1): `Effect.fnUntraced`, not a function
// returning `Effect.gen` (effect-4's guide).
export const watchPan: (target: unknown, handlers: InputFeed.Handlers<PanSample>, options?: PanOptions) => Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> =
  Effect.fnUntraced(function* (target: unknown, handlers: InputFeed.Handlers<PanSample>, options: PanOptions = {}) {
    const input = yield* InputSource.InputSource
    const activity = yield* DragActivity.DragActivity
    const scope = yield* Scope.Scope
    const pan = panOf(activity, handlers, options.mapPoint)
    // Added first, so it runs last: after the feed has stopped.
    addNow(scope, finishing(pan.release))
    yield* watchFeed("wardic.pan", PAN_ATTRIBUTES, input.pointer(target), pan.make, handlers)
  })
