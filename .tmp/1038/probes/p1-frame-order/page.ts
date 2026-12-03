// PROTOTYPE, throwaway (#1038 slice 0, P1): frame order. Where a Model change lands relative to
// requestAnimationFrame, for each cause: a click, a Command's result, a Subscription's message, and
// a message from HtmlSubscription.onAnimationFrame (dispatched inside a rAF callback).
//
// Every log entry carries `frame` (how many of the stand-in loop's callbacks have run) and `inside`
// ("mine" while the stand-in loop's callback runs, "eui" while one of Effect UI's rAF callbacks runs,
// "-" otherwise). Events:
//   script-start / script-end / script-microtask / script-timeout   where the first mount lands
//   raf           the stand-in loop (registered before the app starts, as Wardic's Clock would be):
//                 each subject's text and computed opacity, and the args the mount's `changes` saw last
//   raf-late      a second stand-in loop, registered just after Effect UI's first rAF request
//   eui-raf-start / eui-raf-end / eui-raf-microtasks-after   Effect UI's own rAF callbacks (window.rAF
//                 is wrapped after the stand-in loop took the native one)
//   click         a capture click listener on the document (before Effect UI's)
//   update        the consumer's update
//   cmd-start / cmd-end   the Command's body (Effect.sleep 30 ms between)
//   sub-emit      the interval Subscription's Stream emitting
//   parts         the ward's parts function
//   mount-start   the ward part's mount body starting (connected, then writes opacity 0.25); `Track`
//                 reads `changes` in a forked fiber, `TrackDirect` (direct: true) in the body itself
//   changes       each value of the mount's `changes`, with the node's text and data-label read there
//   mutation      MutationObserver (a microtask after the DOM write)
//   paint         PerformanceObserver paint entries (first-paint, first-contentful-paint)
import { Command, Mount, Subscription, UiSchema } from "@effect/ui"
import { BrowserHost, Html, HtmlSubscription } from "@effect/ui/html"
import { Effect, Layer, Schema, Stream } from "effect"

type Entry = { readonly at: number; readonly ev: string; readonly [k: string]: unknown }
const log: Array<Entry> = []
;(window as any).__log = log
let frame = 0
let inside = "-"
const note = (ev: string, extra: Record<string, unknown> = {}) =>
  log.push({ at: Math.round(performance.now() * 10) / 10, ev, frame, inside, ...extra })

note("script-start")

// What the mount's `changes` handler saw last: the stand-in loop reads it each frame.
let lastChange: string | undefined

// The stand-in loop takes the native rAF before anything wraps it, and registers first.
const nativeRaf = window.requestAnimationFrame.bind(window)
// Each subject as "text|computed opacity", or "-" when it isn't in the document.
const subjects = () => {
  const out: Record<string, string> = {}
  for (const id of ["subject", "subject3", "subject2", "subject4"]) {
    const el = document.getElementById(id)
    out[id] = el === null ? "-" : `${el.textContent}|${getComputedStyle(el).opacity}`
  }
  return out
}
const tick = (time: number) => {
  frame++
  inside = "mine"
  nativeRaf(tick)
  note("raf", { time: Math.round(time * 10) / 10, seen: lastChange, subjects: subjects() })
  inside = "-"
}
nativeRaf(tick)

// A second stand-in loop, registered just after Effect UI's first rAF request: it runs after
// Effect UI's callback in each frame, where the first loop runs before it.
let lateStarted = false
const lateTick = (time: number) => {
  inside = "late"
  nativeRaf(lateTick)
  note("raf-late", { time: Math.round(time * 10) / 10, seen: lastChange, text: document.getElementById("subject")?.textContent })
  inside = "-"
}

// Every rAF callback requested after this point (Effect UI's AnimationFrames) is wrapped.
window.requestAnimationFrame = (cb: FrameRequestCallback) => {
  if (!lateStarted) {
    lateStarted = true
    queueMicrotask(() => nativeRaf(lateTick))
  }
  return nativeRaf((time) => {
    const was = inside
    inside = "eui"
    note("eui-raf-start", { time: Math.round(time * 10) / 10 })
    try {
      cb(time)
    } finally {
      note("eui-raf-end")
      inside = was
      queueMicrotask(() => note("eui-raf-microtasks-after"))
    }
  })
}

document.addEventListener("click", (e) => note("click", { target: (e.target as HTMLElement).id }), { capture: true })

new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) note("paint", { name: entry.name, startTime: Math.round(entry.startTime * 10) / 10 })
}).observe({ type: "paint", buffered: true })

const Track = Mount.make("Track", { args: { label: Schema.String } }, (raw: unknown, args, changes) =>
  Effect.gen(function* () {
    const node = raw as HTMLElement
    note("mount-start", { label: args.label, id: node.id, connected: node.isConnected })
    // A starting style written in the mount body.
    node.style.opacity = "0.25"
    yield* Effect.addFinalizer(() => Effect.sync(() => note("mount-end", { id: node.id, connected: node.isConnected })))
    yield* Stream.runForEach(changes, (a) =>
      Effect.sync(() => {
        lastChange = a.label
        note("changes", {
          label: a.label,
          id: node.id,
          domText: node.textContent,
          domAttr: node.getAttribute("data-label"),
          connected: node.isConnected,
        })
      }),
    ).pipe(Effect.forkScoped)
    return yield* Effect.never
  }),
)

// The same, reading `changes` in the body itself instead of in a forked fiber.
const TrackDirect = Mount.make("TrackDirect", { args: { label: Schema.String } }, (raw: unknown, args, changes) =>
  Effect.gen(function* () {
    const node = raw as HTMLElement
    note("mount-start", { label: args.label, id: node.id, connected: node.isConnected, direct: true })
    node.style.opacity = "0.25"
    yield* Effect.addFinalizer(() => Effect.sync(() => note("mount-end", { id: node.id, connected: node.isConnected })))
    yield* Stream.runForEach(changes, (a) =>
      Effect.sync(() => {
        note("changes", { label: a.label, id: node.id, domText: node.textContent, connected: node.isConnected, direct: true })
      }),
    )
    return yield* Effect.never
  }),
)

const Ward = Html.component({
  name: "Ward",
  props: Schema.Struct({ label: Schema.String, direct: Schema.Boolean }),
  model: Schema.Struct({ n: Schema.Number }),
  message: Schema.Never,
}).make({
  init: () => ({ n: 0 }),
  update: ($) => $.model,
  parts: (p) => {
    note("parts", { label: p.props.label })
    return {
      subject: p.part((b) =>
        p.props.direct ? b.onMount(TrackDirect({ label: p.props.label })) : b.onMount(Track({ label: p.props.label }))
      ),
    }
  },
})

const Msg = UiSchema.TaggedEnum({
  ClickedNext: {},
  ClickedCmd: {},
  CompletedDelay: {},
  ClickedSub: {},
  Ticked: {},
  ClickedAnim: {},
  Framed: { delta: Schema.Number },
  ClickedAdd: {},
})

const Delay = Command.make("Delay", {}, () =>
  Effect.gen(function* () {
    note("cmd-start")
    yield* Effect.sleep("30 millis")
    note("cmd-end")
    return Msg.CompletedDelay()
  }),
)

const App = Html.component({
  name: "App",
  model: Schema.Struct({
    label: Schema.String,
    subOn: Schema.Boolean,
    ticks: Schema.Number,
    animating: Schema.Boolean,
    frames: Schema.Number,
    added: Schema.Boolean,
  }),
  message: Msg,
}).make({
  init: () => ({ label: "a", subOn: false, ticks: 0, animating: false, frames: 0, added: false }),
  update: {
    ClickedNext: ($) => {
      note("update", { msg: "ClickedNext" })
      return $.evolve({ label: "b" })
    },
    ClickedCmd: ($) => {
      note("update", { msg: "ClickedCmd" })
      return $.run(Delay.make({}))
    },
    CompletedDelay: ($) => {
      note("update", { msg: "CompletedDelay" })
      return $.evolve({ label: "c" })
    },
    ClickedSub: ($) => {
      note("update", { msg: "ClickedSub" })
      return $.evolve({ subOn: true })
    },
    Ticked: ($) => {
      const ticks = $.model.ticks + 1
      note("update", { msg: "Ticked", ticks })
      return $.evolve({ ticks, label: `t${ticks}`, subOn: ticks < 3 })
    },
    ClickedAnim: ($) => {
      note("update", { msg: "ClickedAnim" })
      return $.evolve({ animating: true })
    },
    Framed: ($, { delta }) => {
      const frames = $.model.frames + 1
      note("update", { msg: "Framed", frames, delta: Math.round(delta * 10) / 10 })
      return $.evolve({ frames, label: `f${frames}`, animating: frames < 3 })
    },
    ClickedAdd: ($) => {
      note("update", { msg: "ClickedAdd" })
      return $.evolve({ added: true })
    },
  },
  subscriptions: ({ model }) => [
    model.subOn &&
      Subscription.make(
        "ticker",
        Stream.tick("40 millis").pipe(
          Stream.drop(1),
          Stream.tap(() => Effect.sync(() => note("sub-emit"))),
          Stream.map(() => Msg.Ticked()),
        ),
      ),
    model.animating && HtmlSubscription.onAnimationFrame((delta) => Msg.Framed({ delta })),
  ],
  view: (h, model) =>
    h.div(
      h.button.id("next").on("click", Msg.ClickedNext()).children("next"),
      h.button.id("cmd").on("click", Msg.ClickedCmd()).children("cmd"),
      h.button.id("sub").on("click", Msg.ClickedSub()).children("sub"),
      h.button.id("anim").on("click", Msg.ClickedAnim()).children("anim"),
      h.button.id("add").on("click", Msg.ClickedAdd()).children("add"),
      Ward(h, {
        key: "one",
        props: { label: model.label, direct: false },
        view: (ward) => ward.subject(h.div.id("subject").attr("data-label", model.label)).children(model.label),
      }),
      Ward(h, {
        key: "three",
        props: { label: "third", direct: true },
        view: (ward) => ward.subject(h.div.id("subject3")).children("third"),
      }),
      model.added &&
        Ward(h, {
          key: "two",
          props: { label: "second", direct: false },
          view: (ward) => ward.subject(h.div.id("subject2")).children("second"),
        }),
      model.added &&
        Ward(h, {
          key: "four",
          props: { label: "fourth", direct: true },
          view: (ward) => ward.subject(h.div.id("subject4")).children("fourth"),
        }),
    ),
})

const app = document.getElementById("app")!
new MutationObserver((records) => {
  const subject = document.getElementById("subject")
  note("mutation", { text: subject?.textContent ?? null, records: records.length })
}).observe(app, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-label"] })

Layer.launch(BrowserHost.mount(App, {}, app)).pipe(Effect.runFork)
queueMicrotask(() => note("script-microtask"))
setTimeout(() => note("script-timeout"), 0)
note("script-end")
