// PROTOTYPE, throwaway (#1038, P4b on Effect-TS/effect main at e1776c4): CSS that a page computes on
// the server, under a nonce-based Content Security Policy. One root, `Page`:
//
//   view   `h.el("style")` with `nonce` (`.x` red), `h.el("style")` without one (`.y` green), their
//          paragraphs, two headless `Ward`s on `.d` paragraphs, and a counter that `Bump` re-renders
//   Ward   head: a stylesheet link with a `data:` URL (`.d` blue), and a link built from parsed JSON
//          (no cast) that carries `nonce` and `onload`, which main strips at run time (#11424)
//
// The page is served with `style-src 'nonce-n0nce'` (server.ts). Expected by CSP: `.x` applies,
// `.y` and `.d` are blocked.
import { UiSchema } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { Schema } from "effect"

export const NONCE = "n0nce"

const preload: HtmlHead.LinkAttributes = JSON.parse(
  `{"rel":"preload","href":"/fonts.css","as":"style","nonce":"${NONCE}","onload":"loaded()"}`,
)

// A headless component, as Wardic's wards are: no markup of its own, one part on the consumer's
// element, and head entries. `Page` places two, so the head shows whether they're written once.
const Ward = Html.component({
  name: "Ward",
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [
    HtmlHead.link({ rel: "stylesheet", href: "data:text/css," + encodeURIComponent(".d{color:rgb(0, 0, 255)}") }),
    HtmlHead.link(preload),
  ],
  parts: (p) => ({ subject: p.part((b) => b.attr("data-ward", p.props.id)) }),
})

export const PageMsg = UiSchema.TaggedEnum({ Bump: {} })

export const Page = Html.component({
  name: "Page",
  model: Schema.Struct({ n: Schema.Number }),
  message: PageMsg,
}).make({
  init: () => ({ n: 0 }),
  update: { Bump: ($) => $.evolve({ n: $.model.n + 1 }) },
  view: (h, model) =>
    h.div(
      h.el("style").attr("nonce", NONCE).attr("id", "with-nonce").children(".x{color:rgb(255, 0, 0)}"),
      h.el("style").attr("id", "without-nonce").children(".y{color:rgb(0, 128, 0)}"),
      h.p.class("x").children("x: body style with nonce"),
      h.p.class("y").children("y: body style without nonce"),
      ...["d1", "d2"].map((id) =>
        Ward(h, { key: id, props: { id }, view: (ward) => ward.subject(h.p.class("d")).children(`${id}: data: link`) }),
      ),
      h.p.id("count").children(`n=${model.n}`),
    ),
})
