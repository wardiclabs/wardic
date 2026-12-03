// PROTOTYPE, throwaway (#1038 slice 0, P2): the headless components the P2 page places.
//
//   Ward   a "ward": a headless component whose `subject` part (any element) writes a starting
//          style as the `style` attribute and carries a mount (`WardMount`) that logs and can
//          write inline styles through `element.style`. `subjectMaybe` is the same part wrapped
//          with `View.wrapPart` to take a builder that may be `undefined` (P2e).
//   Other  a second headless component whose `panel` part (any element) writes its own style
//          and carries its own mount (`OtherMount`).
//   ConsumerMount  a mount the consumer puts on its own element with `.onMount` (P2b).
import { Mount, View } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { Effect, Schema, Stream } from "effect"

type Entry = { readonly at: number; readonly ev: string; readonly [k: string]: unknown }
const w = globalThis as any
export const log: Array<Entry> = (w.__log ??= [])
export const note = (ev: string, extra: Record<string, unknown> = {}) =>
  log.push({ at: Math.round(performance.now() * 10) / 10, ev, ...extra })

/** Every node a mount was handed, by `<kind>:<label>`, to check node identity later. */
export const nodes: Map<string, unknown> = (w.__nodes ??= new Map())

const describe = (raw: unknown) => {
  const node = raw as HTMLElement
  return {
    tag: node.localName,
    id: node.id,
    connected: node.isConnected,
    style: node.getAttribute("style"),
  }
}

const tracking = (kind: string) =>
  Mount.make(
    kind,
    {
      args: {
        label: Schema.String,
        writes: Schema.Record(Schema.String, Schema.String),
      },
    },
    (raw: unknown, args, changes) =>
      Effect.gen(function* () {
        const node = raw as HTMLElement
        nodes.set(`${kind}:${args.label}`, node)
        note("mount-start", { kind, label: args.label, node: describe(node) })
        // `writes`: CSS properties to set through element.style at start; a `release:<property>`
        // entry removes that property again after the given number of milliseconds.
        for (const [name, value] of Object.entries(args.writes)) {
          if (!name.startsWith("release:")) node.style.setProperty(name, value)
        }
        if (Object.keys(args.writes).length > 0) {
          note("mount-wrote", { kind, label: args.label, style: node.getAttribute("style") })
        }
        for (const [name, value] of Object.entries(args.writes)) {
          if (!name.startsWith("release:")) continue
          const property = name.slice("release:".length)
          yield* Effect.sleep(Number(value)).pipe(
            Effect.andThen(
              Effect.sync(() => {
                node.style.removeProperty(property)
                note("mount-released", { kind, label: args.label, property, style: node.getAttribute("style") })
              }),
            ),
            Effect.forkScoped,
          )
        }
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => note("mount-end", { kind, label: args.label, connected: node.isConnected })),
        )
        yield* Stream.runForEach(changes, (a) =>
          Effect.sync(() => note("mount-args", { kind, label: a.label, writes: a.writes })),
        ).pipe(Effect.forkScoped)
        return yield* Effect.never
      }),
  )

export const WardMount = tracking("WardMount")
export const OtherMount = tracking("OtherMount")
export const ConsumerMount = tracking("ConsumerMount")

const noWrites: Record<string, string> = {}

export const Ward = Html.component({
  name: "Ward",
  props: Schema.Struct({
    label: Schema.String,
    opacity: Schema.String,
    writes: Schema.Record(Schema.String, Schema.String),
  }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => {
    // A part for any element gets the host-neutral builder, which has no `.style(...)`
    // (see neg/types.ts), so the starting style goes through `attr("style", …)`.
    const subject = p.part((b) =>
      b
        .attr("style", `opacity:${p.props.opacity};transform:translateY(12px)`)
        .attr("data-ward", p.props.label)
        .onMount(WardMount({ label: p.props.label, writes: p.props.writes })),
    )
    const subjectMaybe = View.wrapPart(
      subject,
      <B extends View.PartTarget<string>>(element: B | undefined): ReturnType<B["attr"]> | undefined =>
        element === undefined ? undefined : subject(element),
    )
    // The same part, merging instead of replacing: `forward` runs on the builder as the consumer
    // finished it (as ui-kit Dialog's popup does with `withStyle`), so it sees a style the consumer
    // set before or after applying the part, and appends its own.
    const own = `opacity:${p.props.opacity};transform:translateY(12px)`
    const subjectMerged = p.part((b) =>
      b
        .attr("data-ward", p.props.label)
        .forward((node) => {
          const theirs = node.elementAttrs["style"]
          return node.attr("style", theirs === undefined ? own : `${theirs.replace(/;\s*$/, "")};${own}`)
        })
        .onMount(WardMount({ label: p.props.label, writes: p.props.writes })),
    )
    return { id: p.id("subject"), subject, subjectMaybe, subjectMerged }
  },
})

export const Other = Html.component({
  name: "Other",
  props: Schema.Struct({ label: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({
    panel: p.part((b) =>
      b
        .attr("style", "color:red")
        .attr("data-other", p.props.label)
        .onMount(OtherMount({ label: p.props.label, writes: noWrites })),
    ),
  }),
})
