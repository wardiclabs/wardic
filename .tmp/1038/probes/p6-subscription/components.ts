// PROTOTYPE, throwaway (#1038 slice 0, P6): a headless "ward" whose behaviours run from a
// Subscription of the ward, beside a part mount that hands over the Subject element. Shared by
// page.ts (Chromium, `node run.mjs p6-subscription`) and server.ts (`bun p6-subscription/server.ts`).
//
// Logs (globalThis.__log, performance.now()):
//   tilt-build / tilt-release           the Tilt service's Layer (the behaviours' R)
//   registry-build / registry-release   the Registry service's Layer (what (e) shares through)
//   ward-init                           the ward's init (with the token it makes)
//   ward-subscriptions-fn               the ward's `subscriptions` function being called
//   sub-start / sub-tick / sub-end      the "behaviours" Subscription's Stream: started, every
//                                       100 ms while it runs, its Scope closing
//   mount-start / args / mount-end      the subject part's mount on the element
//   consumer-update                     the consumer's update (the message)
import { Component, Mount, Subscription, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { Context, Effect, Layer, Schema, Stream } from "effect"

type Entry = { readonly at: number; readonly ev: string; readonly [k: string]: unknown }
const g = globalThis as unknown as { __log?: Array<Entry> }
export const log: Array<Entry> = (g.__log ??= [])
export const note = (ev: string, extra: Record<string, unknown> = {}) =>
  log.push({ at: Math.round(performance.now() * 10) / 10, ev, ...extra })

const describe = (node: unknown) => {
  const el = node as { readonly id?: string; readonly tagName?: string; readonly isConnected?: boolean } | undefined
  if (el === undefined) return null
  return `${el.tagName?.toLowerCase()}#${el.id} connected=${el.isConnected}`
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

let tiltBuilds = 0
export class Tilt extends Context.Service<Tilt, { readonly id: string; readonly angle: () => number }>()(
  "probe/Tilt",
) {
  static readonly layer = Layer.effect(
    Tilt,
    Effect.gen(function* () {
      const id = `tilt-${++tiltBuilds}`
      note("tilt-build", { id })
      yield* Effect.addFinalizer(() => Effect.sync(() => note("tilt-release", { id })))
      return { id, angle: () => 0 }
    }),
  )
}

// One place the mount (which has the element) and the Subscription (which has the services) can
// both reach: keyed by an identity both see.
let registryBuilds = 0
export class Registry extends Context.Service<
  Registry,
  {
    readonly id: string
    readonly attach: (key: string, node: unknown) => void
    readonly detach: (key: string, node: unknown) => void
    readonly current: (key: string) => unknown
  }
>()("probe/Registry") {
  static readonly layer = Layer.effect(
    Registry,
    Effect.gen(function* () {
      const id = `registry-${++registryBuilds}`
      note("registry-build", { id })
      yield* Effect.addFinalizer(() => Effect.sync(() => note("registry-release", { id })))
      const elements = new Map<string, unknown>()
      return {
        id,
        attach: (key, node) => {
          elements.set(key, node)
        },
        detach: (key, node) => {
          if (elements.get(key) === node) elements.delete(key)
        },
        current: (key) => elements.get(key),
      }
    }),
  )
}

// ---------------------------------------------------------------------------
// The ward
// ---------------------------------------------------------------------------

// The part's mount: hands the element over (registers it under the instance's token).
export const Track = Mount.make(
  "Track",
  { args: { label: Schema.String, pid: Schema.String, token: Schema.String } },
  (raw: unknown, args, changes) =>
    Effect.gen(function* () {
      const registry = yield* Registry
      const tilt = yield* Tilt
      note("mount-start", {
        label: args.label,
        node: describe(raw),
        pid: args.pid,
        token: args.token,
        registry: registry.id,
        tilt: tilt.id,
      })
      registry.attach(args.token, raw)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          note("mount-end", { node: describe(raw) })
          registry.detach(args.token, raw)
        }),
      )
      yield* Stream.runForEach(changes, (a) => Effect.sync(() => note("args", { ...a }))).pipe(Effect.forkScoped)
      return yield* Effect.never
    }),
)

// The behaviours: an Effect that runs once per ward, in the Subscription's Scope, needing Tilt.
export const behaviours = (label: string, token: string) =>
  Stream.fromEffectDrain(
    Effect.gen(function* () {
      const tilt = yield* Tilt
      const registry = yield* Registry
      note("sub-start", { label, token, tilt: tilt.id, registry: registry.id, element: describe(registry.current(token)) })
      yield* Effect.addFinalizer(() => Effect.sync(() => note("sub-end", { label, token })))
      let n = 0
      yield* Effect.forkScoped(
        Effect.forever(
          Effect.gen(function* () {
            yield* Effect.sleep("100 millis")
            n++
            note("sub-tick", { n, element: describe(registry.current(token)) })
          }),
        ),
      )
      return yield* Effect.never
    }),
  )

let tokens = 0
export const Ward = Html.component({
  name: "Ward",
  props: Schema.Struct({ label: Schema.String }),
  model: Schema.Struct({ token: Schema.String }),
  message: Schema.Never,
}).make({
  init: ($) => {
    const token = `t${++tokens}`
    note("ward-init", { label: $.props.label, token })
    return { token }
  },
  update: ($) => $.model,
  parts: (p, model) => ({
    subject: p.part((b) => b.onMount(Track({ label: p.props.label, pid: p.id("subject"), token: model.token }))),
  }),
  subscriptions: ($) => {
    note("ward-subscriptions-fn", { label: $.props.label, token: $.model.token })
    return [
      Subscription.make("behaviours", [$.props.label, $.model.token], ([label, token]) => behaviours(label, token)),
    ]
  },
})

// ---------------------------------------------------------------------------
// The consumer
// ---------------------------------------------------------------------------

export const ConsumerMessage = UiSchema.TaggedEnum({
  ClickedRerender: {},
  ClickedSwapKey: {},
  ClickedSwapTag: {},
  ClickedDetach: {},
  ClickedReattach: {},
  ClickedRemove: {},
})

const ConsumerModel = Schema.Struct({
  count: Schema.Number,
  elKey: Schema.Number,
  form: Schema.String, // "div" | "section" | "none"
  shown: Schema.Boolean,
})

const noted = <A>(msg: string, a: A): A => {
  note("consumer-update", { msg })
  return a
}

export const ConsumerNoDeps = Html.component({
  name: "Consumer",
  model: ConsumerModel,
  message: ConsumerMessage,
}).make({
  init: () => ({ count: 0, elKey: 0, form: "div", shown: true }),
  update: {
    ClickedRerender: ($) => noted("ClickedRerender", $.evolve({ count: (n) => n + 1 })),
    ClickedSwapKey: ($) => noted("ClickedSwapKey", $.evolve({ elKey: (n) => n + 1 })),
    ClickedSwapTag: ($) => noted("ClickedSwapTag", $.evolve({ form: "section" })),
    ClickedDetach: ($) => noted("ClickedDetach", $.evolve({ form: "none" })),
    ClickedReattach: ($) => noted("ClickedReattach", $.evolve({ form: "div" })),
    ClickedRemove: ($) => noted("ClickedRemove", $.evolve({ shown: false })),
  },
  view: (h, model) =>
    h.div(
      h.button.id("rerender").on("click", ConsumerMessage.ClickedRerender()).children("rerender"),
      h.button.id("swap-key").on("click", ConsumerMessage.ClickedSwapKey()).children("swap key"),
      h.button.id("swap-tag").on("click", ConsumerMessage.ClickedSwapTag()).children("swap tag"),
      h.button.id("detach").on("click", ConsumerMessage.ClickedDetach()).children("detach"),
      h.button.id("reattach").on("click", ConsumerMessage.ClickedReattach()).children("reattach"),
      h.button.id("remove").on("click", ConsumerMessage.ClickedRemove()).children("remove"),
      model.shown &&
        Ward(h, {
          key: "w1",
          props: { label: "w1" },
          view: (ward) =>
            model.form === "none"
              ? h.p.id("placeholder").children("no subject")
              : model.form === "section"
                ? ward.subject(h.section.id("subject-section")).children(`section ${model.count}`)
                : ward
                    .subject(h.div.key(`k${model.elKey}`).id(`subject-k${model.elKey}`))
                    .children(`div ${model.count}`),
        }),
    ),
})

export const Consumer = Component.provide(ConsumerNoDeps, [Tilt.layer, Registry.layer])
