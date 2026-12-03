// PROTOTYPE, throwaway (#1038 slice 0, P9): Wardic's Refresh frames from Effect UI's AnimationFrames
// (Q40). One page per cell and mode, `?mode=rules|cold|cost&cell=dom|eui[&n=1000]`:
//   cell=dom  core's Clock over dom's own source (`DomClock.layer`: rAF itself, internal/clock.ts:25-48)
//   cell=eui  core's Clock over `fromAnimationFrames(AnimationFrames)` (adapter.ts), the AnimationFrames
//             read inside a Mount of an Effect UI app mounted with BrowserHost
//   cell=eui-tl  the same, with `frameTime: () => document.timeline.currentTime` (rule 3 across chains)
// Everything else is the same in both cells: the same Effect UI app is mounted in both (the elements are
// its), the Wardic Environment is DomLive's composition (dom index.ts:115-133) with only its Clock layer
// swapped, the provider is built as Foldkit's (foldkit internal/services.ts:368-380), and `animate` is
// dom's imperative one (unstable/Imperative.ts `scopedAnimate`).
//   rules  the source's three rules, driven directly (no Clock)
//   cold   a Cold start, a warm Retarget and the gate's own frames, through Wardic's `animate` and gate,
//          the source traced (each ask, run and cancel, labelled gate or clock)
//   cost   1,000 elements animating `x` and `opacity`; the driver samples the frames
import * as inst from "./instruments.ts"
import { Component, Mount } from "@effect/ui"
import { BrowserHost, Html, HtmlSubscription } from "@effect/ui/html"
import * as Clock from "@wardic/core/Clock"
import * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as FrameLoop from "@wardic/core/FrameLoop"
import * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import type * as Imperative from "@wardic/core/unstable/Imperative"
import * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as DomAnnouncer from "@wardic/dom/DomAnnouncer"
import * as DomClock from "@wardic/dom/DomClock"
import * as DomDefaultTransition from "@wardic/dom/DomDefaultTransition"
import * as DomInterpolators from "@wardic/dom/DomInterpolators"
import * as DomPositionalKeys from "@wardic/dom/DomPositionalKeys"
import * as DomProbe from "@wardic/dom/DomProbe"
import * as DomRenderer from "@wardic/dom/DomRenderer"
import * as FlushGate from "@wardic/dom/FlushGate"
import * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import * as DomImperative from "@wardic/dom/unstable/Imperative"
import { Context, Effect, Layer, Schema, Scope } from "effect"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { fromAnimationFrames } from "./adapter.ts"

const params = new URLSearchParams(location.search)
const mode = params.get("mode")
const cell = params.get("cell") ?? "dom"
const n = Number(params.get("n") ?? "1000")

type Entry = Record<string, unknown>
const log: Array<Entry> = []
const w = window as any
w.__log = log
const r1 = (x: number): number => Math.round(x * 10) / 10
const note = (ev: string, extra: Entry = {}): void => {
  log.push({ at: r1(performance.now()), frame: inst.state.index, ev, ...extra })
}

// ---- The Effect UI app: the elements, and a Mount that reads AnimationFrames from its context ----

let grabbed: (frames: HtmlSubscription.AnimationFrames) => void = () => {}
const framesReady = new Promise<HtmlSubscription.AnimationFrames>((resolve) => {
  grabbed = resolve
})
const Grab = Mount.make("Grab", { args: {} }, (_node: unknown) =>
  Effect.gen(function* () {
    grabbed(yield* HtmlSubscription.AnimationFrames)
    return Component.noop
  }),
)

const ids = mode === "cost" ? Array.from({ length: n }, (_, i) => `b${i}`) : ["a", "b", "c"]
const App = Html.component({ name: "P9", model: Schema.Struct({ n: Schema.Number }), message: Schema.Never }).make({
  init: () => ({ n: 0 }),
  update: ($) => $.model,
  view: (h) =>
    h.div
      .id("root")
      .onMount(Grab({}))
      .children(...ids.map((id) => (mode === "cost" ? h.div.key(id).class("b") : h.div.key(id).id(id).class("s")))),
})
if (mode !== null) Layer.launch(BrowserHost.mount(App, {}, document.getElementById("app")!)).pipe(Effect.runFork)

// ---- The two cells' sources ----

/** AnimationFrames with its listens and offs counted. */
const listens = { listen: 0, off: 0 }
const counted = (frames: HtmlSubscription.AnimationFrames): HtmlSubscription.AnimationFrames => ({
  now: frames.now,
  listen: (listener) => {
    listens.listen++
    const off = frames.listen(listener)
    return () => {
      listens.off++
      off()
    }
  },
})

/** dom's own source, as `DomClock.layer` provides it (its Clock unused and idle). */
const domSource = (): Promise<RefreshFrameSource.Shape> =>
  Effect.runPromise(
    Effect.gen(function* () {
      const scope = yield* Scope.make()
      const context = yield* Layer.buildWithScope(DomClock.layer, scope)
      return Context.get(context, RefreshFrameSource.RefreshFrameSource)
    }),
  )

/** BrowserHost's frame time for the adapter's `frameTime`: the timeline's, which a browser sets to the frame's rAF timestamp before its callbacks. */
const timelineTime = (): number => (document.timeline.currentTime as number | null) ?? 0

const sourceOf = async (): Promise<RefreshFrameSource.Shape> => {
  if (cell === "eui") return fromAnimationFrames(counted(await framesReady))
  if (cell === "eui-tl") return fromAnimationFrames(counted(await framesReady), { frameTime: timelineTime })
  if (cell === "eui-tl2") return fromAnimationFrames(counted(await framesReady), { frameTime: timelineTime, sinceLast: true })
  if (cell === "eui-tl3") return fromAnimationFrames(counted(await framesReady), { frameTime: timelineTime, sinceLast: true, against: "stamp" })
  if (cell === "eui-ev")
    return fromAnimationFrames(counted(await framesReady), { frameTime: timelineTime, sinceLast: true, against: "stamp", inEvent: () => (window as { event?: Event }).event !== undefined })
  return domSource()
}

// ---- The Wardic provider: DomLive's composition, the Clock layer given ----

const envWith = (clock: Layer.Layer<Clock.Clock | RefreshFrameSource.RefreshFrameSource>) =>
  FrameLoop.layer.pipe(
    Layer.provide(Layer.succeed(Clock.LateFrames, { ranAfter: 25 })),
    Layer.provideMerge(
      Layer.mergeAll(clock, DomRenderer.layer, DomProbe.layer, DomInterpolators.layer, DomPositionalKeys.layer, DomDefaultTransition.layer, DomAnnouncer.layer),
    ),
    Layer.provideMerge(AtomRegistry.layer),
  )

const clockOver = (source: RefreshFrameSource.Shape) => Clock.layer.pipe(Layer.provideMerge(RefreshFrameSource.layer(source)))

const makeAnimate = async (clock: Layer.Layer<Clock.Clock | RefreshFrameSource.RefreshFrameSource>) => {
  const built = await Effect.runPromise(
    Effect.gen(function* () {
      const scope = yield* Scope.make()
      const layer = FlushGate.layer({ batch: (apply) => apply() }).pipe(Layer.provideMerge(envWith(clock)))
      const context = yield* Layer.buildWithScope(layer, scope)
      const runner = yield* Effect.provideContext(WardicServices.makeRunner<WardicServices.WardicServices>(), Context.add(context, Scope.Scope, scope))
      return { context, runner }
    }),
  )
  const gate = Context.get(built.context, FlushGate.FlushGate)
  const env: Imperative.AnimateEnv = {
    runtime: built.runner,
    gate,
    reducedMotion: () => false,
    skipAnimations: () => false,
    positionalKeys: Context.get(built.context, ReducedMotion.PositionalKeys),
    defaultTransition: Context.get(built.context, DefaultTransition.DefaultTransition),
    ...ElementSetup.valueReadsOf({ ownValues: undefined, measuredPairs: undefined, variableValues: undefined }),
  }
  const animate = DomImperative.scopedAnimate(env, () => undefined, { started: () => {}, ended: () => {} })
  return { animate, gate }
}

const task = <A>(fn: () => A): Promise<A> =>
  new Promise((resolve) => {
    setTimeout(() => resolve(fn()), 0)
  })
const snapshot = () => ({ rafRequests: inst.counts.requests, rafCancels: inst.counts.cancels, listens: listens.listen, offs: listens.off })
const diff = (a: ReturnType<typeof snapshot>, b: ReturnType<typeof snapshot>) => ({
  rafRequests: b.rafRequests - a.rafRequests,
  rafCancels: b.rafCancels - a.rafCancels,
  listens: b.listens - a.listens,
  offs: b.offs - a.offs,
})

// ---- mode=rules: the source's three rules, driven directly ----

const runRules = async (): Promise<void> => {
  const { requestFrame, cancelFrame } = await sourceOf()
  await inst.framesPass(3)
  const start = snapshot()
  // Each run also reads the timeline's time, to compare with the frame's timestamp `t`.
  const run = (name: string) => (t: number) => note("run", { name, t: r1(t), timelineEqualsT: document.timeline.currentTime === t })

  note("=== R1: a callback is never called inside requestFrame")
  await task(() => {
    let inside = false
    requestFrame((t) => {
      inside = true
      note("run", { name: "r1", t: r1(t) })
    })
    note("asked r1", { calledInsideRequestFrame: inside })
  })
  await inst.framesPass(3)

  note("=== R2-R4: order, a cancel before the frame, an ask and a cancel inside it, a throw")
  await task(() => {
    let hc: unknown
    requestFrame((t) => {
      note("run", { name: "a", t: r1(t) })
      requestFrame(run("e (asked inside a)"))
      cancelFrame(hc)
      note("a: asked e, cancelled c")
    })
    const hb = requestFrame(run("b"))
    hc = requestFrame(run("c"))
    requestFrame((t) => {
      note("run", { name: "d (throws)", t: r1(t) })
      throw new Error("p9: d throws, on purpose")
    })
    requestFrame(run("f"))
    cancelFrame(hb)
    note("asked a b c d f, cancelled b")
  })
  await inst.framesPass(4)

  note("=== R5: across sources, the source idle: ask p, a native rAF x, ask q, in one task")
  await task(() => {
    requestFrame(run("p"))
    inst.nativeRaf(run("x (native rAF)"))
    requestFrame(run("q"))
    note("asked p, x, q")
  })
  await inst.framesPass(4)

  note("=== R6a: asked from a rAF callback earlier in the frame, the source idle")
  await task(() => {
    inst.early.fn = () => {
      requestFrame(run("i (asked in the early rAF callback)"))
      note("early: asked i")
    }
  })
  await inst.framesPass(4)

  note("=== R6b: the same, with an ask made in a task before the frame (the source listening)")
  await task(() => {
    requestFrame(run("h (asked in the task)"))
    inst.early.fn = () => {
      requestFrame(run("j (asked in the early rAF callback)"))
      note("early: asked j")
    }
    note("asked h, armed the early callback")
  })
  await inst.framesPass(4)

  note("=== R8: the source listening (a loop re-asks each frame), a task runs 25 ms, past the next vsync, then asks k")
  let looping = true
  const keepListening = (): void => {
    if (looping) requestFrame(keepListening)
  }
  await task(() => requestFrame(keepListening))
  await inst.framesPass(3)
  await task(() => {
    const until = performance.now() + 25
    while (performance.now() < until) {
      // busy
    }
    requestFrame(run("k (asked at the end of a 25 ms task)"))
    note("asked k after a 25 ms task", { tl: r1((document.timeline.currentTime as number | null) ?? 0), lastFrameT: r1(inst.currentFrame()?.t ?? 0) })
  })
  await inst.framesPass(3)
  looping = false
  await inst.framesPass(3)

  note("=== R7: 30 frames of a Clock-like loop (each frame: ask the next, ask a gate-like flush, cancel it)")
  const before = snapshot()
  const f0 = inst.state.index
  let ran = 0
  let lastFrame = 0
  await new Promise<void>((resolve) => {
    const tick = (): void => {
      ran++
      lastFrame = inst.state.index
      if (ran >= 30) {
        resolve()
        return
      }
      requestFrame(tick)
      const g = requestFrame(() => note("gate-like ran: it shouldn't"))
      cancelFrame(g)
    }
    void task(() => requestFrame(tick))
  })
  const during = diff(before, snapshot())
  await inst.framesPass(4)
  const after = diff(before, snapshot())
  note("R7 counts", { frames: lastFrame - f0, loopFrames: ran, duringLoop: during, includingIdle: after, wholePage: diff(start, snapshot()) })
  note("frame facts", { ...inst.facts })
  w.__done = true
}

// ---- mode=cold: Cold start, warm Retarget and the gate's frames, through Wardic ----

/** The source traced: each ask, run and cancel, labelled gate (the gate's `flush`) or clock. */
let labelGate = false
let gateFlush: unknown
let liveAsks = 0
/** `quiet`: count asks without logging them (mode=starts). `runT`: the timestamp of the source callback running now, or last. */
const trace = { quiet: false, runT: Number.NaN, runAt: Number.NaN, lastAskAt: 0 }
const traced = (source: RefreshFrameSource.Shape): RefreshFrameSource.Shape => {
  let n = 0
  const names = new Map<unknown, string>()
  const { requestFrame, cancelFrame } = source
  const out: RefreshFrameSource.Shape = {
    requestFrame: (callback) => {
      if (labelGate && gateFlush === undefined) gateFlush = callback
      const name = `${callback === gateFlush ? "gate" : "clock"}#${++n}`
      liveAsks++
      trace.lastAskAt = performance.now()
      if (!trace.quiet) note("ask", { name })
      const handle = requestFrame((t) => {
        liveAsks--
        trace.runT = t
        trace.runAt = performance.now()
        if (!trace.quiet) note("run", { name, t: r1(t) })
        callback(t)
      })
      names.set(handle, name)
      return handle
    },
    cancelFrame: (handle) => {
      liveAsks--
      if (!trace.quiet) note("cancel", { name: names.get(handle) })
      cancelFrame(handle)
    },
  }
  if (source.now !== undefined) return { ...out, now: source.now }
  return out
}

const idle = async (): Promise<void> => {
  let quiet = 0
  while (quiet < 5) {
    await inst.framesPass(1)
    if (liveAsks === 0) quiet++
    else quiet = 0
  }
}

const runCold = async (): Promise<void> => {
  const { animate, gate } = await makeAnimate(clockOver(traced(await sourceOf())))
  const el = (id: string) => document.getElementById(id)!
  const [a, b, c] = [el("a"), el("b"), el("c")]
  // Every draw: the frame it's in, and whether that frame had painted yet (no: drawn in this frame).
  new MutationObserver((records) => {
    for (const rec of records) {
      const target = rec.target as HTMLElement
      const frame = inst.currentFrame()
      note("draw", { el: target.id, transform: target.style.transform, opacity: target.style.opacity, drawnIn: frame?.painted === 0 ? "this frame" : "next frame" })
    }
  }).observe(document.getElementById("root")!, { subtree: true, attributes: true, attributeFilter: ["style"] })
  const frameNote = (k: number) => {
    // The frames' timestamps, after the fact.
    const recs = inst.frames.slice(-k)
    note("frames", { frames: recs.map((f) => `${f.i}@${r1(f.t)}`) })
  }
  await idle()
  const unregister = gate.register("drag", { target: b })

  note("=== S0: a write outside a tick, the Clock idle (a drag's move with nothing animating)")
  await task(() => {
    note("call", { what: "gate.write(drag, { x: 10 })" })
    labelGate = true
    gate.write("drag", { x: 10 })
    labelGate = false
  })
  await inst.framesPass(3)
  frameNote(4)
  await idle()

  note("=== S1: Cold start from a task: animate(a, { x: [0, 600] }, 2 s linear)")
  await task(() => {
    note("call", { what: "animate(a)" })
    animate(a, { x: [0, 600] }, { duration: 2, ease: "linear" })
  })
  await inst.framesPass(12)

  note("=== S2: warm Retarget from a task: animate(a, { x: 0 }, 2 s linear), replacing the running one")
  let retarget: Imperative.WardicPlaybackControls | undefined
  await task(() => {
    note("call", { what: "animate(a, { x: 0 })" })
    retarget = animate(a, { x: 0 }, { duration: 2, ease: "linear" })
  })
  await inst.framesPass(5)

  note("=== S3: a write outside a tick while the Clock ticks (a drag's move beside an animation)")
  await task(() => {
    note("call", { what: "gate.write(drag, { x: 20 })" })
    gate.write("drag", { x: 20 })
  })
  await inst.framesPass(4)
  frameNote(24)
  retarget?.stop()
  await idle()

  note("=== S4: a write outside a tick, then a Cold start, in one task")
  await task(() => {
    note("call", { what: "gate.write(drag, { x: 30 }); animate(c, { x: [0, 100] }, 0.25 s)" })
    gate.write("drag", { x: 30 })
    animate(c, { x: [0, 100] }, { duration: 0.25, ease: "linear" })
  })
  await inst.framesPass(4)
  frameNote(5)
  await idle()

  note("=== S5a: a Cold start inside a rAF callback earlier in the frame, nothing else asked")
  await task(() => {
    inst.early.fn = () => {
      note("call-in-early-raf", { what: "animate(c, { x: [100, 0] }, 0.25 s)" })
      animate(c, { x: [100, 0] }, { duration: 0.25, ease: "linear" })
    }
  })
  await inst.framesPass(4)
  frameNote(5)
  await idle()

  note("=== S5b: the same, with a write outside a tick asked in a task before the frame")
  await task(() => {
    note("call", { what: "gate.write(drag, { x: 40 }), and arm the early rAF callback" })
    gate.write("drag", { x: 40 })
    inst.early.fn = () => {
      note("call-in-early-raf", { what: "animate(c, { x: [0, 100] }, 0.25 s)" })
      animate(c, { x: [0, 100] }, { duration: 0.25, ease: "linear" })
    }
  })
  await inst.framesPass(4)
  frameNote(5)
  await idle()

  // S6: real pointer moves (the driver's Playwright mouse), each written to the gate from its pointermove
  // handler, as a drag's move is. Chromium dispatches pointermove aligned to rAF, so the handler may run
  // inside the frame, before its rAF callbacks: what the timeline reads there decides `frameTime`'s case.
  let moving = false
  document.addEventListener("pointermove", (e) => {
    if (!moving) return
    const last = inst.currentFrame()!
    const timeline = (document.timeline.currentTime as number | null) ?? 0
    note("pointermove", {
      x: e.clientX,
      timeline: r1(timeline),
      lastFrameT: r1(last.t),
      lastFramePainted: last.painted > 0,
      timelineAdvanced: timeline > last.t,
    })
    gate.write("drag", { x: e.clientX })
  })
  const moves = async (phase: string): Promise<void> => {
    moving = true
    w.__wantMoves = phase
    await new Promise<void>((resolve) => {
      w.__movesDone = resolve
    })
    w.__wantMoves = undefined
    moving = false
  }
  note("=== S6a: real pointer moves written to the gate, the Clock idle")
  await moves("S6a")
  await idle()
  note("=== S6b: real pointer moves written to the gate, the Clock ticking (a runs)")
  const run6 = animate(a, { x: [0, 300] }, { duration: 4, ease: "linear" })
  await inst.framesPass(3)
  await moves("S6b")
  run6.stop()
  await idle()

  unregister()
  note("counts", { ...snapshot() })
  note("frame facts", { ...inst.facts })
  w.__done = true
}

// ---- The page's environment, noted first on every page ----

/** The browser, whether the page is cross-origin isolated, and performance.now()'s smallest step seen. */
const envNote = (): void => {
  let step = Number.POSITIVE_INFINITY
  let last = performance.now()
  const until = last + 50
  let seen = 0
  while (seen < 200 && performance.now() < until) {
    const now = performance.now()
    if (now > last) {
      step = Math.min(step, now - last)
      last = now
      seen++
    }
  }
  note("env", { ua: navigator.userAgent, crossOriginIsolated: w.crossOriginIsolated, timerStepMs: Math.round(step * 1e4) / 1e4, cell })
}

// ---- mode=starts: task-started Cold starts, many times (Q40 follow-up: Firefox's repeated timestamp) ----
// `?mode=starts&cell=…&warm=0|1&trigger=click|move&starts=200`. Each start: the driver clicks (or moves
// the mouse over) a button; its handler reads `document.timeline.currentTime` first, asks a native rAF
// (`ref`: the browser's next frame after the handler, by rAF's own rule), and starts
// `animate(a, { x: [0, 300] }, 0.1 s linear)` from idle. The first draw of a moved value is stamped with
// the timestamp of the source callback that drew it. `offset` = that frame against `ref`: 0 is dom's
// promise (the first frame after the call). `warm=1` keeps the sentinel's rAF loop running throughout (a
// page with something else on rAF, where Firefox's extra frame after an input shows); `warm=0` stops it, so
// the page asks for no frame between starts (an idle page). The driver waits for `__armed === i`.
const runStarts = async (): Promise<void> => {
  const warm = params.get("warm") === "1"
  const trigger = params.get("trigger") ?? "click"
  const total = Number(params.get("starts") ?? "200")
  trace.quiet = true
  if (!warm) inst.stopLoops()
  const { animate, gate } = await makeAnimate(clockOver(traced(await sourceOf())))
  const a = document.getElementById("a")!
  // pressclick: a press writes the gate on pointerdown (a write outside a tick, as a press style is), so
  // the adapter may be listening already when the click's Cold start asks.
  const unregister = gate.register("press", { target: document.getElementById("b")! })
  let pressed = 0
  const button = document.createElement("button")
  button.id = "go"
  button.textContent = "go"
  button.style.cssText = "position:fixed;left:300px;top:400px;width:200px;height:100px"
  document.body.append(button)
  const xOf = (): number => {
    const m = /translateX\(([-\d.e]+)px\)/.exec(a.style.transform)
    return m === null ? 0 : Number(m[1])
  }
  // The last frame timestamp the page saw: the sentinel's (warm), a source callback's, or a ref rAF's.
  let lastSeenT = Number.NaN
  const seen = (): number => {
    const f = inst.currentFrame()
    const fromSentinel = warm && f !== undefined ? f.t : Number.NaN
    return Math.max(Number.isNaN(fromSentinel) ? -1 : fromSentinel, Number.isNaN(trace.runT) ? -1 : trace.runT, Number.isNaN(lastSeenT) ? -1 : lastSeenT)
  }
  interface Start {
    i: number
    event: string
    tl: number | null
    at: number
    lastT: number
    refT?: number
    firstT?: number
    x?: number
    refRepeats?: boolean
    sentinelRepeatAtFirst?: boolean
    /** When the last source callback before the handler ran, the ref rAF ran, and the first moved draw was seen. */
    lastRunAt?: number
    refRanAt?: number
    firstAt?: number
  }
  const records: Array<Start> = []
  let pending: Start | undefined
  new MutationObserver(() => {
    const rec = pending
    if (rec === undefined || rec.firstT !== undefined) return
    const x = xOf()
    if (x > 0) {
      rec.firstT = trace.runT
      rec.firstAt = performance.now()
      rec.x = x
    }
  }).observe(a, { attributes: true, attributeFilter: ["style"] })
  let armedFor = -1
  const onTrigger = (e: Event): void => {
    if (armedFor < 0) return
    const tl = (document.timeline.currentTime as number | null) ?? null
    const rec: Start = { i: armedFor, event: e.type, tl, at: performance.now(), lastT: seen(), lastRunAt: trace.runAt }
    armedFor = -1
    inst.nativeRaf((t) => {
      rec.refT = t
      rec.refRanAt = performance.now()
      lastSeenT = t
    })
    pending = rec
    records.push(rec)
    animate(a, { x: [0, 300] }, { duration: 0.1, ease: "linear" })
  }
  if (trigger === "click" || trigger === "pressclick" || trigger === "downstart") button.addEventListener("click", onTrigger)
  else button.addEventListener("pointermove", onTrigger)
  // downstart: the press starts an animation of its own (c), so the Clock runs, and the adapter listens,
  // across the click; the click's start of `a` then joins it warm.
  if (trigger === "downstart") {
    const c = document.getElementById("c")!
    button.addEventListener("pointerdown", () => {
      if (armedFor < 0) return
      animate(c, { x: [0, 200] }, { duration: 0.3, ease: "linear" })
    })
  }
  // pressmove: the same press write, then the first pointermove starts the Cold start (a drag-like gesture),
  // rAF-aligned in Chromium and Firefox, while the press's flush is still pending.
  if (trigger === "pressclick" || trigger === "pressmove") {
    button.addEventListener("pointerdown", () => {
      if (armedFor < 0) return
      pressed++
      gate.write("press", { x: pressed % 2 === 0 ? 4 : 8 })
    })
  }
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  // Idle: the start drew, nothing asked of the source, no ask for 60 ms; then a quiet gap with no frame asked.
  const settle = async (rec: Start): Promise<void> => {
    while (rec.firstT === undefined || rec.refT === undefined || liveAsks > 0 || performance.now() - trace.lastAskAt < 60) await sleep(10)
    await sleep(100 + Math.random() * 150)
  }
  await sleep(300)
  for (let i = 0; i < total; i++) {
    armedFor = i
    w.__armed = i
    while (records.length <= i) await sleep(5)
    await settle(records[i]!)
  }
  w.__armed = -1
  unregister()
  for (const rec of records) {
    rec.refRepeats = rec.refT === rec.lastT
    if (warm) rec.sentinelRepeatAtFirst = inst.frames.find((f) => f.t === rec.firstT)?.repeat ?? false
  }
  const interval = 1000 / 60
  const offsets = records.map((r) => Math.round(((r.firstT ?? Number.NaN) - (r.refT ?? Number.NaN)) / interval))
  const count = (xs: Array<number | string>) => xs.reduce<Record<string, number>>((acc, x) => ({ ...acc, [String(x)]: (acc[String(x)] ?? 0) + 1 }), {})
  const tlVsRef = records.map((r) => {
    if (r.tl === null || r.refT === undefined) return "none"
    if (r.tl === r.refT) return "tl==ref"
    if (r.tl > r.refT) return "tl>ref"
    if (r.tl === r.lastT) return "tl==last"
    return "last<tl<ref"
  })
  note("starts", {
    warm,
    trigger,
    starts: records.length,
    offsets: count(offsets),
    tlVsRef: count(tlVsRef),
    refRepeatsLast: records.filter((r) => r.refRepeats).length,
    firstStepX: count(records.map((r) => (r.x ?? 0).toFixed(2))),
    lateStarts: records.map((r, k) => ({ ...r, offset: offsets[k] })).filter((r) => r.offset !== 0),
    sentinel: warm ? { ...inst.facts, frameRepeatsAtFirstDraw: records.filter((r) => r.sentinelRepeatAtFirst).length } : undefined,
  })
  note("start records", { records })
  w.__done = true
}

// ---- mode=cost: N elements animating x and opacity; the driver samples ----

const runCost = async (): Promise<void> => {
  const clock = cell === "dom" ? DomClock.layer : clockOver(await sourceOf())
  const { animate } = await makeAnimate(clock)
  const boxes = Array.from(document.querySelectorAll<HTMLElement>(".b"))
  if (boxes.length !== n) throw new Error(`p9: ${boxes.length} boxes, not ${n}`)
  inst.state.watched = boxes[0]
  await inst.framesPass(10)
  let controls: Imperative.WardicPlaybackControls | undefined
  w.__frameIndex = () => inst.state.index
  w.__start = async (warm: number) => {
    controls = animate(boxes, { x: [0, 300], opacity: [0.2, 1] }, { duration: 15, ease: "linear" })
    await inst.framesPass(warm)
    return inst.state.index
  }
  w.__sample = async (k: number) => {
    const first = inst.state.index + 1
    const c0 = snapshot()
    await inst.framesPass(k + 2)
    const c1 = snapshot()
    const recs = inst.frames.filter((f) => f.i >= first && f.i < first + k)
    const prev = inst.frames.find((f) => f.i === first - 1)!
    const intervals: Array<number> = []
    let moved = 0
    let last = prev
    for (const f of recs) {
      intervals.push(f.t - last.t)
      if (f.watched !== last.watched) moved++
      last = f
    }
    controls?.stop()
    return {
      first,
      frames: recs.length,
      intervals,
      startDelays: recs.map((f) => f.ranAt - f.t),
      js: recs.map((f) => f.js),
      work: recs.map((f) => f.painted - f.ranAt),
      moved,
      counts: diff(c0, c1),
      watchedAtEnd: last.watched,
      crossOriginIsolated: w.crossOriginIsolated,
    }
  }
  w.__ready = true
}

// ---- mode=micro: the adapter's own cost per frame, over a fake AnimationFrames driven in a loop ----
// Each frame does what Wardic's steady state does to its source (the cold mode's trace): the Clock's
// callback asks for the next frame with a new closure, and the gate asks for a flush and cancels it.
// `baseline` runs the same callbacks and makes the same closures with no source. ns per frame.
const runMicro = async (): Promise<void> => {
  const FRAMES = 200_000
  let listener: ((t: number) => void) | undefined
  const fake: HtmlSubscription.AnimationFrames = {
    now: () => 0,
    listen: (l) => {
      listener = l
      return () => {
        listener = undefined
      }
    },
  }
  let t = 0
  let sink = 0
  const adapterLoop = (frameTime: boolean): number => {
    const source = fromAnimationFrames(fake, frameTime ? { frameTime: () => t } : {})
    const gateFlush = (time: number): void => {
      sink += time
    }
    let left = FRAMES
    const clock = (time: number): void => {
      sink += time
      if (--left > 0) source.requestFrame((x) => clock(x))
      const g = source.requestFrame(gateFlush)
      source.cancelFrame(g)
    }
    source.requestFrame((x) => clock(x))
    const t0 = performance.now()
    while (listener !== undefined) {
      t += 16.67
      listener(t)
    }
    return ((performance.now() - t0) * 1e6) / FRAMES
  }
  const baselineLoop = (): number => {
    const gateFlush = (time: number): void => {
      sink += time
    }
    let next: ((t: number) => void) | undefined
    let left = FRAMES
    const clock = (time: number): void => {
      sink += time
      next = undefined
      if (--left > 0) next = (x) => clock(x)
      const g = gateFlush
      if (g === undefined) sink++
    }
    next = (x) => clock(x)
    const t0 = performance.now()
    while (next !== undefined) {
      t += 16.67
      next(t)
    }
    return ((performance.now() - t0) * 1e6) / FRAMES
  }
  // Bursts: open, one frame, close (an ask from idle, its frame, the close).
  const burstLoop = (): number => {
    const source = fromAnimationFrames(fake)
    const cb = (time: number): void => {
      sink += time
    }
    const t0 = performance.now()
    for (let i = 0; i < FRAMES; i++) {
      source.requestFrame(cb)
      t += 16.67
      listener!(t)
    }
    return ((performance.now() - t0) * 1e6) / FRAMES
  }
  // What dom's gate pays per frame that the adapter's doesn't: a native rAF request and its cancel.
  const rafPairLoop = (): number => {
    const cb = (time: number): void => {
      sink += time
    }
    const t0 = performance.now()
    for (let i = 0; i < FRAMES; i++) inst.nativeCaf(inst.nativeRaf(cb))
    return ((performance.now() - t0) * 1e6) / FRAMES
  }
  const results: Record<string, Array<number>> = { baseline: [], adapter: [], adapterFrameTime: [], burst: [], rafRequestAndCancel: [] }
  for (let rep = 0; rep < 9; rep++) {
    results.baseline!.push(baselineLoop())
    results.adapter!.push(adapterLoop(false))
    results.adapterFrameTime!.push(adapterLoop(true))
    results.burst!.push(burstLoop())
    results.rafRequestAndCancel!.push(rafPairLoop())
    await inst.framesPass(1)
  }
  note("micro ns per frame (9 reps of 200,000 frames)", { ...results, sink: sink > 0 })
  w.__done = true
}

const fail = (e: unknown): void => {
  note("error", { error: String((e as Error)?.stack ?? e) })
  w.__done = true
  w.__ready = true
}
if (mode === "rules" || mode === "cold") envNote()
if (mode === "rules") runRules().catch(fail)
if (mode === "cold") runCold().catch(fail)
if (mode === "cost") runCost().catch(fail)
if (mode === "micro") runMicro().catch(fail)
if (mode === "starts") {
  envNote()
  runStarts().catch(fail)
}
