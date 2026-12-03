// PROTOTYPE, throwaway (#1038 slice 0, P8): intended type errors, each marked `// ERR n`.
// `tsc -p p8-child/neg/tsconfig.json` should report exactly these.
import { Html } from "@effect/ui/html"
import { Schema } from "effect"
import { Carousel, makeWard } from "../components.ts"

const Msg = Schema.Never
export const Consumer = Html.component({ name: "Consumer", model: Schema.Struct({}), message: Msg }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    Carousel(h, {
      props: { count: 3 },
      view: (carousel) =>
        h.div(
          carousel.next(h.div), // ERR 1: `next` is a part for <button>
          carousel.nope, // ERR 2: no such part
          carousel.subject(h.div)("x"), // ERR 3: a part returns the chain type, not the callable root
        ),
    }),
})

export const BadProps = Html.component({ name: "BadProps", model: Schema.Struct({}), message: Msg }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => Carousel(h, { props: { count: "3" }, view: () => h.div }), // ERR 4: count is a number
})

const Track = makeWard("Track")
export const Bad = Html.component({
  name: "Bad",
  model: Schema.Struct({ index: Schema.Number }),
  message: Schema.Never,
}).make({
  init: () => ({ index: 0 }),
  update: ($) => $.model,
  parts: (p, model) =>
    p.child(Track, {
      props: {
        animate: {
          x: model.index === 0 ? undefined : "-100%", // ERR 5: exactOptionalPropertyTypes, x is optionalKey
        },
      },
      parts: (track) => track,
    }),
})

export const BadView = Html.component({
  name: "BadView",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) =>
    p.child(Track, {
      parts: (track) => track,
      view: () => null, // ERR 6: p.child takes no view
    }),
})
