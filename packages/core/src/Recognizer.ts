/**
 * Recognizers: a gesture's state from an Environment's input. `hover`, `press`, `focus` and `inView` are
 * each a Stream of whether their gesture is on; `hoverEvents`, `pressEvents` and `inViewEvents` tell each
 * start and end with the event behind it. Each has a watch too, `watchHover`, `watchPress`, `watchFocus`
 * and `watchInView`, which calls you inside each event's dispatch while a Scope is open, with no fiber of
 * its own: a binding's gestures run on these. Drags and pans are `DragRecognizer`'s.
 *
 * @example
 * import * as Recognizer from "@wardic/core/Recognizer"
 *
 * yield* Recognizer.watchPress(button, {
 *   on: ({ phase }) => {
 *     if (phase === "tap") submit()
 *   },
 * })
 */
// CONTEXT.md's Recognizers. Drag and pan are `DragRecognizer`'s (#548), so an app that doesn't drag
// ships none of their fold. The watches are #318's (ADR-0055); the Streams are built over them. Their folds
// and their watches' bodies are `internal/recognizer.ts`'s, which `unstable/WatchStart`'s starts share (#1124's
// PR 4, the review's Q73).
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import { constVoid, identity, type LazyArg } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import type * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Iter from "effect/Iterable"
import * as DragActivity from "./DragActivity.ts"
import * as InputFeed from "./InputFeed.ts"
import * as InputSource from "./InputSource.ts"
import * as PressClaims from "./PressClaims.ts"
import * as Probe from "./Probe.ts"
import { contextFor, switchedOn } from "./internal/guarded.ts"
import { tracedScoped } from "./internal/tracing.ts"
import { amongFeed, streamOf, watchFeed } from "./internal/watch.ts"
import type { AmongHandlers } from "./internal/watch.ts"
import {
  blurPressOf,
  booleanFold,
  edgesOf,
  feedsWatched,
  focusFeedOf,
  focusFoldOf,
  focusStep,
  hoverFold,
  hoverHandle,
  type HoverState,
  intersecting,
  intersectionOf,
  isPressed,
  keyPressOf,
  keyStep,
  keysOnOf,
  keysPressOf,
  noHover,
  noPress,
  pointerPressOf,
  pointerStep,
  pressIn,
  type PressState,
  propagatesOf,
  statesOf,
  takeSpace,
  tellPress,
  viewEdgeOf,
  whileKeysOn,
} from "./internal/recognizer.ts"

/** A gesture's start or end, and the event that turned it. */
// #257.
export interface Edge {
  /** Whether the gesture is on now. */
  readonly active: boolean
  /** The event that turned it: its `x` and `y`, less its `scroll`, say where the pointer was on the screen. */
  readonly event: InputSource.PointerLikeEvent
}

/**
 * Whether the pointer is over `target`: `true` once it comes over, `false` once it leaves, each change
 * once. A leave while a pointer that pressed `target` is still held waits for its release. A touch never
 * hovers, and no hover starts while a drag is active. A pointer already over `target` as the stream
 * begins, its coming over missed, comes over at its first move there with no button pressed.
 */
// After Motion's `hover` (ADR-0019).
export const hover = (target: unknown): Stream.Stream<boolean, never, InputSource.InputSource> =>
  Stream.map(hoverEvents(target), activeOf)

/** `hover`'s starts and ends with the event that turned each, as Motion's `onHoverStart` and `onHoverEnd`. */
// #257. A Stream over `watchHover`.
export const hoverEvents = (target: unknown): Stream.Stream<Edge, never, InputSource.InputSource> =>
  streamOf<Edge, InputSource.InputSource>((handlers) => watchHover(target, handlers))

/** `watchHover`'s handlers: `on`, each start and end, and `onMove`, each move between them. */
// #397.
export interface HoverHandlers extends InputFeed.Handlers<Edge> {
  /**
   * Each move of the pointer over the target while the hover is on, which Motion's hover doesn't have. A
   * touch never hovers, and a held pointer whose leave waits for its release isn't over the target, so
   * neither moves it. A move that starts the hover, the pointer's coming over missed, is told after the start.
   */
  // #397: Wardic's own.
  readonly onMove?: ((event: InputSource.PointerLikeEvent) => void) | undefined
}

/**
 * Watches hover on `target` while the Scope is open: `handlers.on` hears each start and end, as
 * `hoverEvents` tells them, and `handlers.onMove` each move over it while the hover is on, inside the
 * pointer event's dispatch. A run of throws from either goes to `handlers.onDefect` at its first.
 *
 * @example
 * yield* Recognizer.watchHover(card, {
 *   on: ({ active }) => setHovered(active),
 *   onMove: (event) => follow(event.x, event.y),
 * })
 */
// #318, ADR-0055, #397: no fiber and no Stream, a scoped subscription to the target's pointer feed. Tier
// 2, for bindings.
export const watchHover: (target: unknown, handlers: HoverHandlers) => Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> = /*#__PURE__*/ Effect.fnUntraced(
  function* (target: unknown, handlers: HoverHandlers) {
    const input = yield* InputSource.InputSource
    const activity = yield* DragActivity.DragActivity
    yield* watchFeed("wardic.hover", {}, input.pointer(target), hoverHandle(activity, handlers), handlers)
  })

// In internal/watch.ts, shared with DragRecognizer's watch over many members (#712).
export type { AmongHandlers } from "./internal/watch.ts"

/**
 * Each target's state in a watch over many targets: held weakly by a target that's an object, so a
 * target gone mid-gesture (a Subject removed under the pointer, which hears no leave) keeps nothing.
 */
interface TargetStates<S> {
  readonly get: (target: unknown) => S | undefined
  readonly set: (target: unknown, state: S) => void
  readonly delete: (target: unknown) => void
}

/** A {@link TargetStates}: a `WeakMap` for objects, a `Map` for the rest (a test's names). */
// Per event over a target: statements.
const targetStates = <S>(): TargetStates<S> => {
  const objects = new WeakMap<object, S>()
  const others = new Map<unknown, S>()
  return {
    get: (target) => {
      if (Predicate.isObject(target)) return objects.get(target)
      return others.get(target)
    },
    set: (target, state) => {
      if (Predicate.isObject(target)) {
        objects.set(target, state)
        return
      }
      others.set(target, state)
    },
    delete: (target) => {
      if (Predicate.isObject(target)) {
        objects.delete(target)
        return
      }
      others.delete(target)
    },
  }
}

/** Whether a hover's state is at rest: no pointer over its target or holding it, so it needs none kept. */
const hoverAtRest = (state: HoverState): boolean => {
  if (state.inside) return false
  if (state.deferred) return false
  return Predicate.isNull(state.held)
}

/**
 * Watches hover on many targets from one source while the Scope is open: `memberOf(node)` names the
 * target a node is, `Option.none()` for none, and `handlers.on` hears each target's starts and ends, with
 * it, as `watchHover` would tell it of its own events. A target a pointer has never touched keeps
 * nothing, and one that's an object is held weakly.
 *
 * @example
 * yield* Recognizer.watchHoverAmong((node) => Option.fromUndefinedOr(tiles.get(node)), {
 *   on: (tile, { active }) => lift(tile, active),
 * })
 */
// #665's PR 5 (Q56): a Batch's members, over the InputSource's `pointerAmong`. Hover's fold, a state a
// target, made at its first event and dropped at rest, held weakly. Tier 2, for bindings.
export const watchHoverAmong: (memberOf: (node: unknown) => Option.Option<unknown>, handlers: AmongHandlers<Edge>) => Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> = /*#__PURE__*/ Effect.fnUntraced(
  function* (memberOf: (node: unknown) => Option.Option<unknown>, handlers: AmongHandlers<Edge>) {
    const input = yield* InputSource.InputSource
    const activity = yield* DragActivity.DragActivity
    const among = yield* amongFeed(input.pointerAmong, "pointerAmong")
    const fold = hoverFold(activity)
    const handle = (): ((told: InputSource.TargetEvent<InputSource.PointerLikeEvent>) => boolean) => {
      const states = targetStates<HoverState>()
      // Per pointer event over a target: statements.
      return ({ target, event }) => {
        const was = UndefinedOr.match(states.get(target), { onUndefined: () => noHover, onDefined: identity })
        const next = fold.step(was, event)
        states.set(target, next)
        if (hoverAtRest(next)) states.delete(target)
        const active = fold.active(next)
        if (active !== fold.active(was)) handlers.on(target, { active, event })
        return true
      }
    }
    yield* watchFeed("wardic.hover", { among: true }, among(memberOf), handle, handlers)
  },
)

/** Whether an edge turned its gesture on. */
const activeOf = (edge: Edge): boolean => edge.active

/**
 * Whether `target` is pressed: `true` once the primary pointer goes down on it, `false` once it's released
 * or cancelled, wherever that happens, or at its first move with no button after a lost release. A key
 * presses it too, Enter or Space, held while the key is down. No press starts while a drag is active.
 * Each change once.
 */
// A **Held pointer**'s release reaches the target; a **Keyboard press** (#427); ADR-0019.
export const press = (target: unknown, options?: PressOptions): Stream.Stream<boolean, never, InputSource.InputSource> =>
  Stream.map(pressEvents(target, options), pressing)

/**
 * How a press began or ended, as Motion's press: `"start"` at its down; `"tap"`, a release on the target
 * or inside it, or a pressed key coming up; `"cancel"`, a release elsewhere, a cancel, a lost release, or
 * a blur that ends a key's press; `"dragged"`, an end after a drag took over, which Motion tells as
 * neither.
 */
// #257; a **Keyboard press** (#427).
export type PressPhase = "start" | "tap" | "cancel" | "dragged"

/**
 * A press's start or end, and the event it came with: a pointer's (`input: "pointer"`), or a key's, or
 * the blur that cancelled a key's press (`input: "keyboard"`).
 */
// #257; a **Keyboard press** (#427).
export type PressEvent =
  | { readonly phase: PressPhase; readonly input: "pointer"; readonly event: InputSource.PointerLikeEvent }
  | { readonly phase: PressPhase; readonly input: "keyboard"; readonly event: InputSource.KeyboardLikeEvent | InputSource.FocusLikeEvent }

/** A press's options. */
// #427, #439.
export interface PressOptions {
  /**
   * `false`: no key presses it, for a target whose Enter and Space are someone else's: a Reorder item's,
   * which lift it. A function is read at each key's down, so a target whose keys are someone else's only
   * some of the time (a Batch Reorder group's item, while the keyboard reorder is on) presses from its next
   * key once it says so; a key's up always ends the press its down started. Default `true`.
   */
  // #427, ADR-0037: **Keyboard presses**; a function, #712 (Q32).
  readonly keys?: boolean | LazyArg<boolean> | undefined
  /**
   * Whether its presses reach its pressable ancestors, as Motion's `propagate.tap`, read at each press's
   * start. `false` claims the down or the key it starts from, so no ancestor's press starts from it.
   * Default `true`.
   */
  // #439: a **Press claim**.
  readonly propagate?: boolean | LazyArg<boolean> | undefined
}

/**
 * `press`'s starts and ends with how each began or ended, as Motion's `onTapStart`, `onTap` and
 * `onTapCancel`, and a press a drag took over, which Motion tells as neither.
 */
// #257. A Stream over `watchPress`.
export const pressEvents = (target: unknown, options?: PressOptions): Stream.Stream<PressEvent, never, InputSource.InputSource> =>
  streamOf<PressEvent, InputSource.InputSource>((handlers) => watchPress(target, handlers, options))

/**
 * Watches presses on `target` while the Scope is open: `handlers.on` hears each start and end, as
 * `pressEvents` tells them, inside the event's dispatch, as `watchHover`'s. A pointer presses it, or a key.
 * `handlers.onEnd` is told once every feed it watches has run out.
 *
 * Where the Environment says where focus is, its keys are watched only while focus is within the target,
 * as Motion's press listens for keys once its Subject has focus: a Subject at rest holds only its focus
 * feed.
 */
// #318, ADR-0055. One fold over the target's pointer, keys and focus, each feed watched with its own
// step; a **Keyboard press** (#427). Each press marks the down or the key it starts from in the runtime's
// **Press claims** (#439), claimed when it doesn't propagate. Keys while focus is within:
// `InputSource.focusWithin` (#460), from a `focus` to the `blur` after, or from the start when focus is
// already there. Tier 2.
export const watchPress: (
  target: unknown,
  handlers: InputFeed.Handlers<PressEvent>,
  options?: PressOptions,
) => Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> = /*#__PURE__*/ Effect.fnUntraced(
  function* (target: unknown, handlers: InputFeed.Handlers<PressEvent>, options?: PressOptions) {
    yield* Effect.logDebug("wardic.press: watch")
    const input = yield* InputSource.InputSource
    const activity = yield* DragActivity.DragActivity
    const claims = yield* PressClaims.PressClaims
    // What its keys' switch reports a throw on with no `onDefect` (#979, row 27): this watch's context.
    const context = yield* contextFor(handlers.onDefect)
    const scope = yield* Scope.Scope
    pressIn(input, activity, claims, target, handlers, options, context, scope)
  },
  (self) => tracedScoped(self, "wardic.press"),
)

/**
 * Watches presses on many targets from one source while the Scope is open: `memberOf(node)` names the
 * target a node is, `Option.none()` for none, and `handlers.on` hears each target's starts and ends, with
 * it, as `watchPress` would tell it of its own events. A focused target's Enter and Space press it, its
 * keys heard only while focus is within it, through the InputSource's `focusAmong`, which tells a focus
 * already within one as it starts; without one, only pointers press. A target with no press held keeps
 * nothing.
 *
 * @example
 * yield* Recognizer.watchPressAmong((node) => Option.fromUndefinedOr(tiles.get(node)), {
 *   on: (tile, { phase }) => {
 *     if (phase === "tap") open(tile)
 *   },
 * })
 */
// #665's PR 5 (Q56, Q57): a Batch's members, over `pointerAmong` and `focusAmong`. Press's steps, a state a
// target, made at its first event and dropped once no press is held; its **Press claims** marked per
// target (#439); each focused target's keys a switch of its own (#460). Tier 2, for bindings.
export const watchPressAmong: (
  memberOf: (node: unknown) => Option.Option<unknown>,
  handlers: AmongHandlers<PressEvent>,
  options?: PressOptions,
) => Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> = /*#__PURE__*/ Effect.fnUntraced(
  function* (memberOf: (node: unknown) => Option.Option<unknown>, handlers: AmongHandlers<PressEvent>, options?: PressOptions) {
    yield* Effect.logDebug("wardic.press: watch")
    const input = yield* InputSource.InputSource
    const activity = yield* DragActivity.DragActivity
    const claims = yield* PressClaims.PressClaims
    const pointer = yield* amongFeed(input.pointerAmong, "pointerAmong")
    const focusAmong = input.focusAmong
    const keys = Bool.and(keysPressOf(options), Predicate.isNotUndefined(focusAmong))
    // What each target's keys report a throw on with no `onDefect` (#979, row 27): this watch's context.
    const context = yield* contextFor(handlers.onDefect)
    const keyed = whileKeysOn(keysOnOf(options))
    const propagates = propagatesOf(options)
    // Each target with a press held, and each focused target's keys.
    const states = targetStates<PressState>()
    const keysOf = new Map<unknown, InputFeed.Switch>()
    // Its pointer, and with keys its focus: each one's end counted for `onEnd`.
    const feeds = MutableRef.make(feedsWatched(keys, true))
    const onEnd = (): void => {
      MutableRef.set(feeds, MutableRef.get(feeds) - 1)
      if (MutableRef.get(feeds) === 0) UndefinedOr.map(handlers.onEnd, (end) => end())
    }
    // Told once, as the watch stops: with its pointer's.
    const onStop = (): void => {
      Iter.forEach(keysOf, ([, keysNow]) => keysNow.close())
      keysOf.clear()
      UndefinedOr.map(handlers.onStop, (stop) => stop())
    }
    /** `target`'s event stepped by `next`: its edge told, and its state kept while a press is held. */
    // Per event over a target: statements.
    const stepOn = <Ev>(target: unknown, event: Ev, next: (s: PressState, e: Ev) => PressState, out: (ended: PressState, e: Ev, active: boolean) => PressEvent, taken: (e: Ev, told: PressEvent) => void): void => {
      const was = UndefinedOr.match(states.get(target), { onUndefined: () => noPress, onDefined: identity })
      const now = next(was, event)
      states.set(target, now)
      if (Bool.not(isPressed(now))) states.delete(target)
      tellPress(was, now, event, out, taken, (told) => handlers.on(target, told))
    }
    /** A press's start on `target` marks what it started from (#439): claimed when it doesn't propagate. */
    const markingOn = (target: unknown) => (event: PressClaims.Markable, told: PressEvent): void => {
      if (told.phase === "start") claims.mark(event, target, Bool.not(propagates()))
    }
    const onPointer = (): ((told: InputSource.TargetEvent<InputSource.PointerLikeEvent>) => boolean) => ({ target, event }) => {
      stepOn(target, event, pointerStep(activity, claims, target), pointerPressOf, markingOn(target))
      return true
    }
    yield* InputFeed.watchWith(pointer(memberOf), onPointer, { onDefect: handlers.onDefect, onEnd, onStop })
    if (Bool.not(keys)) return
    if (Predicate.isUndefined(focusAmong)) return
    const closeKeys = (target: unknown): void => {
      UndefinedOr.map(keysOf.get(target), (keysNow) => keysNow.close())
      keysOf.delete(target)
    }
    // A target's keys only while focus is within it (#460), from its focus to its blur.
    const openKeys = (target: unknown): void => {
      if (keysOf.has(target)) return
      const marking = markingOn(target)
      const keyTaken = (event: InputSource.KeyboardLikeEvent, told: PressEvent): void => {
        marking(event, told)
        takeSpace(event, told)
      }
      const keysNow = switchedOn(
        input.keyboard(target),
        keyed((event) => {
          stepOn(target, event, keyStep(activity, claims, target), keyPressOf, keyTaken)
          return true
        }),
        handlers.onDefect,
        context,
      )
      keysOf.set(target, keysNow)
      keysNow.open()
    }
    const onFocus = (): ((told: InputSource.TargetEvent<InputSource.FocusLikeEvent>) => boolean) => ({ target, event }) => {
      if (event.type === "focus") openKeys(target)
      // A blur first ends a Keyboard press it cancels, then lets the keys go.
      stepOn(target, event, focusStep, blurPressOf, constVoid)
      if (event.type === "blur") closeKeys(target)
      return true
    }
    yield* InputFeed.watchWith(focusAmong(memberOf), onFocus, { onDefect: handlers.onDefect, onEnd })
  },
  (self) => tracedScoped(self, "wardic.press"),
)

/** Whether a press event is its start. */
const pressing = (event: PressEvent): boolean => event.phase === "start"

/**
 * Whether `target` has focus: `true` at its focus, `false` at its blur, each change once. A focus or blur
 * inside it changes nothing. With `visible: true`, as Motion's `whileFocus`, only a focus the Environment
 * shows counts: a keyboard's, not a click's. With `within: true`, a focus on it or inside it counts, and a
 * move from one place inside it to another stays focused.
 */
// #273: `FocusLikeEvent.visible`. #439: a focus inside.
export const focus = (target: unknown, options: FocusOptions = {}): Stream.Stream<boolean, never, InputSource.InputSource> =>
  streamOf<boolean, InputSource.InputSource>((handlers) => watchFocus(target, options, handlers))

/** `focus`'s options. */
// #273.
export interface FocusOptions {
  /** `true`: only a focus the Environment shows counts, a keyboard's, not a click's. Default `false`. */
  readonly visible?: boolean
  /**
   * `true`: a focus on the target or on anything inside it counts, and a move from one place inside it to another
   * stays focused. Default `false`: the target's own focus alone.
   */
  // #1110.
  readonly within?: boolean
}

/**
 * Watches focus on `target` while the Scope is open: `handlers.on` hears whether it has focus at first,
 * then each change, as `focus` tells them, inside the focus event's dispatch.
 */
// #318, ADR-0055. Tier 2.
export const watchFocus = (
  target: unknown,
  options: FocusOptions,
  handlers: InputFeed.Handlers<boolean>,
): Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> => {
  const visibleOnly = options.visible === true
  const within = options.within === true
  return Effect.flatMap(InputSource.InputSource, (input) =>
    watchFeed(
      "wardic.focus",
      { visibleOnly, within },
      focusFeedOf(input, target),
      statesOf(focusFoldOf(visibleOnly, within), handlers.on, false),
      handlers,
    ))
}

/**
 * `inView`'s options, as Motion's `viewport`: the Probe's `root`, `margin` and `amount`, and `once`.
 */
// #273.
export interface InViewOptions extends Probe.IntersectionOptions {
  /** `true`: settled at its first entry, in view from then on. Default `false`. */
  readonly once?: boolean | undefined
}

/**
 * Whether `target` is in view, by the Probe: its first report, then each change, against `options`'
 * root, margin and amount. With `once: true` the Stream ends at its first `true`, and its observer
 * with it, so a target seen once never goes back to `false`.
 *
 * @example
 * Recognizer.inView(section, { amount: 0.5, once: true })
 */
// A Stream over a watch (#318), as `focus`'s: the `wardic.inView` span and log, and only changes after
// the first report.
export const inView = (target: unknown, options: InViewOptions = {}): Stream.Stream<boolean, never, Probe.Probe> =>
  streamOf<boolean, Probe.Probe>(
    (handlers) =>
      Effect.flatMap(Probe.Probe, (probe) =>
        watchFeed(
          "wardic.inView",
          {},
          probe.observeIntersection(target, intersectionOf(options)),
          statesOf(booleanFold(intersecting), handlers.on, options.once === true),
          handlers,
        )),
    (active) => Bool.and(options.once === true, active),
  )

/** A target coming into view or leaving it. */
// #273.
export interface ViewEdge {
  /** Whether it's in view now. */
  readonly active: boolean
  /** The platform's record of it, which core never reads: a binding hands it to an app's callback. */
  readonly raw?: unknown
}

/**
 * `inView`'s entries and leaves, with the platform's record of each, as Motion's `onViewportEnter` and
 * `onViewportLeave`: a target that starts out of view tells nothing until it enters. With `once: true` it
 * ends at its first entry, with no leave.
 */
// #273.
export const inViewEvents = (target: unknown, options: InViewOptions = {}): Stream.Stream<ViewEdge, never, Probe.Probe> =>
  streamOf<ViewEdge, Probe.Probe>(
    (handlers) => watchInView(target, options, handlers),
    (edge) => Bool.and(options.once === true, edge.active),
  )

/**
 * Watches `target`'s view while the Scope is open: `handlers.on` hears each entry and leave, as
 * `inViewEvents` tells them; with `once`, the first entry only, and then its observer goes.
 */
// #318, ADR-0055. Tier 2.
export const watchInView = (
  target: unknown,
  options: InViewOptions,
  handlers: InputFeed.Handlers<ViewEdge>,
): Effect.Effect<void, never, Scope.Scope | Probe.Probe> =>
  Effect.flatMap(Probe.Probe, (probe) =>
    watchFeed(
      "wardic.inView",
      {},
      probe.observeIntersection(target, intersectionOf(options)),
      edgesOf(booleanFold(intersecting), viewEdgeOf, handlers.on, options.once === true),
      handlers,
    ))
