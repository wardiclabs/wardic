// The Foldkit element (#791, PR 1): a `w.*` under a provider animates its `Animate` target from
// `Initial`, Retargets on a render that changes its target and holds through one that doesn't, is
// recreated where a plain element was (the identity stamp, P2), and lands at once in a replay, after the
// element whose Mount started the provider's watcher has left too, and when a Command built the provider
// before any element mounted (#849).
//
// #997 (ADR-0074): a w.* element whose start fails releases what it registered and stays at its Starting
// style, reported once, wherever its start runs: its own Mount's, its parent's, or its presence's delivery;
// and holds no parent waiting `afterChildren`.
import { DomLive } from "@wardic/dom"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import * as SubscriptionRef from "effect/SubscriptionRef"
import * as Command from "foldkit/command"
import { __setDevToolsOverlay, type DevToolsStore, INIT_INDEX, latestEntryIndex } from "foldkit/devtools-host"
import type { Html, HtmlBuilder } from "foldkit/html"
import { defineMessageUnion } from "foldkit/message"
import type { MountAction } from "foldkit/mount"
import { afterEach, describe, expect, it } from "vitest"
import * as Wardic from "@wardic/foldkit/Wardic"
import { over, until, waitAtMost, xyOpacityOf } from "../../solid/test/browser-helpers.ts"
import { envWith, errorsNamed, type Logged } from "../../solid/test/report-env.ts"
import { boxOf, capture, embed, type Embedded, frames, opacityOf, pageErrors, saidTimes, translateXOf, wait } from "./harness.ts"

const Model = Schema.Struct({ x: Schema.Number })
type Model = typeof Model.Type
const Message = defineMessageUnion({ Set: { x: Schema.Number } })
type Message = typeof Message.Type

const update = (model: Model, message: Message) => Message.match(message, { Set: ({ x }) => ({ model: { ...model, x } }) })

const wardic = Wardic.make({ env: DomLive })

/** A `#box` that carries the provider and animates its `x` to the Model's, over half a second. */
const boxAt = (model: Model, h: HtmlBuilder<Message>): Html => {
  const w = wardic.html(h)
  return w.div([h.Id("box"), w.Initial({ x: 0 }), w.Animate({ x: model.x }), w.Transition({ duration: 0.5, ease: "linear" }), h.Style({ width: "40px", height: "40px" })])
}

/** The program `boxAt` is the view of, embedded. */
const embedBox = (devTools = false): Embedded<number> => embed<Model, Message, number>({ Model, Set: Schema.Number, init: { x: 0 }, update, view: boxAt, toMessage: (x) => Message.Set({ x }), devTools })

/** The box's left, inside its app. */
const xOf = (app: Pick<Embedded<never>, "container">, box: HTMLElement): number => box.getBoundingClientRect().left - app.container.getBoundingClientRect().left

let app: Pick<Embedded<never>, "dispose"> | undefined
afterEach(() => {
  app?.dispose()
  app = undefined
  __setDevToolsOverlay(undefined)
})

describe("a w.* element", () => {
  it("animates its Animate target from Initial, with no provider attribute", async () => {
    const held = embed<Model, Message, number>({
      Model,
      Set: Schema.Number,
      init: { x: 0 },
      update,
      view: (_model, h) => {
        const w = wardic.html(h)
        return w.div([h.Id("box"), w.Initial({ opacity: 0 }), w.Animate({ opacity: 1 }), w.Transition({ duration: 0.3, ease: "linear" }), h.Style({ width: "40px", height: "40px" })])
      },
      toMessage: (x) => Message.Set({ x }),
    })
    app = held
    const box = await boxOf(held)
    // Its Starting style: the view renders it at `initial`, before any frame.
    expect(box.style.opacity).toBe("0")
    const reads = await over(8, () => opacityOf(box))
    // It animates: each frame no less than the last, and well on its way after 8.
    expect(reads.every((o, i) => i === 0 || o >= reads[i - 1]!)).toBe(true)
    expect(reads[reads.length - 1]!).toBeGreaterThan(reads[0]!)
    await until(() => opacityOf(box) === 1, 2000, "it lands at 1")
  })

  it("keeps a key only its Initial sets where it put it through its mount, as Motion does (#1022)", async () => {
    const held = embed<Model, Message, number>({
      Model,
      Set: Schema.Number,
      init: { x: 0 },
      update,
      view: (_model, h) => {
        const w = wardic.html(h)
        return w.div([h.Id("box"), w.Initial({ x: 10, opacity: 0.2, y: 0 }), w.Animate({ y: 50 }), w.Transition({ duration: 0.3, ease: "linear" }), h.Style({ width: "40px", height: "40px" })])
      },
      toMessage: (x) => Message.Set({ x }),
    })
    app = held
    const box = await boxOf(held)
    const drawn = await over(40, () => xyOpacityOf(box))
    expect(drawn.filter((d) => !d.startsWith("10,") || !d.endsWith(",0.20")), "x 10 and opacity 0.2 in every frame").toEqual([])
    expect(drawn.at(-1), "y landed").toBe("10,50,0.20")
  })
})

describe("a render", () => {
  it("Retargets the element when its target changes, and holds through one that doesn't", async () => {
    const held = embedBox()
    app = held
    const box = await boxOf(held)
    // A render that changes the target Retargets: 0 → 300.
    held.send(300)
    await until(() => xOf(held, box) > 100, 2000, "it moves past 100")
    // One that doesn't (the same target, a fresh config) holds: the tween goes on at its pace, about
    // 600 px/s, where a restart from here would run at about 400 px/s.
    held.send(300)
    const t0 = performance.now()
    const x0 = xOf(held, box)
    const reads = await over(5, () => [performance.now(), xOf(held, box)] as const)
    const [t1, x1] = reads[reads.length - 1]!
    const speed = ((x1 - x0) / (t1 - t0)) * 1000
    expect(speed, "the tween's pace is kept").toBeGreaterThan(480)
    await until(() => xOf(held, box) === 300, 2000, "it lands at 300")
  })
})

describe("the identity stamp", () => {
  it("recreates a w.* element where a plain element was, so its Mount runs (P2)", async () => {
    const Model = Schema.Struct({ on: Schema.Boolean })
    type Model = typeof Model.Type
    const Message = defineMessageUnion({ Turn: { on: Schema.Boolean } })
    type Message = typeof Message.Type
    const held = embed<Model, Message, boolean>({
      Model,
      Set: Schema.Boolean,
      init: { on: false },
      update: (model, message) => Message.match(message, { Turn: ({ on }) => ({ model: { ...model, on } }) }),
      view: (model, h) => {
        const w = wardic.html(h)
        // Unkeyed, at the same place: without the stamp, snabbdom keeps the plain node and the `w.div`'s Mount never runs.
        const child = Bool.match(model.on, {
          onTrue: () => w.div([h.Id("box"), w.Initial({ opacity: 0 }), w.Animate({ opacity: 1 }), w.Transition({ duration: 0.3, ease: "linear" })], ["on"]),
          onFalse: () => h.div([h.Id("box")], ["off"]),
        })
        return w.div([w.Provider()], [child])
      },
      toMessage: (on) => Message.Turn({ on }),
    })
    app = held
    await until(() => held.container.querySelector("#box")?.textContent === "off", 2000, "the plain box renders")
    held.send(true)
    await until(() => held.container.querySelector("#box")?.textContent === "on", 2000, "the w.div renders")
    const box = await boxOf(held)
    await until(() => opacityOf(box) === 1, 2000, "it animates to 1")
  })
})

describe("the bundle", () => {
  it("animates an element w doesn't make, and fuses the element's own Mount", async () => {
    const Model = Schema.Struct({ seen: Schema.Boolean })
    type Model = typeof Model.Type
    const Message = defineMessageUnion({ Seen: {}, Nothing: {} })
    type Message = typeof Message.Type
    const seen: MountAction<Message> = { name: "Mine", f: () => Stream.make(Message.Seen()) }
    const held = embed<Model, Message, boolean>({
      Model,
      Set: Schema.Boolean,
      init: { seen: false },
      update: (model, message) => Message.match(message, { Seen: () => ({ model: { seen: true } }), Nothing: () => ({ model }) }),
      view: (model, h) => {
        const w = wardic.html(h)
        return w.div([w.Provider()], [
          h.div([h.Id("box"), ...w.attributes({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3, ease: "linear" }, mount: seen })], [
            Bool.match(model.seen, { onTrue: () => "seen", onFalse: () => "unseen" }),
          ]),
        ])
      },
      toMessage: () => Message.Nothing(),
    })
    app = held
    const box = await boxOf(held)
    await until(() => opacityOf(box) === 1, 2000, "it animates to 1")
    await until(() => box.textContent === "seen", 2000, "the user's Mount ran")
  })
})

describe("DevTools replay", () => {
  it("lands every animation at once (decision 34)", async () => {
    let store: DevToolsStore | undefined
    __setDevToolsOverlay((s) =>
      Effect.sync(() => {
        store = s
      }),
    )
    const held = embedBox(true)
    app = held
    const box = await boxOf(held)
    await until(() => store !== undefined, 2000, "the DevTools store is there")
    held.send(300)
    await until(() => xOf(held, box) > 100, 2000, "it moves past 100")
    // Back to the init entry: the view is paused, the historical target (0) is delivered, and the
    // element lands there at once, instead of animating back over 0.5 s.
    await Effect.runPromise(store!.jumpTo(INIT_INDEX))
    const landed = await waitAtMost(100, () => xOf(held, box) === 0)
    expect(landed, "it landed at 0 within 100 ms").toBe(true)
    // Resumed: the live target (300) comes back, animated again.
    await Effect.runPromise(store!.resume)
    await until(() => xOf(held, box) === 300, 2000, "it lands at 300")
  })

  it("lands every animation at once after the element whose Mount started the provider's watcher has left (#849, Q2)", async () => {
    let store: DevToolsStore | undefined
    __setDevToolsOverlay((s) =>
      Effect.sync(() => {
        store = s
      }),
    )
    // At x 0, `#first` is the first w.* element to mount, so its Mount starts the provider's watcher; at any other x it's gone.
    const held = embed<Model, Message, number>({
      Model,
      Set: Schema.Number,
      init: { x: 0 },
      update,
      view: (model, h) => {
        const w = wardic.html(h)
        const box = w.keyed("div")("box", [h.Id("box"), w.Initial({ x: 0 }), w.Animate({ x: model.x }), w.Transition({ duration: 0.5, ease: "linear" }), h.Style({ width: "40px", height: "40px" })], [])
        const first = (): ReadonlyArray<Html> => [w.keyed("div")("first", [h.Id("first"), w.Animate({ opacity: 1 })], []), box]
        return h.div([], Bool.match(model.x === 0, { onTrue: first, onFalse: () => [box] }))
      },
      toMessage: (x) => Message.Set({ x }),
      devTools: true,
    })
    app = held
    const box = await boxOf(held)
    await until(() => store !== undefined, 2000, "the DevTools store is there")
    held.send(20)
    await until(() => held.container.querySelector("#first") === null && xOf(held, box) === 20, 2000, "#first has left, and the box is at 20")
    const leftAt = latestEntryIndex(await Effect.runPromise(SubscriptionRef.get(store!.stateRef)))
    held.send(300)
    await until(() => xOf(held, box) > 100, 2000, "it moves past 100")
    // Back to the entry `#first` left at: the box reads the pause through the provider's watcher, which
    // outlived the Mount that started it, and lands at 20 at once, instead of animating back over 0.5 s.
    await Effect.runPromise(store!.jumpTo(leftAt))
    const landed = await waitAtMost(100, () => xOf(held, box) === 20)
    expect(landed, "it landed at 20 within 100 ms").toBe(true)
    await Effect.runPromise(store!.resume)
    await until(() => xOf(held, box) === 300, 2000, "it lands at 300")
  })

  it("lands every animation at once when a Command built the provider before any element mounted (#849, E4)", async () => {
    let store: DevToolsStore | undefined
    __setDevToolsOverlay((s) =>
      Effect.sync(() => {
        store = s
      }),
    )
    const Held = defineMessageUnion({ Hold: {}, Set: { x: Schema.Number } })
    type Held = typeof Held.Type
    // A Command that builds the provider and holds it, a member until the program ends.
    let built = false
    const Hold = Command.define("Hold", {
      messages: [Held.Set],
      execute: Effect.scoped(
        Wardic.provide(
          Effect.andThen(
            Effect.sync(() => {
              built = true
            }),
            Effect.never,
          ),
        ),
      ),
    })
    // At x 0 the view has no w.* element; past it, the box is the first, and its Mount the first to arrive.
    const held = embed<Model, Held, number, Wardic.Wardic>({
      Model,
      Set: Schema.Number,
      init: { x: 0 },
      update: (model, message) => Held.match(message, { Hold: () => ({ model, commands: [Hold()] }), Set: ({ x }) => ({ model: { ...model, x } }) }),
      view: (model, h) => {
        const w = wardic.html(h)
        const box = (): ReadonlyArray<Html> => [w.div([h.Id("box"), w.Initial({ x: 0 }), w.Animate({ x: model.x }), w.Transition({ duration: 0.5, ease: "linear" }), h.Style({ width: "40px", height: "40px" })])]
        return h.div([], Bool.match(model.x === 0, { onTrue: () => [], onFalse: box }))
      },
      toMessage: (x) => Bool.match(x === 0, { onTrue: () => Held.Hold(), onFalse: () => Held.Set({ x }) }),
      resources: wardic.resources,
      devTools: true,
    })
    app = held
    await until(() => store !== undefined, 2000, "the DevTools store is there")
    held.send(0)
    await until(() => built, 2000, "the Command built the provider")
    held.send(20)
    const box = await boxOf(held)
    await until(() => xOf(held, box) === 20, 2000, "the box is at 20")
    const at20 = latestEntryIndex(await Effect.runPromise(SubscriptionRef.get(store!.stateRef)))
    held.send(300)
    await until(() => xOf(held, box) > 100, 2000, "it moves past 100")
    // The box's Mount is the first, though the provider was live before it: it starts the provider's
    // watcher, so the box reads the pause and lands at 20 at once, instead of animating back over 0.5 s.
    await Effect.runPromise(store!.jumpTo(at20))
    const landed = await waitAtMost(100, () => xOf(held, box) === 20)
    expect(landed, "it landed at 20 within 100 ms").toBe(true)
    await Effect.runPromise(store!.resume)
    await until(() => xOf(held, box) === 300, 2000, "it lands at 300")
  })
})

describe("the implicit provider", () => {
  it("is built by the first element, kept through a patch that swaps every element, and rebuilt after the last has left", async () => {
    const Model = Schema.Struct({ gen: Schema.Number })
    type Model = typeof Model.Type
    const Message = defineMessageUnion({ Gen: { gen: Schema.Number } })
    type Message = typeof Message.Type
    const held = embed<Model, Message, number>({
      Model,
      Set: Schema.Number,
      init: { gen: 1 },
      update: (model, message) => Message.match(message, { Gen: ({ gen }) => ({ model: { ...model, gen } }) }),
      view: (model, h) => {
        const w = wardic.html(h)
        // Generation 0: no w.* element at all. Any other: two keyed by their generation, so a change swaps both in one patch.
        if (model.gen === 0) return h.div([h.Id("root")], ["none"])
        return h.div([h.Id("root")], [
          w.keyed("div")(`a${model.gen}`, [h.Class("box"), w.Initial({ opacity: 0 }), w.Animate({ opacity: 1 }), w.Transition({ duration: 0.2, ease: "linear" })], ["a"]),
          w.keyed("div")(`b${model.gen}`, [h.Class("box"), w.Initial({ opacity: 0 }), w.Animate({ opacity: 1 }), w.Transition({ duration: 0.2, ease: "linear" })], ["b"]),
        ])
      },
      toMessage: (gen) => Message.Gen({ gen }),
    })
    app = held
    const boxes = (): ReadonlyArray<HTMLElement> => Array.from(held.container.querySelectorAll<HTMLElement>(".box"))
    const landed = (): boolean => boxes().length === 2 && boxes().every((box) => opacityOf(box) === 1)
    await until(landed, 2000, "generation 1 animates to 1")
    // Every element swapped in one patch: the runtime is kept, and the new ones animate on it.
    held.send(2)
    await until(() => boxes().length === 2 && boxes().every((box) => opacityOf(box) < 1), 2000, "generation 2 starts from 0")
    await until(landed, 2000, "generation 2 animates to 1")
    // Every element gone: the runtime closes; elements mounting after build a fresh one.
    held.send(0)
    await until(() => boxes().length === 0, 2000, "no element is left")
    held.send(3)
    await until(landed, 2000, "generation 3 animates to 1")
  })
})

describe("a w.* element whose start fails (#997, ADR-0074)", () => {
  const FAILED = "wardic.mount: a w.* element's mount failed; it stays at its Starting style"
  const SECOND = "wardic.provider: a second w.Provider() mounted"
  const StartModel = Schema.Struct({ on: Schema.Boolean, shown: Schema.Boolean, next: Schema.Boolean })
  type StartModel = typeof StartModel.Type
  const StartMessage = defineMessageUnion({ Set: { on: Schema.Boolean, shown: Schema.Boolean, next: Schema.Boolean } })
  type StartMessage = typeof StartMessage.Type
  const QUICK = { duration: 0.1, ease: "linear" } as const
  const listed = <A>(on: boolean, a: A): ReadonlyArray<A> => Bool.match(on, { onTrue: () => [a], onFalse: () => [] })
  /** Whether `el` is drawn at `x`, within half a pixel. */
  const atX = (el: HTMLElement, x: number): boolean => Math.abs(translateXOf(el) - x) < 0.5

  /**
   * A program whose `#box` has a `w.Text` that throws as it's read, which its start reads first, at `x` 0 and
   * animating to 50, or 80 once `on`. Where it starts: at the top, carrying `w.Provider()`, with a `#next`
   * of its own once `next`; inside a `w.*` parent, beside a `#sibling`; inside a `w.Presence`, the same; or,
   * `after`, a Variant child beside a `#sibling`, under a parent that starts `afterChildren`.
   */
  const failing = (where: "top" | "child" | "presence" | "after") => {
    const logs: Array<Logged> = []
    const reporting = Wardic.make({ env: envWith({ logs, reports: [] }) })
    const page = pageErrors()
    const text = Atom.make((): string => {
      throw new Error("its text broke")
    })
    const held = embed<StartModel, StartMessage, StartModel, Wardic.Wardic>({
      Model: StartModel,
      Set: StartModel,
      init: { on: false, shown: true, next: false },
      update: (_, message) => StartMessage.match(message, { Set: (model) => ({ model }) }),
      view: (model, h) => {
        const w = reporting.html(h)
        const to = (moved: number, rest: number): number => Bool.match(model.on, { onTrue: () => moved, onFalse: () => rest })
        // Its exit is a second's: one its presence ran would keep it on the page that long.
        // Keyed, so the box's leaving removes its own node, not the sibling's.
        const box = w.keyed("div")("box", [h.Id("box"), ...listed(where === "top", w.Provider()), w.Initial({ x: 0 }), w.Animate({ x: to(80, 50) }), w.Exit({ opacity: 0, transition: { duration: 1 } }), w.Text(text), w.Transition(QUICK)], [])
        const sibling = w.keyed("div")("sibling", [h.Id("sibling"), w.Initial({ x: 0 }), w.Animate({ x: to(80, 50) }), w.Transition(QUICK)], [])
        if (where === "child") return h.div([h.Id("root")], [w.div([h.Id("parent"), w.Initial({ x: 0 }), w.Animate({ x: to(30, 20) }), w.Transition(QUICK)], [box, sibling])])
        if (where === "presence") return h.div([h.Id("root")], [w.div([h.Id("parent"), w.Presence()], [...listed(model.shown, box), sibling])])
        if (where === "after") {
          const item = { off: { x: 0 }, on: { x: 50 } }
          const named = Bool.match(model.on, { onTrue: () => "on", onFalse: () => "off" })
          return h.div([h.Id("root")], [
            w.div([h.Id("parent"), w.Variants({ off: { x: 0 }, on: { x: 30 } }), w.Initial("off"), w.Animate(named), w.Transition({ ...QUICK, when: "afterChildren" })], [
              w.keyed("div")("box", [h.Id("box"), w.Variants(item), w.Text(text), w.Transition(QUICK)], []),
              w.keyed("div")("sibling", [h.Id("sibling"), w.Variants(item), w.Transition(QUICK)], []),
            ]),
          ])
        }
        const next = w.div([h.Id("next"), w.Provider(), w.Initial({ x: 0 }), w.Animate({ x: 40 }), w.Transition(QUICK)])
        return h.div([h.Id("root")], [...listed(model.shown, box), ...listed(model.next, next)])
      },
      toMessage: (model) => StartMessage.Set(model),
      resources: reporting.resources,
    })
    app = {
      dispose: () => {
        page.stop()
        held.dispose()
      },
    }
    return { held, logs, pageErrors: page.heard }
  }

  it("at the top: reported once, it stays at its Starting style through a render that moves its target, and its leaving gives up the Provider's root", async () => {
    const { held, logs, pageErrors } = failing("top")
    const box = await boxOf(held)
    await wait(300)
    held.send({ on: true, shown: true, next: false })
    await wait(300)
    expect(translateXOf(box), "at its Starting style, though its target moved").toBe(0)
    // On the app's reporters, the Provider's runtime's, as every element's own failure is (ADR-0074).
    expect(errorsNamed(logs, FAILED).length, "reported once").toBe(1)
    expect(pageErrors, "nothing thrown into the page").toEqual([])
    // It leaves, then another w.Provider() mounts: the root it held is free, so that one is no second.
    held.send({ on: true, shown: false, next: false })
    await until(() => held.container.querySelector("#box") === null, 2000, "it left")
    await frames(5)
    // A second provider is reported on the Mount's own runtime, Foldkit's: read from the console.
    const consoleLines = capture()
    held.send({ on: true, shown: false, next: true })
    const next = await boxOf(held, "next")
    await until(() => atX(next, 40), 2000, "the next element animates")
    consoleLines.stop()
    expect(saidTimes(consoleLines.lines, SECOND), "no second provider").toBe(0)
  })

  it("inside a w.* parent, started by its parent's start: reported once, not thrown into the page, it stays, and its parent and sibling animate", async () => {
    const { held, logs, pageErrors } = failing("child")
    const box = await boxOf(held)
    const parent = await boxOf(held, "parent")
    const sibling = await boxOf(held, "sibling")
    await until(() => atX(sibling, 50), 2000, "its sibling starts")
    held.send({ on: true, shown: true, next: false })
    await until(() => atX(sibling, 80) && atX(parent, 30), 2000, "its sibling and parent Retarget")
    expect(translateXOf(box), "at its Starting style, though its target moved").toBe(0)
    expect(errorsNamed(logs, FAILED).length, "reported once").toBe(1)
    expect(pageErrors, "nothing thrown into the page").toEqual([])
  })

  it("inside a w.Presence, started by its delivery: reported once, not thrown into the page, it stays, the sibling after it starts, and it leaves with no exit", async () => {
    const { held, logs, pageErrors } = failing("presence")
    const box = await boxOf(held)
    const sibling = await boxOf(held, "sibling")
    await until(() => atX(sibling, 50), 2000, "the sibling after it starts")
    held.send({ on: true, shown: true, next: false })
    await until(() => atX(sibling, 80), 2000, "and Retargets")
    expect(translateXOf(box), "at its Starting style, though its target moved").toBe(0)
    expect(errorsNamed(logs, FAILED).length, "reported once").toBe(1)
    expect(pageErrors, "nothing thrown into the page").toEqual([])
    // It leaves at once, its exit not run: it never started, so it has none to run.
    held.send({ on: true, shown: false, next: false })
    await until(() => !box.isConnected, 300, "gone at once")
  })

  it("a Variant child under a parent that starts afterChildren: reported once, it stays, and the parent starts once its other child has landed", async () => {
    const { held, logs, pageErrors } = failing("after")
    const box = await boxOf(held)
    const parent = await boxOf(held, "parent")
    const sibling = await boxOf(held, "sibling")
    await wait(300)
    held.send({ on: true, shown: true, next: false })
    await until(() => atX(sibling, 50), 2000, "the sibling lands")
    // Settled at its failure, it holds nothing: the parent's own leg follows its children's.
    await until(() => atX(parent, 30), 2000, "then the parent starts and lands")
    expect(translateXOf(box), "at its Starting style, though its name moved").toBe(0)
    expect(errorsNamed(logs, FAILED).length, "reported once").toBe(1)
    expect(pageErrors, "nothing thrown into the page").toEqual([])
  })
})

