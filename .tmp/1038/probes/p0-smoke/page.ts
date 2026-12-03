// PROTOTYPE, throwaway (#1038 slice 0, P0): the toolchain works, and a headless "ward" whose part
// carries a mount runs on the consumer's own element. Logs, with performance.now():
//   raf          every animation frame (a loop registered first, as Wardic's Clock would be)
//   click        the button's click, in a capture listener on the document (before Effect UI's)
//   update       the consumer's update (a side effect in update, for the probe only)
//   parts        the ward's parts function running
//   mount-start  the ward part's mount body starting (node connected?)
//   args         each value of the mount's `changes` (the first is the current args)
//   mutation     the subject's text changing in the DOM (MutationObserver)
//   mount-end    the mount's Scope closing (node still connected?)
import { Mount, UiSchema } from "@effect/ui"
import { BrowserHost, Html } from "@effect/ui/html"
import { Effect, Layer, Schema, Stream } from "effect"

type Entry = { readonly at: number; readonly ev: string; readonly [k: string]: unknown }
const log: Array<Entry> = []
;(window as any).__log = log
const note = (ev: string, extra: Record<string, unknown> = {}) => log.push({ at: performance.now(), ev, ...extra })

let frames = 0
const tick = (time: number) => {
  frames++
  note("raf", { frame: frames, time })
  if (frames < 400) requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
document.addEventListener("click", (e) => note("click", { target: (e.target as HTMLElement).id }), { capture: true })

// A part written for any element (`p.part((b) => …)`) types its node as `unknown`, so a mount on
// it takes `unknown` and narrows at run time: one annotated `HTMLElement` is refused (TS2769).
const Track = Mount.make("Track", { args: { label: Schema.String } }, (raw: unknown, args, changes) =>
  Effect.gen(function* () {
    const node = raw as HTMLElement
    note("mount-start", { label: args.label, connected: node.isConnected, id: node.id })
    yield* Effect.addFinalizer(() => Effect.sync(() => note("mount-end", { connected: node.isConnected })))
    yield* Stream.runForEach(changes, (a) => Effect.sync(() => note("args", { label: a.label }))).pipe(Effect.forkScoped)
    return yield* Effect.never
  }),
)

const Ward = Html.component({
  name: "Ward",
  props: Schema.Struct({ label: Schema.String }),
  model: Schema.Struct({ n: Schema.Number }),
  message: Schema.Never,
}).make({
  init: () => ({ n: 0 }),
  update: ($) => $.model,
  parts: (p) => {
    note("parts", { label: p.props.label })
    return { subject: p.part((b) => b.onMount(Track({ label: p.props.label }))) }
  },
})

const AppMessage = UiSchema.TaggedEnum({ ClickedNext: {}, ClickedRemove: {} })

const App = Html.component({
  name: "App",
  model: Schema.Struct({ label: Schema.String, shown: Schema.Boolean }),
  message: AppMessage,
}).make({
  init: () => ({ label: "a", shown: true }),
  update: {
    ClickedNext: ($) => {
      note("update", { msg: "ClickedNext" })
      return $.evolve({ label: "b" })
    },
    ClickedRemove: ($) => {
      note("update", { msg: "ClickedRemove" })
      return $.evolve({ shown: false })
    },
  },
  view: (h, model) =>
    h.div(
      h.button.id("next").on("click", AppMessage.ClickedNext()).children("next"),
      h.button.id("remove").on("click", AppMessage.ClickedRemove()).children("remove"),
      model.shown &&
        Ward(h, {
          props: { label: model.label },
          view: (ward) => ward.subject(h.div.id("subject")).children(model.label),
        }),
    ),
})

const app = document.getElementById("app")!
new MutationObserver(() => {
  const subject = document.getElementById("subject")
  note("mutation", { text: subject?.textContent ?? null })
}).observe(app, { subtree: true, childList: true, characterData: true })

Layer.launch(BrowserHost.mount(App, {}, app)).pipe(Effect.runFork)
