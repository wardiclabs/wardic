// PROTOTYPE, throwaway (#1038 slice 0, P2): the type errors, on purpose. Every line marked
// `// ERR <n>` is expected to fail; run
//   /home/bench/dev/wardic/node_modules/.bin/tsc -p p2-parts-one-element/neg/tsconfig.json
// and read the errors against the markers. Lines without a marker are expected to pass.
import { Html } from "@effect/ui/html"
import { Dialog } from "@effect/ui-kit"
import { Schema } from "effect"
import { Ward } from "../ward.ts"

// A ward whose part is for any element: the builder `decorate` gets is the host-neutral
// ContainerBuilder, which has no `.style(...)`.
export const StyledAnyWard = Html.component({
  name: "StyledAnyWard",
  props: Schema.Struct({ opacity: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({
    subject: p.part((b) => b.style({ opacity: p.props.opacity })), // ERR 1
  }),
})

// The same ward with a part for listed tags: `.style(...)` is there.
export const StyledDivWard = Html.component({
  name: "StyledDivWard",
  props: Schema.Struct({ opacity: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({
    subject: p.part(["div", "li", "section"], (b) => b.style({ opacity: p.props.opacity })),
  }),
})

const noWrites: Record<string, string> = {}

export const App = Html.component({
  name: "App",
  model: Schema.Struct({ open: Schema.Boolean }),
  message: Schema.Never,
}).make({
  init: () => ({ open: false }),
  update: ($) => $.model,
  view: (h, model) =>
    h.div(
      Ward(h, {
        props: { label: "x", opacity: "0", writes: noWrites },
        view: (ward) =>
          Dialog(h, {
            props: { open: model.open },
            onEmit: { RequestedOpen: () => undefined, RequestedClose: () => undefined, Settled: () => undefined },
            view: (dialog) =>
              h.div(
                // both orders with the popup: pass
                ward.subject(dialog.popup(h.div)),
                dialog.popup(ward.subject(h.div)),
                // the portal is `ReturnType<B["attr"]> | undefined`: the plain part refuses it
                ward.subject(dialog.portal(h.div)), // ERR 2
                // the dialog's portal part refuses a ward-applied builder? (it takes any div builder: passes)
                dialog.portal(ward.subject(h.div)),
                // the ward-side wrapPart that takes undefined: passes, result is `… | undefined`
                ward.subjectMaybe(dialog.portal(h.div))?.children("x"),
                // …and without `?.` the possibly-undefined result can't be chained
                ward.subjectMaybe(dialog.portal(h.div)).children("x"), // ERR 3
              ),
          }),
      }),
      StyledDivWard(h, {
        props: { opacity: "0" },
        view: (ward) => h.div(ward.subject(h.li), ward.subject(h.span)), // ERR 4 (h.span is not listed)
      }),
    ),
})
