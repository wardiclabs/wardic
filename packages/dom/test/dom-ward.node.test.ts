import type * as PresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as VariantTree from "@wardic/core/unstable/VariantTree"
import type * as Ward from "@wardic/core/unstable/Ward"
import * as DomWard from "@wardic/dom/unstable/DomWard"
import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import { constFalse, constTrue, constVoid } from "effect/Function"

/**
 * `DomWard`'s own, with no page (#1124's 3b, Q9, Q7): where an element starts, written by a server
 * render before any element exists, and the types of a page's wards.
 */

describe("D9: starting", () => {
  it("is the look an element starts with: its `initial`, drawn as the page draws it", () => {
    const { style, appear } = DomWard.starting({ initial: { x: 10, opacity: 0 }, animate: { x: 0, opacity: 1 } }, "div")
    expect(JSON.stringify(style)).toContain("translateX(10px)")
    expect(String(style["opacity"])).toBe("0")
    // No Appear animations in this render: no entry, and no style of its own.
    expect(appear.style).toBeUndefined()
  })

  it("is behind the page's switch where the page's `noscript` is `\"css\"`", () => {
    const plain = DomWard.starting({ initial: { opacity: 0 } }, "div").style
    const switched = DomWard.starting({ initial: { opacity: 0 } }, "div", { noscript: "css" }).style
    expect(JSON.stringify(switched)).not.toBe(JSON.stringify(plain))
    expect(JSON.stringify(switched)).toContain("--wardic-js")
  })

  it("starts at `animate` with `initial: false`, and at nothing with neither", () => {
    expect(String(DomWard.starting({ initial: false, animate: { opacity: 0.5 } }, "div").style["opacity"])).toBe("0.5")
    expect(DomWard.starting({}, "div").style).toEqual({})
  })

  it("starts at `animate` under a presence that holds its first render there, and from `initial` under one that doesn't", () => {
    const rune = { initial: { opacity: 0 }, animate: { opacity: 1 } }
    const held: PresenceRecord.PresenceContextValue = { register: () => constVoid, blocksInitial: constTrue }
    const open: PresenceRecord.PresenceContextValue = { register: () => constVoid, blocksInitial: constFalse }
    expect(String(DomWard.starting(rune, "div", { presence: held }).style["opacity"])).toBe("1")
    expect(String(DomWard.starting(rune, "div", { presence: open }).style["opacity"])).toBe("0")
    // With no entrance of its own, as a ward made with `enter: false`, it starts there too.
    expect(String(DomWard.starting(rune, "div", { enter: false }).style["opacity"])).toBe("1")
    expect(String(DomWard.starting(rune, "div", { enter: true }).style["opacity"])).toBe("0")
  })

  // #1124's PR 4, step 5: what the hooks' server render reads of it, as `wardWith`'s server ward drew it.
  it("gives an SVG element's attribute keys as attributes, and the values it starts at", () => {
    const { style, attrs, values } = DomWard.starting({ initial: { cx: 10, opacity: 0.5 } }, "circle")
    expect(String(attrs["cx"])).toBe("10")
    expect(style["cx"]).toBeUndefined()
    expect(values).toEqual({ cx: 10, opacity: 0.5 })
  })

  it("takes its leader's `initial` name as a Variant child alone: one naming states of its own starts at its own", () => {
    const leader = VariantTree.serverVariantNode({ variants: { hidden: {}, shown: {} }, initial: "hidden", animate: "shown" }, undefined).provided
    const variants = { hidden: { opacity: 0.25 }, shown: { opacity: 1 }, lift: { y: -8 } }
    expect(String(DomWard.starting({ variants }, "div", { parent: leader }).style["opacity"])).toBe("0.25")
    expect(DomWard.starting({ variants, whileHover: "lift" }, "div", { parent: leader }).style).toEqual({})
  })
})

describe("D10: types", () => {
  it("a page's ward has the page's reads and events", () => {
    const ward = {} as DomWard.DomWard
    expectTypeOf(ward.hovering).toEqualTypeOf<() => boolean>()
    expectTypeOf(ward.dragging).toEqualTypeOf<() => boolean>()
    expectTypeOf<Ward.Events<DomWard.Takes>["hoverStart"]["point"]>().toEqualTypeOf<{ readonly x: number; readonly y: number }>()
    expectTypeOf<Ward.Events<DomWard.Takes>["layoutComplete"]>().toEqualTypeOf<Ward.SubjectEvent>()
    expectTypeOf<Ward.Events<DomWard.Takes>["ready"]>().toEqualTypeOf<Ward.SubjectEvent>()
  })
})
