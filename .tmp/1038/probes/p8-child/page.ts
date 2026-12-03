// PROTOTYPE, throwaway (#1038 slice 0, P8): a carousel built on a ward with `p.child`.
//
//   node run.mjs p8-child                                         Q1-Q5 (log + counters)
//   P8_BENCH=1 node run.mjs p8-child --production --timeout 600000   + Q5's timing at 1,000 wards
//
// Two modes, by location.hash:
//   (none)          the App of components.ts: a Carousel (p.child over a ward) and a single Card
//                   ward. Logs, with performance.now():
//                     raf            the two frames after each input (a loop registered first, as
//                                    Wardic's Clock would be)
//                     input          click / keydown / pointerenter, in capture listeners on the
//                                    document (before Effect UI's, which capture on #app)
//                     update         a component's update
//                     carousel-parts / carousel-child-parts / ward-parts   each parts function
//                     mount-start / changes / mount-end   the mounts (components.ts)
//                     mutation       MutationObserver on #app: #track's style, #index's text
//                     counts         which view functions re-ran for one message (driver)
//   #bench-own / #bench-consumer   N single wards in a list; one ward-own change (pointerenter →
//                   the ward's Hovered) against the same change through the consumer's Model.
import { UiSchema } from "@effect/ui"
import { BrowserHost, Html } from "@effect/ui/html"
import { Effect, Layer, Schema } from "effect"
import { App, counts, log, makeWard, makeWardWith, nodes, note, settings } from "./components.ts"

const w = window as any
w.__log = log
const mode = location.hash.slice(1)

const describe = (el: Element | null) =>
  el === null
    ? null
    : {
        id: el.id,
        style: el.getAttribute("style"),
        tabindex: el.getAttribute("tabindex"),
        dataWard: el.getAttribute("data-ward"),
        dataCarousel: el.getAttribute("data-carousel"),
        dataHovering: el.getAttribute("data-hovering"),
        connected: el.isConnected,
      }

const functional = () => {
  // The stand-in frame loop: registered first; logs the two frames after each input.
  let frame = 0
  let armed = 0
  const tick = (time: number) => {
    frame++
    if (armed > 0) {
      armed--
      const track = document.getElementById("track")
      note("raf", {
        frame,
        time: Math.round(time * 10) / 10,
        trackStyle: track?.getAttribute("style") ?? null,
        index: document.getElementById("index")?.textContent ?? null,
      })
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  for (const type of ["click", "keydown", "pointerenter", "pointerleave"]) {
    document.addEventListener(
      type,
      (e) => {
        const target = e.target as HTMLElement
        if (type.startsWith("pointer") && target.id !== "track" && target.id !== "card") return
        armed = 2
        note("input", { type, target: target.id, key: (e as KeyboardEvent).key })
      },
      { capture: true },
    )
  }

  const app = document.getElementById("app")!
  new MutationObserver((records) => {
    const kinds = new Set(records.map((r) => `${r.type}${r.attributeName === null ? "" : ":" + r.attributeName}`))
    note("mutation", {
      kinds: [...kinds],
      trackStyle: document.getElementById("track")?.getAttribute("style") ?? null,
      index: document.getElementById("index")?.textContent ?? null,
      trackHovering: document.getElementById("track")?.getAttribute("data-hovering") ?? null,
    })
  }).observe(app, { subtree: true, childList: true, characterData: true, attributes: true })

  let marked: Record<string, number> = {}
  w.__countsMark = () => {
    marked = { ...counts }
  }
  w.__countsDelta = (tag: string) => {
    const delta: Record<string, number> = {}
    for (const [k, v] of Object.entries(counts)) {
      const d = v - (marked[k] ?? 0)
      if (d !== 0) delta[k] = d
    }
    note("counts", { tag, delta })
  }
  w.__snap = (tag: string) => {
    const track = document.getElementById("track")
    note("snap", {
      tag,
      track: describe(track),
      card: describe(document.getElementById("card")),
      index: document.getElementById("index")?.textContent ?? null,
      // node identity: the ward's mount and the carousel's keys mount got the same node, #track
      wardNodeIsTrack: track !== null && nodes.get("WardMount:Carousel") === track,
      keysNodeIsTrack: track !== null && nodes.get("CarouselKeys:Carousel") === track,
      mountedNodes: Array.from(nodes, ([key, node]) => ({ key, connected: (node as Element).isConnected })),
      counts: { ...counts },
    })
  }

  note("launch")
  Layer.launch(BrowserHost.mount(App, {}, app)).pipe(Effect.runFork)
}

// ---------------------------------------------------------------------------------------------
// The bench: one ward-own change at N single wards, against the same change through the consumer
// ---------------------------------------------------------------------------------------------

const BenchCard = makeWard("BenchCard") // pointerenter → its own Hovered
const QuietCard = makeWardWith({ hover: false }, "QuietCard") // no handler of its own

const BenchMessage = UiSchema.TaggedEnum({ Hovered: { id: Schema.String } })

const makeBenchApp = (cell: "own" | "consumer", ids: ReadonlyArray<string>) =>
  Html.component({
    name: "Bench",
    model: Schema.Struct({ hovered: Schema.NullOr(Schema.String) }),
    message: BenchMessage,
  }).make({
    init: () => ({ hovered: null }),
    update: { Hovered: ($, { id }) => $.evolve({ hovered: id }) },
    view: (h, model) => {
      counts["bench-app-view"] = (counts["bench-app-view"] ?? 0) + 1
      return cell === "own"
        ? h.ul(
            ...ids.map((id) =>
              BenchCard(h, {
                key: id,
                view: (ward) => ward.subject(h.li.id(id)).attr("data-hovering", String(ward.hovering)).children(id),
              }),
            ),
          )
        : h.ul(
            ...ids.map((id) =>
              QuietCard(h, {
                key: id,
                view: (ward) =>
                  ward
                    .subject(h.li.id(id).on("pointerenter", BenchMessage.Hovered({ id })))
                    .attr("data-hovering", String(model.hovered === id))
                    .children(id),
              }),
            ),
          )
    },
  })

const bench = (cell: "own" | "consumer") => {
  settings.quiet = true
  let ids: ReadonlyArray<string> = []
  w.__start = (n: number) =>
    new Promise<{ mountMs: number }>((resolve) => {
      ids = Array.from({ length: n }, (_, i) => `r${i}`)
      const app = document.getElementById("app")!
      const t0 = performance.now()
      Layer.launch(BrowserHost.mount(makeBenchApp(cell, ids), {}, app)).pipe(Effect.runFork)
      const wait = () => {
        if (app.querySelectorAll("li").length === n) resolve({ mountMs: performance.now() - t0 })
        else setTimeout(wait, 1)
      }
      wait()
    })
  // One change: from the event to a timer that runs after Effect UI's microtask flush.
  w.__hover = (i: number) =>
    new Promise<{ ms: number; delta: Record<string, number> }>((resolve, reject) => {
      const li = document.getElementById(ids[i]!)!
      const before = { ...counts }
      const t0 = performance.now()
      li.dispatchEvent(new PointerEvent("pointerenter"))
      setTimeout(() => {
        const ms = performance.now() - t0
        const delta: Record<string, number> = {}
        for (const [k, v] of Object.entries(counts)) if (v !== (before[k] ?? 0)) delta[k] = v - (before[k] ?? 0)
        if (li.getAttribute("data-hovering") !== "true") reject(new Error(`the flush hadn't landed on ${ids[i]}`))
        else resolve({ ms, delta })
      }, 0)
    })
}

if (mode === "bench-own" || mode === "bench-consumer") bench(mode === "bench-own" ? "own" : "consumer")
else functional()
