/**
 * A ward's gestures: the words its runes, its reads and its listeners ask for, their watchers on its
 * Subject, and how each event they tell turns its Override stack's entries and its focus.
 */
// #1124's 3b review (Q42): out of `unstable/Ward.ts`, which reads as the data type and its duals.
import { constVoid } from "effect/Function"
import * as Arr from "effect/Array"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import type * as Spine from "../unstable/Spine.ts"
import type * as VariantTree from "../unstable/VariantTree.ts"
import type { Word, Watcher, FocusEvent, FocusMoveEvent, OwnFocusEvent, DragHeldEvent, Any } from "../unstable/Ward.ts"
import { type Attached, type FocusStates, NO_FOCUS, type State, type WordWatch, stateOf, tell } from "./wardState.ts"

/**
 * Each gesture event's word: what a listener of it asks for. A drag's events ask for none: a ward drags by its own
 * keys, which ask for it, and a listener of its drag hears a drag those turned on.
 */
// A copy of `@wardic/solid`'s lifecycle.ts `GESTURE_OF`, whose use by the hooks is deleted with PR 4's switch
// (#1124); the 2.x wards keep it. #1124's PR 4, Q49: a drag's events asked for the drag, so `createPress(ward)`,
// which hears a drag's start to know a drag took its press over, had a ward that never drags fetch drag's code;
// `wardWith` asked nothing for them, as Motion's drag callbacks turn on no drag.
export const EVENT_WORD: Readonly<Record<string, Word>> = {
  hoverStart: "hover",
  hover: "hover",
  hoverEnd: "hover",
  pressStart: "press",
  tap: "press",
  tapCancel: "press",
  panSessionStart: "pan",
  panStart: "pan",
  pan: "pan",
  panEnd: "pan",
  focusStart: "focus",
  focusEnd: "focus",
  focusMove: "focus",
  viewportEnter: "inView",
  viewportLeave: "inView",
}

/** Core's own keys that ask for a gesture: a `while` key wants its gesture's state. */
// #1124's PR 4, Q55: `whileDrag`'s ask stays, as `@wardic/object`'s Environment watches a drag by it; the page's
// answers it only where the ward's `drag` drags (`DomWard`'s `gesture`).
export const CORE_ASKS: ReadonlyArray<readonly [string, Word]> = [
  ["whileHover", "hover"],
  ["whilePress", "press"],
  ["whileTap", "press"],
  ["whileFocus", "focus"],
  ["whileFocusWithin", "focus"],
  ["whileInView", "inView"],
  ["whileDrag", "drag"],
]

/**
 * What an Environment tells as a drag or a pan takes a press over: the press is over, and it's neither a
 * tap nor a cancel, so no listener hears it.
 */
export const PRESS_TAKEN_OVER = "pressTakenOver"

/**
 * What an Environment tells as its Subject's own focus comes or goes while its focus look follows a focus
 * within it: its `whileFocus` entry turned, and no listener told.
 */
export const OWN_FOCUS = "ownFocus"

/**
 * What an Environment tells as its drag takes its Subject's translate keys, at its start, and as it hands them
 * back, once its release is over or a new target has taken them from it: its Override stack's `dragging`, which
 * a drag's end then leaves on, and no listener told.
 */
// #1124's PR 4: the storefront's notifications. A drag's end turned `dragging` off while its release still drew
// `x`, so a new target took nothing from the release (#340), which drew on under it.
export const DRAG_HELD = "dragHeld"

/**
 * What an Environment tells as its drag's controls end it where it is (`Drag.EndedBy`'s `"controls"`): the drag is
 * over, its `whileDrag` off as a drag's end turns it, and no listener told, as no end is. A pointer's cancel is an
 * end, told as `dragEnd`.
 */
// #1124's PR 4, Q45: a cancelled drag told nothing, as Motion's `cancel` calls no `onDragEnd`, so its `whileDrag` and
// `dragging()` stayed on until the next drag. Motion's `cancel` turns `whileDrag` off.
export const DRAG_CANCELLED = "dragCancelled"

/** A drag over, at its end or its cancel: its `whileDrag` off, and its translate keys the ward's again. */
const dragOver = (active: Spine.Active): Spine.Active => ({ ...active, dragged: false, dragging: false })

/** How each gesture event turns the Override stack's entries. */
export const TURNS: Readonly<Record<string, (active: Spine.Active, event: object) => Spine.Active>> = {
  hoverStart: (active) => ({ ...active, hovered: true }),
  hoverEnd: (active) => ({ ...active, hovered: false }),
  pressStart: (active) => ({ ...active, pressed: true }),
  tap: (active) => ({ ...active, pressed: false }),
  tapCancel: (active) => ({ ...active, pressed: false }),
  [PRESS_TAKEN_OVER]: (active) => ({ ...active, pressed: false }),
  focusStart: (active, event) => ({ ...active, focusedWithin: true, focused: (event as FocusEvent).focused === (event as FocusEvent).subject }),
  focusEnd: (active) => ({ ...active, focusedWithin: false, focused: false }),
  [OWN_FOCUS]: (active, event) => ({ ...active, focused: (event as OwnFocusEvent).on }),
  viewportEnter: (active) => ({ ...active, inView: true }),
  viewportLeave: (active) => ({ ...active, inView: false }),
  dragStart: (active) => ({ ...active, dragged: true, dragging: true }),
  dragEnd: dragOver,
  [DRAG_CANCELLED]: dragOver,
  [DRAG_HELD]: (active, event) => ({ ...active, dragging: (event as DragHeldEvent).on }),
}

/** A drag's end or its cancel where its Environment tells its hold: its `whileDrag` off, its translate keys left to the hold. */
const releasedHeld = (active: Spine.Active): Spine.Active => ({ ...active, dragged: false })

/**
 * How `name` turns the Override stack's entries: once its Environment has told its drag's hold, a drag's end, or its
 * cancel, leaves that to it.
 */
const turnOf = (state: State, name: string): ((active: Spine.Active, event: object) => Spine.Active) | undefined => {
  if (name === "dragEnd" && state.holdTold) return releasedHeld
  if (name === DRAG_CANCELLED && state.holdTold) return releasedHeld
  return TURNS[name]
}

/**
 * A gesture's event, told by its watcher: a drag's hold noted, the Override stack turned where it turns it, its focus
 * moved, then told.
 */
// The review of #1124's PR 4 (Q72): the hold noted here, where `turnOf` noted it as it looked the turn up.
export const turned = (state: State, name: string, event: object): void => {
  if (name === DRAG_HELD) state.holdTold = true
  const turn = turnOf(state, name)
  if (Predicate.isNotUndefined(turn)) {
    state.active = turn(state.active, event)
    state.changes.notify()
  }
  focusMoved(state, name, event)
  tell(state, name, event)
}

/**
 * Its focus after `event`, a move its Environment told: on it, its own focus's and blur's (one inside it
 * changes nothing); on it or inside it, any focus's, and a blur's that leaves it; and shown, as the focus
 * there is, a blur that leaves it taking it off. `Recognizer.focus`'s folds, `visible` and `within`, kept apart.
 */
export const focusAfter = (states: FocusStates, event: FocusMoveEvent): FocusStates => {
  const on = onAfter(states, event)
  if (event.type === "focus") return { on, within: true, visible: event.visible }
  if (event.staysWithin) return { ...states, on }
  return { on, within: false, visible: false }
}

/** Whether its focus is on it after `event`: its own focus's and blur's say, and one inside it changes nothing. */
export const onAfter = (states: FocusStates, event: FocusMoveEvent): boolean => {
  if (!event.fromTarget) return states.on
  return event.type === "focus"
}

/** Its focus, as `name` moves it: a move its Environment tells, else, where it tells none, its focus look's start and end. */
export const focusMoved = (state: State, name: string, event: object): void => {
  if (name === "focusMove") {
    state.focusRaw = true
    state.focus = focusAfter(state.focus, event as FocusMoveEvent)
    state.changes.notify()
    return
  }
  if (state.focusRaw) return
  if (name === "focusStart") {
    const focus = event as FocusEvent
    state.focus = { on: focus.focused === focus.subject, within: true, visible: true }
    state.changes.notify()
    return
  }
  if (name !== "focusEnd") return
  state.focus = NO_FOCUS
  state.changes.notify()
}

/**
 * Its gestures' entries, the Override stack its target resolves by: with its Subject's lift, where its setup
 * holds one, on as a drag's `whileDrag` is, its translate keys still its own. Tracked where its lift is.
 */
export const activeOf = (state: State): Spine.Active => {
  const active = state.active
  if (active.dragged) return active
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return active
  const lifted = attached.lifted
  if (Predicate.isUndefined(lifted)) return active
  if (!lifted()) return active
  return { ...active, dragged: true }
}

/** `watching`'s word on its Subject run by `watcher`, the one it ran stopped: none where its code isn't there. */
const runWatcher = (state: State, attached: Attached, watching: WordWatch, watcher: Watcher | undefined): void => {
  watching.stop()
  watching.stop = constVoid
  watching.watcher = watcher
  if (Predicate.isUndefined(watcher)) return
  watching.stop = watcher(attached.subject, state.feed, () => state.view)
}

/**
 * `word`'s watcher on its Subject started again, as its code is now: what its binding asks once something the watcher
 * reads as it starts has changed. Nothing where the ward has no Subject or doesn't watch `word` on it.
 */
// #1129: a hooks row's drag, restarted once a grip of it is made, so it keeps what its own controls are made of.
export const restartWord = (state: State, word: Word): void => {
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return
  const watching = attached.gestures.get(word)
  if (Predicate.isUndefined(watching)) return
  runWatcher(state, attached, watching, state.reactivity.untrack(watching.code))
}

/**
 * `word`'s watcher on its Subject, started as its code is now: whether it's a word watched now, false where
 * its Environment takes no gesture or it's watched already. {@link watchCodes} restarts it as its code changes.
 */
export const startWord = (state: State, attached: Attached, word: Word): boolean => {
  const gesture = state.environment.gesture
  if (Predicate.isUndefined(gesture)) return false
  if (attached.gestures.has(word)) return false
  const watching: WordWatch = { code: gesture(word, state.given, state.view), watcher: undefined, stop: constVoid }
  attached.gestures.set(word, watching)
  runWatcher(state, attached, watching, state.reactivity.untrack(watching.code))
  return true
}

/**
 * The one watch of its gestures' code on its Subject, made again with each word it watches: a word whose code
 * arrived or changed is started again on it, the others left running. None while it watches no word.
 */
// #1124's PR 4, the speed pass (F3, Q19): one watch a ward, where each word had its own. Its accessor's value is
// a count, a new one each run, so each run tells its change; which code changed is what the change looks for.
export const watchCodes = (state: State, attached: Attached): void => {
  attached.stopCodes()
  attached.stopCodes = constVoid
  if (attached.gestures.size === 0) return
  if (codesSettled(state, attached)) return
  let runs = 0
  attached.stopCodes = state.reactivity.watch(
    () => {
      Iter.forEach(attached.gestures.values(), (watching) => watching.code())
      runs += 1
      return runs
    },
    () =>
      Iter.forEach(attached.gestures.values(), (watching) => {
        const now = state.reactivity.untrack(watching.code)
        if (now === watching.watcher) return
        runWatcher(state, attached, watching, now)
      }),
  )
}

/**
 * Whether the code of every word it watches on its Subject is settled, as its Environment says: none of them
 * can change, so their watch would never run again. A word asked later makes the watch again, and asks again.
 */
// #1124's PR 4, the fourth speed pass (Q32): no gesture-code watch where nothing can load later.
const codesSettled = (state: State, attached: Attached): boolean => {
  const settled = state.environment.gestureSettled
  if (Predicate.isUndefined(settled)) return false
  const unsettled = (word: Word): boolean => !settled(word, state.given, state.view)
  return !state.reactivity.untrack(() => Iter.some(attached.gestures.keys(), unsettled))
}

/** `word` wanted from now on: watched at once where the ward has a Subject. */
export const ask = (state: State, word: Word): void => {
  if (state.wanted.has(word)) return
  state.wanted.add(word)
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return
  if (startWord(state, attached, word)) watchCodes(state, attached)
}

/**
 * The gestures its runes ask for: core's `while` keys, each by its runes giving it, its value unread, and the
 * Environment's own words. A key given with no value asks all the same.
 */
// #1124's PR 4, Q59 and Q63: by its value, a key given as a signal was read in a Solid component's body as the ward was
// made, and one still loading held the render, or made its own async source again at each render.
export const askedOf = (state: State): ReadonlyArray<Word> => {
  const core = Arr.flatMap(CORE_ASKS, ([key, word]): ReadonlyArray<Word> => {
    if (!state.keys.has(key)) return []
    return [word]
  })
  const wants = state.environment.wants
  if (Predicate.isUndefined(wants)) return core
  return Arr.appendAll(core, wants(state.view))
}

/** Its gestures' states, tracked: what its node hands its followers. */
export const gestureStatesOf = (state: State): VariantTree.GestureStates => {
  state.changes.track()
  const active = activeOf(state)
  return { inView: active.inView, focusedWithin: active.focusedWithin, focused: active.focused, hovered: active.hovered, pressed: active.pressed, dragged: active.dragged }
}

/** A read of its gestures' state, tracked: its first asks for `word`'s gesture, where it names one. */
export const activeRead = (ward: Any, word: Word | undefined, on: (active: Spine.Active) => boolean): boolean => {
  const state = stateOf(ward)
  if (Predicate.isNotUndefined(word)) ask(state, word)
  state.changes.track()
  return on(state.active)
}
