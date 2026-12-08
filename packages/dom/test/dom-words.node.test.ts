import * as Rune from "@wardic/core/unstable/Rune"
import * as DomWords from "@wardic/dom/unstable/DomWords"
import { describe, expect, it } from "@effect/vitest"

/** The DOM's words (ADR-0078, #1124): how the page's own keys join across a ward's runes. */
const readPage = (rune: object, key: string): unknown => Rune.read(DomWords.words, rune, key)

describe("DW1: the page's object keys merge, as a target does", () => {
  it("style and viewport merge their keys, a later rune's winning a key", () => {
    const joined = Rune.join({ style: { opacity: 0.5, x: 1 }, viewport: { once: true } }, { style: { x: 2 }, viewport: { amount: 0.5 } })
    expect(readPage(joined, "style")).toEqual({ opacity: 0.5, x: 2 })
    expect(readPage(joined, "viewport")).toEqual({ once: true, amount: 0.5 })
  })

  it("by core's words alone, style is the later rune's", () => {
    const joined = Rune.join({ style: { opacity: 0.5 } }, { style: { x: 2 } })
    expect(Rune.read(Rune.words, joined, "style")).toEqual({ x: 2 })
  })
})

describe("DW2: props join name by name, a list of ids joining", () => {
  it("a later rune wins a name, and the ids of every rune describe it, in order", () => {
    let on = false
    const joined = Rune.joinAll([
      { props: { role: "switch", "aria-describedby": "hint" } },
      { props: { role: "button", "data-on": () => on } },
      { props: { "aria-describedby": () => "error" } },
    ])
    const props = readPage(joined, "props") as Readonly<Record<string, unknown>>
    expect(props.role).toBe("button")
    expect((props["aria-describedby"] as () => unknown)()).toBe("hint error")
    on = true
    expect((props["data-on"] as () => unknown)()).toBe(true)
  })

  it("no ids from any rune gives none", () => {
    const props = readPage(Rune.join({ props: { "aria-labelledby": "" } }, { props: { "aria-labelledby": undefined } }), "props") as Readonly<Record<string, unknown>>
    expect((props["aria-labelledby"] as () => unknown)()).toBeUndefined()
  })
})

describe("DW3: a callback is taken as it's given; any other page key reads an accessor", () => {
  it("onUpdate and transformTemplate are the later rune's functions, never called", () => {
    const onUpdate = () => undefined
    const template = () => "none"
    const joined = Rune.join({ onUpdate: () => 1, transformTemplate: () => "x" }, { onUpdate, transformTemplate: template })
    expect(readPage(joined, "onUpdate")).toBe(onUpdate)
    expect(readPage(joined, "transformTemplate")).toBe(template)
  })

  it("layoutId given as an accessor is read", () => {
    expect(readPage(Rune.make({ layoutId: () => "card" }), "layoutId")).toBe("card")
  })
})
