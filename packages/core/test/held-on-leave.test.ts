// A leave's legs under reduced motion (#1108, ADR-0029 *Amendment (#1108)*): reduced motion's snaps say
// where they land, and `heldOnLeave` splits a leave's legs into those snaps, which its runner holds where
// they are and lands as the rest land, and the legs that move the rest. The holding is the runner's, the
// spine's or a presence's exit: the binding tests read it painted.
//
// - HL1: a tween's snap lands where the tween would end: its target, or where a `reverse` ends it.
// - HL2: a spring's snap lands at its target, and an inertia's where its glide rests.
// - HL3: a leave's legs split: the positional keys' snap held, the rest moving, on one transition or a key's own.
// - HL4: nothing to hold: no snap without reduced motion, a Skipped animation's snap, a key that opts out,
//   and a leave of positional keys alone, which lands at once.
import * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as RetargetLegs from "@wardic/core/unstable/RetargetLegs"
import { describe, expect, it } from "vitest"

const DEFAULTS = { transitionFor: () => DefaultTransition.ONE_SPRING, keyframes: DefaultTransition.ONE_TWEEN }
const TRANSFORMS = { isPositional: ReducedMotion.isTransform }
const TWEEN = { type: "tween", duration: 0.4, ease: "linear" } as const

/** A leave's legs from `from` to `to` on `transition`, under reduced motion unless `reduced` is false. */
const legs = (from: Record<string, number>, to: Record<string, number>, transition: object, reduced = true, skipped = false) =>
  RetargetLegs.legsOf(from, to, transition as never, reduced, skipped, TRANSFORMS, DEFAULTS, RetargetLegs.NO_VELOCITY)

/** The snaps among `of`. */
const snapsOf = (of: ReadonlyArray<RetargetLegs.Leg>): ReadonlyArray<RetargetLegs.Snap> => of.filter((leg): leg is RetargetLegs.Snap => leg._tag === "Snap")

describe("a leave's legs under reduced motion", () => {
  it("HL1: a tween's snap lands where the tween would end", () => {
    expect(snapsOf(legs({ y: 0, opacity: 1 }, { y: 16, opacity: 0 }, TWEEN)).map((snap) => snap.reducedEnd)).toEqual([{ y: 16 }])
    expect(snapsOf(legs({ y: 0, opacity: 1 }, { y: 16, opacity: 0 }, { ...TWEEN, repeat: 1, repeatType: "reverse" })).map((snap) => snap.reducedEnd), "a turned repeat ends at its start").toEqual([{ y: 0 }])
  })

  it("HL2: a spring's snap lands at its target, an inertia's where its glide rests", () => {
    expect(snapsOf(legs({ x: 0, opacity: 1 }, { x: 40, opacity: 0 }, { type: "spring", stiffness: 300, damping: 30 })).map((snap) => snap.reducedEnd)).toEqual([{ x: 40 }])
    const glide = snapsOf(RetargetLegs.legsOf({ x: 0 }, { x: 999 }, { type: "inertia", power: 0.8, timeConstant: 0.7 } as never, true, false, TRANSFORMS, DEFAULTS, () => 100))
    // Motion's inertia rests `power` × its velocity past where it starts: 0.8 × 100.
    expect(glide.map((snap) => snap.reducedEnd), "where it rests, from its velocity, whatever its target").toEqual([{ x: 80 }])
  })

  it("HL3: a leave's legs split, its positional keys' snap held and the rest moving", () => {
    const all = legs({ y: 0, scale: 1, opacity: 1 }, { y: 16, scale: 0.9, opacity: 0 }, TWEEN)
    const split = RetargetLegs.heldOnLeave(all)
    expect(split?.held.map((snap) => snap.keys)).toEqual([["y", "scale"]])
    expect(split?.moving.map((leg) => Object.keys(leg.to))).toEqual([["opacity"]])
    // A key on a transition of its own: each transition's snap held.
    const byKey = legs({ y: 0, x: 0, opacity: 1 }, { y: 16, x: 8, opacity: 0 }, { ...TWEEN, x: { type: "spring" } })
    const keyed = RetargetLegs.heldOnLeave(byKey)
    expect(keyed?.held.flatMap((snap) => snap.keys).sort()).toEqual(["x", "y"])
    expect(keyed?.moving.flatMap((leg) => Object.keys(leg.to))).toEqual(["opacity"])
  })

  it("HL4: nothing to hold, and every leg runs as it is", () => {
    expect(RetargetLegs.heldOnLeave(legs({ y: 0, opacity: 1 }, { y: 16, opacity: 0 }, TWEEN, false)), "no reduced motion").toBeUndefined()
    expect(RetargetLegs.heldOnLeave(legs({ y: 0, opacity: 1 }, { y: 16, opacity: 0 }, TWEEN, true, true)), "a Skipped animation's snap").toBeUndefined()
    expect(RetargetLegs.heldOnLeave(legs({ y: 0, opacity: 1 }, { y: 16, opacity: 0 }, { ...TWEEN, respectReducedMotion: false })), "opted out").toBeUndefined()
    expect(RetargetLegs.heldOnLeave(legs({ x: 0 }, { x: 200 }, TWEEN)), "positional keys alone land at once").toBeUndefined()
  })
})
