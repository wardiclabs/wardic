/**
 * A ward's leave and what holds it: its own exit landed, every hold on it let go, and its followers'
 * leaves landed, then its landing, which the ward hands in (`Landed`).
 */
// #1124's 3b review (Q42): out of `unstable/Ward.ts`, which reads as the data type and its duals.
import { constTrue, constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import * as RefreshFrameSource from "../RefreshFrameSource.ts"
import type { Attached, State } from "./wardState.ts"

/** The ward's landing: its leave over, its Subject off show, told once nothing holds it. */
export type Landed = (state: State, attached: Attached) => void

/** Whether it leads followers: a ward with an orchestration of its own, whose followers' leaves its own waits for. */
export const leads = (state: State): boolean => Predicate.isNotUndefined(state.node.handsDown)

/** Whether its followers have all landed: true for a ward that leads none. */
export const followersLanded = (state: State): boolean => {
  if (!leads(state)) return true
  return UndefinedOr.match(state.node.provided, { onUndefined: constTrue, onDefined: (own) => own.allChildrenSettled() })
}

/** Its wait for its followers' leaves, ended. */
export const stopWaiting = (state: State): void => {
  const waiting = state.waiting
  state.waiting = undefined
  if (Predicate.isNotUndefined(waiting)) waiting()
}

/** A new leave, or a turn round: what held the last one lets go, and its own exit hasn't landed in this one. */
export const nextLeave = (state: State): void => {
  state.leave += 1
  state.holds = 0
  state.ownLanded = false
  stopWaiting(state)
}

/**
 * Its leave over, where it is: its own exit landed, every hold let go, and its followers' leaves landed,
 * waited for as they land.
 */
export const leaveOver = (state: State, attached: Attached, landed: Landed): void => {
  if (!state.exiting) return
  if (!state.ownLanded) return
  if (state.holds > 0) return
  if (followersLanded(state)) {
    stopWaiting(state)
    landed(state, attached)
    return
  }
  if (Predicate.isNotUndefined(state.waiting)) return
  state.waiting = state.environment.reactivity.watch(
    () => followersLanded(state),
    (all) => {
      if (!all) return
      stopWaiting(state)
      leaveOver(state, attached, landed)
    },
  )
}

/**
 * Its own exit landed, or failed: its leave is over once its holds and its followers let it go. A leader's
 * counts two frames on, as its followers say they're moving as their spines are stepped, the frame after
 * they're told to leave: one with nothing of its own to move would go before any of them moved.
 */
export const ownExitLanded = (state: State, attached: Attached, landed: Landed): void => {
  if (state.ownLanded) return
  if (!leads(state)) {
    state.ownLanded = true
    leaveOver(state, attached, landed)
    return
  }
  const leave = state.leave
  // Called detached, as the spine calls it: the Environment's frames.
  const { requestFrame } = state.environment.runtime.runSync(RefreshFrameSource.RefreshFrameSource)
  requestFrame(() =>
    requestFrame(() => {
      if (state.leave !== leave) return
      if (state.attached !== attached) return
      state.ownLanded = true
      leaveOver(state, attached, landed)
    }),
  )
}

/** A hold on its leave under way, its release handed back: nothing, where it isn't leaving. */
export const holdOf = (state: State, landed: Landed): (() => void) => {
  if (!state.exiting) return constVoid
  const leave = state.leave
  state.holds += 1
  let released = false
  return () => {
    if (released) return
    released = true
    // A hold of a leave since turned round: that leave let it go.
    if (state.leave !== leave) return
    state.holds -= 1
    const attached = state.attached
    if (Predicate.isUndefined(attached)) return
    leaveOver(state, attached, landed)
  }
}

/** Whether a leave of it would turn round now: not where its Subject's setup says it's past its turning. */
export const turnsRound = (state: State): boolean => {
  if (!state.exiting) return true
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return true
  return attached.turnable()
}
