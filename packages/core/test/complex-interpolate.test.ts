import * as Interpolator from "@wardic/core/Interpolator"
import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import { expect, it, layer } from "@effect/vitest"

// Pure interpolator tests — the same-structure tier of path morphing (ADR-0015). The entry is a
// parse, a format and a blend (ADR-0026, *Amendment (#511)*): `decodes` asks `complex.parse`, and
// `blendOf` reads both endpoints once, then blends.

const decode = Interpolator.complex.parse

/** Whether a value is a complex value: whether the entry's parse reads it. */
const decodes = (value: unknown): boolean => Option.isSome(decode(value))

/** The entry's blend of two complex values: `None` when they can't blend. */
const blendOf = (from: string, to: string): Option.Option<(t: number) => string> =>
  Option.flatMap(Option.all([decode(from), decode(to)] as const), ([a, b]) => Interpolator.complex.blend(a, b))

/** The blend of two complex values that blend, at `t`. */
const at = (from: string, to: string, t: number): string => Option.getOrThrow(blendOf(from, to))(t)

it("decodes a multi-number string, not single-number / non-string values", () => {
  expect(decodes("M0,0 L10,10")).toBe(true) // 4 numbers
  expect(decodes("0,0 10,10")).toBe(true) // points
  expect(decodes("10px")).toBe(false) // single number → unit's job
  expect(decodes("none")).toBe(false) // no numbers
  expect(decodes(5)).toBe(false)
})

it("interpolates a same-structure SVG path component-wise", () => {
  expect(at("M0,0 L10,10", "M0,0 L20,20", 0.5)).toBe("M0,0 L15,15")
})

it("interpolates a points list (polyline/polygon) component-wise", () => {
  expect(at("0,0 10,10", "0,0 20,30", 0.5)).toBe("0,0 15,20")
})

it("handles signed + decimal numbers", () => {
  expect(at("M-1.5,0", "M1.5,0", 0.5)).toBe("M0,0")
})

it("interpolates a multi-part box-shadow / filter string", () => {
  expect(at("0px 0px 0px", "10px 20px 4px", 0.5)).toBe("5px 10px 2px")
})

it("can't blend two templates — mismatched command structure — so the pair is Discrete", () => {
  // Different command (L vs C) → different structure → `None`: a Discrete pair, which `resolve`
  // switches at the first frame (ADR-0024; DP1 and DP8 in discrete-pair.test.ts).
  expect(blendOf("M0,0 L10,10", "M0,0 C1,1 2,2 3,3")).toEqual(Option.none())
})

it("can't blend two number counts, even with the same leading commands", () => {
  expect(blendOf("M0,0 L10,10", "M0,0 L10,10 L20,20")).toEqual(Option.none())
})

it("decodes one number inside a function (#61)", () => {
  expect(decodes("blur(4px)")).toBe(true)
  expect(decodes("translateX(10px)")).toBe(true)
  expect(decodes("120")).toBe(false) // a bare number string → unit's job
})

it("matches number by number, written in the target's structure (#61, Motion's mixComplex)", () => {
  // The start's extra number is dropped.
  expect(at("0px 1px 2px 0px", "0px 8px 24px", 0.5)).toBe("0px 4.5px 13px")
  // Fewer numbers in the start than the target: Motion's rule can't blend it (the DOM's shadow rule pads it).
  expect(blendOf("0px 8px 24px", "0px 1px 2px 0px")).toEqual(Option.none())
  // A word is text, and the target's text is written.
  expect(at("0px 0px 10px red", "0px 0px 20px blue", 0.5)).toBe("0px 0px 15px blue")
})

it("blends around an Environment's text spans; the target's spans are written (#158, ADR-0035; Motion's)", () => {
  // A made-up syntax, `@name`: core names no Environment's own (the DOM's `var()` is @wardic/dom's).
  const entry = Interpolator.complexWith({ text: [/@[\w-]+/] })
  const decodeWith = (value: string) => Option.getOrThrow(entry.parse(value))
  const blendWith = (from: string, to: string) => entry.blend(decodeWith(from), decodeWith(to))
  expect(Option.getOrThrow(blendWith("0px 0px 4px @shade-1", "0px 0px 8px @shade-2"))(0.5)).toBe("0px 0px 6px @shade-2")
  // A different count of spans can't blend (Motion's mixComplex, for its var()).
  expect(blendWith("0px 4px @a", "0px 8px")).toEqual(Option.none())
})

// Units (#1086): a number's unit is the letters, or `%`, written straight after it. Two paired
// numbers blend when their units are the same, in any case, or one has none; a zero takes the other
// end's unit; two other units can't blend.

it("UN1: two numbers in different units, neither zero, can't blend", () => {
  expect(blendOf("blur(1em)", "blur(4px)")).toEqual(Option.none())
  expect(blendOf("0px 10px 1em", "0px 20px 4px")).toEqual(Option.none())
  expect(blendOf("rotate(90deg) 0px", "rotate(0.5turn) 0px")).toEqual(Option.none())
})

it("UN2: a zero takes the other end's unit, the start's written to the end when the target's is the zero", () => {
  expect(at("inset(0px 10px)", "inset(10% 20px)", 0.5)).toBe("inset(5% 15px)")
  expect(at("inset(10% 20px)", "inset(0px 40px)", 0.5)).toBe("inset(5% 30px)")
  expect(at("inset(10% 20px)", "inset(0px 40px)", 1)).toBe("inset(0% 40px)")
  expect(at("0em 0px", "0px 4px", 0.5)).toBe("0px 2px")
})

it("UN3: units that are the same in any case blend, and a number with none pairs with any unit", () => {
  expect(at("10PX 1em", "20px 2EM", 0.5)).toBe("15px 1.5EM")
  expect(at("0 0 0", "4px 4px 8px", 0.5)).toBe("2px 2px 4px")
  expect(at("4px 4px 8px", "0 0 0", 0.5)).toBe("2 2 4")
  expect(at("1e3px 0px", "2e3px 0px", 0.5)).toBe("1500px 0px")
})

it("UN4: a path's command written against a number is compared as a unit is", () => {
  expect(at("M0 0L10 10", "M0 0L20 20", 0.5)).toBe("M0 0L15 15")
  expect(at("M0 0l10 10", "M0 0L20 20", 0.5)).toBe("M0 0L15 15")
  expect(at("M5 5L10 10", "M5 5 L20 20", 0.5)).toBe("M5 5 L15 15")
  // Two different commands against a number that isn't zero can't blend, as two paths with different commands can't.
  expect(blendOf("M5 5L10 10", "M5 5T20 20")).toEqual(Option.none())
})

it("UN5: a zero written with no unit takes the start's unit when the Environment names it, and keeps none when it doesn't", () => {
  // A made-up Environment naming two units: core's own names none, so a path's command is never one.
  const entry = Interpolator.complexWith({ units: /u|cm/ })
  const decodeWith = (value: string) => Option.getOrThrow(entry.parse(value))
  const atWith = (from: string, to: string, t: number) => Option.getOrThrow(entry.blend(decodeWith(from), decodeWith(to)))(t)
  expect(atWith("4u 4u 8U", "0 0 0", 0.5)).toBe("2u 2u 4U")
  expect(atWith("4u 4u 8U", "0 0 0", 1)).toBe("0u 0u 0U")
  expect(atWith("move(10cm 2)", "move(0 0)", 0.5)).toBe("move(5cm 1)")
  // A letter it doesn't name is a path's command: the target's text is written, as before.
  expect(atWith("M10 10L20 20", "M0 0 L20 20", 0.5)).toBe("M5 5 L20 20")
  // Core's own names none: the target's text, as before.
  expect(at("4u 4u 8u", "0 0 0", 0.5)).toBe("2 2 4")
})

it("UN6: two units that differ blend as the Environment writes them together, in the target's text, and can't where it writes them as none", () => {
  // A made-up Environment writing `a` and `b` together as `mix(…)`, and no other two.
  const mixUnits = (from: number, fromUnit: string, to: number, toUnit: string) =>
    Option.liftPredicate((t: number) => `mix(${from * (1 - t)}${fromUnit} ${to * t}${toUnit})`, () => fromUnit === "a" && toUnit === "b")
  const entry = Interpolator.complexWith({ mixUnits })
  const decodeWith = (value: string) => Option.getOrThrow(entry.parse(value))
  const blendWith = (from: string, to: string) => entry.blend(decodeWith(from), decodeWith(to))
  const atWith = (from: string, to: string, t: number) => Option.getOrThrow(blendWith(from, to))(t)
  expect(atWith("go(4a, 1) 2", "go(8b, 3) 4", 0.5)).toBe("go(mix(2a 4b), 2) 3")
  expect(atWith("go(4a, 1) 2", "go(8b, 3) 4", 0.25)).toBe("go(mix(3a 2b), 1.5) 2.5")
  // A pair it writes as none can't blend, as before; nor two that differ when it writes none at all.
  expect(blendWith("go(4b, 1)", "go(8a, 3)")).toEqual(Option.none())
  expect(blendOf("go(4a, 1)", "go(8b, 3)")).toEqual(Option.none())
  // A pair it could write together but that pairs as written, or with a zero, doesn't ask it.
  expect(atWith("go(4a) 0a", "go(8a) 2b", 0.5)).toBe("go(6a) 1b")
})

// Registry-backed: resolution order — `complex` only catches what the specific
// interpolators don't.
layer(InterpolatorRegistry.layer)("complex interpolator routing", (it) => {
  it.effect("resolves a same-structure path pair to the complex interpolator", () =>
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      const fn = yield* registry.resolve("M0,0 L10,10", "M0,0 L20,20")
      expect(fn(0.5)).toBe("M0,0 L15,15")
    }),
  )

  it.effect("does NOT steal a single-number unit pair (`10px` stays with unit)", () =>
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      const fn = yield* registry.resolve("10px", "20px")
      expect(fn(0.5)).toBe("15px")
    }),
  )

  it.effect("blends a drop-shadow with a named colour, a two-function filter and a two-length clip path (#61, #154)", () =>
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      const shadow = yield* registry.resolve("drop-shadow(0px 0px 4px red)", "drop-shadow(0px 0px 8px red)")
      expect(shadow(0.5)).toBe("drop-shadow(0px 0px 6px red)")
      const filter = yield* registry.resolve("blur(2px) brightness(1.5)", "blur(4px) brightness(2)")
      expect(filter(0.5)).toBe("blur(3px) brightness(1.75)")
      const inset = yield* registry.resolve("inset(10px 20px)", "inset(20px 40px)")
      expect(inset(0.5)).toBe("inset(15px 30px)")
    }),
  )

  it.effect("switches two templates at the first frame through the registry", () =>
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      const fn = yield* registry.resolve("M0,0 L10,10", "M0,0 C1,1 2,2 3,3")
      expect([fn(0), fn(0.5), fn(1)]).toEqual(["M0,0 L10,10", "M0,0 C1,1 2,2 3,3", "M0,0 C1,1 2,2 3,3"])
    }),
  )
})

// Token kinds (#160, ADR-0036): an Environment's kinds of token besides numbers, each a pattern and
// the Interpolator its tokens read, blend and write through. Two made-up kinds, since core names
// no Environment's own (the DOM's colours are `@wardic/dom`'s, `colors.node.test.ts`): `<n>`, a
// step that blends rounded, and `!word`, a flag that blends only into itself.

/** `<n>`: a whole step, blended and rounded. */
const step: Interpolator.Entry<number, string> = {
  name: "step",
  parse: (input) =>
    Option.flatMap(Option.liftPredicate(input, Predicate.isString), (text) =>
      Option.map(Option.fromNullishOr(/^<(-?\d+)>$/.exec(text.trim())), ([, n]) => Number(n))),
  format: (n) => `<${n}>`,
  blend: (from, to) => Option.some((t: number) => `<${Math.round(from + (to - from) * t)}>`),
}

/** `!word`: a flag, which blends only into itself. */
const flag: Interpolator.Entry<string, string> = {
  name: "flag",
  parse: Option.liftPredicate(Predicate.isString),
  format: (word) => word,
  blend: (from, to) => Option.liftPredicate(() => to, () => from === to),
}

const stepped = Interpolator.complexWith({ tokens: [{ pattern: /<-?\d+>/, entry: step }, { pattern: /![a-z]+/, entry: flag }] })
const decodeStepped = stepped.parse
const blendStepped = (from: string, to: string): Option.Option<(t: number) => string> =>
  Option.flatMap(Option.all([decodeStepped(from), decodeStepped(to)] as const), ([a, b]) => stepped.blend(a, b))
const atStepped = (from: string, to: string, t: number): string => Option.getOrThrow(blendStepped(from, to))(t)

it("TK1: decodes a kind's tokens as that kind, its digits never numbers; a lone token is its kind's own", () => {
  expect(decodeStepped("move <3> by 4px")).toEqual(Option.some({ parts: ["move ", " by ", "px"], tokens: [{ kind: "step", value: 3 }, 4] }))
  expect(decodeStepped("!on 4px")).toEqual(Option.some({ parts: ["", " ", "px"], tokens: [{ kind: "flag", value: "!on" }, 4] }))
  expect(decodeStepped("<12>")).toEqual(Option.none())
  expect(decodeStepped(" !on ")).toEqual(Option.none())
  // Core's default has no kinds: the same digits are numbers.
  expect(decode("move <3> by 4px")).toEqual(Option.some({ parts: ["move <", "> by ", "px"], tokens: [3, 4] }))
})

it("TK2: blends a kind's tokens through its Interpolator, and numbers as numbers", () => {
  expect(atStepped("<0> 0px", "<10> 10px", 0.25)).toBe("<3> 2.5px")
  expect(atStepped("<0> 0px", "<10> 10px", 1)).toBe("<10> 10px")
})

it("TK3: matches kind by kind, in order, and needs the same count of each kind (Motion's mixComplex)", () => {
  expect(atStepped("<1> 2px <5>", "0px <3> <9>", 0.5)).toBe("1px <2> <7>")
  expect(blendStepped("<1> 0px", "0px 4px")).toEqual(Option.none())
  expect(blendStepped("<1> 0px !on", "<2> 0px <3> !on")).toEqual(Option.none())
})

it("TK4: a pair of tokens its kind can't blend makes the pair a Discrete pair", () => {
  expect(atStepped("!on 0px", "!on 10px", 0.5)).toBe("!on 5px")
  expect(blendStepped("!on 0px", "!off 10px")).toEqual(Option.none())
})

it("TK5: writes a kind's token by its kind's format, and throws on a kind the complex Interpolator doesn't have", () => {
  const roundTrip = (input: string) => stepped.format(Option.getOrThrow(stepped.parse(input)))
  expect(roundTrip("<03> 1.50px")).toBe("<3> 1.5px")
  expect(() => stepped.format({ parts: ["", " ", "px"], tokens: [{ kind: "colour", value: 1 }, 4] })).toThrow(/token of kind "colour"/)
})

layer(
  Layer.effect(InterpolatorRegistry.InterpolatorRegistry)(
    InterpolatorRegistry.make([Interpolator.number, Interpolator.array, step, Interpolator.unit, stepped]),
  ),
)("an Environment's token kinds through its registry (#160)", (it) => {
  it.effect("TK6: a lone token goes to its kind's own Interpolator, and one among other text to the complex tier", () =>
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      expect((yield* registry.resolve("<0>", "<10>"))(0.25)).toBe("<3>")
      expect((yield* registry.resolve("<0> 0px", "<10> 10px"))(0.5)).toBe("<5> 5px")
      expect((yield* registry.resolve("10px", "20px"))(0.5)).toBe("15px")
    }),
  )
})
