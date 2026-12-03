// PROTOTYPE, throwaway (#1038 slice 0, P8): type-level checks that `...track` keeps the ward's part
// types (not `any`), for the module-level Carousel and for one made inside a function.
// `tsc -p p8-child/tsconfig.json` must pass; neg/types.ts holds the intended errors.
import type { Component, View } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { Schema, type Scope } from "effect"
import { Carousel, makeCarousel, makeWard, type Rune } from "./components.ts"

type Expect<T extends true> = T
type IsAny<T> = 0 extends 1 & T ? true : false
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false

type CarouselParts = Component.Headless.Parts<typeof Carousel>
export type Checks = [
  Expect<Equals<IsAny<CarouselParts>, false>>,
  Expect<Equals<keyof CarouselParts, "hovering" | "subject" | "index" | "next" | "prev">>,
  Expect<Equals<CarouselParts["index"], number>>,
  Expect<Equals<CarouselParts["hovering"], boolean>>,
  // the ward's own part, kept through the spread and the wrapper
  Expect<Equals<IsAny<CarouselParts["subject"]>, false>>,
  // R is the mount body's `Scope` (Effect.addFinalizer): a part carries it, the component drops it
  Expect<CarouselParts["subject"] extends View.Part<string, [], Scope.Scope> ? true : false>,
  Expect<CarouselParts["subject"] extends View.Part<string, [], never> ? false : true>,
  Expect<Equals<CarouselParts["next"], View.Part<"button", [], never>>>,
  // no requirements leak from the two mounts
  Expect<Equals<Component.Headless.Requirements<typeof Carousel>, never>>,
]

// The factory form, called with runes: the same parts.
const made = makeCarousel("Made", { animate: { opacity: 1 } }, { animate: { x: "0%" } })
export type MadeChecks = [Expect<Equals<Component.Headless.Parts<typeof made>, CarouselParts>>]

// A consumer of the made one, strict settings: `subject` takes any element and returns its builder.
const Msg = Schema.Never
export const Consumer = Html.component({ name: "Consumer", model: Schema.Struct({}), message: Msg }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    made(h, {
      props: { count: 3 },
      view: (carousel) =>
        h.div(
          carousel.subject(h.div.id("track")).style({ color: "red" }).children("a", "b"),
          carousel.subject(h.ul).children(h.li.children("x")),
          carousel.next(h.button).children("next"),
          String(carousel.index),
        ),
    }),
})

// A rune list typed by the alias, spread into the factory.
const runes: ReadonlyArray<Rune> = [{ animate: { opacity: 0.5 } }, {}]
export const FromList = makeCarousel("FromList", ...runes)

// The literal shape from the design, inside a factory: `...track` with no wrapper on `subject`.
const LiteralMessage = Schema.Literals(["Next", "Prev"])
export const makeLiteralCarousel = (name: string, ...runes: ReadonlyArray<Rune>) => {
  const Track = makeWard(name, ...runes)
  return Html.component({
    name,
    props: Schema.Struct({ count: Schema.Number }),
    model: Schema.Struct({ index: Schema.Number }),
    message: LiteralMessage,
  }).make({
    init: () => ({ index: 0 }),
    update: ($, msg) => ({ index: msg === "Next" ? $.model.index + 1 : $.model.index - 1 }),
    parts: (p, { index }) =>
      p.child(Track, {
        props: { animate: { x: `${-index * 100}%` } },
        parts: (track) => ({
          ...track,
          index,
          next: p.part("button", (b) => b.on("click", "Next")),
          prev: p.part("button", (b) => b.on("click", "Prev")),
        }),
      }),
  })
}
const Literal = makeLiteralCarousel("Literal")
type LiteralParts = Component.Headless.Parts<typeof Literal>
type TrackParts = Component.Headless.Parts<ReturnType<typeof makeWard>>
export type LiteralChecks = [
  // the ward's subject goes through the spread unchanged
  Expect<Equals<LiteralParts["subject"], TrackParts["subject"]>>,
  Expect<Equals<keyof LiteralParts, "hovering" | "subject" | "index" | "next" | "prev">>,
]
export const LiteralConsumer = Html.component({ name: "LiteralConsumer", model: Schema.Struct({}), message: Msg }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    Literal(h, {
      props: { count: 3 },
      view: (carousel) =>
        h.div(
          carousel.subject(h.div).attr("data-x", "1").children("slides"),
          carousel.prev(h.button).children("prev"),
          carousel.next(h.button).children("next"),
        ),
    }),
})
