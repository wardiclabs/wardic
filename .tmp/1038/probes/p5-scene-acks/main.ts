// PROTOTYPE, throwaway (#1038 slice 0, P5): must a consumer's Scene acknowledge the mounts its
// headless wards' parts carry? And does a Play see them? Run: `bun p5-scene-acks/main.ts`.
//
// Components:
//   Ward      a headless ward, part `subject` carries the mount `Track({ label })`
//   ListWard  a headless "list" ward, part `row(builder, id)` carries the mount `TrackRow({ id })`
//   Consumer  places one Ward and one ListWard with 3 rows; no mount of its own
//   ConsumerOwn  the same, plus its OWN `onMount(OwnMount())` on a <section>
//
// Every case prints PASS (the Effect succeeded) or FAIL with the error verbatim.
import { Component, Mount, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { HtmlPlay, HtmlScene } from "@effect/ui/html/testing"
import { Locator, Scene, TestHost } from "@effect/ui/testing"
import { Cause, Effect, Exit, Schema } from "effect"

// A long-running mount, as a Wardic Subject mount would be. Bodies never run in a Scene or on
// TestHost, so the body only matters for its type (it ends with `Component.noop`).
const Track = Mount.make("Track", { args: { label: Schema.String } }, (_node: unknown) =>
  Effect.never.pipe(Effect.as(Component.noop)),
)
const TrackRow = Mount.make("TrackRow", { args: { id: Schema.String } }, (_node: unknown) =>
  Effect.never.pipe(Effect.as(Component.noop)),
)
const OwnMount = Mount.make("OwnMount", {}, (_node: unknown) => Effect.never.pipe(Effect.as(Component.noop)))

const Ward = Html.component({
  name: "Ward",
  props: Schema.Struct({ label: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({ subject: p.part((b) => b.onMount(Track({ label: p.props.label }))) }),
})

const ListWard = Html.component({
  name: "ListWard",
  props: Schema.Struct({ rows: Schema.Array(Schema.String) }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  parts: (p) => ({ row: p.part((b, id: string) => b.onMount(TrackRow({ id }))) }),
})

const ConsumerMessage = UiSchema.TaggedEnum({ ClickedNext: {}, ClickedRemove: {} })
const ConsumerModel = Schema.Struct({ label: Schema.String, shown: Schema.Boolean })
const rows = ["r1", "r2", "r3"]

const wards = (h: Html.H<typeof ConsumerMessage.Type>, model: typeof ConsumerModel.Type) => [
  model.shown &&
    Ward(h, {
      props: { label: model.label },
      view: (ward) => ward.subject(h.div.id("subject")).children(model.label),
    }),
  model.shown &&
    ListWard(h, {
      props: { rows },
      view: (listWard) => h.ul(rows.map((id) => listWard.row(h.li.key(id), id).children(id))),
    }),
]

const buttons = (h: Html.H<typeof ConsumerMessage.Type>) => [
  h.button.id("next").on("click", ConsumerMessage.ClickedNext()).children("next"),
  h.button.id("remove").on("click", ConsumerMessage.ClickedRemove()).children("remove"),
]

const Consumer = Html.component({ name: "Consumer", model: ConsumerModel, message: ConsumerMessage }).make({
  init: () => ({ label: "a", shown: true }),
  update: {
    ClickedNext: ($) => $.evolve({ label: "b" }),
    ClickedRemove: ($) => $.evolve({ shown: false }),
  },
  view: (h, model) => h.div(...buttons(h), ...wards(h, model)),
})

const ConsumerOwn = Html.component({ name: "ConsumerOwn", model: ConsumerModel, message: ConsumerMessage }).make({
  init: () => ({ label: "a", shown: true }),
  update: {
    ClickedNext: ($) => $.evolve({ label: "b" }),
    ClickedRemove: ($) => $.evolve({ shown: false }),
  },
  view: (h, model) => h.section.onMount(OwnMount()).children(...buttons(h), ...wards(h, model)),
})

const show = (exit: Exit.Exit<unknown, unknown>): string =>
  Exit.isSuccess(exit) ? "PASS" : "FAIL\n" + Cause.pretty(exit.cause).split("\n").filter((l) => !/^\s+at /.test(l)).join("\n")

const sceneCase = async (name: string, body: Effect.Effect<unknown, unknown, any>) => {
  const exit = await Effect.runPromiseExit(Effect.scoped(body) as Effect.Effect<unknown, unknown, never>)
  console.log(`\n### ${name}\n${show(exit)}`)
}

const playCase = async (name: string, body: Effect.Effect<unknown, unknown, any>) => {
  const exit = await Effect.runPromiseExit(
    body.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<unknown, unknown, never>,
  )
  console.log(`\n### ${name}\n${show(exit)}`)
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------

await sceneCase(
  "S1 Scene(Consumer): make -> click next (message step) -> end; no acknowledgement",
  Effect.gen(function* () {
    const s = yield* Scene.make(Consumer, {})
    // The wards' parts are rendered (the subject <div> and the three <li>s), so their mounts are in the view.
    s.expect(Locator.tag("li")).toHaveCount(3)
      .click("next")
      .expect(Locator.text("b")).toExist()
  }),
)

await sceneCase(
  "S2 Scene(Consumer): expectMount(Track({ label: 'a' })) on the ward's part",
  Effect.gen(function* () {
    const s = yield* Scene.make(Consumer, {})
    s.expectMount(Track({ label: "a" }))
  }),
)

await sceneCase(
  "S3 Scene(Consumer): mounted(TrackRow) on the list ward's rows",
  Effect.gen(function* () {
    const s = yield* Scene.make(Consumer, {})
    s.mounted(TrackRow)
  }),
)

await sceneCase(
  "S4 Scene(Consumer): click remove (drops both wards, their part mounts never acknowledged) -> end",
  Effect.gen(function* () {
    const s = yield* Scene.make(Consumer, {})
    s.click("remove").expect(Locator.tag("li")).toBeAbsent()
  }),
)

await sceneCase(
  "S5 Scene(ConsumerOwn): make -> click next; own OwnMount not acknowledged",
  Effect.gen(function* () {
    const s = yield* Scene.make(ConsumerOwn, {})
    s.click("next")
  }),
)

await sceneCase(
  "S6 Scene(ConsumerOwn): make -> end; own OwnMount not acknowledged, no message step",
  Effect.gen(function* () {
    yield* Scene.make(ConsumerOwn, {})
  }),
)

await sceneCase(
  "S7 Scene(ConsumerOwn): expectMount(OwnMount()) -> click next -> click remove -> end; ward mounts never named",
  Effect.gen(function* () {
    const s = yield* Scene.make(ConsumerOwn, {})
    s.expectMount(OwnMount()).click("next").expect(Locator.text("b")).toExist().click("remove")
  }),
)

await sceneCase(
  "S8 Scene(Ward) itself, a view stand-in: make -> end; Track not acknowledged",
  Effect.gen(function* () {
    yield* Scene.make(Ward, { label: "a" }, { view: (ward, h) => ward.subject(h.el("div")) })
  }),
)

await sceneCase(
  "S9 Scene(Ward) itself: expectMount(Track({ label: 'a' })) -> end",
  Effect.gen(function* () {
    const s = yield* Scene.make(Ward, { label: "a" }, { view: (ward, h) => ward.subject(h.el("div")) })
    s.expectMount(Track({ label: "a" }))
  }),
)

await sceneCase(
  "S10 HtmlScene(ConsumerOwn): expectMount(OwnMount()) -> click next -> end; ward mounts never named (HtmlScene, same rule?)",
  Effect.gen(function* () {
    const s = yield* HtmlScene.make(ConsumerOwn, {})
    s.expectMount(OwnMount()).click("next").expect(Locator.text("b")).toExist()
  }),
)

await sceneCase(
  "S11 HtmlScene(ConsumerOwn): expectMount(TrackRow({ id: 'r1' }))",
  Effect.gen(function* () {
    const s = yield* HtmlScene.make(ConsumerOwn, {})
    s.expectMount(OwnMount()).expectMount(TrackRow({ id: "r1" }))
  }),
)

// ---------------------------------------------------------------------------
// Play
// ---------------------------------------------------------------------------

await playCase(
  "P1 Play(ConsumerOwn): click next -> click remove -> end; nothing answered",
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(ConsumerOwn, {})
    yield* play.click("next")
    yield* play.expect(Locator.text("b")).toExist()
    yield* play.click("remove")
  }),
)

await playCase(
  "P2 Play(ConsumerOwn): expectMount(Track({ label: 'a' })), click next, expectMount(Track({ label: 'b' }))",
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(ConsumerOwn, {})
    yield* play.expectMount(Track({ label: "a" }))
    yield* play.click("next")
    yield* play.expectMount(Track({ label: "b" }))
  }),
)

await playCase(
  "P3 Play(ConsumerOwn): expectMount(TrackRow({ id: 'r2' }))",
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(ConsumerOwn, {})
    yield* play.expectMount(TrackRow({ id: "r2" }))
  }),
)

await playCase(
  "P4 Play(ConsumerOwn): mounted(TrackRow) with 3 rows live (expect: several match, listed)",
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(ConsumerOwn, {})
    yield* play.mounted(TrackRow)
  }),
)

await playCase(
  "P5 Play(ConsumerOwn): mounted(Locator.text('r2'), TrackRow); mounted(Track); mounted(OwnMount)",
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(ConsumerOwn, {})
    yield* play.mounted(Locator.text("r2"), TrackRow)
    yield* play.mounted(Track)
    yield* play.mounted(OwnMount)
  }),
)

await playCase(
  "P6 Play(ConsumerOwn): expectMount(Track({ label: 'zzz' })) (wrong args: lists the live mounts)",
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(ConsumerOwn, {})
    yield* play.expectMount(Track({ label: "zzz" }))
  }),
)
