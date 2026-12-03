// PROTOTYPE, throwaway (#1038 slice 0, P7): what a ward costs as an Effect UI headless component,
// at N rows. Three cells, one page each (window.__start(cell, n)):
//   plain   N `h.li` rows, no ward (the baseline)
//   mount   N `h.li` rows, each with the same mount as a ward's part, and no headless component
//   single  N single wards: N headless instances, each `Ward(h, { key, view: (w) => w.subject(h.li) })`
//   list    one headless list ward, its N rows its parts: `list.row(h.li, item)`
// Each ward part carries a mount shaped as Wardic's would be: it registers its node in a map and
// ends with Component.noop; its finalizer removes it when the element goes (no parked fiber).
// Measured by the driver: mount time (start → every mount registered → next frame), retained heap
// after GC (CDP), and one consumer re-render that changes nothing the wards read (a headless child
// re-renders whenever its consumer does), timed from the click to the next frame.
import { Component, Mount, UiSchema } from "@effect/ui"
import { BrowserHost, Html } from "@effect/ui/html"
import { Effect, Layer, Schema } from "effect"

const registered = new Map<string, unknown>()
;(window as any).__registered = registered

const Register = Mount.make("Register", { args: { id: Schema.String } }, (node: unknown, args) =>
  Effect.gen(function* () {
    registered.set(args.id, node)
    yield* Effect.addFinalizer(() => Effect.sync(() => registered.delete(args.id)))
    return Component.noop
  }),
)

const Ward = Html.component({
  name: "Ward",
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Struct({ hovering: Schema.Boolean }),
  message: Schema.Never,
}).make({
  init: () => ({ hovering: false }),
  update: ($) => $.model,
  parts: (p, model) => ({
    hovering: model.hovering,
    subject: p.part((b) => b.onMount(Register({ id: p.props.id }))),
  }),
})

const WardList = Html.component({
  name: "WardList",
  props: Schema.Struct({ ids: Schema.Array(Schema.String) }),
  model: Schema.Struct({ hovered: Schema.NullOr(Schema.String) }),
  message: Schema.Never,
}).make({
  init: () => ({ hovered: null }),
  update: ($) => $.model,
  parts: (p, model) => ({
    rows: p.props.ids,
    hovered: model.hovered,
    row: p.part((b, id: string) => b.onMount(Register({ id }))),
  }),
})

const Message = UiSchema.TaggedEnum({ ClickedTick: {} })
const Model = Schema.Struct({ ticks: Schema.Number })

const makeApp = (cell: string, ids: ReadonlyArray<string>) =>
  Html.component({ name: "Bench", model: Model, message: Message }).make({
    init: () => ({ ticks: 0 }),
    update: { ClickedTick: ($) => $.evolve({ ticks: (n) => n + 1 }) },
    view: (h, model) =>
      h.div(
        h.button.id("tick").on("click", Message.ClickedTick()).children(`tick ${model.ticks}`),
        cell === "plain"
          ? h.ul(...ids.map((id) => h.li.key(id).children(id)))
          : cell === "mount"
            ? h.ul(...ids.map((id) => h.li.key(id).onMount(Register({ id })).children(id)))
          : cell === "single"
            ? h.ul(...ids.map((id) => Ward(h, { key: id, props: { id }, view: (ward) => ward.subject(h.li).children(id) })))
            : WardList(h, {
                props: { ids },
                view: (list) => h.ul(...list.rows.map((id) => list.row(h.li.key(id), id).children(id))),
              }),
      ),
  })

// Mount time: from the launch to the later of "the N rows are in the DOM" (a MutationObserver,
// whose callback runs right after the mutation's task) and "the N mounts have registered".
let regAt = 0
let expected = 0
const registerSet = registered.set.bind(registered)
registered.set = (k, v) => {
  registerSet(k, v)
  if (registered.size === expected) regAt = performance.now()
  return registered
}

;(window as any).__start = (cell: string, n: number) =>
  new Promise<{ mountMs: number; registered: number }>((resolve) => {
    const ids = Array.from({ length: n }, (_, i) => `r${i}`)
    expected = cell === "plain" ? 0 : n
    const app = document.getElementById("app")!
    let domAt = 0
    const observer = new MutationObserver(() => {
      if (domAt === 0 && app.querySelectorAll("li").length === n) domAt = performance.now()
    })
    observer.observe(app, { subtree: true, childList: true })
    const t0 = performance.now()
    Layer.launch(BrowserHost.mount(makeApp(cell, ids), {}, app)).pipe(Effect.runFork)
    const wait = () => {
      if (domAt > 0 && (expected === 0 || regAt > 0)) {
        observer.disconnect()
        resolve({ mountMs: Math.max(domAt, regAt) - t0, registered: registered.size })
      } else setTimeout(wait, 1)
    }
    wait()
  })

// One consumer re-render: from the click to a timer that runs after Effect UI's microtask flush.
;(window as any).__tick = () =>
  new Promise<number>((resolve, reject) => {
    const button = document.getElementById("tick") as HTMLButtonElement
    const before = button.textContent
    const t0 = performance.now()
    button.click()
    setTimeout(() => {
      const ms = performance.now() - t0
      if (button.textContent === before) reject(new Error("the flush hadn't landed"))
      else resolve(ms)
    }, 0)
  })

;(window as any).__log = []
