/**
 * Recognizers' folds and their watches' bodies (#318, ADR-0055): hover's, press's, focus's and in view's, each a
 * fold over its Input feeds and the handler a watch steps it with. `Recognizer`'s watches and Streams are built on
 * them, and `unstable/WatchStart`'s starts, which start the same watches with no Effect run.
 */
// #1124's PR 4, the review's Q73: out of `Recognizer.ts`, where they were its own, so the starts a binding calls are
// an `unstable/` module's, not `Recognizer`'s stable API, and start what its watches run. Moved as they were.
import * as Bool from "effect/Boolean"
import type * as Context from "effect/Context"
import { constant, constTrue, constVoid, identity, type LazyArg } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as DragActivity from "../DragActivity.ts"
import type * as InputFeed from "../InputFeed.ts"
import * as InputSource from "../InputSource.ts"
import type * as PressClaims from "../PressClaims.ts"
import type * as Probe from "../Probe.ts"
import type { Edge, HoverHandlers, InViewOptions, PressEvent, PressOptions, PressPhase, ViewEdge } from "../Recognizer.ts"
import { feedStart, startTogether } from "./feedWatch.ts"
import { switchedOn } from "./guarded.ts"

/**
 * One state recognizer's fold: a start state, a pure step per event, and the boolean
 * ("active") the recognizer emits for a state. `press` and `hover` fold a small state
 * (the pointer that owns a press, whether a drag took it over, a deferred leave); `focus`
 * and `inView` fold the boolean itself.
 */
interface Fold<S, Ev> {
  readonly initial: S
  readonly step: (state: S, event: Ev) => S
  readonly active: (state: S) => boolean
}

// --- Watches: a recognizer as an Effect-scoped callback (#318, ADR-0055) ----------------------

/**
 * A fold's edges as a watch's handler (#257, #318): `on` told each change of whether it's
 * active, as `out` makes it of the state, the event that turned it and whether it's on now; an event
 * that changes nothing tells nothing. With `once`, done at the first that's on.
 */
export const edgesOf =
  <S, Ev, Out>(fold: Fold<S, Ev>, out: (next: S, event: Ev, active: boolean) => Out, on: (out: Out) => void, once: boolean) =>
  (): ((event: Ev) => boolean) => {
    const state = MutableRef.make(fold.initial)
    return (event) => {
      const was = MutableRef.get(state)
      const next = fold.step(was, event)
      MutableRef.set(state, next)
      const active = fold.active(next)
      if (active === fold.active(was)) return true
      on(out(next, event, active))
      return Bool.not(Bool.and(once, active))
    }
  }

/**
 * A fold's states as a watch's handler (`focus`, `inView`, whose first report is a state): `on` told
 * the first event's, then each change. With `once`, done at the first that's on.
 */
export const statesOf =
  <S, Ev>(fold: Fold<S, Ev>, on: (active: boolean) => void, once: boolean) =>
  (): ((event: Ev) => boolean) => {
    const state = MutableRef.make(fold.initial)
    const told = MutableRef.make(Option.none<boolean>())
    return (event) => {
      const next = fold.step(MutableRef.get(state), event)
      MutableRef.set(state, next)
      const active = fold.active(next)
      if (Option.contains(MutableRef.get(told), active)) return true
      MutableRef.set(told, Option.some(active))
      on(active)
      return Bool.not(Bool.and(once, active))
    }
  }

/**
 * Hover's state: whether the pointer is inside the target, the pointer that went down
 * on the target and is still held (if any), and whether a leave waits for its release.
 */
export interface HoverState {
  readonly inside: boolean
  readonly held: number | null
  readonly deferred: boolean
}

export const noHover: HoverState = { inside: false, held: null, deferred: false }

/** An event of one type. */
const ofType =
  (type: InputSource.PointerLikeEvent["type"]): Predicate.Predicate<InputSource.PointerLikeEvent> =>
  (event) =>
    event.type === type

/** A move with no button pressed: the release was lost (ADR-0019). */
const isUnpressedMove: Predicate.Predicate<InputSource.PointerLikeEvent> = /*#__PURE__*/ Predicate.and(ofType("move"), (event) => Bool.not(event.pressed))

/** Whether `event` ends a held pointer's press: its release, its cancel, or a move with no button pressed. */
const endsPress: Predicate.Predicate<InputSource.PointerLikeEvent> = /*#__PURE__*/ Predicate.some([ofType("up"), ofType("cancel"), isUnpressedMove])

/**
 * A move with no button pressed that lands on the target: the pointer is over it. A held pointer's moves from
 * elsewhere don't land on it, and a pressed one's may land there while it's elsewhere, its pointer captured.
 */
const isFreeMoveOnTarget: Predicate.Predicate<InputSource.PointerLikeEvent> = /*#__PURE__*/ Predicate.and(
  ofType("move"),
  (event) => Bool.and(event.onTarget, Bool.not(event.pressed)),
)

/**
 * Whether `event` brings the pointer over a target `state` doesn't have it inside: a free move onto it, its
 * enter missed because the watch began after it (a ward given to a Subject the pointer was already over).
 */
// Per pointer event: statements.
const arrivesUnannounced = (state: HoverState, event: InputSource.PointerLikeEvent): boolean => {
  if (state.inside) return false
  return isFreeMoveOnTarget(event)
}

/** `state` once `event` ends its held pointer's press, if it does: nothing held, and no leave waiting on it. */
// Per pointer event: statements.
const released = (state: HoverState, event: InputSource.PointerLikeEvent): HoverState => {
  if (event.pointerId !== state.held) return state
  if (Bool.not(endsPress(event))) return state
  return { ...state, held: null, deferred: false }
}

/**
 * Hover's fold, after Motion's `hover`: touch never hovers; an enter while a drag is active (**Drag activity**)
 * starts nothing; a leave while a pointer that went down on the target is held waits
 * for that pointer's release, its cancel or its first unpressed move, then ends the
 * hover unless the pointer came back in first. An enter during a drag doesn't count,
 * so a dragged Subject whose pointer left and came back ends its hover at the release,
 * as Motion's does. A move onto the target while the pointer isn't inside comes over as
 * its enter would: the watch began after that enter, so the first move is the hover's start.
 */
// `motion-dom/src/gestures/hover.ts` @ `16c6122` (ADR-0019); the release, its `hover.ts:78-81, 109-112`. The
// unannounced arrival is Wardic's own: Motion's listener is there before the pointer, a hook's ward may not be.
export const hoverFold = (activity: DragActivity.Shape): Fold<HoverState, InputSource.PointerLikeEvent> => {
  /** `state` with the pointer come over the target, as an enter or an unannounced move brings it: nothing while a drag is active. */
  const comesOver = (state: HoverState): HoverState =>
    Bool.match(activity.isDragActive(), { onTrue: () => state, onFalse: () => ({ ...state, inside: true, deferred: false }) })
  return {
    initial: noHover,
    active: (s) => Bool.or(s.inside, s.deferred),
    step: (s, e) =>
      Match.value(e).pipe(
        Match.when({ kind: "touch" }, () => s),
        Match.when({ type: "enter" }, () => comesOver(s)),
        Match.when({ type: "leave" }, () =>
          Bool.match(s.inside, { onTrue: () => ({ ...s, inside: false, deferred: Predicate.isNotNull(s.held) }), onFalse: () => s }),
        ),
        // Its enter came before the watch began: this move comes over in its place, and still ends a press it ends.
        Match.when(
          (move) => arrivesUnannounced(s, move),
          (move) => released(comesOver(s), move),
        ),
        // An adopted down's pointer went down elsewhere (#431): it holds nothing here.
        Match.when({ adopted: true }, () => s),
        Match.when({ type: "down" }, (down) =>
          Option.match(Option.fromNullOr(s.held), { onNone: () => ({ ...s, held: down.pointerId }), onSome: () => s }),
        ),
        Match.orElse((other) => released(s, other)),
      ),
  }
}

/** A hover's handler over `activity`: its starts and ends, and its moves where `handlers.onMove` hears them. */
export const hoverHandle = (activity: DragActivity.Shape, handlers: HoverHandlers): (() => (event: InputSource.PointerLikeEvent) => boolean) => {
  const fold = hoverFold(activity)
  return UndefinedOr.match(handlers.onMove, {
    onUndefined: () => edgesOf(fold, edgeOf, handlers.on, false),
    onDefined: (onMove) => hoverHandleOf(fold, handlers.on, onMove),
  })
}

/** Whether `event` moves a pointer over the target while `state`'s hover is on (#397). */
const movesOver = (state: HoverState, event: InputSource.PointerLikeEvent): boolean =>
  Bool.and(Bool.and(state.inside, event.type === "move"), Bool.and(event.onTarget, event.kind !== "touch"))

/** Hover's edges, as {@link edgesOf}'s, and each move over the target between them (#397). */
const hoverHandleOf =
  (fold: Fold<HoverState, InputSource.PointerLikeEvent>, on: (edge: Edge) => void, onMove: (event: InputSource.PointerLikeEvent) => void) =>
  (): ((event: InputSource.PointerLikeEvent) => boolean) => {
    const state = MutableRef.make(fold.initial)
    return (event) => {
      const was = MutableRef.get(state)
      const next = fold.step(was, event)
      MutableRef.set(state, next)
      const active = fold.active(next)
      if (active !== fold.active(was)) on({ active, event })
      // After its edge: a move that started the hover, its enter missed, is its first move over the target too.
      if (movesOver(next, event)) onMove(event)
      return true
    }
  }

/** An edge of the state it changed to (#257). */
const edgeOf = (_next: unknown, event: InputSource.PointerLikeEvent, active: boolean): Edge => ({ active, event })

/** A **Keyboard press**'s key (#427). */
type PressKey = "enter" | "space"

/**
 * Press's state: the **Primary pointer** that pressed, or the key of a **Keyboard press** (#427), each
 * `null` when none does, and whether a drag was active at any of its events since (#257): a press a
 * drag took over is no tap. One press at a time: a pointer's or a key's.
 */
export interface PressState {
  readonly owner: number | null
  readonly key: PressKey | null
  readonly dragged: boolean
}

export const noPress: PressState = { owner: null, key: null, dragged: false }

/** Whether a press is held, by a pointer or a key. */
export const isPressed = (s: PressState): boolean => Bool.or(Predicate.isNotNull(s.owner), Predicate.isNotNull(s.key))

/**
 * Press's pointer step: the **Primary pointer** that pressed owns the press. It ends at that
 * pointer's release, its cancel, or its first move with no button pressed (a lost release, ADR-0019).
 * No press starts while a drag is active, nor while a key holds one (#427), nor from a down a press
 * inside claimed (a **Press claim**, #439). A second down from the owner (a lost release) keeps it
 * pressed. Each of the owner's events notes whether a drag is active (#257).
 */
export const pointerStep = (activity: DragActivity.Shape, claims: PressClaims.Shape, target: unknown) => (s: PressState, e: InputSource.PointerLikeEvent): PressState =>
  Match.value(e).pipe(
    Match.when(Predicate.not(InputSource.isPrimaryPointer), () => s),
    // An adopted down's pointer went down elsewhere (#431): it presses nothing here.
    Match.when({ adopted: true }, () => s),
    Match.when({ type: "down" }, (down) =>
      Bool.match(Bool.or(Bool.or(isPressed(s), activity.isDragActive()), claims.markOf(down, target) === "claimed"), {
        onTrue: () => s,
        onFalse: (): PressState => ({ owner: down.pointerId, key: null, dragged: false }),
      }),
    ),
    Match.orElse((other) => Bool.match(other.pointerId === s.owner, { onTrue: () => ownersEvent(s, other, activity), onFalse: () => s })),
  )

/** The press's owner's event, other than a down: the press ends at its end, and a drag active now is noted. */
const ownersEvent = (s: PressState, e: InputSource.PointerLikeEvent, activity: DragActivity.Shape): PressState => {
  const dragged = Bool.or(s.dragged, activity.isDragActive())
  return Bool.match(endsPress(e), {
    onTrue: (): PressState => ({ owner: null, key: null, dragged }),
    onFalse: () => Bool.match(dragged === s.dragged, { onTrue: () => s, onFalse: (): PressState => ({ owner: s.owner, key: null, dragged }) }),
  })
}

/** A key that presses (#427): Enter, or Space where the target doesn't type it. */
const pressKeyOf = (e: InputSource.KeyboardLikeEvent): PressKey | null =>
  Match.value(e.key).pipe(
    Match.when("enter", (): PressKey | null => "enter"),
    Match.when("space", (): PressKey | null => Bool.match(e.action === "type", { onTrue: () => null, onFalse: (): PressKey => "space" })),
    Match.orElse(() => null),
  )

/**
 * Whether a key reaches the target's press (#427, #439): one from the target itself that nothing took
 * first, or one from inside that a press inside started from and didn't claim, as Motion's keyboard
 * press reaches pressable ancestors. A press inside may have taken that key (Space's, `takeSpace`): it
 * still reaches.
 */
const reachesPress = (e: InputSource.KeyboardLikeEvent, claims: PressClaims.Shape, target: unknown): boolean => {
  if (e.fromTarget) return Bool.not(e.handled)
  return claims.markOf(e, target) === "pressed"
}

/**
 * Whether a key's down starts a **Keyboard press** (#427): a pressing key, not a repeat, that reaches the
 * target's press, with no press held and no drag active.
 */
// An if chain, not `Bool.every`, which reads every check: `reachesPress` read the press claims on every
// key event, though most stop at the first check (#618, H1).
const startsKeyPress = (s: PressState, e: InputSource.KeyboardLikeEvent, activity: DragActivity.Shape, claims: PressClaims.Shape, target: unknown): boolean => {
  if (e.type !== "down") return false
  if (e.repeat) return false
  if (isPressed(s)) return false
  if (activity.isDragActive()) return false
  return reachesPress(e, claims, target)
}

/**
 * Press's key step (#427): a pressing key's down starts a **Keyboard press**, and the same key's up
 * ends it, noting a drag active then. Other keys, and other keys' ups, change nothing.
 */
export const keyStep = (activity: DragActivity.Shape, claims: PressClaims.Shape, target: unknown) => (s: PressState, e: InputSource.KeyboardLikeEvent): PressState => {
  const key = pressKeyOf(e)
  if (Predicate.isNull(key)) return s
  if (startsKeyPress(s, e, activity, claims, target)) return { owner: null, key, dragged: false }
  return Bool.match(Bool.and(e.type === "up", key === s.key), {
    onTrue: (): PressState => ({ owner: null, key: null, dragged: Bool.or(s.dragged, activity.isDragActive()) }),
    onFalse: () => s,
  })
}

/**
 * Press's focus step (#427): a blur cancels a **Keyboard press**, the target's own or one inside it, where
 * the key of a press that reached it from inside came from (#439); a pointer's press goes on.
 */
export const focusStep = (s: PressState, e: InputSource.FocusLikeEvent): PressState =>
  Bool.match(Bool.and(e.type === "blur", Predicate.isNotNull(s.key)), {
    onTrue: (): PressState => ({ owner: null, key: null, dragged: s.dragged }),
    onFalse: () => s,
  })

/** Whether keys can press a target with `options`: its `keys`, unless `false`; a function's may, from key to key. */
export const keysPressOf = (options: PressOptions | undefined): boolean => UndefinedOr.match(options, { onUndefined: constTrue, onDefined: (o) => o.keys !== false })

/** An option given as a flag or as a function of now, as a function: `true` when it's left out. */
const flagNowOf = (given: boolean | LazyArg<boolean> | undefined): LazyArg<boolean> => {
  if (Predicate.isUndefined(given)) return constTrue
  if (Predicate.isBoolean(given)) return constant(given)
  return given
}

/** Whether keys press a target with `options` now: its `keys`, a function's read now, else `true`. */
export const keysOnOf = (options: PressOptions | undefined): LazyArg<boolean> => flagNowOf(UndefinedOr.map(options, (o) => o.keys))

/**
 * `handle` for the keys a target's `keys` lets press it now (#712, Q32): a key's down while they're off is
 * left to the Environment, unstepped; a key's up is always stepped, so a press its down started ends.
 */
export const whileKeysOn = (keysOn: LazyArg<boolean>) => (handle: (event: InputSource.KeyboardLikeEvent) => boolean) => (event: InputSource.KeyboardLikeEvent): boolean => {
  if (event.type !== "down") return handle(event)
  if (keysOn()) return handle(event)
  return true
}

/**
 * A press's state stepped from `was` to `now` by `event`: when it turned, its edge, `out`'s, marked by
 * `taken` and told `on`; nothing when it didn't.
 */
// Per press event: statements.
export const tellPress = <Ev>(
  was: PressState,
  now: PressState,
  event: Ev,
  out: (ended: PressState, e: Ev, active: boolean) => PressEvent,
  taken: (e: Ev, told: PressEvent) => void,
  on: (told: PressEvent) => void,
): void => {
  const active = isPressed(now)
  if (active === isPressed(was)) return
  const told = out(now, event, active)
  taken(event, told)
  on(told)
}

/** Whether a press with `options` propagates now: its `propagate`, read now, else `true`. */
export const propagatesOf = (options: PressOptions | undefined): LazyArg<boolean> => flagNowOf(UndefinedOr.map(options, (o) => o.propagate))

/**
 * A press's watch on `target` while `scope` is open, its services given: its feeds started together, and its
 * keys opened after them where focus is within it already. A throw with no `onDefect` is reported on `context`.
 */
// Shared by `watchPress` and `startPress` (#1124's PR 4, the fifth speed pass, Q33), so both start the same.
export const pressIn = (
  input: InputSource.InputSource["Service"],
  activity: DragActivity.Shape,
  claims: PressClaims.Shape,
  target: unknown,
  handlers: InputFeed.Handlers<PressEvent>,
  options: PressOptions | undefined,
  context: Context.Context<never> | undefined,
  scope: Scope.Scope,
): void => {
  const keys = keysPressOf(options)
  const propagates = propagatesOf(options)
  // A press's start marks what it started from (#439): claimed when it doesn't propagate.
  const marking = (event: PressClaims.Markable, told: PressEvent): void => {
    if (told.phase === "start") claims.mark(event, target, Bool.not(propagates()))
  }
  const focusWithin = input.focusWithin
  const state = MutableRef.make(noPress)
  const feeds = MutableRef.make(feedsWatched(keys, Predicate.isNotUndefined(focusWithin)))
  // The keys while focus is within the target (#460): made at the first focus, let go with the watches.
  let keysNow: InputFeed.Switch | undefined
  const closeKeys = (): void => {
    if (Predicate.isNotUndefined(keysNow)) keysNow.close()
  }
  const watching: Pick<InputFeed.Handlers<never>, "onDefect" | "onEnd" | "onStop"> = {
    onDefect: handlers.onDefect,
    onEnd: () => {
      MutableRef.set(feeds, MutableRef.get(feeds) - 1)
      if (MutableRef.get(feeds) === 0) UndefinedOr.map(handlers.onEnd, (onEnd) => onEnd())
    },
    onStop: closeKeys,
  }
  const step =
    <Ev>(next: (s: PressState, e: Ev) => PressState, out: (ended: PressState, e: Ev, active: boolean) => PressEvent, taken: (e: Ev, out: PressEvent) => void) =>
    () =>
    (event: Ev): boolean => {
      const was = MutableRef.get(state)
      const now = next(was, event)
      MutableRef.set(state, now)
      tellPress(was, now, event, out, taken, handlers.on)
      return true
    }
  // Its feeds watched together, their finishes its Scope's one finalizer, which closes as a hover's does
  // (#1124's PR 4, the fourth speed pass): each was a finalizer of its own.
  if (Bool.not(keys)) {
    startTogether([feedStart(input.pointer(target), step(pointerStep(activity, claims, target), pointerPressOf, marking))], watching, context, scope)
    return
  }
  const keyTaken = (event: InputSource.KeyboardLikeEvent, told: PressEvent): void => {
    marking(event, told)
    takeSpace(event, told)
  }
  const keyed = whileKeysOn(keysOnOf(options))
  const onKey = () => keyed(step(keyStep(activity, claims, target), keyPressOf, keyTaken)())
  const onFocus = step(focusStep, blurPressOf, constVoid)
  if (Predicate.isUndefined(focusWithin)) {
    startTogether([feedStart(input.pointer(target), step(pointerStep(activity, claims, target), pointerPressOf, marking)), feedStart(input.keyboard(target), onKey), feedStart(input.focus(target), onFocus)], watching, context, scope)
    return
  }
  // Keys only while focus is within the target (#460), from a focus, or from now when it already is.
  const openKeys = (): void => {
    if (Predicate.isUndefined(keysNow)) keysNow = switchedOn(input.keyboard(target), onKey(), handlers.onDefect, context)
    keysNow.open()
  }
  const blurs = onFocus()
  const focuses = (event: InputSource.FocusLikeEvent): boolean => {
    if (event.type === "focus") openKeys()
    // A blur first ends a Keyboard press it cancels, then lets the keys go.
    const goOn = blurs(event)
    if (event.type === "blur") closeKeys()
    return goOn
  }
  startTogether([feedStart(input.pointer(target), step(pointerStep(activity, claims, target), pointerPressOf, marking)), feedStart(input.focus(target), () => focuses)], watching, context, scope)
  if (focusWithin(target)) openKeys()
}

/**
 * How many feeds a press watches throughout (#427, #460), each one's end counted for `onEnd`: its
 * pointer; with **Keyboard presses**, its focus; and its keys too, unless they're held only while focus
 * is within the target.
 */
export const feedsWatched = (keys: boolean, keysOnFocus: boolean): number => {
  if (Bool.not(keys)) return 1
  if (keysOnFocus) return 2
  return 3
}

/** A pointer's press edge, with how it began or ended. */
export const pointerPressOf = (next: PressState, event: InputSource.PointerLikeEvent, active: boolean): PressEvent => ({
  phase: Bool.match(active, { onTrue: (): PressPhase => "start", onFalse: () => endOf(next, event) }),
  input: "pointer",
  event,
})

/** A **Keyboard press**'s edge (#427): its start at its key's down, its end at its up, a tap unless a drag took it over. */
export const keyPressOf = (next: PressState, event: InputSource.KeyboardLikeEvent, active: boolean): PressEvent => ({
  phase: Bool.match(active, {
    onTrue: (): PressPhase => "start",
    onFalse: () => Bool.match(next.dragged, { onTrue: (): PressPhase => "dragged", onFalse: (): PressPhase => "tap" }),
  }),
  input: "keyboard",
  event,
})

/** A **Keyboard press** a blur ended (#427): a cancel. */
export const blurPressOf = (next: PressState, event: InputSource.FocusLikeEvent): PressEvent => ({
  phase: Bool.match(next.dragged, { onTrue: (): PressPhase => "dragged", onFalse: (): PressPhase => "cancel" }),
  input: "keyboard",
  event,
})

/**
 * Space's down starting a **Keyboard press** is taken where its target does nothing with it (#427),
 * so the Environment's own response to it doesn't run beside the press. A target with its own action
 * for it keeps it, so that action still runs: taking the key could stop it.
 */
export const takeSpace = (event: InputSource.KeyboardLikeEvent, told: PressEvent): void => {
  if (Bool.and(told.phase === "start", Bool.and(event.key === "space", event.action === "none"))) event.handle()
}

/** How a pointer's press ended: after a drag, in a release on the target, or otherwise. */
const endOf = (ended: PressState, event: InputSource.PointerLikeEvent): PressPhase =>
  Bool.match(ended.dragged, {
    onTrue: (): PressPhase => "dragged",
    onFalse: () => Bool.match(Bool.and(event.type === "up", event.onTarget), { onTrue: (): PressPhase => "tap", onFalse: () => "cancel" }),
  })

/** The fold of a recognizer whose events already say whether it is active. */
export const booleanFold = <Ev>(activeOf: (event: Ev) => boolean): Fold<boolean, Ev> => ({
  initial: false,
  step: (_active, event) => activeOf(event),
  active: (active) => active,
})

/**
 * Focus's fold: the target's own focus and blur, a focus counted when it shows or `visibleOnly` is off.
 * A focus or blur inside the target (#439) changes nothing.
 */
const ownFocusFold = (visibleOnly: boolean): Fold<boolean, InputSource.FocusLikeEvent> => ({
  initial: false,
  step: (focused, e) => {
    if (e.fromTarget === false) return focused
    return Bool.and(e.type === "focus", Bool.or(Bool.not(visibleOnly), e.visible !== false))
  },
  active: identity,
})

/**
 * Focus within's fold (#1110): a focus on the target or inside it, counted when it shows or `visibleOnly` is
 * off; a blur ends it unless focus stays within, from one place inside it to another, whose focus decides.
 */
const withinFocusFold = (visibleOnly: boolean): Fold<boolean, InputSource.FocusLikeEvent> => ({
  initial: false,
  step: (focused, e) => {
    if (e.type === "focus") return Bool.or(Bool.not(visibleOnly), e.visible !== false)
    if (e.staysWithin === true) return focused
    return false
  },
  active: identity,
})

/** Focus's fold: on it or inside it with `within`, else its own, a focus that doesn't show counting only without `visibleOnly`. */
export const focusFoldOf = (visibleOnly: boolean, within: boolean): Fold<boolean, InputSource.FocusLikeEvent> =>
  Bool.match(within, { onTrue: () => withinFocusFold(visibleOnly), onFalse: () => ownFocusFold(visibleOnly) })

/**
 * `target`'s focus feed, begun with the focus already on it or inside it where the source can say
 * (`focusNow`): the feed tells only what comes after, so a watch begun after the focus started unfocused.
 */
// Probe: hooks-first, the Reorder round's RF4.
export const focusFeedOf = (input: InputSource.InputSource["Service"], target: unknown): InputFeed.InputFeed<InputSource.FocusLikeEvent> => {
  const feed = input.focus(target)
  return UndefinedOr.match(input.focusNow, {
    onUndefined: () => feed,
    onDefined: (focusNow) => (emit, end) => {
      Option.match(focusNow(target), { onNone: constVoid, onSome: emit })
      return feed(emit, end)
    },
  })
}

/** The Probe's options of `options`, with no `once`. */
export const intersectionOf = ({ once: _once, ...options }: InViewOptions): Probe.IntersectionOptions => options

/** Whether an intersection is in. */
export const intersecting = (intersection: Probe.Intersection): boolean => intersection.intersecting

/** An in-view edge of the intersection that turned it. */
export const viewEdgeOf = (_next: boolean, intersection: Probe.Intersection, active: boolean): ViewEdge => ({ active, raw: intersection.raw })
