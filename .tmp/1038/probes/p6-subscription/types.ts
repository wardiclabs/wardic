// PROTOTYPE, throwaway (#1038 slice 0, P6 a): where a ward Subscription's requirement shows up in
// the types. Run: `/home/bench/dev/wardic/node_modules/.bin/tsc -p p6-subscription/tsconfig.json`.
//
// Lines marked `EXPECT ERROR` are meant to fail: tsc prints each one's message, which is the
// evidence (a string assigned to a type prints that type). Every other line must pass.
import { Component, Mount, Subscription } from "@effect/ui"
import { BrowserHost, Html } from "@effect/ui/html"
import { Context, Effect, Layer, Schema, Stream } from "effect"

class Tilt extends Context.Service<Tilt, { readonly angle: () => number }>()("probe/Tilt") {
  static readonly layer = Layer.succeed(Tilt, { angle: () => 0 })
}

// The behaviours: a Stream that needs Tilt (and the Subscription's Scope, a framework service).
const behaviours = Stream.fromEffectDrain(
  Effect.gen(function* () {
    const tilt = yield* Tilt
    yield* Effect.addFinalizer(() => Effect.void)
    tilt.angle()
    return yield* Effect.never
  }),
)

const TiltWard = Html.component({
  name: "TiltWard",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({ subject: p.part((b) => b) }),
  subscriptions: () => [Subscription.make("behaviours", behaviours)],
})

// (1) The ward's own requirements.
export const wardR: Component.Headless.Requirements<typeof TiltWard> = "the ward's R" // EXPECT ERROR

const TiltConsumer = Html.component({ name: "TiltConsumer", model: Schema.Struct({}), message: Schema.Never }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => h.div(TiltWard(h, { props: {}, view: (tiltWard) => tiltWard.subject(h.div) })),
})

// (2) The consumer's requirements.
export const consumerR: Component.Requirements<typeof TiltConsumer> = "the consumer's R" // EXPECT ERROR

declare const el: HTMLElement

// (3) Mounting the consumer with nothing providing Tilt.
export const unprovided = Layer.launch(BrowserHost.mount(TiltConsumer, {}, el)).pipe(Effect.runFork) // EXPECT ERROR

// (4) Component.provide on the consumer.
const TiltConsumerLive = Component.provide(TiltConsumer, Tilt.layer)
export const providedOnConsumer = Layer.launch(BrowserHost.mount(TiltConsumerLive, {}, el)).pipe(Effect.runFork)

// (5) The Layer provided at the mount instead.
export const providedAtMount = Layer.launch(BrowserHost.mount(TiltConsumer, {}, el).pipe(Layer.provide(Tilt.layer))).pipe(
  Effect.runFork,
)

// (6) Component.provide on the headless ward itself.
export const TiltWardLive = Component.provide(TiltWard, Tilt.layer) // EXPECT ERROR

// (7) For comparison: a ward whose PART MOUNT (not a Subscription) needs a service. Where does it land?
class Gauge extends Context.Service<Gauge, { readonly read: () => number }>()("probe/Gauge") {}
const UseGauge = Mount.make("UseGauge", {}, (_node: unknown) =>
  Effect.gen(function* () {
    const gauge = yield* Gauge
    gauge.read()
    return yield* Effect.never
  }),
)
const GaugeWard = Html.component({
  name: "GaugeWard",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({ subject: p.part((b) => b.onMount(UseGauge())) }),
})
export const gaugeWardR: Component.Headless.Requirements<typeof GaugeWard> = "the gauge ward's R" // EXPECT ERROR
const GaugeConsumer = Html.component({ name: "GaugeConsumer", model: Schema.Struct({}), message: Schema.Never }).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => h.div(GaugeWard(h, { props: {}, view: (gaugeWard) => gaugeWard.subject(h.div) })),
})
export const gaugeConsumerR: Component.Requirements<typeof GaugeConsumer> = "the gauge consumer's R" // EXPECT ERROR

// (8) Can a Subscription see the instance's id, as `p.id` gives the parts? `$` is { model, props, queries }.
export const IdWard = Html.component({
  name: "IdWard",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({ subject: p.part((b) => b.attr("id", p.id("subject"))) }),
  subscriptions: ($) => [Subscription.make("behaviours", $.id, () => Stream.never)], // EXPECT ERROR
})
