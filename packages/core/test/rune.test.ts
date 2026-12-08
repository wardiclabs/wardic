import * as Rune from "@wardic/core/unstable/Rune"
import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Schema from "effect/Schema"

/**
 * Core's runes (ADR-0078, #1124): a rune is a description a ward runs, Pipeable, its keys its own
 * fields, and its join a monoid. The type assertions run under `bun run typecheck`
 * (`typecheck:tests`); the rest under `bun run test`.
 */

/** A key's value as a ward reads it, by core's words. */
const readCore = (rune: object, key: string): unknown => Rune.read(Rune.words, rune, key)

describe("RN1: a rune is a Pipeable value whose keys are its own fields", () => {
  it("reads as its config, pipes, and is frozen", () => {
    const fadesIn = Rune.make({ initial: { opacity: 0 }, animate: { opacity: 1 } })
    expect(fadesIn.animate).toEqual({ opacity: 1 })
    expect(Object.keys(fadesIn)).toEqual(["initial", "animate"])
    expect(Rune.isRune(fadesIn)).toBe(true)
    expect(Object.isFrozen(fadesIn)).toBe(true)
    expect(fadesIn.pipe(Rune.join({ whileHover: { y: -4 } })).whileHover).toEqual({ y: -4 })
  })

  it("keeps a getter live, and a literal isn't a made rune though every operation takes one", () => {
    let index = 0
    const carousel = Rune.make({
      get animate() {
        return { x: index * -100 }
      },
    })
    index = 2
    expect(carousel.animate).toEqual({ x: -200 })
    expect(Rune.isRune({ animate: { x: 1 } })).toBe(false)
    expect(readCore(Rune.join({ animate: { x: 1 } }, { animate: { y: 2 } }), "animate")).toEqual({ x: 1, y: 2 })
  })

  it("a spread of one is a literal, still a rune where one is taken", () => {
    const lifts = Rune.make({ whileHover: { y: -4 } })
    expect(readCore(Rune.join({ ...lifts }, { whileTap: { scale: 0.9 } }), "whileHover")).toEqual({ y: -4 })
  })

  it("making a made rune gives it back", () => {
    const lifts = Rune.make({ whileHover: { y: -4 } })
    expect(Rune.make(lifts)).toBe(lifts)
  })
})

describe("RN2: the join's rules, one case each", () => {
  it("a later rune wins a key whose values don't merge", () => {
    const show = () => true
    const later = () => false
    expect(readCore(Rune.join({ show }, { show: later }), "show")).toBe(later)
    expect(readCore(Rune.join({ enter: false }, { custom: 1 }), "enter")).toBe(false)
  })

  it("targets, transition and followers merge key by key; a non-object target replaces", () => {
    const joined = Rune.joinAll([{ animate: { x: 1 }, transition: { duration: 1 } }, { animate: { y: 2 }, transition: { delay: 0.1 } }])
    expect(readCore(joined, "animate")).toEqual({ x: 1, y: 2 })
    expect(readCore(joined, "transition")).toEqual({ duration: 1, delay: 0.1 })
    expect(readCore(Rune.join({ animate: { x: 1 } }, { animate: "open" }), "animate")).toBe("open")
    expect(readCore(Rune.join({ followers: { stagger: 0.1 } }, { followers: { from: "last" } }), "followers")).toEqual({ stagger: 0.1, from: "last" })
  })

  it("variants merge by name, then key by key, and a function of `custom` joins as one", () => {
    const joined = Rune.join(
      { variants: { open: { opacity: 1 }, away: (custom: number) => ({ x: custom }) } },
      { variants: { open: { y: 0 }, away: { opacity: 0 } } },
    )
    const variants = readCore(joined, "variants") as Record<string, unknown>
    expect(variants.open).toEqual({ opacity: 1, y: 0 })
    expect((variants.away as (custom: number) => unknown)(40)).toEqual({ x: 40, opacity: 0 })
  })

  it("every rune's ref runs, in order, and each one's undoing in the reverse", () => {
    const log: Array<string> = []
    const refOf = (name: string) => (subject: string) => {
      log.push(`${name} ${subject}`)
      return () => log.push(`undo ${name}`)
    }
    const ref = readCore(Rune.joinAll([{ ref: refOf("a") }, { ref: refOf("b") }, { ref: refOf("c") }]), "ref") as (subject: string) => () => void
    const undo = ref("card")
    undo()
    expect(log).toEqual(["a card", "b card", "c card", "undo c", "undo b", "undo a"])
  })

  it("a joined ref is handed everything its runes' are: a scene's is handed its Stage after its Subject", () => {
    const handed: Array<ReadonlyArray<unknown>> = []
    const refOf = () => (...args: ReadonlyArray<unknown>) => {
      handed.push(args)
    }
    const ref = readCore(Rune.join({ ref: refOf() }, { ref: refOf() }), "ref") as (subject: string, stage: string) => void
    ref("vase", "stage")
    expect(handed).toEqual([
      ["vase", "stage"],
      ["vase", "stage"],
    ])
  })

  it("`undefined` counts as left out", () => {
    expect(readCore(Rune.join({ animate: { x: 1 } }, { animate: undefined }), "animate")).toEqual({ x: 1 })
    expect(readCore(Rune.join({ enter: false }, { enter: undefined }), "enter")).toBe(false)
  })

  it("an accessor's target is read across the runes when it's read, a getter's too", () => {
    let x = 1
    let y = 2
    const joined = Rune.join(
      { animate: () => ({ x }) },
      {
        get animate() {
          return { y }
        },
      },
    )
    expect(readCore(joined, "animate")).toEqual({ x: 1, y: 2 })
    x = 3
    y = 4
    expect(readCore(joined, "animate")).toEqual({ x: 3, y: 4 })
    expect(joined.animate).toEqual({ x: 3, y: 4 })
  })

  it("a key core doesn't know goes to the later rune, a function not called", () => {
    const onUpdate = () => undefined
    expect(readCore(Rune.join({ style: { opacity: 0.5 } }, { style: { x: 1 } }), "style")).toEqual({ x: 1 })
    expect(readCore(Rune.join({ onUpdate: () => 1 }, { onUpdate }), "onUpdate")).toBe(onUpdate)
  })

  it("an API's members are no keys a ward reads, whatever their names", () => {
    const carrying = Rune.make({ animate: { x: 1 } }).pipe(Rune.withApi({ exit: () => ({ opacity: 0 }) }))
    expect(readCore(carrying, "exit")).toBeUndefined()
    expect(readCore(Rune.join(carrying, { whileHover: { y: -4 } }), "exit")).toBeUndefined()
    expect(readCore(carrying, "pipe")).toBeUndefined()
  })

  it("an Environment's declaration adds its own words' rules", () => {
    const page = Rune.declare({ style: Rune.merges, onUpdate: Rune.given }, Rune.later)
    const joined = Rune.join({ style: { opacity: 0.5 } }, { style: { x: 1 } })
    expect(Rune.read(page, joined, "style")).toEqual({ opacity: 0.5, x: 1 })
    // Its fallback reads an accessor for a key it doesn't name.
    expect(Rune.read(page, Rune.make({ layoutId: () => "card" }), "layoutId")).toBe("card")
    expect(Rune.read(page, Rune.make({ animate: { x: 1 } }), "animate")).toEqual({ x: 1 })
  })
})

describe("RN3: the join is a monoid", () => {
  const Value = Schema.Union([
    Schema.Struct({ x: Schema.Int }),
    Schema.Struct({ y: Schema.Int }),
    Schema.Literals(["open", "closed"]),
    Schema.Undefined,
  ])
  // The targets always given, each an object, a name or nothing: so an object, a name and another
  // object meet on one key often, which a join that merges as it goes reads two ways.
  const Spec = Schema.Struct({
    animate: Value,
    initial: Value,
    transition: Schema.optionalKey(Schema.Struct({ duration: Schema.Int })),
    variants: Schema.optionalKey(Schema.Record(Schema.Literals(["open", "closed"]), Schema.Struct({ x: Schema.Int }))),
    enter: Schema.optionalKey(Schema.Literal(false)),
    accessor: Schema.Boolean,
  })
  type Spec = typeof Spec.Type
  /** A rune from its spec: its `animate` an accessor's where the spec says so. */
  const runeOf = (spec: Spec): object => {
    const { accessor, ...config } = spec
    if (!accessor) return config
    if (!("animate" in config)) return config
    const animate = config.animate
    return { ...config, animate: () => animate }
  }
  const KEYS = ["animate", "initial", "transition", "variants", "enter"]
  const readsAlike = (left: object, right: object): boolean =>
    KEYS.every((key) => JSON.stringify(readCore(left, key)) === JSON.stringify(readCore(right, key)))
  const three = Arbitrary.all([Arbitrary.schema(Spec), Arbitrary.schema(Spec), Arbitrary.schema(Spec)])

  it.effect("join is associative, read by the keys a ward reads", () =>
    Effect.gen(function* () {
      const result = yield* Arbitrary.checkEffect(three, ([a, b, c]) => {
        const [ra, rb, rc] = [runeOf(a), runeOf(b), runeOf(c)]
        return readsAlike(Rune.join(Rune.join(ra, rb), rc), Rune.join(ra, Rune.join(rb, rc)))
      }, { runs: 300 })
      expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
    }),
  )

  it.effect("empty joins to nothing, on either side", () =>
    Effect.gen(function* () {
      const result = yield* Arbitrary.checkEffect(Arbitrary.schema(Spec), (spec) => {
        const rune = runeOf(spec)
        return readsAlike(Rune.join(Rune.empty, rune), rune) && readsAlike(Rune.join(rune, Rune.empty), rune)
      }, { runs: 300 })
      expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
    }),
  )

  it("the joined parts are flattened, the same list whichever way they're grouped", () => {
    const [a, b, c] = [{ animate: { x: 1 } }, { animate: "open" }, { animate: { y: 2 } }]
    expect(Rune.partsOf(Rune.join(Rune.join(a, b), c))).toEqual([a, b, c])
    expect(Rune.partsOf(Rune.join(a, Rune.join(b, c)))).toEqual([a, b, c])
    expect(readCore(Rune.join(Rune.join(a, b), c), "animate")).toEqual({ y: 2 })
    expect(Rune.partsOf(Rune.empty)).toEqual([])
    expect(Rune.partsOf(a)).toEqual([a])
  })

  it("Rune.Reducer is the join, empty its start", () => {
    const joined = Rune.Reducer.combineAll([{ animate: { x: 1 } }, { animate: { y: 2 } }])
    expect(readCore(joined, "animate")).toEqual({ x: 1, y: 2 })
    expect(Rune.partsOf(Rune.Reducer.initialValue)).toEqual([])
  })

  it("a part with no keys a ward reads (a binding's own rune) is kept in its place", () => {
    const own = Object.freeze({ [Symbol.for("binding.rune")]: () => ({}) })
    const lifts = { whileHover: { y: -4 } }
    expect(Rune.partsOf(Rune.joinAll([lifts, own]))).toEqual([lifts, own])
  })
})

describe("RN4: the first utilities", () => {
  it("transition lays a transition over the rune's own, key by key", () => {
    const risesIn = Rune.make({ initial: { y: 12 }, animate: { y: 0 }, transition: { duration: 0.4 } })
    const soft = risesIn.pipe(Rune.transition({ type: "spring", bounce: 0 }))
    expect(readCore(soft, "transition")).toEqual({ duration: 0.4, type: "spring", bounce: 0 })
    expect(readCore(soft, "animate")).toEqual({ y: 0 })
  })

  it("named moves the rune's targets under a leader's variant names", () => {
    const risesIn = Rune.make({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.3 } })
    const follower = Rune.named(risesIn, { initial: "closed", animate: "open" })
    expect(Object.keys(follower).sort()).toEqual(["transition", "variants"])
    expect(readCore(follower, "variants")).toEqual({ closed: { opacity: 0, y: 12 }, open: { opacity: 1, y: 0 } })
  })

  it("named keeps a joined rune's parts: a binding's own rune, and keys an Environment joins its own way", () => {
    const own = Object.freeze({ [Symbol.for("binding.rune")]: () => ({}) })
    const tinted = { style: { opacity: 0.5 }, animate: { x: 1 } }
    const named = Rune.joinAll([tinted, { style: { color: "red" }, animate: { y: 2 } }, own]).pipe(Rune.named({ animate: "open" }))
    expect(Rune.partsOf(named)).toContain(own)
    const page = Rune.declare({ style: Rune.merges }, Rune.later)
    expect(Rune.read(page, named, "style")).toEqual({ opacity: 0.5, color: "red" })
    expect(readCore(named, "variants")).toEqual({ open: { x: 1, y: 2 } })
    expect(readCore(named, "animate")).toBeUndefined()
  })

  it("named keeps the rune's own variants beside the new ones", () => {
    const named = Rune.make({ animate: { x: 1 }, variants: { pressed: { scale: 0.9 } } }).pipe(Rune.named({ animate: "open" }))
    expect(readCore(named, "variants")).toEqual({ pressed: { scale: 0.9 }, open: { x: 1 } })
  })
})

describe("RN5: withApi, a rune that carries an API", () => {
  const api = { next: () => 1, index: 0 }

  it("the API is the app's, and the ward never sees it", () => {
    const carousel = Rune.make({ animate: { x: 0 } }).pipe(Rune.withApi(api))
    expect(carousel.next()).toBe(1)
    expect(Object.keys(carousel)).toEqual(["animate"])
    expect(Rune.hasApi(carousel)).toBe(true)
    expect(() => {
      ;(carousel as { index: number }).index = 2
    }).toThrow()
  })

  it("every other operation gives a rune without it", () => {
    const carousel = Rune.withApi(Rune.make({ animate: { x: 0 } }), api)
    const joined = Rune.join(carousel, { whileHover: { y: -4 } })
    expect("next" in joined).toBe(false)
    expect(readCore(joined, "animate")).toEqual({ x: 0 })
  })

  it("refuses a member named like a key, `pipe`, and a second API", () => {
    const rune = Rune.make({ animate: { x: 0 } })
    // Refused by its type too (RN6); refused here as an untyped caller is, at run time.
    // @ts-expect-error `animate` is one of its keys.
    expect(() => Rune.withApi(rune, { animate: 1 })).toThrow(/WARDIC_RUNE_WITH_INVALID/)
    // @ts-expect-error `pipe` is a rune's own member.
    expect(() => Rune.withApi(rune, { pipe: 1 })).toThrow(/WARDIC_RUNE_WITH_INVALID/)
    expect(() => Rune.withApi(Rune.withApi(rune, api), { prev: 1 })).toThrow(/WARDIC_RUNE_WITH_INVALID/)
  })

  it("keeps the joined parts it's given", () => {
    const own = Object.freeze({ [Symbol.for("binding.rune")]: () => ({}) })
    const lifts = { whileHover: { y: -4 } }
    const carrying = Rune.withApi(Rune.join(lifts, own), api)
    expect(Rune.partsOf(carrying)).toEqual([lifts, own])
  })
})

describe("RN6: types", () => {
  const fadesIn = Rune.make({ initial: { opacity: 0 }, animate: { opacity: 1 } })

  it("a made rune is its keys with Pipeable beside them, R never", () => {
    expectTypeOf(fadesIn.animate).toEqualTypeOf<{ opacity: number }>()
    expectTypeOf<Rune.KeysOf<typeof fadesIn>>().toEqualTypeOf<{ readonly initial: { opacity: number }; readonly animate: { opacity: number } }>()
    expectTypeOf<Rune.RequirementsOf<typeof fadesIn>>().toEqualTypeOf<never>()
  })

  it("each dual's two forms give one type", () => {
    const lifts = { whileHover: { y: -4 } }
    expectTypeOf(Rune.join(fadesIn, lifts)).toEqualTypeOf(fadesIn.pipe(Rune.join(lifts)))
    expectTypeOf(Rune.transition(fadesIn, { duration: 1 })).toEqualTypeOf(fadesIn.pipe(Rune.transition({ duration: 1 })))
    expectTypeOf(Rune.named(fadesIn, { animate: "open" })).toEqualTypeOf(fadesIn.pipe(Rune.named({ animate: "open" })))
    expectTypeOf(Rune.withApi(fadesIn, { next: () => 1 })).toEqualTypeOf(fadesIn.pipe(Rune.withApi({ next: () => 1 })))
    expectTypeOf(pipe(fadesIn, Rune.join(lifts)).whileHover).toEqualTypeOf<{ y: number }>()
  })

  it("the join's keys are both runes', a key both give either's", () => {
    const joined = Rune.join(fadesIn, { animate: { x: 1 } })
    expectTypeOf(joined.animate).toEqualTypeOf<{ opacity: number } | { x: number }>()
    expectTypeOf(joined.initial).toEqualTypeOf<{ opacity: number }>()
  })

  it("named gives the variants under their names, and the named keys go", () => {
    const follower = Rune.named(fadesIn, { initial: "closed", animate: "open" })
    expectTypeOf(follower.variants).toEqualTypeOf<{ readonly closed: { opacity: number }; readonly open: { opacity: number } }>()
    expectTypeOf<keyof Rune.KeysOf<typeof follower>>().toEqualTypeOf<"variants">()
  })

  it("joinAll's keys are each rune's, and R is every rune's", () => {
    const needsA = {} as Rune.Rune<{ animate: { x: number } }, "A">
    const needsB = {} as Rune.Rune<{ exit: { x: number } }, "B">
    const joined = Rune.joinAll([fadesIn, needsA, needsB])
    expectTypeOf<keyof Rune.KeysOf<typeof joined>>().toEqualTypeOf<"initial" | "animate" | "exit">()
    expectTypeOf<Rune.RequirementsOf<typeof joined>>().toEqualTypeOf<"A" | "B">()
    expectTypeOf<Rune.RequirementsOf<ReturnType<typeof Rune.join<typeof needsA, typeof needsB>>>>().toEqualTypeOf<"A" | "B">()
  })

  it("withApi refuses `pipe`, and a member named like one of the rune's keys, by its type", () => {
    // @ts-expect-error `pipe` is a rune's own member.
    expect(() => Rune.withApi(fadesIn, { pipe: 1 })).toThrow()
    // @ts-expect-error `animate` is one of its keys.
    expect(() => Rune.withApi(fadesIn, { animate: 1 })).toThrow()
  })

  it("withApi's members are beside the keys, and out of KeysOf", () => {
    const carousel = Rune.withApi(fadesIn, { next: () => 1 })
    expectTypeOf(carousel.next).toBeFunction()
    expectTypeOf(carousel.next()).toBeNumber()
    expectTypeOf<keyof Rune.KeysOf<typeof carousel>>().toEqualTypeOf<"initial" | "animate">()
  })
})
