import * as ObjectWard from "@wardic/object/ObjectWard"
import * as WardicObject from "@wardic/object/WardicObject"
import type * as Reactivity from "@wardic/core/unstable/Reactivity"
import type * as Ward from "@wardic/core/unstable/Ward"
import { describe, expectTypeOf, it } from "@effect/vitest"
import type * as Layer from "effect/Layer"
import { wardCases } from "../../core/test/ward-cases.ts"

/**
 * Core's ward over `@wardic/object`'s plain Subjects, in Node (#1124's 3a, ADR-0078): the shared cases
 * (`ward-cases.ts`, 3b's grill Q2) on a runtime whose frames the test steps, a Subject's leave recorded as
 * the binding says it.
 */

interface Box {
  x: number
  y: number
  opacity: number
}

const FRAME = 1000 / 60

wardCases<Box>({
  runtime: () => {
    const wardic = WardicObject.make()
    const off = new Set<object>()
    let time = 0
    return {
      layer: ObjectWard.layer(wardic, { leave: (subject) => off.add(subject), enter: (subject) => off.delete(subject) }),
      step: () => {
        time += FRAME
        wardic.frame(time)
      },
      offShow: (subject) => off.has(subject),
    }
  },
  subject: (x = 0, y = 0) => ({ x, y, opacity: 1 }),
  valueOf: (subject, key) => subject[key],
  setOpacity: (subject, opacity) => {
    subject.opacity = opacity
  },
})

describe("ObjectWard", () => {
  it("its layer needs the binding's Reactivity, and gives the ward's Environment", () => {
    expectTypeOf(ObjectWard.layer(WardicObject.make())).toEqualTypeOf<Layer.Layer<Ward.Environment, never, Reactivity.Reactivity>>()
  })
})
