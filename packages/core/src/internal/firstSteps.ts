/**
 * The late-frame rule for a run's first steps, on plain numbers: a run takes none of a long task's time from
 * before it began. A long task delays a frame, whose timestamp is the time it was due, from before
 * the task, so the next frame's dt holds the task's time. A run made in that task leaves what that frame was
 * held out of its second step; one made in that frame's Late window and first stepped at a later tick, out of
 * its first; and one that waited past the line for its first frame (`waitedLine`, on the frames' interval)
 * begins there, a 60 Hz frame at most.
 *
 * A run keeps two numbers: when it was made, on the Clock's `now()`, and what it owes (`owed`): `NaN` until
 * its first step, or less than 0 for one made in the Late window of a frame a long task held, by what it held
 * (`madeOwing`); then what its first frame was held, which its second step leaves out; then 0. A run that
 * owes 0 steps at the tick's dt.
 *
 * @internal
 */
// #1028 (ADR-0027 *Amendment (#1028)*): #1026's rule, out of the Frame loop's entries, so a Batch's members,
// on one run, keep it per member. The Frame loop carries a `Reader` of its ticks for them (`internal/carried.ts`).
// Per frame, for a run or a member that owes: plain math.
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Clock from "../Clock.ts"
import { carriedOf, carry } from "./carried.ts"

/** `dt`, less `left` seconds left out of it: a nominal frame at least, and never more than `dt`. */
const leavingOut = (dt: number, left: number): number => Math.min(dt, Math.max(dt - left, Clock.NOMINAL_DT))

/** A 60 Hz frame, in ms: the line allows for one as it is, and the Frame loop takes one for a gap it hasn't timed. */
export const NOMINAL_FRAME_MS = Clock.NOMINAL_DT * 1000

/** A 30 Hz frame, in ms: the slowest frames `waitedLine` allows for. */
const SLOWEST_FRAME_MS = 1000 / 30

/**
 * The line a run waits past for its first frame, in ms, on frames timed by the last two gaps between their
 * timestamps, `gap` and `gapBefore` (ms): `line`, and what the smaller is longer than a 60 Hz frame, up to a
 * 30 Hz one. A held frame puts one long gap in, so the smaller is a frame's. On time, a run waits a frame at
 * most, so on slow frames it would wait past `line` alone, with no long task holding its first frame.
 */
// #1048 (ADR-0027 *Amendment (#1048)*): capped at a 30 Hz frame, so frames held one after another don't lift
// the line with them.
export const waitedLine = (line: number, gap: number, gapBefore: number): number =>
  line + Math.max(0, Math.min(gap, gapBefore, SLOWEST_FRAME_MS) - NOMINAL_FRAME_MS)

/** What a run made now owes: its first step, made in a frame a long task held `madeLate` seconds or not. */
export const madeOwing = (madeLate: number): number => {
  if (madeLate > 0) return -madeLate
  return Number.NaN
}

/**
 * The dt of a step of a run that owes `owed` (not 0): its second, `dt` less what its first frame was held;
 * its first, a 60 Hz frame at most once it `waited` past `line` (ms, `waitedLine`'s) for it, else `dt` less
 * what the frame it was made in was held, unless it's that frame's own Late step, whose dt doesn't hold it.
 */
export const owingDt = (owed: number, dt: number, waited: number, line: number, lateStep: boolean): number => {
  if (owed > 0) return leavingOut(dt, owed)
  if (waited > line) return Math.min(dt, Clock.NOMINAL_DT)
  if (owed < 0 && !lateStep) return leavingOut(dt, -owed)
  return dt
}

/** What a run that owed `owed` owes after a step in a frame held `held` seconds: that, after its first; else nothing. */
export const owedAfter = (owed: number, held: number): number => {
  if (owed > 0) return 0
  return held
}

/**
 * The Frame loop's ticks as the rule reads them, for a run that keeps it per member: when one is made, and
 * the dt of a step of one that owes, in the tick or Late step running now. Stateless: it reads the loop.
 */
export interface Reader {
  /** The Clock's `now()`, in ms: when a member is made. */
  readonly now: () => number
  /** What a member made now owes (`madeOwing`): 0, nothing, where the loop tells no late frame. */
  readonly madeOwing: () => number
  /**
   * The dt of a step, now, of a member made at `madeAt` that owes `owed` (not 0): `owingDt`'s. A step in a
   * tick's Late window, after its steps, is a Late step: the loop's own, or one a run takes there itself.
   */
  readonly owingDt: (owed: number, madeAt: number, dt: number) => number
  /** What a member that owed `owed` owes after its step now: `owedAfter`'s. */
  readonly owedAfter: (owed: number) => number
}

/** A `Reader` under which nothing owes: for a loop that carries none, so its runs step at the tick's dt. */
export const owingNothing: Reader = {
  now: () => 0,
  madeOwing: () => 0,
  owingDt: (_owed, _madeAt, dt) => dt,
  owedAfter: () => 0,
}

/** Where the Frame loop carries its `Reader`, under a key no other module can name. */
const KEY: unique symbol = Symbol("@wardic/core/internal/firstSteps")

/** Whether a value is what `carrying` carries. Only `carrying` writes `KEY`, so its fields are read as they are. */
const isReader = Predicate.and(
  Predicate.and(Predicate.hasProperty("now"), Predicate.hasProperty("madeOwing")),
  Predicate.and(Predicate.hasProperty("owingDt"), Predicate.hasProperty("owedAfter")),
) as Predicate.Refinement<unknown, Reader>

/** `loop`, carrying `reader`. */
export const carrying = <L extends object>(loop: L, reader: Reader): L => carry(loop, KEY, reader)

/** The `Reader` `loop` carries: `None` for a loop that carries none (one a test makes of its own). */
export const readerOf = (loop: object): Option.Option<Reader> => carriedOf(loop, KEY, isReader)
