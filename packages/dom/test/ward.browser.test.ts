import * as Clock from "@wardic/core/Clock"
import * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as FrameLoop from "@wardic/core/FrameLoop"
import * as InputSource from "@wardic/core/InputSource"
import * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as Rune from "@wardic/core/unstable/Rune"
import type * as PresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as Spine from "@wardic/core/unstable/Spine"
import * as Ward from "@wardic/core/unstable/Ward"
import * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as DomAnnouncer from "@wardic/dom/DomAnnouncer"
import * as DomDefaultTransition from "@wardic/dom/DomDefaultTransition"
import * as DomInterpolators from "@wardic/dom/DomInterpolators"
import * as DomPositionalKeys from "@wardic/dom/DomPositionalKeys"
import * as DomProbe from "@wardic/dom/DomProbe"
import * as DomRenderer from "@wardic/dom/DomRenderer"
import * as FlushGate from "@wardic/dom/FlushGate"
import * as ReorderController from "@wardic/dom/ReorderController"
import * as DomWard from "@wardic/dom/unstable/DomWard"
import * as DragControls from "@wardic/dom/unstable/DragControls"
import * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import * as Feature from "@wardic/dom/unstable/Feature"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import { drag } from "@wardic/dom/unstable/features/Drag"
import { focus } from "@wardic/dom/unstable/features/Focus"
import { hover } from "@wardic/dom/unstable/features/Hover"
import { inView } from "@wardic/dom/unstable/features/InView"
import * as Keys from "@wardic/dom/unstable/features/Keys"
import { layout } from "@wardic/dom/unstable/features/Layout"
import * as LiveStyle from "@wardic/dom/unstable/LiveStyle"
import { pan } from "@wardic/dom/unstable/features/Pan"
import { press } from "@wardic/dom/unstable/features/Press"
import * as ReorderInput from "@wardic/dom/unstable/ReorderInput"
import * as Spans from "@wardic/core/Spans"
import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { constFalse, constVoid } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as References from "effect/References"
import * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"
import { testReactivity, wardCases } from "../../core/test/ward-cases.ts"

/**
 * Core's ward over the page (#1124's 3b, Q2, Q23): the shared cases through `DomWard`, and the page's own
 * (D1 to D8, D11 to D45), on a page built here as a binding's provider builds one, its frames pumped by the test.
 */

const FRAME = 1000 / 60
const LINEAR = { type: "tween", duration: 0.1, ease: "linear" } as const

/** Refresh frames the test pumps. */
const pumped = () => {
  let queue: Array<(time: number) => void> = []
  let now = 0
  const source: RefreshFrameSource.Shape = {
    requestFrame: (callback: (time: number) => void) => {
      queue.push(callback)
      return callback
    },
    cancelFrame: (handle: unknown) => {
      queue = queue.filter((callback) => callback !== handle)
    },
    now: () => now,
  } as unknown as RefreshFrameSource.Shape
  const frame = (time: number): void => {
    now = time
    const due = queue
    queue = []
    for (const callback of due) callback(time)
  }
  return { source, frame }
}

/** The DOM's Environment on pumped frames: `DomLive`'s pieces, its Clock the test's. */
const envOf = (source: RefreshFrameSource.Shape) =>
  FrameLoop.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Clock.layer.pipe(Layer.provideMerge(RefreshFrameSource.layer(source))),
        DomRenderer.layer,
        DomProbe.layer,
        DomInterpolators.layer,
        DomPositionalKeys.layer,
        DomDefaultTransition.layer,
        DomAnnouncer.layer,
      ),
    ),
    Layer.provideMerge(AtomRegistry.layer),
  )

/**
 * A page as a binding's provider holds one (Foldkit's `services.ts`): its runtime, gate and Feature
 * registry, and the Features it gives, none unless `features` names some. Its runtime given `extra` too, its
 * synchronous runs counted. A test's, not public API.
 */
const pageOf = (features: ReadonlyArray<Feature.Feature> = [], extra: Context.Context<never> = Context.empty()) => {
  const frames = pumped()
  const scope = Scope.makeUnsafe()
  const memoMap = Layer.makeMemoMapUnsafe()
  const layer = Layer.merge(FlushGate.layer({ batch: (apply) => apply() }), Layer.succeed(Feature.ProjectionOptions)({ reducedMotion: constFalse })).pipe(
    Layer.provideMerge(envOf(frames.source)),
  )
  const context = Context.merge(Effect.runSync(Layer.buildWithMemoMap(layer, memoMap, scope)), extra)
  const runner = Effect.runSync(Effect.provideContext(WardicServices.makeRunner<Feature.ProviderServices>(), Context.add(context, Scope.Scope, scope)))
  let runs = 0
  const runtime: Feature.FeatureRuntime = {
    ...runner,
    memoMap,
    runSync: <A, E>(effect: Effect.Effect<A, E, Feature.ProviderServices>): A => {
      runs += 1
      return runner.runSync(effect)
    },
  }
  const registry = Feature.clientRegistry(runtime, () => Promise.resolve())
  const page: DomWard.Page = {
    runtime,
    gate: Context.get(context, FlushGate.FlushGate),
    reducedMotion: constFalse,
    skipAnimations: constFalse,
    positionalKeys: Context.get(context, ReducedMotion.PositionalKeys),
    defaultTransition: Context.get(context, DefaultTransition.DefaultTransition),
    ...ElementSetup.valueReadsOf({ ownValues: undefined, measuredPairs: undefined, variableValues: undefined }),
    features: registry.section(features),
    registry,
  }
  let time = 0
  return {
    page,
    step: () => {
      time += FRAME
      frames.frame(time)
    },
    runs: () => runs,
  }
}

/** A box on the page. */
const box = (): HTMLElement => {
  const element = document.createElement("div")
  element.style.width = "100px"
  element.style.height = "100px"
  document.body.append(element)
  return element
}

/** An element's opacity as written on it: 1 where none is. */
const opacityOf = (element: HTMLElement): number => {
  const written = element.style.opacity
  if (written === "") return 1
  return Number(written)
}

/** An element's drawn translate on `key`'s axis, or its opacity: as written on it, so one off show (`display: none`) still reads. */
const drawn = (element: HTMLElement, key: "x" | "y" | "opacity"): number => {
  if (key === "opacity") return opacityOf(element)
  const transform = element.style.transform
  if (transform === "") return 0
  if (transform === "none") return 0
  const matrix = new DOMMatrix(transform)
  if (key === "x") return matrix.m41
  return matrix.m42
}

wardCases<HTMLElement>({
  runtime: () => {
    const { page, step } = pageOf()
    return { layer: DomWard.layer(page), step, offShow: (element) => element.style.display === "none" }
  },
  subject: () => box(),
  valueOf: drawn,
  setOpacity: (element, opacity) => {
    element.style.opacity = String(opacity)
  },
})

/**
 * A page, its runtime given `extra` too, `DomWard`'s Environment on it (`layerOf`'s, `DomWard.layer` where not
 * said), frames the test pumps, and its runtime's synchronous runs so far.
 */
const harness = (
  features: ReadonlyArray<Feature.Feature> = [],
  options: DomWard.LayerOptions = {},
  layerOf: typeof DomWard.layer = DomWard.layer,
  extra: Context.Context<never> = Context.empty(),
) => {
  const { page, step, runs } = pageOf(features, extra)
  const { reactivity, recheck } = testReactivity()
  const context = Effect.runSync(Layer.build(layerOf(page, options).pipe(Layer.provide(Layer.succeed(Reactivity.Reactivity, reactivity)))).pipe(Scope.provide(Scope.makeUnsafe())))
  const frames = async (n: number): Promise<void> => {
    recheck()
    await new Promise((resolve) => setTimeout(resolve, 0))
    for (let i = 0; i < n; i++) {
      step()
      recheck()
    }
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return { context, frames, recheck, page, runs }
}

/**
 * Zero-delay tasks, with no frame pumped, until `done`; it fails as `what` after `timeoutMs`. A Feature's chunk comes
 * from the dev server, so a wait for it is bounded by time: 50 tasks, ~280 ms, ran out before it on a busy CI (#1146).
 */
const untilTasks = async (done: () => boolean, what: string, timeoutMs = 4000): Promise<void> => {
  const start = performance.now()
  while (!done()) {
    if (performance.now() - start >= timeoutMs) throw new Error(`untilTasks: ${what} still false after ${timeoutMs} ms`)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/**
 * What a ward that brings its own Features is given: dom's loads, as the hooks' `createWard` gives them. One given
 * none brings none (#1124's PR 4, Q16 (b)).
 */
const BRINGS: Ward.MakeOptions = { given: { loads: DomWard.LOADS } }

/** A pointer coming over `element`'s middle, and leaving it. */
const pointerOver = (element: HTMLElement): void => {
  const box = element.getBoundingClientRect()
  const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 4, pointerId: 1, pointerType: "mouse", bubbles: true }
  element.dispatchEvent(new PointerEvent("pointerover", at))
  element.dispatchEvent(new PointerEvent("pointerenter", { ...at, bubbles: false }))
  element.dispatchEvent(new PointerEvent("pointermove", at))
}
const pointerOut = (element: HTMLElement): void => {
  const at = { clientX: -10, clientY: -10, pointerId: 1, pointerType: "mouse", bubbles: true }
  element.dispatchEvent(new PointerEvent("pointerout", at))
  element.dispatchEvent(new PointerEvent("pointerleave", { ...at, bubbles: false }))
}

describe("D1: an element's setup", () => {
  it("a key starts from the element's own style", async () => {
    const { context, frames } = harness()
    const element = box()
    element.style.opacity = "0.5"
    const ward = DomWard.makeUnsafe({ animate: { opacity: 1 }, transition: LINEAR }, context)
    Ward.attachUnsafe(ward, element)
    await frames(2)
    const midway = Number(getComputedStyle(element).opacity)
    expect(midway).toBeGreaterThan(0.5)
    expect(midway).toBeLessThan(1)
  })
})

describe("D2: the leave", () => {
  it("off show an element is `display: none`, and comes back with its own", async () => {
    const { context, frames } = harness()
    let on = true
    const element = box()
    element.style.display = "flex"
    const ward = DomWard.makeUnsafe({ show: () => on }, context)
    Ward.attachUnsafe(ward, element)
    on = false
    await frames(1)
    expect(element.style.display).toBe("none")
    on = true
    await frames(1)
    expect(element.style.display).toBe("flex")
  })
})

describe("D3: gestures through dom's Features", () => {
  it("a hover turns its read and its target, its events carrying the Subject, where it was on it, and the page's own", async () => {
    const { context, frames } = harness([hover])
    const element = box()
    const ward = DomWard.makeUnsafe({ initial: { x: 0 }, whileHover: { x: 20 }, transition: LINEAR }, context)
    const heard: Array<Ward.Events<DomWard.Takes>["hoverStart"]> = []
    Ward.on(ward, "hoverStart", (event) => heard.push(event))
    Ward.attachUnsafe(ward, element)
    pointerOver(element)
    expect(ward.hovering()).toBe(true)
    expect(heard[0]?.subject).toBe(element)
    expect(heard[0]?.within.x).toBeCloseTo(0.5)
    expect(heard[0]?.within.y).toBeCloseTo(0.25)
    expect(heard[0]?.event).toBeInstanceOf(PointerEvent)
    await frames(10)
    expect(drawn(element, "x")).toBeCloseTo(20)
    pointerOut(element)
    expect(ward.hovering()).toBe(false)
  })

  it("a press tells its tap, and whether a pointer made it", () => {
    const { context } = harness([press])
    const element = box()
    const ward = DomWard.makeUnsafe({ whilePress: { scale: 0.9 } }, context)
    const taps: Array<Ward.Events<DomWard.Takes>["tap"]> = []
    Ward.on(ward, "tap", (event) => taps.push(event))
    Ward.attachUnsafe(ward, element)
    const box_ = element.getBoundingClientRect()
    const at = { clientX: box_.left + 10, clientY: box_.top + 10, pointerId: 3, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", at))
    expect(ward.pressing()).toBe(true)
    element.dispatchEvent(new PointerEvent("pointerup", { ...at, buttons: 0 }))
    expect(ward.pressing()).toBe(false)
    expect(taps.map((tap) => tap.input)).toEqual(["pointer"])
  })
})

describe("D4: a Feature brought from inside the ward", () => {
  it("a ward on a page that gives no hover loads it, its first frames drawn meanwhile, and hovers once it lands", async () => {
    const { context, frames } = harness()
    const element = box()
    const ward = DomWard.makeUnsafe({ initial: { y: 0 }, animate: { y: 5 }, whileHover: { x: 20 }, transition: LINEAR }, context, BRINGS)
    Ward.attachUnsafe(ward, element)
    await frames(10)
    expect(drawn(element, "y")).toBeCloseTo(5)
    // The Feature's chunk arrives a task or two later.
    for (let i = 0; i < 50; i++) {
      pointerOut(element)
      pointerOver(element)
      if (ward.hovering()) break
      await frames(1)
    }
    expect(ward.hovering()).toBe(true)
  })
})

describe("D8: a rune's callbacks", () => {
  it("each hears its gesture as Motion's is called, and one that throws leaves the gesture going", () => {
    const { context } = harness([hover])
    const element = box()
    const told: Array<unknown> = []
    const ward = DomWard.makeUnsafe(
      {
        onHoverStart: (event: unknown, info: { readonly point: { readonly x: number } }) => told.push(["start", event instanceof PointerEvent, typeof info.point.x]),
        onHoverEnd: () => {
          throw new Error("an app's callback")
        },
      },
      context,
    )
    Ward.attachUnsafe(ward, element)
    pointerOver(element)
    pointerOut(element)
    pointerOver(element)
    expect(told).toEqual([
      ["start", true, "number"],
      ["start", true, "number"],
    ])
  })

  it("a callback in a slot filled after the attach is heard, its gesture asked for only then, and the one called is the one given now", async () => {
    const { context, frames } = harness([hover])
    const element = box()
    const slot = Object.freeze({ [Symbol.for("binding.rune")]: true })
    const told: Array<string> = []
    const ward = DomWard.makeUnsafe(Rune.joinAll([{ animate: { x: 1 } }, slot]), context)
    Ward.attachUnsafe(ward, element)
    pointerOver(element)
    expect(ward.hovering()).toBe(false)
    pointerOut(element)
    Ward.fill(ward, slot, { onHoverStart: () => told.push("first") })
    await frames(1)
    pointerOver(element)
    pointerOut(element)
    Ward.fill(ward, slot, { onHoverStart: () => told.push("second") })
    pointerOver(element)
    expect(told).toEqual(["first", "second"])
  })
})

describe("D5: drag", () => {
  it("dom's track moves the element on its axis, its read and events turned, and it stays where it's let go", async () => {
    const { context, frames } = harness([drag])
    const element = box()
    const ward = DomWard.makeUnsafe({ drag: "x", dragMomentum: false }, context)
    const told: Array<string> = []
    Ward.on(ward, "dragStart", () => told.push("start"))
    Ward.on(ward, "dragEnd", (event) => told.push(`end ${event.endedBy}`))
    Ward.attachUnsafe(ward, element)
    await frames(1)
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 7, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30, 40, 50]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await frames(1)
    }
    expect(ward.dragging()).toBe(true)
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 50, buttons: 0 }))
    await frames(10)
    expect(ward.dragging()).toBe(false)
    expect(drawn(element, "x")).toBeGreaterThan(30)
    expect(drawn(element, "y")).toBe(0)
    expect(told).toEqual(["start", "end release"])
  })
})

describe("D6: layout", () => {
  it("a commit the binding tells measures the element again, its layout animation told as it starts and lands", async () => {
    const commits = new Set<(value: void) => void>()
    const { context, frames } = harness([layout], {
      commits: (emit) => {
        commits.add(emit)
        return () => {
          commits.delete(emit)
        }
      },
    })
    const element = box()
    const ward = DomWard.makeUnsafe({ layout: true, transition: LINEAR }, context)
    const told: Array<string> = []
    Ward.on(ward, "layoutStart", () => told.push("start"))
    Ward.on(ward, "layoutComplete", () => told.push("complete"))
    Ward.attachUnsafe(ward, element)
    await frames(2)
    element.style.marginLeft = "120px"
    for (const emit of commits) emit()
    for (let i = 0; i < 30; i++) {
      await frames(1)
      if (told.includes("complete")) break
    }
    expect(told).toEqual(["start", "complete"])
  })

  it("a change of its `layoutDependency` measures it again, with no commit told", async () => {
    const { context, frames, recheck } = harness([layout])
    const element = box()
    let dependency = 0
    const ward = DomWard.makeUnsafe({ layout: true, layoutDependency: () => dependency, transition: LINEAR }, context)
    const told: Array<string> = []
    Ward.on(ward, "layoutStart", () => told.push("start"))
    Ward.attachUnsafe(ward, element)
    await frames(2)
    element.style.marginLeft = "80px"
    dependency = 1
    recheck()
    for (let i = 0; i < 30; i++) {
      await frames(1)
      if (told.includes("start")) break
    }
    expect(told).toEqual(["start"])
  })
})

describe("D7: under a presence", () => {
  it("a `wait` presence holds an entering element where it starts until the leaver has gone, and its record is the element's", async () => {
    const { context, frames } = harness()
    const element = box()
    const starts: Array<() => void> = []
    const records: Array<PresenceRecord.PresenceRecord> = []
    const presence: PresenceRecord.PresenceContextValue = {
      register: (record) => {
        records.push(record)
        return () => undefined
      },
      hold: (_subject, start) => {
        starts.push(start)
        return () => undefined
      },
    }
    const ward = DomWard.makeUnsafe({ initial: { x: 0 }, animate: { x: 40 }, exit: { x: -40 }, transition: LINEAR }, context, { presence })
    Ward.attachUnsafe(ward, element)
    await frames(10)
    expect(drawn(element, "x")).toBe(0)
    expect(records.map((record) => record.subject)).toEqual([element])
    expect(records[0]?.exitOf(undefined, undefined).values).toMatchObject({ x: -40 })
    starts[0]?.()
    await frames(10)
    expect(drawn(element, "x")).toBeCloseTo(40)
  })
})

/** A box placed at `left`, out of the flow: a layout node's box the test sets. */
const placed = (left: number): HTMLElement => {
  const element = box()
  element.style.position = "absolute"
  element.style.top = "0px"
  element.style.left = `${left}px`
  return element
}

/** Where an element is drawn on the page, its layout's flight and its own transform with it. */
const drawnLeft = (element: HTMLElement): number => element.getBoundingClientRect().left

/** A binding's commits, told by the test. */
const committing = () => {
  const commits = new Set<(value: void) => void>()
  const options: DomWard.LayerOptions = {
    commits: (emit) => {
      commits.add(emit)
      return () => {
        commits.delete(emit)
      }
    },
  }
  return { options, commit: () => commits.forEach((emit) => emit()) }
}

describe("D11: a layout node's place among the wards", () => {
  it("a layout animation with no transition of its own takes the one of the ward it follows", async () => {
    const { options, commit } = committing()
    const { context, frames } = harness([layout], options)
    const leader = DomWard.makeUnsafe({ variants: { open: {} }, animate: "open", transition: { type: "tween", duration: 0.05, ease: "linear" } }, context)
    const element = placed(0)
    const ward = DomWard.makeUnsafe({ variants: { open: {} }, layout: true }, context, { follow: leader })
    const told: Array<string> = []
    Ward.on(ward, "layoutStart", () => told.push("start"))
    Ward.on(ward, "layoutComplete", () => told.push("complete"))
    Ward.attachUnsafe(leader, box())
    Ward.attachUnsafe(ward, element)
    await frames(2)
    element.style.left = "120px"
    commit()
    // The leader's 0.05 s, where the default layout transition would take 0.45 s.
    await frames(8)
    expect(told).toEqual(["start", "complete"])
  })
})

describe("D12: a node raised while it's dragged", () => {
  it("a ward its binding raises paints over the rest while it's dragged, and one it doesn't stays as it is", async () => {
    const { context, frames } = harness([drag, layout])
    const dragOver = async (raised: boolean): Promise<string> => {
      const element = placed(0)
      const ward = DomWard.makeUnsafe({ layout: true, drag: "x", dragMomentum: false }, context, { given: { raiseWhileDragged: raised } })
      Ward.attachUnsafe(ward, element)
      await frames(2)
      const at = element.getBoundingClientRect()
      const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 9, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
      element.dispatchEvent(new PointerEvent("pointerdown", down))
      for (const step of [10, 20, 30]) {
        window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
        await frames(1)
      }
      const zIndex = element.style.zIndex
      window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 30, buttons: 0 }))
      await frames(2)
      return zIndex
    }
    expect(await dragOver(true)).toBe("2")
    expect(await dragOver(false)).toBe("")
  })
})

describe("D13: a layout group", () => {
  it("a `layoutId` is its group's: a twin in the same group flies from the other's box, and one in another doesn't", async () => {
    const { context, frames } = harness([layout])
    const twin = async (group: string): Promise<number> => {
      const first = placed(0)
      const ward = DomWard.makeUnsafe({ layoutId: "photo", transition: { type: "tween", duration: 1, ease: "linear" } }, context, { given: { layoutGroup: "cards" } })
      Ward.attachUnsafe(ward, first)
      await frames(2)
      const second = placed(300)
      const other = DomWard.makeUnsafe({ layoutId: "photo", transition: { type: "tween", duration: 1, ease: "linear" } }, context, { given: { layoutGroup: group } })
      Ward.attachUnsafe(other, second)
      await frames(3)
      const left = drawnLeft(second)
      Ward.endUnsafe(other)
      Ward.endUnsafe(ward)
      first.remove()
      second.remove()
      return left
    }
    expect(await twin("cards")).toBeLessThan(250)
    expect(await twin("lists")).toBeCloseTo(300)
  })
})

/** Three rows in a column of their own, each 40px tall: the middle one is the one that leaves. */
const column = () => {
  const list = document.createElement("div")
  list.style.position = "relative"
  document.body.append(list)
  const row = (): HTMLElement => {
    const element = document.createElement("div")
    element.style.height = "40px"
    element.style.width = "100px"
    list.append(element)
    return element
  }
  return [row(), row(), row()] as const
}

/** Where an element's top is drawn on the page. */
const drawnTop = (element: HTMLElement): number => element.getBoundingClientRect().top

describe("D14: `pop`", () => {
  it("a leaving element is pinned where it was, out of the flow, and let go once it's gone", async () => {
    const { context, frames } = harness()
    const [, middle, last] = column()
    let on = true
    const ward = DomWard.makeUnsafe({ show: () => on, pop: true, exit: { opacity: 0 }, transition: LINEAR }, context)
    Ward.attachUnsafe(ward, middle)
    await frames(1)
    const where = drawnTop(middle)
    on = false
    await frames(1)
    expect(ward.exiting()).toBe(true)
    expect(middle.style.position).toBe("absolute")
    expect(drawnTop(middle)).toBeCloseTo(where)
    // What came after it takes its place at once: it's out of the flow.
    expect(drawnTop(last)).toBeCloseTo(where)
    await frames(10)
    expect(ward.exiting()).toBe(false)
    expect(middle.style.display).toBe("none")
    expect(middle.style.position).toBe("")
    expect(middle.style.pointerEvents).toBe("")
  })

  it("one shown again as it leaves is let go at once, back in the flow; one with no `pop` stays in it", async () => {
    const { context, frames } = harness()
    const [first, middle] = column()
    let on = true
    let firstOn = true
    const ward = DomWard.makeUnsafe({ show: () => on, pop: "bottom-right", exit: { opacity: 0 }, transition: LINEAR }, context)
    const unpopped = DomWard.makeUnsafe({ show: () => firstOn, exit: { opacity: 0 }, transition: LINEAR }, context)
    Ward.attachUnsafe(ward, middle)
    Ward.attachUnsafe(unpopped, first)
    await frames(1)
    on = false
    firstOn = false
    await frames(2)
    expect(middle.style.position).toBe("absolute")
    expect(middle.style.bottom).not.toBe("")
    expect(first.style.position).toBe("")
    on = true
    await frames(1)
    expect(middle.style.position).toBe("")
    expect(middle.style.bottom).toBe("")
  })

  it("a `layout` element beside it moves into its place by animation, the layout told as it pops", async () => {
    const { context, frames } = harness([layout])
    const [, middle, last] = column()
    let on = true
    const ward = DomWard.makeUnsafe({ show: () => on, pop: true, exit: { opacity: 0 }, transition: { type: "tween", duration: 1, ease: "linear" } }, context)
    const beside = DomWard.makeUnsafe({ layout: true, transition: { type: "tween", duration: 0.3, ease: "linear" } }, context)
    Ward.attachUnsafe(ward, middle)
    Ward.attachUnsafe(beside, last)
    await frames(2)
    const from = drawnTop(last)
    const to = drawnTop(middle)
    on = false
    await frames(6)
    // Its layout moved it up a row at once; its projection draws it on its way there, a third of the way.
    expect(drawnTop(last)).toBeGreaterThan(to + 5)
    expect(drawnTop(last)).toBeLessThan(from - 3)
  })
})

/**
 * A pointer that presses `element` and drags it down by `dy` and right by half that, a frame a step, and
 * lets go: where it was drawn across, from its place, as the drag went on.
 */
const dragDown = async (element: HTMLElement, dy: number, frames: (n: number) => Promise<void>): Promise<number> => {
  const at = element.getBoundingClientRect()
  const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 11, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
  element.dispatchEvent(new PointerEvent("pointerdown", down))
  let across = 0
  for (let step = 10; step <= dy; step += 10) {
    window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step / 2, clientY: down.clientY + step }))
    await frames(1)
    across = Math.max(across, Math.abs(drawn(element, "x")))
  }
  window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + dy / 2, clientY: down.clientY + dy, buttons: 0 }))
  await frames(2)
  return across
}

/**
 * A Reorder group of `a`, `b` and `c` on the page, its items core's wards on `li`s, each joined to its
 * item's driver through what its ward is given, as a binding joins one: the group's axis, its samples, its
 * node, its keys, and its lift through the rune's own `lifted`.
 */
const reorderList = (h: ReturnType<typeof harness>, more: object = {}) => {
  const list = document.createElement("ul")
  list.style.cssText = "position:relative;margin:0;padding:0;list-style:none"
  document.body.append(list)
  const state = { items: ["a", "b", "c"], orders: [] as Array<ReadonlyArray<string>> }
  const controller = h.page.runtime.runSync(
    ReorderController.make<string>({
      values: () => state.items,
      onReorder: (next) => {
        state.items = next
        state.orders.push(next)
      },
      axis: () => Option.some("y" as const),
    }).pipe(Effect.provide(h.page.registry.built() as Context.Context<ReorderController.Services>), Scope.provide(Scope.makeUnsafe())),
  )
  controller.attach(list)
  const lifted = new Map<string, boolean>()
  const rows = state.items.map((value) => {
    const row = document.createElement("li")
    row.style.cssText = "height:40px;width:100px"
    row.tabIndex = 0
    list.append(row)
    const driver = controller.item(value, () => Option.some(row), (on) => {
      lifted.set(value, on)
      h.recheck()
    })
    const given: DomWard.Given = {
      dragAxis: () => ReorderController.itemDragAxis(driver.dragAxis()),
      onDragSample: driver.onSample,
      // Its lift raised by its rune's own `lifted`, as the hooks' item has it: the group's own call does nothing more.
      onLayoutHandle: (handle) => driver.register({ layoutBox: handle.layoutBox, dragOffset: handle.dragOffset, layoutVersion: handle.layoutVersion, setLifted: constVoid }),
      onInput: (element, input, watch, fork) =>
        watch((onDefect) => Effect.provideService(ReorderInput.watchItemInput(element, driver, fork, onDefect), InputSource.InputSource, input)),
      keysTaken: () => true,
    }
    // A free drag in its rune: its group's axis holds it to a column.
    const ward = DomWard.makeUnsafe({ layout: true, drag: true, dragMomentum: false, whileTap: { scale: 0.9 }, lifted: () => lifted.get(value) === true, ...more }, h.context, { given })
    Ward.attachUnsafe(ward, row)
    return { row, ward }
  })
  return { rows: rows.map((made) => made.row), wards: rows.map((made) => made.ward), state }
}

describe("D15: a Reorder item", () => {
  it("a ward joined to its group's driver through what it's given reorders by a drag, along the group's axis", async () => {
    const h = harness([drag, layout])
    const { rows, state } = reorderList(h)
    await h.frames(2)
    const across = await dragDown(rows[1], 60, h.frames)
    expect(state.orders[0]).toEqual(["a", "c", "b"])
    expect(across, "held to its group's column").toBeLessThan(1)
  })

  it("its keys are its group's: a key lifts it, raised over the rest while it's held, its press hearing none, and an arrow moves it a place", async () => {
    const h = harness([drag, layout, press])
    const { rows, wards, state } = reorderList(h)
    await h.frames(2)
    const [first] = rows
    first.focus()
    first.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }))
    await h.frames(1)
    expect(first.style.zIndex).toBe("2")
    expect(wards[0]?.pressing(), "its press hears no Space: the reorder's").toBe(false)
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true }))
    await h.frames(2)
    expect(state.orders[0]).toEqual(["b", "a", "c"])
  })

  it("a press its binding says isn't its drag's starts none: a grip's, elsewhere", async () => {
    const { context, frames } = harness([drag])
    const element = placed(0)
    const ward = DomWard.makeUnsafe({ drag: "x", dragMomentum: false }, context, { given: { dragListen: () => false } })
    Ward.attachUnsafe(ward, element)
    await frames(1)
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 15, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await frames(1)
    }
    expect(ward.dragging()).toBe(false)
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 30, buttons: 0 }))
    await frames(1)
  })
})

describe("D18: focus", () => {
  it("`focusing` reads the element's focus as the page moves it: on it, inside it, and whether it's shown", async () => {
    const { context, frames } = harness([focus])
    const element = box()
    element.tabIndex = 0
    const inner = document.createElement("button")
    element.append(inner)
    const ward = DomWard.makeUnsafe({}, context)
    Ward.attachUnsafe(ward, element)
    expect(ward.focusing()).toBe(false)
    await frames(1)
    element.focus()
    expect([ward.focusing(), ward.focusing({ within: true })]).toEqual([true, true])
    expect(ward.focusing({ visible: true }), "shown as the page shows it").toBe(element.matches(":focus-visible"))
    inner.focus()
    expect([ward.focusing(), ward.focusing({ within: true })]).toEqual([false, true])
    inner.blur()
    expect([ward.focusing(), ward.focusing({ within: true })]).toEqual([false, false])
  })
})

describe("D19: a ward's own Features", () => {
  it("are read before the page's and before any it would bring: a hover it was given works at once, with nothing loaded", () => {
    const h = harness()
    const element = box()
    const own = h.page.registry.section([hover])
    const ward = DomWard.makeUnsafe({ whileHover: { x: 20 } }, h.context, { given: { features: own } })
    Ward.attachUnsafe(ward, element)
    pointerOver(element)
    expect(ward.hovering()).toBe(true)
  })
})

describe("D20: a wide-gamut colour", () => {
  it("brings the `colors` Feature as its first target shows one, before any frame, on a page that gives none", async () => {
    const h = harness()
    const element = box()
    const ward = DomWard.makeUnsafe({ initial: { color: "rgb(0, 0, 0)" }, animate: { color: "oklch(0.7 0.1 200)" }, transition: LINEAR }, h.context, BRINGS)
    const has = (): boolean => GestureFeatures.hasService(h.page.registry.built(), Keys.Colors)
    expect(has()).toBe(false)
    Ward.attachUnsafe(ward, element)
    // Tasks alone, no frame pumped: its leg never runs, so its target is what asks.
    await untilTasks(has, "the `colors` Feature built")
  })
})

describe("D17: a keyboard lift", () => {
  it("has a lifted item's `whileDrag` on while a key holds it, with no drag, and off once it's let go", async () => {
    const h = harness([drag, layout, press])
    const { rows, wards } = reorderList(h, { whileDrag: { opacity: 0.5 }, transition: LINEAR })
    await h.frames(2)
    const [first] = rows
    first.focus()
    first.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }))
    await h.frames(10)
    expect(Number(first.style.opacity)).toBeCloseTo(0.5)
    expect(wards[0]?.dragging(), "a lift is no drag: its translate keys stay its own").toBe(false)
    first.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }))
    await h.frames(10)
    expect(Number(first.style.opacity)).toBeCloseTo(1)
  })
})

describe("D16: a drag held for its layout node", () => {
  it("an element whose `layout` code lands after its drag's is dragged through its node once it has one", async () => {
    const h = harness([drag])
    const element = placed(0)
    const ward = DomWard.makeUnsafe({ layout: true, drag: "x", dragMomentum: false }, h.context, { given: { raiseWhileDragged: true, loads: DomWard.LOADS } })
    Ward.attachUnsafe(ward, element)
    // The `layout` code the ward brought for itself, a task or two later.
    for (let i = 0; i < 50; i++) {
      if (Predicate.isNotUndefined(Keys.projectionIn(h.page.registry.built()))) break
      await h.frames(1)
    }
    await h.frames(2)
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 13, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await h.frames(1)
    }
    // Raised: the projection's own, so its drag drives its node.
    expect(element.style.zIndex).toBe("2")
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 30, buttons: 0 }))
    await h.frames(2)
  })
})

describe("D21: a drag takes a press over", () => {
  it("its press, held through the drag, is over once it's let go: `pressing` false, its `whileTap` off, and neither a tap nor a cancel told", async () => {
    const { context, frames } = harness([drag, press])
    const element = box()
    const ward = DomWard.makeUnsafe({ drag: "x", dragMomentum: false, whileTap: { opacity: 0.5 }, transition: LINEAR }, context)
    const told: Array<string> = []
    Ward.on(ward, "tap", () => told.push("tap"))
    Ward.on(ward, "tapCancel", () => told.push("tapCancel"))
    Ward.attachUnsafe(ward, element)
    await frames(1)
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 9, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30, 40]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await frames(1)
    }
    expect([ward.pressing(), ward.dragging()]).toEqual([true, true])
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 40, buttons: 0 }))
    await frames(10)
    expect([ward.pressing(), ward.dragging()]).toEqual([false, false])
    expect(Number(element.style.opacity)).toBeCloseTo(1)
    expect(told).toEqual([])
  })
})

describe("D22: a rune's drag callbacks", () => {
  it("each is called as Motion's is, with its event and its info, from a rune after another", async () => {
    const { context, frames } = harness([drag])
    const element = box()
    const told: Array<string> = []
    const moved = (name: string) => (event: unknown, info: { readonly offset: { readonly x: number } }) => told.push(`${name} ${event instanceof PointerEvent} ${Math.sign(info.offset.x)}`)
    const callbacks = {
      onDragStart: moved("start"),
      onDrag: moved("drag"),
      onDragEnd: moved("end"),
      onDirectionLock: (axis: string) => told.push(`lock ${axis}`),
      onDragTransitionEnd: (...args: ReadonlyArray<unknown>) => told.push(`transitionEnd ${args.length}`),
    }
    const ward = DomWard.makeUnsafe(Rune.joinAll([{ drag: true, dragDirectionLock: true, dragMomentum: false }, callbacks]), context)
    Ward.attachUnsafe(ward, element)
    await frames(1)
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 11, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await frames(1)
    }
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 30, buttons: 0 }))
    for (let i = 0; i < 30; i++) {
      await frames(1)
      if (told.some((line) => line.startsWith("transitionEnd"))) break
    }
    expect(told.slice(0, 3)).toEqual(["lock x", "start true 1", "drag true 1"])
    expect(told.filter((line) => line.startsWith("end"))).toEqual(["end true 1"])
    expect(told.at(-1)).toBe("transitionEnd 0")
  })
})

describe("D23: a ward's own skipped animations", () => {
  it("its layout node lands a layout change at once, on a page that animates them", async () => {
    const commits = new Set<(value: void) => void>()
    const { context, frames } = harness([layout], {
      commits: (emit) => {
        commits.add(emit)
        return () => {
          commits.delete(emit)
        }
      },
    })
    const element = box()
    const ward = DomWard.makeUnsafe({ layout: true, transition: LINEAR }, context, { skipAnimations: () => true })
    Ward.attachUnsafe(ward, element)
    await frames(2)
    element.style.marginLeft = "120px"
    for (const emit of commits) emit()
    await frames(1)
    expect(drawn(element, "x")).toBe(0)
  })

  it("its drag's release lands at once where its momentum would take it, its end told", async () => {
    const { context, frames } = harness([drag])
    const element = box()
    const ward = DomWard.makeUnsafe({ drag: "x" }, context, { skipAnimations: () => true })
    const told: Array<string> = []
    Ward.on(ward, "dragTransitionEnd", () => told.push("transitionEnd"))
    Ward.attachUnsafe(ward, element)
    await frames(1)
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 13, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 30, 60, 90]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await frames(1)
    }
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 90, buttons: 0 }))
    await frames(3)
    expect(told).toEqual(["transitionEnd"])
    expect(drawn(element, "x")).toBeGreaterThan(90)
  })
})

describe("D24: `ready`", () => {
  /** Frames until `done`, for a Feature's chunk that arrives a task or two later. */
  const until = async (frames: (n: number) => Promise<void>, done: () => boolean): Promise<void> => {
    for (let i = 0; i < 50; i++) {
      if (done()) return
      await frames(1)
    }
  }

  it("is told as a ward that asks for no Feature is attached, and once the Feature one asked for has arrived: once", async () => {
    const { context, frames } = harness()
    const [still, dragged] = [box(), box()]
    const told: Array<string> = []
    const plain = DomWard.makeUnsafe({ animate: { x: 1 } }, context)
    const dragging = DomWard.makeUnsafe({ drag: true }, context, BRINGS)
    Ward.on(plain, "ready", (event) => told.push(`plain ${event.subject === still}`))
    Ward.on(dragging, "ready", (event) => told.push(`dragged ${event.subject === dragged}`))
    Ward.attachUnsafe(plain, still)
    expect(told).toEqual(["plain true"])
    Ward.attachUnsafe(dragging, dragged)
    expect(told, "its drag still on its way").toEqual(["plain true"])
    await until(frames, () => told.length > 1)
    expect(told).toEqual(["plain true", "dragged true"])
    await frames(3)
    expect(told.length, "told once").toBe(2)
  })

  it("waits for a gesture a listener asked for, and for the Features its binding gave it to arrive", async () => {
    const h = harness()
    const [listened, given] = [box(), box()]
    const told: Array<string> = []
    const tapped = DomWard.makeUnsafe({}, h.context, BRINGS)
    Ward.on(tapped, "tap", constVoid)
    Ward.on(tapped, "ready", () => told.push("listened"))
    const loading = { held: true }
    const section: Feature.FeatureSection = { services: () => h.page.registry.build([hover]), pending: () => loading.held, strict: false }
    const own = DomWard.makeUnsafe({ whileHover: { x: 1 } }, h.context, { given: { features: section } })
    Ward.on(own, "ready", () => told.push("given"))
    Ward.attachUnsafe(tapped, listened)
    Ward.attachUnsafe(own, given)
    expect(told).toEqual([])
    await until(h.frames, () => told.length > 0)
    expect(told, "the press it listens for has arrived; the load it was given is still on its way").toEqual(["listened"])
    loading.held = false
    await h.frames(1)
    expect(told).toEqual(["listened", "given"])
  })

  it("is told at once on a page that gives the Features a ward asks for; a layout waits for its own", async () => {
    const { context, frames } = harness([drag, hover])
    const told: Array<string> = []
    const ward = DomWard.makeUnsafe({ drag: true, whileHover: { x: 1 } }, context)
    const laidOut = DomWard.makeUnsafe({ layout: true }, context, BRINGS)
    Ward.on(ward, "ready", () => told.push("ready"))
    Ward.on(laidOut, "ready", () => told.push("laid out"))
    Ward.attachUnsafe(ward, box())
    Ward.attachUnsafe(laidOut, box())
    expect(told).toEqual(["ready"])
    await until(frames, () => told.length > 1)
    expect(told).toEqual(["ready", "laid out"])
  })

  it("once a Feature the page's wards brought has landed, a ward attached later is told at once; one asking for another still on its way waits", async () => {
    const h = harness()
    const told: Array<string> = []
    const first = DomWard.makeUnsafe({ whileHover: { x: 1 } }, h.context, BRINGS)
    Ward.on(first, "ready", () => told.push("first"))
    Ward.attachUnsafe(first, box())
    await until(h.frames, () => told.length > 0)
    expect(told, "its hover brought and landed").toEqual(["first"])
    const later = DomWard.makeUnsafe({ whileHover: { x: 1 } }, h.context, BRINGS)
    Ward.on(later, "ready", () => told.push("later"))
    Ward.attachUnsafe(later, box())
    expect(told, "at once").toEqual(["first", "later"])
    const pressed = DomWard.makeUnsafe({ whileHover: { x: 1 }, whileTap: { x: 2 } }, h.context, BRINGS)
    Ward.on(pressed, "ready", () => told.push("pressed"))
    Ward.attachUnsafe(pressed, box())
    expect(told, "its press still on its way").toEqual(["first", "later"])
    await until(h.frames, () => told.length > 2)
    expect(told).toEqual(["first", "later", "pressed"])
  })

  it("a Feature one ward was given is its own: one that brings it still waits for its load", async () => {
    const h = harness()
    const told: Array<string> = []
    const bringing = DomWard.makeUnsafe({ whileTap: { x: 1 } }, h.context, BRINGS)
    Ward.on(bringing, "ready", () => told.push("bringing"))
    Ward.attachUnsafe(bringing, box())
    const given = DomWard.makeUnsafe({ whileTap: { x: 1 } }, h.context, { given: { features: h.page.registry.section([press]) } })
    Ward.on(given, "ready", () => told.push("given"))
    Ward.attachUnsafe(given, box())
    const later = DomWard.makeUnsafe({ whileTap: { x: 1 } }, h.context, BRINGS)
    Ward.on(later, "ready", () => told.push("later"))
    Ward.attachUnsafe(later, box())
    expect(told, "the one given it, at once; the others wait for the load").toEqual(["given"])
    await until(h.frames, () => told.length > 2)
    expect([...told].sort()).toEqual(["bringing", "given", "later"])
  })
})

describe("D25: its binding's Live style", () => {
  it("is the one its element follows, fed by its binding alone: the setup makes none of its own, and feeds it nothing", async () => {
    const h = harness()
    const element = box()
    const registry = Spine.registryOf(h.page.runtime)
    const live = LiveStyle.createLiveStyle({ registry, reactivity: testReactivity().reactivity, ownValues: h.page.ownValues })
    const x = Atom.make(30)
    // Its binding's, as its binding renders `style`.
    live.css({ x })
    const fed: Array<unknown> = []
    const css = live.css
    Object.defineProperty(live, "css", { value: (style: object | string | undefined) => {
      fed.push(style)
      return css.call(live, style)
    } })
    const ward = DomWard.makeUnsafe({ style: { opacity: 0.5 } }, h.context, { given: { live } })
    Ward.attachUnsafe(ward, element)
    await h.frames(2)
    expect(drawn(element, "x")).toBe(30)
    registry().set(x, 60)
    await h.frames(2)
    expect(drawn(element, "x")).toBe(60)
    expect(fed, "nothing fed by the ward's setup").toEqual([])
  })
})

describe("D26: a ward's own reactivity", () => {
  it("is what its element's setup watches with: its `ready` heard as that rechecks, not as the page's does", async () => {
    const h = harness()
    const own = testReactivity()
    const told: Array<string> = []
    const ward = DomWard.makeUnsafe({ drag: true }, h.context, { ...BRINGS, reactivity: own.reactivity })
    Ward.on(ward, "ready", () => told.push("ready"))
    Ward.attachUnsafe(ward, box())
    // Its drag's code lands, the page's frames rechecking the page's reactivity alone.
    for (let i = 0; i < 50; i++) {
      if (GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture)) break
      await h.frames(1)
    }
    await h.frames(2)
    expect(told).toEqual([])
    own.recheck()
    expect(told).toEqual(["ready"])
  })
})

describe("D27: a read at rest", () => {
  it("before anything is drawn, a key with no `initial` reads its `style`, a Live value's as it is now", () => {
    const { context } = harness()
    const lifted = () => 12
    const ward = DomWard.makeUnsafe({ initial: { x: 4 }, style: { opacity: 0.4, x: 9, y: lifted } }, context)
    expect([ward.read("opacity"), ward.read("x"), ward.read("y"), ward.read("scale")]).toEqual([0.4, 4, 12, 1])
  })
})

describe("D28: callbacks off", () => {
  it("a layer built with no callbacks calls none of a rune's, and its events are still told", () => {
    const { context } = harness([hover], { callbacks: false })
    const element = box()
    const told: Array<string> = []
    const ward = DomWard.makeUnsafe({ onHoverStart: () => told.push("onHoverStart"), onHoverEnd: () => told.push("onHoverEnd") }, context)
    Ward.on(ward, "hoverStart", () => told.push("hoverStart"))
    Ward.attachUnsafe(ward, element)
    pointerOver(element)
    pointerOut(element)
    expect(told).toEqual(["hoverStart"])
  })
})

describe("D29: a focus look", () => {
  it("within, tells one start and one end, each naming what had the focus: a move between two inside it tells nothing, and a first end nothing", async () => {
    const { context, frames } = harness([focus])
    const element = box()
    const one = document.createElement("button")
    const two = document.createElement("button")
    element.append(one, two)
    const names = new Map<object, string>([
      [one, "one"],
      [two, "two"],
      [element, "itself"],
    ])
    const ward = DomWard.makeUnsafe({ whileFocusWithin: { opacity: 0.5 } }, context)
    const told: Array<string> = []
    Ward.on(ward, "focusStart", (event) => told.push(`start ${names.get(event.focused)}`))
    Ward.on(ward, "focusEnd", (event) => told.push(`end ${names.get(event.focused)}`))
    Ward.attachUnsafe(ward, element)
    await frames(1)
    expect(told, "no focus, and nothing told").toEqual([])
    one.focus()
    two.focus()
    two.blur()
    await frames(1)
    expect(told).toEqual(["start one", "end two"])
  })

  it("with `whileFocus` beside it: its own focus draws `whileFocus`'s, and a focus inside it `whileFocusWithin`'s", async () => {
    const { context, frames } = harness([focus])
    const element = box()
    element.tabIndex = 0
    const inner = document.createElement("button")
    element.append(inner)
    const ward = DomWard.makeUnsafe({ initial: { opacity: 0.2 }, whileFocusWithin: { opacity: 0.6 }, whileFocus: { opacity: 1 }, transition: LINEAR }, context)
    Ward.attachUnsafe(ward, element)
    await frames(1)
    element.focus()
    await frames(10)
    expect(Number(getComputedStyle(element).opacity)).toBeCloseTo(1)
    inner.focus()
    await frames(10)
    expect(Number(getComputedStyle(element).opacity)).toBeCloseTo(0.6)
    inner.blur()
  })
})

describe("D30: a ward's own Features on their way", () => {
  it("are waited for, with none brought meanwhile: its hover works once its own lands", async () => {
    const h = harness()
    const element = box()
    let pending = true
    let services = Context.empty() as Context.Context<never>
    const own: Feature.FeatureSection = { services: () => services, pending: () => pending, strict: false }
    const ward = DomWard.makeUnsafe({ whileHover: { x: 20 } }, h.context, { given: { features: own } })
    Ward.attachUnsafe(ward, element)
    await h.frames(1)
    await new Promise((resolve) => setTimeout(resolve, 100))
    await h.frames(1)
    pointerOver(element)
    expect(ward.hovering(), "its own still on its way, and none brought").toBe(false)
    pointerOut(element)
    services = h.page.registry.build([hover])
    pending = false
    await h.frames(1)
    pointerOver(element)
    expect(ward.hovering()).toBe(true)
    pointerOut(element)
  })
})

describe("D31: a leave that affects no layout", () => {
  it("tells the page's layout nothing as it pops: a `layout` element beside it takes its place at once", async () => {
    const { context, frames } = harness([layout])
    const [, middle, last] = column()
    let on = true
    const ward = DomWard.makeUnsafe({ show: () => on, pop: true, exit: { opacity: 0 }, transition: { type: "tween", duration: 1, ease: "linear" } }, context, {
      given: { affectsLayout: constFalse },
    })
    const beside = DomWard.makeUnsafe({ layout: true, transition: { type: "tween", duration: 0.3, ease: "linear" } }, context)
    Ward.attachUnsafe(ward, middle)
    Ward.attachUnsafe(beside, last)
    await frames(2)
    const to = drawnTop(middle)
    on = false
    await frames(6)
    expect(drawnTop(last)).toBeCloseTo(to)
  })
})

describe("D32: a layer that drives no ward from code", () => {
  it.effect("its runes move its element, and `Ward.animate` moves nothing and lands at once (#1124's PR 4, Q14)", () =>
    Effect.gen(function* () {
      const { context, frames } = harness([], {}, DomWard.layerUndriven)
      const element = box()
      const ward = DomWard.makeUnsafe({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, context)
      Ward.attachUnsafe(ward, element)
      yield* Effect.promise(() => frames(10))
      expect(drawn(element, "x")).toBeCloseTo(10)
      const landed = yield* Effect.forkChild(Ward.animate(ward, { x: 30 }, LINEAR), { startImmediately: true })
      yield* Effect.promise(() => frames(10))
      yield* Fiber.join(landed)
      expect(drawn(element, "x")).toBeCloseTo(10)
    }),
  )
})

/** A pointer's press on `element`, and its release: a tap. */
const tapOn = (element: HTMLElement): void => {
  const at = element.getBoundingClientRect()
  const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 4, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
  element.dispatchEvent(new PointerEvent("pointerdown", down))
  element.dispatchEvent(new PointerEvent("pointerup", { ...down, buttons: 0 }))
}

// #1124's PR 4, the speed pass (F3, Q19): a ward watches its asks, its layout and its gestures' code only where
// they can change. A part's keys are its own as it's made (Q20); what's still watched is what these hold.
describe("D33: what a ward watches of its runes", () => {
  it("a `while` key given before its gesture is asked for is followed: an accessor that comes to give a target asks for it then", async () => {
    const { context, frames } = harness([hover])
    const element = box()
    let lifts = false
    const lift = (): { readonly x: number } | undefined => {
      if (lifts) return { x: 20 }
      return undefined
    }
    const ward = DomWard.makeUnsafe({ initial: { x: 0 }, whileHover: lift, transition: LINEAR }, context)
    Ward.attachUnsafe(ward, element)
    pointerOver(element)
    await frames(10)
    expect(drawn(element, "x"), "no hover asked for while its key gives nothing").toBeCloseTo(0)
    pointerOut(element)
    lifts = true
    await frames(1)
    pointerOver(element)
    await frames(10)
    expect(drawn(element, "x"), "asked for as its key gives a target").toBeCloseTo(20)
  })

  it("a slot filled after the attach with a `layout` key joins a node, measured at the binding's commits", async () => {
    const commits = new Set<(value: void) => void>()
    const { context, frames } = harness([layout], {
      commits: (emit) => {
        commits.add(emit)
        return () => {
          commits.delete(emit)
        }
      },
    })
    const element = box()
    const slot = Object.freeze({ [Symbol.for("binding.rune")]: true })
    const ward = DomWard.makeUnsafe(Rune.joinAll([{ transition: LINEAR }, slot]), context)
    const told: Array<string> = []
    Ward.on(ward, "layoutStart", () => told.push("start"))
    Ward.on(ward, "layoutComplete", () => told.push("complete"))
    Ward.attachUnsafe(ward, element)
    await frames(2)
    Ward.fill(ward, slot, { layout: true })
    await frames(2)
    element.style.marginLeft = "120px"
    for (const emit of commits) emit()
    for (let i = 0; i < 30; i++) {
      await frames(1)
      if (told.includes("complete")) break
    }
    expect(told).toEqual(["start", "complete"])
  })

  it("gestures whose Features land after the attach each start as theirs lands: a ward's own, and one a listener asked for after it", async () => {
    const { context, frames } = harness()
    const hovers = box()
    const hoverWard = DomWard.makeUnsafe({ initial: { x: 0 }, whileHover: { x: 20 }, transition: LINEAR }, context, BRINGS)
    Ward.attachUnsafe(hoverWard, hovers)
    // A ward that asks for no gesture as it's attached: its press is asked for by a listener after.
    const presses = box()
    const pressWard = DomWard.makeUnsafe({ initial: { x: 0 }, transition: LINEAR }, context, BRINGS)
    Ward.attachUnsafe(pressWard, presses)
    const taps: Array<string> = []
    Ward.on(pressWard, "tap", () => taps.push("tap"))
    // Each Feature's chunk arrives a task or two later, each on its own.
    let hovered = false
    for (let i = 0; i < 50; i++) {
      pointerOut(hovers)
      pointerOver(hovers)
      if (hoverWard.hovering()) hovered = true
      tapOn(presses)
      if (hovered && taps.length > 0) break
      await frames(1)
    }
    expect(hovered, "its hover started as its Feature landed").toBe(true)
    expect(taps.length, "the press a listener asked for started as its Feature landed").toBeGreaterThan(0)
  })
})

describe("D34: a server's Appear animation", () => {
  /** `element`'s inline style, each read of its `animation` counted: what looking for an Appear animation reads. */
  const animationReads = (element: HTMLElement): { readonly count: () => number } => {
    const style = element.style
    let reads = 0
    const counted = new Proxy(style, {
      get: (target, key) => {
        if (key === "getPropertyValue") {
          return (name: string): string => {
            if (name === "animation") reads++
            return target.getPropertyValue(name)
          }
        }
        const value: unknown = Reflect.get(target, key)
        if (Predicate.isFunction(value)) return value.bind(target)
        return value
      },
      set: (target, key, value) => Reflect.set(target, key, value),
    })
    Object.defineProperty(element, "style", { configurable: true, get: () => counted })
    return { count: () => reads }
  }

  it("is looked for on an element whose binding says it may be one a server rendered, or says nothing, and not on one it says isn't", () => {
    const { context } = harness()
    const [said, unsaid, fresh] = [box(), box(), box()]
    const reads = { said: animationReads(said), unsaid: animationReads(unsaid), fresh: animationReads(fresh) }
    Ward.attachUnsafe(DomWard.makeUnsafe({ animate: { x: 1 } }, context, { given: { hydrated: true } }), said)
    Ward.attachUnsafe(DomWard.makeUnsafe({ animate: { x: 1 } }, context), unsaid)
    Ward.attachUnsafe(DomWard.makeUnsafe({ animate: { x: 1 } }, context, { given: { hydrated: false } }), fresh)
    expect(reads.said.count(), "hydrated: looked for").toBeGreaterThan(0)
    expect(reads.unsaid.count(), "nothing said: looked for").toBeGreaterThan(0)
    expect(reads.fresh.count(), "not hydrated: not looked for").toBe(0)
  })
})

describe("D35: whether a gesture's code is settled", () => {
  it("a ward whose own Features are on their way brings none to tell: the page builds nothing for it, and its hover works once its own lands", async () => {
    const h = harness()
    const element = box()
    let pending = true
    let services = Context.empty() as Context.Context<never>
    const own: Feature.FeatureSection = { services: () => services, pending: () => pending, strict: false }
    const ward = DomWard.makeUnsafe({ whileHover: { x: 20 } }, h.context, { given: { features: own } })
    Ward.attachUnsafe(ward, element)
    await h.frames(1)
    await new Promise((resolve) => setTimeout(resolve, 100))
    await h.frames(1)
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.HoverGesture), "nothing brought").toBe(false)
    services = h.page.registry.build([hover])
    pending = false
    await h.frames(1)
    pointerOver(element)
    expect(ward.hovering()).toBe(true)
    pointerOut(element)
  })
})

describe("D36: callbacks on a layer that calls none", () => {
  /** Runes of callbacks alone, one for each gesture a callback may ask for. */
  const callbacksOnly = () => ({ onHoverStart: constVoid, onTap: constVoid, onPanStart: constVoid, onViewportEnter: constVoid })
  /** The gestures a callback may ask for, by their Features' keys. */
  const KEYS: ReadonlyArray<Context.Key<unknown, unknown>> = [Keys.HoverGesture, Keys.PressGesture, Keys.PanGesture, Keys.InViewGesture]
  /** Whether the page's wards brought each of {@link KEYS}' Features, once the loads they started are over. */
  const brought = async (h: ReturnType<typeof harness>): Promise<ReadonlyArray<boolean>> => {
    for (let i = 0; i < 50; i++) {
      await h.frames(1)
      await new Promise((resolve) => setTimeout(resolve, 10))
      if (KEYS.every((key) => GestureFeatures.hasService(h.page.registry.built(), key))) break
    }
    return KEYS.map((key) => GestureFeatures.hasService(h.page.registry.built(), key))
  }

  it("a ward whose runes give callbacks alone, on the hooks' layer, asks for no gesture: none of their code is brought", async () => {
    const h = harness([], { callbacks: false }, DomWard.layerUndriven)
    Ward.attachUnsafe(DomWard.makeUnsafe(callbacksOnly(), h.context, BRINGS), box())
    expect(await brought(h)).toEqual([false, false, false, false])
  })

  it("on a layer that calls them, each asks for its gesture: its code brought", async () => {
    const h = harness()
    Ward.attachUnsafe(DomWard.makeUnsafe(callbacksOnly(), h.context, BRINGS), box())
    expect(await brought(h)).toEqual([true, true, true, true])
  })

  it("on the hooks' layer, a read and a listener still ask: the press a read asks for, and the hover a listener does", async () => {
    const h = harness([], { callbacks: false }, DomWard.layerUndriven)
    const ward = DomWard.makeUnsafe(callbacksOnly(), h.context, BRINGS)
    Ward.attachUnsafe(ward, box())
    ward.pressing()
    Ward.on(ward, "hoverStart", constVoid)
    expect(await brought(h)).toEqual([true, true, false, false])
  })

  it("on the hooks' layer, a `drag` still asks for its gesture", async () => {
    const h = harness([], { callbacks: false }, DomWard.layerUndriven)
    Ward.attachUnsafe(DomWard.makeUnsafe({ drag: true, onTap: constVoid }, h.context, BRINGS), box())
    for (let i = 0; i < 50; i++) {
      await h.frames(1)
      await new Promise((resolve) => setTimeout(resolve, 10))
      if (GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture)) break
    }
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture), "its drag brought").toBe(true)
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.PressGesture), "no press for its `onTap`").toBe(false)
  })

  it("on the hooks' layer, a `drag` read live asks for its gesture as it turns on", async () => {
    const h = harness([], { callbacks: false }, DomWard.layerUndriven)
    let on = false
    const dragged = (): boolean => on
    Ward.attachUnsafe(DomWard.makeUnsafe({ drag: dragged, onTap: constVoid }, h.context, BRINGS), box())
    await h.frames(2)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture), "none while it's off").toBe(false)
    on = true
    for (let i = 0; i < 50; i++) {
      await h.frames(1)
      await new Promise((resolve) => setTimeout(resolve, 10))
      if (GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture)) break
    }
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture), "brought as it turns on").toBe(true)
  })
})

/** A tracer that records each span's name, then opens it as Effect's default does. */
const recording = (names: Array<string>): Tracer.Tracer =>
  Tracer.make({
    span(options) {
      names.push(options.name)
      return Tracer.nativeTracer.span(options)
    },
  })

/** `layer`'s services, built. */
const built = (layer: Layer.Layer<never>): Context.Context<never> => Effect.runSync(Layer.build(layer).pipe(Scope.provide(Scope.makeUnsafe())))

describe("D37: a gesture's watch on a quiet page, and on one that traces or logs", () => {
  /** What a page's runtime is given past its Environment, and what it says: the spans it opens, the watches it logs. */
  interface Said {
    readonly names: Array<string>
    readonly logged: Array<string>
  }
  /** A logger that keeps each watch's log. */
  const keeping = (said: Said) =>
    Logger.make(({ message }) => {
      const line = String((message as ReadonlyArray<unknown>)[0])
      if (line.endsWith(": watch")) said.logged.push(line)
    })
  /**
   * The page's runtime's runs, its spans and its watches' logs as a ward with a hover, a press, a focus, an in
   * view and a pan is attached, past a first ward's, on a page given `given`; and whether each gesture works.
   */
  const attached = async (given: (said: Said) => Context.Context<never>) => {
    const said: Said = { names: [], logged: [] }
    const h = harness([hover, press, focus, inView, pan], {}, DomWard.layer, given(said))
    // A first ward: the page's runtime read once, where a gesture's watch is quiet on it.
    Ward.attachUnsafe(DomWard.makeUnsafe({ whileHover: { x: 1 } }, h.context), box())
    const element = box()
    element.tabIndex = 0
    const ward = DomWard.makeUnsafe({ whileHover: { x: 1 }, whilePress: { x: 2 }, whileFocus: { x: 3 }, whileInView: { x: 4 } }, h.context)
    const told: Array<string> = []
    Ward.on(ward, "tap", () => told.push("tap"))
    Ward.on(ward, "panStart", () => told.push("panStart"))
    Ward.on(ward, "viewportEnter", () => told.push("viewportEnter"))
    said.names.length = 0
    said.logged.length = 0
    const before = h.runs()
    Ward.attachUnsafe(ward, element)
    const runs = h.runs() - before
    const names = [...said.names].filter((name) => name.startsWith("wardic.")).sort()
    const logged = [...said.logged].sort()
    pointerOver(element)
    if (ward.hovering()) told.push("hovered")
    pointerOut(element)
    tapOn(element)
    element.focus()
    if (ward.focusing()) told.push("focused")
    element.blur()
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 9, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + 20 }))
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 20, buttons: 0 }))
    for (let i = 0; i < 50; i++) {
      if (told.includes("viewportEnter")) break
      await h.frames(1)
    }
    return { runs, names, logged, told: [...told].sort() }
  }
  const WORKS = ["focused", "hovered", "panStart", "tap", "viewportEnter"]

  it("on a quiet page each starts with no run on the page's runtime, where on one that traces, or logs at Debug, each runs, its span or its log made; each works on all three", async () => {
    const quiet = await attached(() => Context.empty())
    const traced = await attached((said) => Context.merge(built(Spans.layer), Context.make(Tracer.Tracer, recording(said.names))))
    const logged = await attached((said) => Context.merge(built(Logger.layer([keeping(said)])), Context.make(References.MinimumLogLevel, "Debug")))
    expect(quiet.told, "each works on a quiet page").toEqual(WORKS)
    expect(traced.told, "each works on a traced one").toEqual(WORKS)
    expect(logged.told, "each works on one logging at Debug").toEqual(WORKS)
    expect(quiet.names, "no span on a quiet page").toEqual([])
    expect(quiet.logged, "no log on a quiet page").toEqual([])
    expect(traced.names, "each one's span").toEqual(["wardic.focus", "wardic.hover", "wardic.inView", "wardic.pan", "wardic.press"])
    expect(logged.logged, "each one's log").toEqual(["wardic.focus: watch", "wardic.hover: watch", "wardic.inView: watch", "wardic.pan: watch", "wardic.press: watch"])
    expect(traced.runs - quiet.runs, "a run each where traced, none where quiet").toBe(5)
    expect(logged.runs - quiet.runs, "a run each where logging, none where quiet").toBe(5)
  })

  it("on a quiet page whose runtime's Scope has closed, each watch runs on the runtime, as before", () => {
    const h = harness([hover], {}, DomWard.layer, Context.empty())
    /** The runs a hover ward's attach takes past a ward's with none. */
    const hoverRuns = (): number => {
      const plain = h.runs()
      Ward.attachUnsafe(DomWard.makeUnsafe({ animate: { x: 1 } }, h.context), box())
      const without = h.runs() - plain
      const before = h.runs()
      Ward.attachUnsafe(DomWard.makeUnsafe({ whileHover: { x: 1 } }, h.context), box())
      return h.runs() - before - without
    }
    // A first ward: the page's runtime read once.
    Ward.attachUnsafe(DomWard.makeUnsafe({ whileHover: { x: 1 } }, h.context), box())
    expect(hoverRuns(), "quiet: none").toBe(0)
    Effect.runSync(Scope.close(h.page.runtime.scope as Scope.Closeable, Exit.void))
    expect(hoverRuns(), "its Scope closed: its run").toBe(1)
  })
})

describe("D38: a server's Appear animation, taken over", () => {
  it("its first commit, which takes the animation off, draws its first frame from where the animation had got: its ward writes no start of its own as it's attached", async () => {
    const { context, frames } = harness()
    // The server's rule and its slot, as a page's head gives them: an entrance 2 s long, taken 1 s in.
    const head = document.createElement("style")
    head.textContent = ":root{--wardic-a0:wardic-d38 2s linear both}@keyframes wardic-d38{from{opacity:0}to{opacity:1}}"
    document.head.append(head)
    const element = box()
    element.style.setProperty("animation", "var(--wardic-a0)")
    element.style.opacity = "0"
    const [appear] = element.getAnimations()
    appear!.currentTime = 1000
    const committed: Array<number> = []
    const onUpdate = (values: { readonly opacity?: unknown }): void => {
      committed.push(Number(values.opacity))
    }
    const ward = DomWard.makeUnsafe({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 2, ease: "linear" }, onUpdate }, context, { given: { hydrated: true } })
    Ward.attachUnsafe(ward, element)
    await frames(2)
    expect(element.style.getPropertyValue("animation"), "taken off").toBe("")
    expect(committed[0], "its first commit, half way: its start never drawn").toBeGreaterThan(0.45)
    expect(Number(element.style.opacity)).toBeGreaterThan(0.45)
    head.remove()
  })
})

// #1124's PR 4, Q35: whoever renders the Subject writes its start; core's ward writes it only where nothing did. Each
// ward here moves every key it has: a key already at its target is written at its start by its first Retarget
// (#448), whoever drew it.
describe("D39: who writes an element's start", () => {
  /** A ward that fades in and slides on `element`, given `given`: each commit's opacity, in order. */
  const commitsOf = (context: Parameters<typeof DomWard.makeUnsafe>[1], element: HTMLElement, given?: DomWard.Given): ReadonlyArray<number> => {
    const committed: Array<number> = []
    const onUpdate = (values: { readonly opacity?: unknown }): void => {
      committed.push(Number(values.opacity))
    }
    Ward.attachUnsafe(DomWard.makeUnsafe({ initial: { opacity: 0, x: 0 }, animate: { opacity: 1, x: 50 }, transition: LINEAR, onUpdate }, context, { given }), element)
    return committed
  }

  it("a ward on an element nothing rendered has its start written before its first frame: its first commit draws it there", async () => {
    const { context, frames } = harness()
    const element = box()
    const committed = commitsOf(context, element)
    await frames(3)
    expect(committed[0], "its first commit, its start").toBe(0)
    expect(committed.at(-1), "then on its way").toBeGreaterThan(0)
  })

  it("one whose binding renders its start (`rendersStart`) has none written: its first commit is its first frame's", async () => {
    const { context, frames } = harness()
    const element = box()
    const committed = commitsOf(context, element, { rendersStart: true })
    await frames(3)
    expect(committed[0], "its first commit, its first frame's").toBeGreaterThan(0)
  })
})

// #1124's PR 4, Q37: a gesture's watcher is its page's. In view's service is one value every page's build gives, and
// the watchers were made once a service, so a second page's in-view watch ran on the first page's runtime: its
// spans, its quiet and its reports were that page's, and it was over at its start once that page had ended.
describe("D40: in-view watches on two pages", () => {
  /** What a recognizer's handler that threw is reported as. */
  const HANDLER_FAILED = "wardic.gesture: a recognizer's handler failed"
  /** A logger that keeps each log's message. */
  const keepingAll = (logged: Array<string>) =>
    Logger.make(({ message }) => {
      logged.push(String((message as ReadonlyArray<unknown>)[0]))
    })
  /** A box fixed at the viewport's top left: in view as it's attached. */
  const inViewBox = (): HTMLElement => {
    const element = box()
    element.style.position = "fixed"
    element.style.top = "0"
    element.style.left = "0"
    return element
  }
  /** A ward on `context` that would draw `whileInView`, attached to an element in view: each entry it hears, and the element. */
  const attachedInView = (context: Parameters<typeof DomWard.makeUnsafe>[1], heard: () => void = constVoid) => {
    const told: Array<string> = []
    const ward = DomWard.makeUnsafe({ whileInView: { x: 1 } }, context)
    Ward.on(ward, "viewportEnter", () => {
      told.push("entered")
      heard()
    })
    const element = inViewBox()
    Ward.attachUnsafe(ward, element)
    return { ward, told, element }
  }
  /** Frames pumped on `h` until `told` has an entry, or 50 have gone. */
  const untilEntered = async (h: ReturnType<typeof harness>, told: ReadonlyArray<string>): Promise<void> => {
    for (let i = 0; i < 50; i++) {
      if (told.length > 0) return
      await h.frames(1)
    }
  }

  it("each runs on its own page's runtime, a throw in its handler reported there, and the second's go on once the first page has ended", async () => {
    const names: Array<string> = []
    const firstLogged: Array<string> = []
    const secondLogged: Array<string> = []
    // The first page quiet, the second traced: a watch run on the second's runtime opens its span there.
    const first = harness([inView], {}, DomWard.layer, built(Logger.layer([keepingAll(firstLogged)])))
    const second = harness([inView], {}, DomWard.layer, Context.merge(Context.merge(built(Spans.layer), Context.make(Tracer.Tracer, recording(names))), built(Logger.layer([keepingAll(secondLogged)]))))
    const onFirst = attachedInView(first.context)
    const onSecond = attachedInView(second.context, () => {
      throw new Error("D40: a listener that throws")
    })
    await untilEntered(second, onSecond.told)
    await untilEntered(first, onFirst.told)
    expect(onFirst.told, "the first page's entry").toEqual(["entered"])
    expect(onSecond.told, "the second page's entry").toEqual(["entered"])
    expect(onSecond.ward.viewing(), "its look on").toBe(true)
    expect(names.filter((name) => name === "wardic.inView"), "its watch run on its own page's runtime, traced there").toEqual(["wardic.inView"])
    expect(secondLogged, "the throw reported on its own page").toContain(HANDLER_FAILED)
    expect(firstLogged, "and not on the first").not.toContain(HANDLER_FAILED)
    // The first page ends: a ward attached on the second after it hears its entry, its watch on its own page's runtime.
    Effect.runSync(Scope.close(first.page.runtime.scope as Scope.Closeable, Exit.void))
    const later = attachedInView(second.context)
    await untilEntered(second, later.told)
    expect(later.told, "an entry on the second page after the first has ended").toEqual(["entered"])
    expect(names.filter((name) => name === "wardic.inView"), "its watch run on its own page's runtime").toEqual(["wardic.inView", "wardic.inView"])
    onFirst.element.remove()
    onSecond.element.remove()
    later.element.remove()
  })
})

// #1124's PR 4, the sixth speed pass (Q39): a drag's track starts as a gesture's watch does (D37), with no run on a
// quiet page's runtime, and runs there, its span or its log made, where the page traces or logs at Debug.
describe("D41: a drag's track on a quiet page, and on one that traces or logs", () => {
  /** What a page's runtime says: the spans it opens, the watches it logs. */
  interface Said {
    readonly names: Array<string>
    readonly logged: Array<string>
  }
  /** A logger that keeps each watch's log. */
  const keeping = (said: Said) =>
    Logger.make(({ message }) => {
      const line = String((message as ReadonlyArray<unknown>)[0])
      if (line.endsWith(": watch")) said.logged.push(line)
    })
  /** `element` pressed and dragged right by 50 px, a frame a step, and let go. */
  const dragRight = async (element: HTMLElement, frames: (n: number) => Promise<void>): Promise<void> => {
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 7, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30, 40, 50]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await frames(1)
    }
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 50, buttons: 0 }))
    await frames(10)
  }
  /**
   * The page's runtime's runs, its spans and its watches' logs as a ward that drags on `x` is attached, past a first
   * one's, on a page given `given`; and what its drag tells and where it leaves the element.
   */
  const attached = async (given: (said: Said) => Context.Context<never>) => {
    const said: Said = { names: [], logged: [] }
    const h = harness([drag], {}, DomWard.layer, given(said))
    // A first ward: the page's runtime read once, where a drag's track is quiet on it.
    Ward.attachUnsafe(DomWard.makeUnsafe({ drag: "x" }, h.context), box())
    const element = box()
    const ward = DomWard.makeUnsafe({ drag: "x", dragMomentum: false }, h.context)
    const told: Array<string> = []
    Ward.on(ward, "dragStart", () => told.push("start"))
    Ward.on(ward, "dragEnd", (event) => told.push(`end ${event.endedBy}`))
    said.names.length = 0
    said.logged.length = 0
    const before = h.runs()
    Ward.attachUnsafe(ward, element)
    const runs = h.runs() - before
    const names = said.names.filter((name) => name.startsWith("wardic."))
    const logged = [...said.logged]
    await h.frames(1)
    await dragRight(element, h.frames)
    return { runs, names, logged, told, x: drawn(element, "x"), dragging: ward.dragging() }
  }

  it("on a quiet page it starts with no run on the page's runtime, where on one that traces, or logs at Debug, it runs, its span or its log made; it drags on all three", async () => {
    const quiet = await attached(() => Context.empty())
    const traced = await attached((said) => Context.merge(built(Spans.layer), Context.make(Tracer.Tracer, recording(said.names))))
    const logged = await attached((said) => Context.merge(built(Logger.layer([keeping(said)])), Context.make(References.MinimumLogLevel, "Debug")))
    for (const [page, on] of [["quiet", quiet], ["traced", traced], ["logged", logged]] as const) {
      expect(on.told, `it drags on the ${page} page`).toEqual(["start", "end release"])
      expect(on.x, `left where it was let go on the ${page} page`).toBeGreaterThan(30)
      expect(on.dragging, `its drag over on the ${page} page`).toBe(false)
    }
    expect(quiet.names, "no span on a quiet page").toEqual([])
    expect(quiet.logged, "no log on a quiet page").toEqual([])
    expect(traced.names, "its drag's span").toEqual(["wardic.drag"])
    expect(logged.logged, "its drag's log").toEqual(["wardic.drag: watch"])
    expect(traced.runs - quiet.runs, "a run where traced, none where quiet").toBe(1)
    expect(logged.runs - quiet.runs, "a run where logging, none where quiet").toBe(1)
  })

  it("on a quiet page a ward given Drag controls starts with no run, is dragged by a press elsewhere, then cancelled; ended, its controls drag it no more", async () => {
    const h = harness([drag], {}, DomWard.layer, Context.empty())
    // A first ward: the page's runtime read once.
    Ward.attachUnsafe(DomWard.makeUnsafe({ drag: "x" }, h.context), box())
    const controls = DragControls.createDragControls()
    const handle = box()
    handle.addEventListener("pointerdown", (event) => controls.start(event))
    const element = box()
    const ward = DomWard.makeUnsafe({ drag: "x", dragControls: controls, dragMomentum: false }, h.context)
    const told: Array<string> = []
    Ward.on(ward, "dragStart", () => told.push("start"))
    Ward.on(ward, "dragEnd", (event) => told.push(`end ${event.endedBy}`))
    const before = h.runs()
    Ward.attachUnsafe(ward, element)
    expect(h.runs() - before, "no run at its attach").toBe(0)
    await h.frames(1)
    /** A press on the handle, moved right by 30 px a frame a step. */
    const pressed = async () => {
      const at = handle.getBoundingClientRect()
      const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 8, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
      handle.dispatchEvent(new PointerEvent("pointerdown", down))
      for (const step of [10, 20, 30]) {
        window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
        await h.frames(1)
      }
      return down
    }
    const down = await pressed()
    expect(ward.dragging(), "dragged from the handle").toBe(true)
    const at = drawn(element, "x")
    expect(at, "it followed the pointer").toBeGreaterThan(15)
    controls.cancel()
    // Cancelled, it follows the pointer no further.
    window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + 60 }))
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 60, buttons: 0 }))
    await h.frames(2)
    expect(drawn(element, "x"), "left where the cancel found it").toBe(at)
    expect(told, "a cancel tells no end").toEqual(["start"])
    Ward.endUnsafe(ward)
    const after = await pressed()
    window.dispatchEvent(new PointerEvent("pointerup", { ...after, clientX: after.clientX + 30, buttons: 0 }))
    await h.frames(2)
    expect(drawn(element, "x"), "ended: its controls drag it no more").toBe(at)
    // Nor snap it under the pointer: unsubscribed as it ended.
    const far = handle.getBoundingClientRect()
    controls.start(new PointerEvent("pointerdown", { clientX: far.left + 300, clientY: far.top + 10, pointerId: 9, pointerType: "mouse", buttons: 1, isPrimary: true }), { snapToCursor: true })
    await h.frames(2)
    expect(drawn(element, "x"), "ended: its controls snap it no more").toBe(at)
    expect(told).toEqual(["start"])
  })

  it("a grab stops a running release, which tells no end of its own, on a quiet page and on a traced one: its fibers' handle, made at its first run, is the one the grab clears", async () => {
    /** What a flung ward tells of its release's end, grabbed mid-glide or not, over as many frames as the glide takes. */
    const flung = async (given: Context.Context<never>, grabbed: boolean): Promise<ReadonlyArray<string>> => {
      const h = harness([drag], {}, DomWard.layer, given)
      const element = box()
      const ward = DomWard.makeUnsafe({ drag: "x" }, h.context)
      const told: Array<string> = []
      Ward.on(ward, "dragEnd", () => told.push("end"))
      Ward.on(ward, "dragTransitionEnd", () => told.push("transition end"))
      Ward.attachUnsafe(ward, element)
      await h.frames(1)
      const at = element.getBoundingClientRect()
      const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 7, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
      element.dispatchEvent(new PointerEvent("pointerdown", down))
      for (const step of [20, 40, 60]) window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 60, buttons: 0 }))
      await h.frames(2)
      const gliding = drawn(element, "x")
      await h.frames(1)
      expect(drawn(element, "x"), "it glides on").toBeGreaterThan(gliding)
      if (grabbed) {
        const grab = element.getBoundingClientRect()
        element.dispatchEvent(new PointerEvent("pointerdown", { ...down, clientX: grab.left + 10, clientY: grab.top + 10 }))
      }
      const held = drawn(element, "x")
      await h.frames(600)
      if (grabbed) expect(drawn(element, "x"), "stopped where the grab found it").toBe(held)
      element.remove()
      return told
    }
    expect(await flung(Context.empty(), false), "let glide, its end is told").toEqual(["end", "transition end"])
    expect(await flung(Context.empty(), true), "quiet").toEqual(["end"])
    expect(await flung(Context.merge(built(Spans.layer), Context.make(Tracer.Tracer, recording([]))), true), "traced").toEqual(["end"])
  })

  it("on a quiet page whose runtime's Scope has closed, its track runs on the runtime, as before", () => {
    const h = harness([drag], {}, DomWard.layer, Context.empty())
    /** The runs a drag ward's attach takes past a ward's with none. */
    const dragRuns = (): number => {
      const plain = h.runs()
      Ward.attachUnsafe(DomWard.makeUnsafe({ animate: { x: 1 } }, h.context), box())
      const without = h.runs() - plain
      const before = h.runs()
      Ward.attachUnsafe(DomWard.makeUnsafe({ drag: "x" }, h.context), box())
      return h.runs() - before - without
    }
    // A first ward: the page's runtime read once.
    Ward.attachUnsafe(DomWard.makeUnsafe({ drag: "x" }, h.context), box())
    expect(dragRuns(), "quiet: none").toBe(0)
    Effect.runSync(Scope.close(h.page.runtime.scope as Scope.Closeable, Exit.void))
    expect(dragRuns(), "its Scope closed: its run").toBe(1)
  })
})

// #1124's PR 4, Q45: a drag its Drag controls cancel is over. Its end tells no `dragEnd`, as Motion's `cancel` calls no
// `onDragEnd`, and core's ward turned `whileDrag` and `dragging()` off only at a `dragEnd`, so both stayed on, past
// the pointer's up too, until its next drag. Motion's `cancel` turns `whileDrag` off.
describe("D42: a drag its controls cancel", () => {
  /** A ward that drags on `x` from a handle's press, `whileDrag` at half opacity: what it tells, its reads and its press. */
  const cancelled = async (features: ReadonlyArray<Feature.Feature>, own: object) => {
    const h = harness(features)
    const controls = DragControls.createDragControls()
    const handle = box()
    handle.addEventListener("pointerdown", (event) => controls.start(event))
    const element = box()
    const told: Array<string> = []
    const config = { ...own, drag: "x", dragControls: controls, dragMomentum: false, whileDrag: { opacity: 0.5 }, transition: { duration: 0 }, onDragEnd: () => told.push("onDragEnd") }
    const ward = DomWard.makeUnsafe(config, h.context)
    Ward.on(ward, "dragStart", () => told.push("start"))
    Ward.on(ward, "dragEnd", (event) => told.push(`end ${event.endedBy}`))
    Ward.attachUnsafe(ward, element)
    await h.frames(1)
    /** Its drag and its look: `dragging()` and its opacity. */
    const read = (): ReadonlyArray<unknown> => [ward.dragging(), Number(getComputedStyle(element).opacity)]
    /** A press on the handle, moved right by 30 px a frame a step: its let-go, to call. */
    const pressed = async () => {
      const at = handle.getBoundingClientRect()
      const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 8, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
      handle.dispatchEvent(new PointerEvent("pointerdown", down))
      for (const step of [10, 20, 30]) {
        window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
        await h.frames(1)
      }
      return async () => {
        window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 30, buttons: 0 }))
        await h.frames(10)
      }
    }
    const done = () => {
      handle.remove()
      element.remove()
    }
    return { controls, element, told, read, pressed, frames: h.frames, done }
  }

  // A layout node's drag goes back to its slot as it ends, a cancel too: the track's, and none of this case's.
  for (const [kind, features, own] of [["a plain element", [drag], {}], ["a layout node", [drag, layout], { layout: true }]] as const) {
    it(`on ${kind}, its \`whileDrag\` goes off and \`dragging()\` is false, with no end told, and its next drag starts and ends as any does`, async () => {
      const { controls, element, told, read, pressed, frames, done } = await cancelled(features, own)
      const up = await pressed()
      expect(read(), "dragged from its handle, its `whileDrag` on").toEqual([true, 0.5])
      const at = drawn(element, "x")
      controls.cancel()
      await frames(10)
      expect(read(), "cancelled: its drag over, its `whileDrag` off").toEqual([false, 1])
      if (!("layout" in own)) expect(drawn(element, "x"), "left where the cancel found it").toBe(at)
      await up()
      expect(read(), "and still past the pointer's up").toEqual([false, 1])
      expect(told, "no end told, to a listener or its callback").toEqual(["start"])
      // Its next drag: on as it starts, off at its end, which is told.
      const again = await pressed()
      expect(read(), "its next drag").toEqual([true, 0.5])
      await again()
      expect(read(), "its next drag's end").toEqual([false, 1])
      expect(told).toEqual(["start", "start", "end release", "onDragEnd"])
      done()
    })
  }
})

describe("D43: a ward its binding gives no loads", () => {
  /** A section of `features`, its load held until it's let land. */
  const heldSection = (h: ReturnType<typeof harness>, features: ReadonlyArray<Feature.Feature>) => {
    const loading = { held: true }
    const section: Feature.FeatureSection = { services: () => h.page.registry.build(features), pending: () => loading.held, strict: false }
    return {
      section,
      land: () => {
        loading.held = false
      },
    }
  }

  /** Frames and tasks, for any load a ward would start to land. */
  const loadsLanded = async (h: ReturnType<typeof harness>): Promise<void> => {
    for (let i = 0; i < 10; i++) {
      await h.frames(1)
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }

  it("brings none: a gesture and a layout neither its own Features nor the page's give aren't loaded, and `missing` is told each once its own have landed", async () => {
    const told: Array<string> = []
    const h = harness([], { missing: (feature) => told.push(feature) })
    const own = heldSection(h, [hover])
    const element = box()
    const ward = DomWard.makeUnsafe({ whileHover: { x: 20 }, drag: "x", layout: true, transition: LINEAR }, h.context, { given: { features: own.section } })
    const ready: Array<string> = []
    Ward.on(ward, "ready", () => ready.push("ready"))
    Ward.attachUnsafe(ward, element)
    await loadsLanded(h)
    expect(told, "nothing while its own are on their way").toEqual([])
    expect(ready, "not ready while they are").toEqual([])
    own.land()
    await loadsLanded(h)
    expect([...new Set(told)].sort(), "each told").toEqual(["drag", "layout"])
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture), "no `drag` loaded").toBe(false)
    expect(Predicate.isUndefined(Keys.projectionIn(h.page.registry.built())), "no `layout` loaded").toBe(true)
    expect(ready, "ready: nothing more is coming").toEqual(["ready"])
    pointerOver(element)
    expect(ward.hovering(), "its own hover works").toBe(true)
  })

  it("with none of its own, waits for the page's still on their way before `missing` is told, and is ready once they've landed", async () => {
    const told: Array<string> = []
    const h = harness([], { missing: (feature) => told.push(feature) })
    // The page's Features still loading, as a provider's lazy section is: read as each is asked, so set before any ward.
    const page = heldSection(h, [hover])
    Object.assign(h.page, { features: page.section })
    const ward = DomWard.makeUnsafe({ drag: "x" }, h.context)
    const ready: Array<string> = []
    Ward.on(ward, "ready", () => ready.push("ready"))
    Ward.attachUnsafe(ward, box())
    await loadsLanded(h)
    expect([told, ready], "nothing while the page's are on their way").toEqual([[], []])
    page.land()
    await loadsLanded(h)
    expect([...new Set(told)], "told once they've landed with no `drag`").toEqual(["drag"])
    expect(ready).toEqual(["ready"])
  })

  it("given dom's loads, brings what it lacks, and nothing is told", async () => {
    const told: Array<string> = []
    const h = harness([], { missing: (feature) => told.push(feature) })
    const ward = DomWard.makeUnsafe({ drag: "x", layout: true }, h.context, { given: { features: h.page.registry.section([hover]), loads: DomWard.LOADS } })
    Ward.attachUnsafe(ward, box())
    const both = (): boolean => GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture) && Predicate.isNotUndefined(Keys.projectionIn(h.page.registry.built()))
    for (let i = 0; i < 50; i++) {
      if (both()) break
      await h.frames(1)
    }
    expect(both(), "`drag` and `layout` brought").toBe(true)
    expect(told).toEqual([])
  })

  it("with no `missing`, as a production build's layer, loads nothing and says nothing", async () => {
    const h = harness()
    const ward = DomWard.makeUnsafe({ drag: "x", whileTap: { x: 2 } }, h.context)
    Ward.attachUnsafe(ward, box())
    await loadsLanded(h)
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.DragGesture), "no `drag` loaded").toBe(false)
    expect(GestureFeatures.hasService(h.page.registry.built(), Keys.PressGesture), "no `press` loaded").toBe(false)
  })
})

describe("D44: a drag's events ask for nothing", () => {
  /** Each of a drag's events. */
  const DRAG_EVENTS = ["dragStart", "drag", "dragEnd", "directionLock", "dragTransitionEnd"] as const
  /** A layer that calls a rune's callbacks, and the hooks', which calls none. */
  const LAYERS = [
    { name: "a layer that calls callbacks", options: {}, layerOf: DomWard.layer },
    { name: "the hooks' layer", options: { callbacks: false }, layerOf: DomWard.layerUndriven },
  ] as const
  /** Whether the page's wards brought the Feature of `key`. */
  const brought = (h: ReturnType<typeof harness>, key: Context.Key<unknown, unknown>): boolean => GestureFeatures.hasService(h.page.registry.built(), key)
  /** Frames and tasks until `done`, `times` of them at most: for a load a ward started to land. */
  const landed = async (h: ReturnType<typeof harness>, done: () => boolean, times = 50): Promise<void> => {
    for (let i = 0; i < times; i++) {
      if (done()) return
      await h.frames(1)
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }

  it.each(LAYERS)("on $name, a listener of each brings no `drag` to a ward whose `drag` doesn't drag: its press, which a listener asks for, alone", async ({ options, layerOf }) => {
    const h = harness([], options, layerOf)
    const ward = DomWard.makeUnsafe({ animate: { opacity: 1 } }, h.context, BRINGS)
    DRAG_EVENTS.forEach((name) => Ward.on(ward, name, constVoid))
    // `createPress(ward)`'s: its press, and a drag's start, to hear a drag take the press over.
    Ward.on(ward, "pressStart", constVoid)
    Ward.attachUnsafe(ward, box())
    await landed(h, () => brought(h, Keys.PressGesture))
    // Time for a load of `drag`'s, had one started with the press's, to land too.
    await landed(h, constFalse, 10)
    expect(brought(h, Keys.PressGesture), "its press brought").toBe(true)
    expect(brought(h, Keys.DragGesture), "no `drag` brought").toBe(false)
  })

  it("on the hooks' layer, a ward whose `drag` drags brings it, and hears its drag's start and end", async () => {
    const h = harness([], { callbacks: false }, DomWard.layerUndriven)
    const element = box()
    const ward = DomWard.makeUnsafe({ drag: "x", dragMomentum: false }, h.context, BRINGS)
    const told: Array<string> = []
    Ward.on(ward, "dragStart", () => told.push("start"))
    Ward.on(ward, "dragEnd", (event) => told.push(`end ${event.endedBy}`))
    Ward.attachUnsafe(ward, element)
    await landed(h, () => brought(h, Keys.DragGesture))
    expect(brought(h, Keys.DragGesture), "its `drag` brought").toBe(true)
    await h.frames(1)
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 12, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30, 40]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await h.frames(1)
    }
    expect(ward.dragging()).toBe(true)
    window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 40, buttons: 0 }))
    await h.frames(10)
    expect(drawn(element, "x")).toBeGreaterThan(20)
    expect(told).toEqual(["start", "end release"])
  })
})

describe("D45: a `whileDrag` with no `drag`", () => {
  /** A layer that calls a rune's callbacks, and the hooks', which calls none. */
  const LAYERS = [
    { name: "a layer that calls callbacks", options: {}, layerOf: DomWard.layer },
    { name: "the hooks' layer", options: { callbacks: false }, layerOf: DomWard.layerUndriven },
  ] as const
  /** dom's loads, each call of drag's counted: the fetch of its chunk in an app. */
  const counted = () => {
    let calls = 0
    const loads: DomWard.Loads = {
      ...DomWard.LOADS,
      drag: () => {
        calls += 1
        return DomWard.LOADS.drag()
      },
    }
    const options: Ward.MakeOptions = { given: { loads } }
    return { options, calls: (): number => calls }
  }
  /** Whether the page's wards brought the Feature of `key`. */
  const brought = (h: ReturnType<typeof harness>, key: Context.Key<unknown, unknown>): boolean => GestureFeatures.hasService(h.page.registry.built(), key)
  /** Frames and tasks until `done`, `times` of them at most: for a load a ward started to land. */
  const landed = async (h: ReturnType<typeof harness>, done: () => boolean, times = 50): Promise<void> => {
    for (let i = 0; i < times; i++) {
      if (done()) return
      await h.frames(1)
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }
  /** `element` pressed and moved 40 px right, held there: its release. */
  const held = async (h: ReturnType<typeof harness>, element: HTMLElement): Promise<() => Promise<void>> => {
    const at = element.getBoundingClientRect()
    const down = { clientX: at.left + 10, clientY: at.top + 10, pointerId: 13, pointerType: "mouse", buttons: 1, bubbles: true, isPrimary: true }
    element.dispatchEvent(new PointerEvent("pointerdown", down))
    for (const step of [10, 20, 30, 40]) {
      window.dispatchEvent(new PointerEvent("pointermove", { ...down, clientX: down.clientX + step }))
      await h.frames(1)
    }
    return async () => {
      window.dispatchEvent(new PointerEvent("pointerup", { ...down, clientX: down.clientX + 40, buttons: 0 }))
      await h.frames(10)
    }
  }

  it.each(LAYERS)("on $name, a ward whose `whileDrag` has no `drag` to show it brings no drag: drag's load never called, and it's ready", async ({ options, layerOf }) => {
    const h = harness([], options, layerOf)
    const loads = counted()
    // A shared look, on a card that doesn't drag.
    const ward = DomWard.makeUnsafe({ whileHover: { y: -4 }, whileDrag: { scale: 1.05 } }, h.context, loads.options)
    const ready: Array<string> = []
    Ward.on(ward, "ready", () => ready.push("ready"))
    Ward.attachUnsafe(ward, box())
    await landed(h, () => brought(h, Keys.HoverGesture))
    // Time for a load of `drag`'s, had one started with the hover's, to land too.
    await landed(h, constFalse, 10)
    expect(brought(h, Keys.HoverGesture), "its hover brought").toBe(true)
    expect(loads.calls(), "drag's load never called").toBe(0)
    expect(brought(h, Keys.DragGesture), "no `drag` brought").toBe(false)
    expect(ready, "ready, with no drag to wait for").toEqual(["ready"])
  })

  it.each(LAYERS)("on $name, a ward whose `drag` drags brings it by its `drag`, and shows its `whileDrag` as it's dragged", async ({ options, layerOf }) => {
    const h = harness([], options, layerOf)
    const loads = counted()
    const element = box()
    const ward = DomWard.makeUnsafe({ drag: "x", dragMomentum: false, whileDrag: { opacity: 0.5 }, transition: LINEAR }, h.context, loads.options)
    Ward.attachUnsafe(ward, element)
    await landed(h, () => brought(h, Keys.DragGesture))
    expect(loads.calls(), "drag's load called once").toBe(1)
    await h.frames(1)
    const release = await held(h, element)
    expect(ward.dragging(), "dragged").toBe(true)
    await h.frames(10)
    expect(Number(element.style.opacity), "its `whileDrag` on").toBeCloseTo(0.5, 2)
    await release()
    expect(drawn(element, "x"), "moved").toBeGreaterThan(20)
    expect(Number(element.style.opacity), "its `whileDrag` off").toBeCloseTo(1, 2)
  })

  it.each(LAYERS)("on $name, a ward whose `drag`, read live, turns on later brings drag then, by its `drag`, drags and shows its `whileDrag`", async ({ options, layerOf }) => {
    const h = harness([], options, layerOf)
    const loads = counted()
    const element = box()
    let on = false
    const dragged = (): false | "x" => {
      if (on) return "x"
      return false
    }
    const ward = DomWard.makeUnsafe({ drag: dragged, dragMomentum: false, whileDrag: { opacity: 0.5 }, transition: LINEAR }, h.context, loads.options)
    Ward.attachUnsafe(ward, element)
    await landed(h, constFalse, 10)
    expect(loads.calls(), "drag's load not called while it doesn't drag").toBe(0)
    expect(brought(h, Keys.DragGesture), "no `drag` brought while it doesn't").toBe(false)
    on = true
    await landed(h, () => brought(h, Keys.DragGesture))
    expect(brought(h, Keys.DragGesture), "brought as it turns on").toBe(true)
    expect(loads.calls(), "drag's load called once").toBe(1)
    await h.frames(1)
    const release = await held(h, element)
    expect(ward.dragging(), "dragged").toBe(true)
    await h.frames(10)
    expect(Number(element.style.opacity), "its `whileDrag` on").toBeCloseTo(0.5, 2)
    await release()
    expect(drawn(element, "x"), "moved").toBeGreaterThan(20)
  })

  it("a ward given no loads, on a layer that says what's missing: nothing told of a `whileDrag` with no `drag`, and `drag` told once its `drag` turns on", async () => {
    const told: Array<string> = []
    const h = harness([], { missing: (feature) => told.push(feature) })
    let on = false
    const dragged = (): false | "x" => {
      if (on) return "x"
      return false
    }
    Ward.attachUnsafe(DomWard.makeUnsafe({ whileDrag: { scale: 1.05 } }, h.context), box())
    Ward.attachUnsafe(DomWard.makeUnsafe({ drag: dragged, whileDrag: { scale: 1.05 } }, h.context), box())
    await landed(h, constFalse, 10)
    expect(told, "nothing told while neither drags").toEqual([])
    on = true
    await landed(h, () => told.length > 0)
    expect([...new Set(told)], "`drag` told as it turns on").toEqual(["drag"])
  })
})
