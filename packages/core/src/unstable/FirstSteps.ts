/**
 * The late-frame rule's reader of the Frame loop's ticks, for a run that keeps the rule for each thing it
 * moves, each begun at its own time: a long task delays a frame, whose dt then holds the task's time, and a
 * thing begun in that task, or in the held frame after its tick, takes none of it. The loop carries its
 * `Reader`: what one made now owes, and the dt of each of its steps while it owes one. A loop that carries
 * none (a test's own) is read with `owingNothing`, under which nothing owes.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @example
 * import * as FirstSteps from "@wardic/core/unstable/FirstSteps"
 * import * as Option from "effect/Option"
 *
 * const ticks = Option.getOrElse(FirstSteps.readerOf(loop), () => FirstSteps.owingNothing)
 * // A thing made now: when, and what it owes.
 * const madeAt = ticks.now()
 * let owed = ticks.madeOwing()
 * // A step of it at the tick's `dt`, while it owes: its own dt, and what it owes after.
 * const own = ticks.owingDt(owed, madeAt, dt)
 * owed = ticks.owedAfter(owed)
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #1028 (ADR-0027 *Amendment (#1028)*): core's `internal/firstSteps.ts`,
// for the projection's coordinator, whose nodes keep #1026's rule each as a Batch's members do.
export type { Reader } from "../internal/firstSteps.ts"
export { owingNothing, readerOf } from "../internal/firstSteps.ts"
