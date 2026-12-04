// PROTOTYPE, throwaway (#1038, P3 on Effect-TS/effect main at fcf6af9, wrapped host): as p3-effect-main, but mounted with `Renderer.mount` on a host that wraps the one `BrowserHost.layer` provides. The wrapper logs `host-before` (the DOM) on its first write of each flush, and `host-commit` after the inner commit. A keyed list of 5 rows, each
// a `Card` ward (headless) placed by the consumer, whose `subject` part (the li) carries the `Track`
// mount and whose `inner` part (a span in the li) carries the `Early` mount (`beforeCommit: true`).
// The consumer's Model changes: rotate (click), reverse (keydown), remove "c" (click), insert "z" at
// the front (click). Each update also issues the `Measure` Command.
//
// Every entry that says `dom` carries the list as the DOM has it at that moment: each row as
// `id@top` in DOM order, top in px from the list's top (rows are 40 px). Compare it with the
// capture listener's (before anything) and the next rAF's (after the flush).
//
// Events, each a candidate point for reading boxes before the DOM patch:
//   cap-pointerdown / cap-click / cap-keydown   capture listeners on the document (5)
//   update               the consumer's update
//   cmd-start / cmd-after-yield   the consumer's Command body, before and after its first yield (4)
//   subs-fn              the ward's `subscriptions` function (called on a props change)
//   sub-build / sub-final the ward's Subscription keyed on [id, index]: its builder, its finalizer (2)
//   parts                the ward's `parts` function, with its own row's top from the node its mount
//                        stored (1)
//   track-start / track-changes / track-end   the subject part's mount (normal) (6 for the end)
//   early-start / early-changes / early-end   the inner part's mount (beforeCommit) (3)
//   slow-update / slow-view / slow-flush      Renderer.slowPhases' onSlow, every budget 0 (7)
//   log-*                a MessageLog provided at the mount, entries as recorded (7)
//   raf                  the stand-in loop, for 2 frames after each action
import { Command, Component, MessageLog, Mount, Renderer, Subscription, UiSchema } from "effect/ui"
import { BrowserHost, Html } from "effect/ui/html"
import { Effect, Layer, Schema, Stream } from "effect"

type Entry = { readonly at: number; readonly ev: string; readonly [k: string]: unknown }
const log: Array<Entry> = []
;(window as any).__log = log
let frame = 0
const note = (ev: string, extra: Record<string, unknown> = {}) =>
  log.push({ at: Math.round(performance.now() * 10) / 10, ev, frame, ...extra })

// The list as the DOM has it now: `id@top` in DOM order.
const snap = (): string => {
  const list = document.getElementById("list")
  if (list === null) return "(no list)"
  const top = list.getBoundingClientRect().top
  const out: Array<string> = []
  for (const li of Array.from(list.children)) {
    out.push(`${li.getAttribute("data-id")}@${Math.round(li.getBoundingClientRect().top - top)}`)
  }
  return out.join(" ")
}
// The row's own top, relative to the list.
const topOf = (node: HTMLElement | undefined): string => {
  const list = document.getElementById("list")
  if (node === undefined || list === null) return "none"
  return `${Math.round(node.getBoundingClientRect().top - list.getBoundingClientRect().top)}${node.isConnected ? "" : " (detached)"}`
}

const spin = (ms: number) => {
  const until = performance.now() + ms
  while (performance.now() < until) {}
}

// The stand-in loop: logs the DOM for two frames after each action.
let armed = 0
const tick = (time: number) => {
  frame++
  requestAnimationFrame(tick)
  if (armed > 0) {
    armed--
    note("raf", { time: Math.round(time * 10) / 10, dom: snap() })
  }
}
requestAnimationFrame(tick)
for (const type of ["pointerdown", "click", "keydown"] as const) {
  document.addEventListener(
    type,
    (e) => {
      armed = 2
      note(`cap-${type}`, { target: (e.target as HTMLElement).id, dom: snap() })
    },
    { capture: true },
  )
}

// What a ward's mount stores so its parts can find its node: id → li.
const nodes = new Map<string, HTMLElement>()

const RowArgs = { id: Schema.String, index: Schema.Number }

const Track = Mount.make("Track", { args: RowArgs }, (raw: unknown, args, changes) =>
  Effect.gen(function* () {
    const node = raw as HTMLElement
    nodes.set(args.id, node)
    note("track-start", { id: args.id, index: args.index, connected: node.isConnected, own: topOf(node), dom: snap() })
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => note("track-end", { id: args.id, connected: node.isConnected, own: topOf(node), dom: snap() })),
    )
    yield* Stream.runForEach(changes, (a) =>
      Effect.sync(() => note("track-changes", { id: a.id, index: a.index, own: topOf(node), dom: snap() })),
    )
    return yield* Effect.never
  }),
)

const Early = Mount.make("Early", { args: RowArgs, beforeCommit: true }, (raw: unknown, args, changes) =>
  Effect.gen(function* () {
    const node = raw as HTMLElement
    note("early-start", { id: args.id, index: args.index, connected: node.isConnected, dom: snap() })
    // A `beforeCommit` body must require nothing (Mount.ts:124), so no `Effect.addFinalizer`
    // (Scope): the end is logged by `ensuring` when the mount's fiber is interrupted.
    yield* Stream.runForEach(changes, (a) =>
      Effect.sync(() => note("early-changes", { id: a.id, index: a.index, dom: snap() })),
    )
    return yield* Effect.never
  }).pipe(Effect.ensuring(Effect.suspend(() => Effect.sync(() => note("early-end", { id: args.id, dom: snap() }))))),
)

const CardMsg = UiSchema.TaggedEnum({
  Noted: {},
  Moved: { id: Schema.String, from: Schema.Number, to: Schema.Number },
})

// The ward's own Command from its `onPropsChange` message: what a ward could measure with
// on main, if a prop change were enough to tell it the DOM is about to move.
const PropsMeasure = Command.make("PropsMeasure", { args: { id: Schema.String } }, ({ id }) =>
  Effect.gen(function* () {
    const node = nodes.get(id)
    note("pcmd-start", { id, own: topOf(node), dom: snap() })
    yield* Effect.yieldNow
    note("pcmd-after-yield", { id, own: topOf(node), dom: snap() })
    return Component.noop
  }),
)

const Card = Html.component({
  name: "Card",
  props: Schema.Struct(RowArgs),
  model: Schema.Struct({ n: Schema.Number }),
  message: CardMsg,
}).make({
  init: () => ({ n: 0 }),
  onPropsChange: (props, previous) => CardMsg.Moved({ id: props.id, from: previous.index, to: props.index }),
  update: {
    Noted: ($) => $.model,
    Moved: ($, msg) => {
      note("props-update", { id: msg.id, from: msg.from, to: msg.to, own: topOf(nodes.get(msg.id)), dom: snap() })
      return $.evolve({ n: $.model.n + 1 }).run(PropsMeasure.make({ id: msg.id }))
    },
  },
  subscriptions: ({ props }) => {
    note("subs-fn", { id: props.id, index: props.index, dom: snap() })
    return [
      Subscription.make("pos", [props.id, props.index], ([id, index]) => {
        note("sub-build", { id, index, dom: snap() })
        return Stream.never.pipe(
          Stream.ensuring(Effect.sync(() => note("sub-final", { id, index, dom: snap() }))),
        )
      }),
    ]
  },
  parts: (p) => {
    note("parts", { id: p.props.id, index: p.props.index, own: topOf(nodes.get(p.props.id)), dom: snap() })
    const args = { id: p.props.id, index: p.props.index }
    return {
      subject: p.part((b) => b.onMount(Track(args))),
      inner: p.part((b) => b.onMount(Early(args))),
    }
  },
})

const Msg = UiSchema.TaggedEnum({
  ClickedRotate: {},
  PressedReverse: {},
  ClickedRemove: {},
  ClickedInsert: {},
})

const Measure = Command.make("Measure", { args: { why: Schema.String } }, ({ why }) =>
  Effect.gen(function* () {
    note("cmd-start", { why, dom: snap() })
    yield* Effect.yieldNow
    note("cmd-after-yield", { why, dom: snap() })
    return Component.noop
  }),
)

const List = Html.component({
  name: "List",
  model: Schema.Struct({ order: Schema.Array(Schema.String) }),
  message: Msg,
}).make({
  init: () => ({ order: ["a", "b", "c", "d", "e"] }),
  update: {
    ClickedRotate: ($) => {
      note("update", { msg: "ClickedRotate", dom: snap() })
      spin(0.3)
      const order = $.model.order
      return $.evolve({ order: [order[order.length - 1]!, ...order.slice(0, -1)] }).run(Measure.make({ why: "rotate" }))
    },
    PressedReverse: ($) => {
      note("update", { msg: "PressedReverse", dom: snap() })
      spin(0.3)
      return $.evolve({ order: [...$.model.order].reverse() }).run(Measure.make({ why: "reverse" }))
    },
    ClickedRemove: ($) => {
      note("update", { msg: "ClickedRemove", dom: snap() })
      spin(0.3)
      return $.evolve({ order: $.model.order.filter((id) => id !== "c") }).run(Measure.make({ why: "remove" }))
    },
    ClickedInsert: ($) => {
      note("update", { msg: "ClickedInsert", dom: snap() })
      spin(0.3)
      return $.evolve({ order: ["z", ...$.model.order] }).run(Measure.make({ why: "insert" }))
    },
  },
  view: (h, model) => {
    // Long enough that slowPhases' coarse clock sees the view take more than its 0 budget.
    spin(0.3)
    return h.div(
      h.button.id("rotate").on("click", Msg.ClickedRotate()).children("rotate"),
      h.button
        .id("keys")
        .on("keydown", ({ key }) => (key === "r" ? Msg.PressedReverse() : undefined))
        .children("keys"),
      h.button.id("remove").on("click", Msg.ClickedRemove()).children("remove"),
      h.button.id("insert").on("click", Msg.ClickedInsert()).children("insert"),
      h.ul
        .id("list")
        .style({ margin: "0", padding: "0", listStyle: "none" })
        .children(
          ...model.order.map((id, index) =>
            Card(h, {
              key: id,
              props: { id, index },
              view: (card) =>
                card
                  .subject(h.li.attr("data-id", id).style({ display: "block", height: "40px", margin: "0" }))
                  .children(card.inner(h.span).children(id)),
            }),
          ),
        ),
    )
  },
})

const SlowPhases = Renderer.slowPhases({
  update: "0 millis",
  view: "0 millis",
  flush: "0 millis",
  onSlow: (slow) =>
    note(`slow-${slow.phase}`, { component: slow.phase === "flush" ? "-" : slow.component, dom: snap() }),
})

const tags = new Set(["Update", "PropsChanged", "SubscriptionStarted", "SubscriptionStopped", "MountStarted", "MountEnded"])
const Log = Layer.succeed(MessageLog.MessageLog, {
  enabled: true,
  record: (entry: MessageLog.Entry) => {
    if (!tags.has(entry._tag)) return
    note(`log-${entry._tag}`, { path: (entry as { readonly path?: string }).path, dom: snap() })
  },
})

// The wrapper: every method passes through. The first one that can write, in each flush, reads the
// DOM first (`host-before`); `commit` reads it after the inner host's commit (`host-commit`).
const reads = new Set(["parentOf", "nextOf", "fits", "visible", "normalizeAttrs"])
const wrap = <N>(inner: Renderer.Host<N>): Renderer.Host<N> => {
  let open = false
  const out: Record<string, unknown> = { ...inner }
  for (const [name, value] of Object.entries(inner)) {
    if (typeof value !== "function" || reads.has(name) || name === "commit") continue
    out[name] = (...args: Array<unknown>) => {
      if (!open) {
        open = true
        note("host-before", { first: name, dom: snap() })
      }
      return (value as (...a: Array<unknown>) => unknown).apply(inner, args)
    }
  }
  out.commit = () => {
    inner.commit?.()
    if (open) {
      open = false
      note("host-commit", { dom: snap() })
    }
  }
  note("host-keys", { keys: Object.keys(inner).join(" ") })
  return out as unknown as Renderer.Host<N>
}

const Wrapped = Layer.effect(
  Renderer.Renderer,
  Effect.gen(function* () {
    const { host } = yield* Renderer.Renderer
    return { host: wrap(host) }
  }),
)

const app = document.getElementById("app")!
const Main = Layer.effectDiscard(Renderer.mount(List, {}, app)).pipe(
  Layer.provide([SlowPhases, Log]),
  Layer.provide(Wrapped),
  Layer.provide(BrowserHost.layer()),
)
Layer.launch(Main).pipe(Effect.runFork)
