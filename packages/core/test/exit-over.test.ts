// A ward's exit laid over the target it was shown at (the hook-exit grill's Q1 and Q8): a key its exit doesn't
// name keeps that target, as Motion's exit, the last of its priority order, leaves it. Every binding whose ward
// leaves while it's still alive plays this.
//
// - EO1: a name over a name is a list, the shown names first, so a later name wins as a list's does; lists
//   join the same way. Both of its `dual` forms give one type and one result.
// - EO2: a values map over a values map is one, the exit's keys winning, the shown keys it doesn't name kept.
// - EO3: the shown target's `transition` and `transitionEnd` are its arrival's, left out; the exit's are kept.
// - EO4: under a target its binding's controls drive, the exit as it is.
// - EO5: a name and a values map, either way round, can't be laid over each other without resolving the
//   name: none.
import * as Config from "@wardic/core/unstable/Config"
import * as VariantTarget from "@wardic/core/unstable/VariantTarget"
import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import { pipe } from "effect/Function"
import * as Option from "effect/Option"

/** A values map: core's keys are an Environment's (`ValueKeys`), so a test's are given as one. */
const values = (map: object): Config.WardicVariant => map as Config.WardicVariant

describe("VariantTarget.exitOver", () => {
  it("EO1: a name over a name is a list, the shown names first, in both forms", () => {
    expect(pipe("faded", VariantTarget.exitOver("shown"))).toEqual(Option.some(["shown", "faded"]))
    expect(VariantTarget.exitOver("faded", "shown")).toEqual(Option.some(["shown", "faded"]))
    expectTypeOf(VariantTarget.exitOver("faded", "shown")).toEqualTypeOf(pipe("faded", VariantTarget.exitOver("shown")))
    expect(VariantTarget.exitOver("faded", ["base", "shown"])).toEqual(Option.some(["base", "shown", "faded"]))
    expect(VariantTarget.exitOver(["faded", "small"], "shown")).toEqual(Option.some(["shown", "faded", "small"]))
  })

  it("EO2: a values map over a values map is one, the exit's keys winning", () => {
    expect(VariantTarget.exitOver(values({ x: 40, scale: 0.9 }), values({ x: 0, y: 0, scale: 1 }))).toEqual(Option.some({ x: 40, y: 0, scale: 0.9 }))
  })

  it("EO3: the shown target's transition and transitionEnd are left out, the exit's kept", () => {
    const shown = values({ x: 0, y: 0, transition: { duration: 1 }, transitionEnd: { rotate: 0 } })
    const exit = values({ x: 40, transition: { duration: 0.2 } })
    expect(VariantTarget.exitOver(exit, shown)).toEqual(Option.some({ y: 0, x: 40, transition: { duration: 0.2 } }))
  })

  it("EO4: under a target controls drive, the exit as it is", () => {
    const controls = { [Config.CONTROLS]: true } as unknown as Config.WardicAnimationControls
    expect(VariantTarget.exitOver(values({ x: 40 }), controls)).toEqual(Option.some({ x: 40 }))
  })

  it("EO5: a name and a values map, either way round, are none", () => {
    expect(VariantTarget.exitOver(values({ x: 40 }), "shown")).toEqual(Option.none())
    expect(VariantTarget.exitOver("faded", values({ x: 0 }))).toEqual(Option.none())
  })
})
