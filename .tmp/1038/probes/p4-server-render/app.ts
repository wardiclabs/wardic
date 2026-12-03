// PROTOTYPE, throwaway (#1038 slice 0, P4): the isomorphic app, rendered by main.ts (Bun) and
// hydrated by page.ts (Chromium). Nothing here touches the DOM at module scope.
//
// Roots (one container each on the page):
//   App           a consumer placing a headless Ward per item; the Ward's `subject` part (for
//                 div/li) writes `.style({ opacity, transform })` from props and carries a mount;
//                 the Ward has a `head` option; its parts expose `p.id("subject")` and the Model's
//                 `createdOn` ("server" or "client", set in `init`).
//   AppDeclare    the same with a Ward whose Model has a `Schema.declare` field holding a function.
//   AppRedacted   the same with a Ward whose Model has a `Schema.Redacted` field.
//   AppTransient  the same with a Ward whose Model has two "transient" fields: a `Schema.declare`
//                 field given a codec that encodes to `null` and decodes to an empty list, (a) by
//                 `Schema.encodeTo(Schema.Null, …)` and (b) by a `toCodecJson` annotation.
//   AppStyleEl    a view that writes `h.el("style")` in the body (server render only).
import { Head, Mount, UiSchema } from "@effect/ui"
import { Html, HtmlHead } from "@effect/ui/html"
import { Effect, Redacted, Schema, SchemaGetter } from "effect"

type Entry = { readonly ev: string; readonly [k: string]: unknown }
const g = globalThis as any
export const log: Array<Entry> = (g.__log ??= [])
export const where = (): "server" | "client" => (typeof document === "undefined" ? "server" : "client")
export const note = (ev: string, extra: Record<string, unknown> = {}) =>
  log.push({
    ...(typeof performance === "undefined" ? {} : { at: Math.round(performance.now() * 10) / 10 }),
    ev,
    where: where(),
    ...extra,
  })

export const WardMount = Mount.make("WardMount", { args: { label: Schema.String } }, (raw: unknown, args) =>
  Effect.gen(function* () {
    const node = raw as HTMLElement
    const before = (g.__serverNodes as Map<string, Element> | undefined)?.get(node.id)
    note("mount-start", {
      label: args.label,
      id: node.id,
      connected: node.isConnected,
      sameNodeAsServerHtml: before === node,
      style: node.getAttribute("style"),
    })
    yield* Effect.addFinalizer(() => Effect.sync(() => note("mount-end", { label: args.label })))
    return yield* Effect.never
  }),
)

const WardProps = Schema.Struct({ label: Schema.String, opacity: Schema.String, y: Schema.String })

export const Ward = Html.component({
  name: "Ward",
  props: WardProps,
  model: Schema.Struct({ createdOn: Schema.String }),
  message: Schema.Never,
}).make({
  init: () => {
    note("init", { component: "Ward" })
    return { createdOn: where() }
  },
  update: ($) => $.model,
  head: () => [
    Head.title("Ward title"),
    HtmlHead.meta({ name: "ward", content: "from-ward" }),
    HtmlHead.link({ rel: "stylesheet", href: "data:text/css,.ward%7Bcolor:red%7D", key: "ward-css" }),
    HtmlHead.htmlData("data-ward-root", "yes"),
  ],
  parts: (p, model) => {
    const id = p.id("subject")
    note("parts", { component: "Ward", label: p.props.label, id, createdOn: model.createdOn })
    return {
      id,
      createdOn: model.createdOn,
      subject: p.part(["div", "li"], (b) =>
        b
          .style({ opacity: p.props.opacity, transform: `translateY(${p.props.y})` })
          .attr("data-ward", p.props.label)
          .onMount(WardMount({ label: p.props.label })),
      ),
    }
  },
})

// --- a Schema.declare field holding a function ------------------------------------------------

interface Handle {
  readonly fn: () => number
}
const isHandle = (u: unknown): u is Handle =>
  typeof u === "object" && u !== null && typeof (u as { fn?: unknown }).fn === "function"
const HandleSchema = Schema.declare(isHandle)

export const DeclWard = Html.component({
  name: "DeclWard",
  props: WardProps,
  model: Schema.Struct({ createdOn: Schema.String, handle: HandleSchema }),
  message: Schema.Never,
}).make({
  init: () => {
    note("init", { component: "DeclWard" })
    return { createdOn: where(), handle: { fn: () => 1 } }
  },
  update: ($) => $.model,
  parts: (p, model) => {
    const id = p.id("subject")
    note("parts", { component: "DeclWard", label: p.props.label, id, createdOn: model.createdOn })
    return { id, createdOn: model.createdOn, subject: p.part(["div", "li"], (b) =>
        b
          .style({ opacity: p.props.opacity, transform: `translateY(${p.props.y})` })
          .attr("data-ward", p.props.label)
          .onMount(WardMount({ label: p.props.label })),
      ) }
  },
})

// --- a Schema.Redacted field ------------------------------------------------------------------

export const RedWard = Html.component({
  name: "RedWard",
  props: WardProps,
  model: Schema.Struct({ createdOn: Schema.String, secret: Schema.Redacted(Schema.String) }),
  message: Schema.Never,
}).make({
  init: () => {
    note("init", { component: "RedWard" })
    return { createdOn: where(), secret: Redacted.make("s3cret") }
  },
  update: ($) => $.model,
  parts: (p, model) => {
    const id = p.id("subject")
    note("parts", { component: "RedWard", label: p.props.label, id, createdOn: model.createdOn })
    return { id, createdOn: model.createdOn, subject: p.part(["div", "li"], (b) =>
        b
          .style({ opacity: p.props.opacity, transform: `translateY(${p.props.y})` })
          .attr("data-ward", p.props.label)
          .onMount(WardMount({ label: p.props.label })),
      ) }
  },
})

// --- "transient" fields: a codec that encodes to null and decodes to an empty list -------------

const isHandles = (u: unknown): u is ReadonlyArray<Handle> => Array.isArray(u) && u.every(isHandle)
const noHandles: ReadonlyArray<Handle> = []
// (a) a transformation to Schema.Null
const TransientA = Schema.declare(isHandles).pipe(
  Schema.encodeTo(Schema.Null, {
    decode: SchemaGetter.transform(() => noHandles),
    encode: SchemaGetter.transform(() => null),
  }),
)
// (b) the declaration's own JSON codec, by annotation
const TransientB = Schema.declare(isHandles, {
  toCodecJson: () =>
    Schema.link<ReadonlyArray<Handle>>()(Schema.Null, {
      decode: SchemaGetter.transform(() => noHandles),
      encode: SchemaGetter.transform(() => null),
    }),
})

export const TransWard = Html.component({
  name: "TransWard",
  props: WardProps,
  model: Schema.Struct({ createdOn: Schema.String, leavingA: TransientA, leavingB: TransientB }),
  message: Schema.Never,
}).make({
  init: () => {
    note("init", { component: "TransWard" })
    return { createdOn: where(), leavingA: [{ fn: () => 1 }], leavingB: [{ fn: () => 2 }] }
  },
  update: ($) => $.model,
  parts: (p, model) => {
    const id = p.id("subject")
    note("parts", {
      component: "TransWard",
      label: p.props.label,
      id,
      createdOn: model.createdOn,
      leavingA: model.leavingA.length,
      leavingB: model.leavingB.length,
    })
    return { id, createdOn: model.createdOn, subject: p.part(["div", "li"], (b) =>
        b
          .style({ opacity: p.props.opacity, transform: `translateY(${p.props.y})` })
          .attr("data-ward", p.props.label)
          .onMount(WardMount({ label: p.props.label })),
      ) }
  },
})

// --- a plain component the consumer places inside a ward's view closure -----------------------

export const Leaf = Html.component({
  name: "Leaf",
  model: Schema.Struct({ createdOn: Schema.String }),
  message: Schema.Never,
}).make({
  init: () => {
    note("init", { component: "Leaf" })
    return { createdOn: where() }
  },
  update: ($) => $.model,
  view: (h, model) => h.span.attr("data-leaf-created-on", model.createdOn).children(` leaf(${model.createdOn})`),
})

// --- the consumers ----------------------------------------------------------------------------

export const AppMessage = UiSchema.TaggedEnum({ Reveal: {} })

const AppModel = Schema.Struct({ opacity: Schema.String, items: Schema.Array(Schema.String) })
const appInit = () => ({ opacity: "0", items: ["a", "b"] })
const appUpdate = {
  Reveal: ($: { readonly evolve: (patch: { readonly opacity: string }) => any }) => $.evolve({ opacity: "1" }),
}

export const App = Html.component({ name: "App", model: AppModel, message: AppMessage }).make({
  init: appInit,
  update: appUpdate,
  view: (h, model) =>
    h.div(
      h.ul.id("list").children(
        model.items.map((item) =>
          Ward(h, {
            key: item,
            props: { label: item, opacity: model.opacity, y: "12px" },
            view: (ward) =>
              ward
                .subject(h.li.id(ward.id).attr("data-created-on", ward.createdOn))
                .children(`item ${item}`, Leaf(h, {})),
          }),
        ),
      ),
      h.button.id("reveal").on("click", AppMessage.Reveal()).children("reveal"),
    ),
})

export const AppDeclare = Html.component({ name: "AppDeclare", model: AppModel, message: AppMessage }).make({
  init: appInit,
  update: appUpdate,
  view: (h, model) =>
    h.ul.id("list-declare").children(
      DeclWard(h, {
        key: "a",
        props: { label: "decl-a", opacity: model.opacity, y: "12px" },
        view: (ward) => ward.subject(h.li.id(ward.id).attr("data-created-on", ward.createdOn)).children("decl a"),
      }),
    ),
})

export const AppRedacted = Html.component({ name: "AppRedacted", model: AppModel, message: AppMessage }).make({
  init: appInit,
  update: appUpdate,
  view: (h, model) =>
    h.ul.id("list-redacted").children(
      RedWard(h, {
        key: "a",
        props: { label: "red-a", opacity: model.opacity, y: "12px" },
        view: (ward) =>
          ward.subject(h.li.id(ward.id).attr("data-created-on", ward.createdOn)).children("red a", Leaf(h, {})),
      }),
    ),
})

export const AppTransient = Html.component({ name: "AppTransient", model: AppModel, message: AppMessage }).make({
  init: appInit,
  update: appUpdate,
  view: (h, model) =>
    h.ul.id("list-transient").children(
      TransWard(h, {
        key: "a",
        props: { label: "trans-a", opacity: model.opacity, y: "12px" },
        view: (ward) => ward.subject(h.li.id(ward.id).attr("data-created-on", ward.createdOn)).children("trans a"),
      }),
    ),
})

export const AppStyleEl = Html.component({ name: "AppStyleEl", model: Schema.Struct({}), message: Schema.Never }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => h.div(h.el("style").children(".x{color:red}"), h.p("styled")),
})
