/**
 * The late-frame rule for a run's first steps, on plain numbers: a run takes none of a long task's time from
 * before it began. A long task delays a frame, a **Late frame**. Stamped when it was due, the frame is told late
 * by its lag (its callback ran past the line after its timestamp), and the next frame's dt holds the task's time:
 * a run made in the task leaves the frame's lateness out of its second step, and one made in its Late window and
 * first stepped at a later tick, out of its first. Stamped near when it ran, the frame's own gap from the one
 * before holds the task's time, as the gap after a frame told late does: a frame whose gap is more than one and a
 * half of the frames' interval is late by the rest (`lateByGap`), and a run's first step there leaves its
 * lateness out, one interval.
 *
 * A run keeps one number, what it owes (`owed`): `NaN` until its first step, or less than 0 for one made in the
 * Late window of a frame told late by its lag, by the frame's lateness (`madeOwing`); then its first frame's
 * lateness, which its second step leaves out; then 0. A run that owes 0 steps at the tick's dt.
 *
 * @internal
 */
// #1028 (ADR-0027 *Amendment (#1028)*): #1026's rule, out of the Frame loop's entries, so a Batch's members,
// on one run, keep it per member. The Frame loop carries a `Reader` of its ticks for them (`internal/carried.ts`).
// Per frame, for a run or a member that owes: plain math. #1050 (ADR-0027 *Amendment (#1050)*): a frame told late by
// its gap, in place of #1048's line a run waited past, which missed a run made late in the task: WebKit and Gecko
// stamp a late frame near when it ran, so its lag never tells it. #1053: "late", where #1050 said "held", which is
// Foldkit's **Held frame** (CONTEXT.md).
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Clock from "../Clock.ts"
import { carriedOf, carry } from "./carried.ts"

/** `dt`, less `left` seconds left out of it: `floor` at least, and never more than `dt`. */
const leavingOut = (dt: number, left: number, floor: number): number => Math.min(dt, Math.max(dt - left, floor))

/** A 60 Hz frame, in ms: the Frame loop takes one for a gap it hasn't timed. */
export const NOMINAL_FRAME_MS = Clock.NOMINAL_DT * 1000

/** A 30 Hz frame, in ms: the longest interval `intervalOf` gives, so late frames one after another don't lift it. */
const SLOWEST_FRAME_MS = 1000 / 30

/** The median of `a`, `b` and `c`. */
const medianOf3 = (a: number, b: number, c: number): number => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))

/**
 * The frames' interval, in ms, from the last five gaps between their timestamps, `gap` and the four before it,
 * newest first: their median, so neither a late frame's long gap nor a short one after it moves it, and a 30 Hz
 * frame at most.
 */
// The median of five: of the four before, the least and the most can't be it, so it's the median of the two
// between them and `gap`.
export const intervalOf = (gap: number, before1: number, before2: number, before3: number, before4: number): number =>
  Math.min(
    medianOf3(Math.max(Math.min(before1, before2), Math.min(before3, before4)), Math.min(Math.max(before1, before2), Math.max(before3, before4)), gap),
    SLOWEST_FRAME_MS,
  )

/** How late a frame whose callback ran `lag` ms after its timestamp is by its lag, in ms: all of it, past `line`; else 0. */
export const lateByLag = (lag: number, line: number): number => {
  if (lag > line) return lag
  return 0
}

/**
 * How late a frame `gap` ms after the one before is by its gap, in ms, on frames `interval` ms apart: what its gap
 * is longer than one interval, once that's more than half of one; else 0.
 */
export const lateByGap = (gap: number, interval: number): number => {
  const longer = gap - interval
  if (longer > interval / 2) return longer
  return 0
}

/** What a run made now owes: its first step, made in a frame `madeLate` seconds late by its lag, or in one on time. */
export const madeOwing = (madeLate: number): number => {
  if (madeLate > 0) return -madeLate
  return Number.NaN
}

/**
 * The dt of a step of a run that owes `owed` (not 0), in a frame `lateByGap` seconds late by its gap, on frames
 * `interval` seconds apart: its second, `dt` less its first frame's lateness by its lag; its first, `dt` less its
 * frame's lateness by its gap, or less what it owes of a frame told late by its lag, for one made in that frame's
 * Late window and stepped at a later tick, whichever is more, and one interval at least. That frame's own Late
 * step leaves only `lateByGap` out: its dt doesn't hold the frame's lateness by its lag.
 */
export const owingDt = (owed: number, dt: number, lateStep: boolean, lateByGap: number, interval: number): number => {
  if (owed > 0) return leavingOut(dt, owed, Clock.NOMINAL_DT)
  return leavingOut(dt, Math.max(lateByGap, owedLateByLag(owed, lateStep)), interval)
}

/**
 * What a run's first step owes of a frame told late by its lag, in seconds: what a run made in its Late window
 * owes, at a later tick; nothing at that frame's own Late step, whose dt doesn't hold it, or for a run that owes
 * `NaN`.
 */
const owedLateByLag = (owed: number, lateStep: boolean): number => {
  if (owed < 0 && !lateStep) return -owed
  return 0
}

/** What a run that owed `owed` owes after a step in a frame `lateByLag` seconds late by its lag: that, after its first; else nothing. */
export const owedAfter = (owed: number, lateByLag: number): number => {
  if (owed > 0) return 0
  return lateByLag
}

/**
 * The Frame loop's ticks as the rule reads them, for a run that keeps it per member: what one made now owes,
 * and the dt of a step of one that owes, in the tick or Late step running now. Stateless: it reads the loop.
 */
export interface Reader {
  /** What a member made now owes (`madeOwing`): 0, nothing, where the loop tells no late frame. */
  readonly madeOwing: () => number
  /**
   * The dt of a step, now, of a member that owes `owed` (not 0): `owingDt`'s. A step in a tick's Late window,
   * after its steps, is a Late step: the loop's own, or one a run takes there itself.
   */
  readonly owingDt: (owed: number, dt: number) => number
  /** What a member that owed `owed` owes after its step now: `owedAfter`'s. */
  readonly owedAfter: (owed: number) => number
}

/** A `Reader` under which nothing owes: for a loop that carries none, so its runs step at the tick's dt. */
export const owingNothing: Reader = {
  madeOwing: () => 0,
  owingDt: (_owed, dt) => dt,
  owedAfter: () => 0,
}

/** Where the Frame loop carries its `Reader`, under a key no other module can name. */
const KEY: unique symbol = Symbol("@wardic/core/internal/firstSteps")

/** Whether a value is what `carrying` carries. Only `carrying` writes `KEY`, so its fields are read as they are. */
const isReader = Predicate.and(
  Predicate.hasProperty("madeOwing"),
  Predicate.and(Predicate.hasProperty("owingDt"), Predicate.hasProperty("owedAfter")),
) as Predicate.Refinement<unknown, Reader>

/** `loop`, carrying `reader`. */
export const carrying = <L extends object>(loop: L, reader: Reader): L => carry(loop, KEY, reader)

/** The `Reader` `loop` carries: `None` for a loop that carries none (one a test makes of its own). */
export const readerOf = (loop: object): Option.Option<Reader> => carriedOf(loop, KEY, isReader)
