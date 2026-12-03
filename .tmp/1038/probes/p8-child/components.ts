// PROTOTYPE, throwaway (#1038 slice 0, P8): a third-party utility built on a ward with `p.child`.
// Isomorphic: nothing here touches the DOM at module scope, so main.ts renders it under Bun.
//
//   Rune         a ward's config, a plain object: `{ animate: { x?, opacity? } }`
//   WardMount    the ward's stand-in mount: logs its node, its args, and each `changes` value,
//                read in the mount body (not a forked reader)
//   makeWard     the stand-in factory: `makeWard(name, ...runes)` gives a headless ward whose
//                `subject` part (any element) writes the merged rune's starting style, carries
//                WardMount, and, unless `hover: false`, sets `hovering` in the ward's own Model on
//                pointerenter / pointerleave (a message of the ward's own, for Q5)
//   makeCarousel `makeCarousel(name, ...runes)`: a headless carousel whose Model holds `index`,
//                built on `makeWard(name, ...runes)` with `p.child`. Its `subject` is the ward's
//                subject with the carousel's own `keys` part applied first (keydown ← / →, and a
//                mount of its own, CarouselKeys), so two owners' layers sit on one element (Q4)
//   App          the consumer: a Carousel, a single Card ward, a remove button and a tick button
//
// Counters (`counts`): every view function bumps its own, so a driver can see which re-ran.
import { Mount, UiSchema, View } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { Effect, Schema, Stream } from "effect"

type Entry = { readonly ev: string; readonly [k: string]: unknown }
const g = globalThis as any
export const log: Array<Entry> = (g.__log ??= [])
export const where = (): "server" | "client" => (typeof document === "undefined" ? "server" : "client")
/** `quiet` (the bench) turns the log off; the counters stay on. */
export const settings: { quiet: boolean } = (g.__settings ??= { quiet: false })
export const note = (ev: string, extra: Record<string, unknown> = {}) => {
  if (!settings.quiet) log.push({ at: Math.round(performance.now() * 10) / 10, ev, ...extra })
}

export const counts: Record<string, number> = (g.__counts ??= {})
export const bump = (name: string) => {
  counts[name] = (counts[name] ?? 0) + 1
}

/** Every node a mount was handed, by its mount's name, to check node identity later. */
export const nodes: Map<string, unknown> = (g.__nodes ??= new Map())

// ---------------------------------------------------------------------------------------------
// The rune and the ward
// ---------------------------------------------------------------------------------------------

export const Animate = Schema.Struct({
  x: Schema.optionalKey(Schema.String),
  opacity: Schema.optionalKey(Schema.Number),
})
export const Rune = Schema.Struct({ animate: Schema.optionalKey(Animate) })
export type Rune = typeof Rune.Type

const mergeRunes = (runes: ReadonlyArray<Rune>): Rune => {
  const animate: { x?: string; opacity?: number } = {}
  for (const rune of runes) Object.assign(animate, rune.animate)
  return { animate }
}

const startingStyle = (rune: Rune): string => {
  const out: Array<string> = []
  if (rune.animate?.x !== undefined) out.push(`transform:translateX(${rune.animate.x})`)
  if (rune.animate?.opacity !== undefined) out.push(`opacity:${rune.animate.opacity}`)
  return out.join(";")
}

const domText = (id: string): string | null =>
  where() === "client" ? (document.getElementById(id)?.textContent ?? null) : null

export const WardMount = Mount.make(
  "WardMount",
  { args: { name: Schema.String, rune: Rune } },
  (raw: unknown, args, changes) =>
    Effect.gen(function* () {
      const node = raw as HTMLElement
      nodes.set(`WardMount:${args.name}`, node)
      note("mount-start", {
        kind: "WardMount",
        name: args.name,
        rune: args.rune,
        id: node.id,
        connected: node.isConnected,
        style: node.getAttribute("style"),
      })
      yield* Effect.addFinalizer(() =>
        Effect.sync(() =>
          note("mount-end", { kind: "WardMount", name: args.name, id: node.id, connected: node.isConnected }),
        ),
      )
      // Read in the body (P1c): the first value is the current args, then each render's that differ.
      let n = 0
      yield* Stream.runForEach(changes, (a) =>
        Effect.sync(() =>
          note("changes", {
            kind: "WardMount",
            name: args.name,
            n: n++,
            rune: a.rune,
            domStyle: node.getAttribute("style"),
            domIndex: domText("index"),
          }),
        ),
      )
      return yield* Effect.never
    }),
)

export const WardMessage = UiSchema.TaggedEnum({ Hovered: {}, Left: {} })

export const makeWardWith = (options: { readonly hover: boolean }, name: string, ...runes: ReadonlyArray<Rune>) => {
  const partsKey = `ward-parts:${name}`
  return Html.component({
    name,
    props: Rune,
    model: Schema.Struct({ hovering: Schema.Boolean }),
    message: WardMessage,
  }).make({
    init: () => ({ hovering: false }),
    update: {
      Hovered: ($) => {
        note("update", { component: `ward ${name}`, msg: "Hovered" })
        return $.evolve({ hovering: true })
      },
      Left: ($) => {
        note("update", { component: `ward ${name}`, msg: "Left" })
        return $.evolve({ hovering: false })
      },
    },
    parts: (p, model) => {
      bump(partsKey)
      const rune = mergeRunes([...runes, p.props])
      if (!settings.quiet) note("ward-parts", { name, rune, hovering: model.hovering })
      return {
        hovering: model.hovering,
        subject: p.part((b) => {
          const own = b.attr("style", startingStyle(rune)).attr("data-ward", name)
          const hovered = options.hover
            ? own.on("pointerenter", WardMessage.Hovered()).on("pointerleave", WardMessage.Left())
            : own
          return hovered.onMount(WardMount({ name, rune }))
        }),
      }
    },
  })
}

/** The stand-in `makeWard(name, ...runes)`: a headless ward definition. */
export const makeWard = (name: string, ...runes: ReadonlyArray<Rune>) => makeWardWith({ hover: true }, name, ...runes)

// ---------------------------------------------------------------------------------------------
// The carousel: a utility built on the ward with `p.child`
// ---------------------------------------------------------------------------------------------

export const CarouselKeys = Mount.make("CarouselKeys", { args: { name: Schema.String } }, (raw: unknown, args) =>
  Effect.gen(function* () {
    const node = raw as HTMLElement
    nodes.set(`CarouselKeys:${args.name}`, node)
    note("mount-start", { kind: "CarouselKeys", name: args.name, id: node.id, connected: node.isConnected })
    yield* Effect.addFinalizer(() =>
      Effect.sync(() =>
        note("mount-end", { kind: "CarouselKeys", name: args.name, id: node.id, connected: node.isConnected }),
      ),
    )
    return yield* Effect.never
  }),
)

export const CarouselMessage = UiSchema.TaggedEnum({ Next: {}, Prev: {} })

export const makeCarousel = (name: string, ...runes: ReadonlyArray<Rune>) => {
  const Track = makeWard(name, ...runes)
  return Html.component({
    name,
    props: Schema.Struct({ count: Schema.Number }),
    model: Schema.Struct({ index: Schema.Number }),
    message: CarouselMessage,
  }).make({
    init: () => ({ index: 0 }),
    update: {
      Next: ($) => {
        note("update", { component: name, msg: "Next" })
        return $.evolve({ index: (i) => Math.min(i + 1, $.props.count - 1) })
      },
      Prev: ($) => {
        note("update", { component: name, msg: "Prev" })
        return $.evolve({ index: (i) => Math.max(i - 1, 0) })
      },
    },
    parts: (p, model) => {
      bump(`carousel-parts:${name}`)
      const index = model.index
      note("carousel-parts", { name, index })
      return p.child(Track, {
        props: { animate: { x: `${-index * 100}%` } },
        parts: (track) => {
          bump(`carousel-child-parts:${name}`)
          note("carousel-child-parts", { name, index, hovering: track.hovering })
          // The carousel's own part for the track element: keyboard, a tabindex, a mount of its own.
          const keys = p.part((b) =>
            b
              .attr("tabindex", "0")
              .attr("data-carousel", name)
              .on("keydown", (payload) => {
                const key = (payload as Html.KeyPayload).key
                if (key === "ArrowRight") return CarouselMessage.Next()
                if (key === "ArrowLeft") return CarouselMessage.Prev()
                return undefined
              })
              .onMount(CarouselKeys({ name })),
          )
          return {
            ...track,
            index,
            // Q4: the ward's subject with the carousel's keys part applied first (innermost).
            subject: View.wrapPart(
              track.subject,
              <B extends View.PartTarget<string>>(builder: B): ReturnType<B["attr"]> =>
                track.subject(keys(builder)),
            ),
            next: p.part("button", (b) => b.on("click", CarouselMessage.Next())),
            prev: p.part("button", (b) => b.on("click", CarouselMessage.Prev())),
          }
        },
      })
    },
  })
}

export const Carousel = makeCarousel("Carousel", { animate: { opacity: 1 } })

/** A single ward placed straight in the consumer (Q5's single-ward re-render scope). */
export const Card = makeWard("Card")

// ---------------------------------------------------------------------------------------------
// The consumer
// ---------------------------------------------------------------------------------------------

export const AppMessage = UiSchema.TaggedEnum({ ClickedRemove: {}, ClickedTick: {} })

export const slides = ["one", "two", "three"] as const

export const App = Html.component({
  name: "App",
  model: Schema.Struct({ shown: Schema.Boolean, ticks: Schema.Number }),
  message: AppMessage,
}).make({
  init: () => ({ shown: true, ticks: 0 }),
  update: {
    ClickedRemove: ($) => {
      note("update", { component: "App", msg: "ClickedRemove" })
      return $.evolve({ shown: false })
    },
    ClickedTick: ($) => {
      note("update", { component: "App", msg: "ClickedTick" })
      return $.evolve({ ticks: (n) => n + 1 })
    },
  },
  view: (h, model) => {
    bump("app-view")
    note("app-view", { ticks: model.ticks, shown: model.shown })
    return h.div(
      h.div(
        h.button.id("remove").on("click", AppMessage.ClickedRemove()).children("remove"),
        h.button.id("tick").on("click", AppMessage.ClickedTick()).children(`tick ${model.ticks}`),
      ),
      model.shown &&
        Carousel(h, {
          props: { count: slides.length },
          view: (carousel) => {
            bump("consumer-view:Carousel")
            note("consumer-view", { of: "Carousel", index: carousel.index, hovering: carousel.hovering })
            return h.section(
              h.div(
                carousel.prev(h.button.id("prev")).children("prev"),
                carousel.next(h.button.id("next")).children("next"),
                h.span.id("index").children(String(carousel.index)),
              ),
              carousel
                .subject(h.div.id("track"))
                .attr("data-hovering", String(carousel.hovering))
                .children(...slides.map((s) => h.div.class("slide").children(s))),
            )
          },
        }),
      Card(h, {
        props: { animate: { opacity: 0.5 } },
        view: (card) => {
          bump("consumer-view:Card")
          note("consumer-view", { of: "Card", hovering: card.hovering })
          return card.subject(h.div.id("card")).attr("data-hovering", String(card.hovering)).children("card")
        },
      }),
    )
  },
})
