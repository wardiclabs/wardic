// A drag's events ask for nothing (#1124's PR 4, Q49): a hooks ward drags by its `drag`, which brings drag's
// Feature as the ward first uses it, and a listener of a drag's events brings none: `createPress(ward)`'s among
// them, which hears a drag's start only to know a drag took its press over. In a real browser with a real mouse.
//
// - DQ1: `createPress(ward)` on a ward that doesn't drag hears its press, and drag's chunk is neither fetched nor
//   built.
// - DQ2: `ward.on("dragStart", …)`, `on("drag", …)` and `on("dragEnd", …)` on a ward that doesn't drag: none of them
//   brings drag, and the ward is ready with no drag to wait for.
// - DQ3: a ward whose `drag` drags brings it and hears its drag's start; `createPress(ward)` is true as it's
//   pressed, and false once the drag takes its press over, through its release.
//
// A file of its own: Features are the page's, and a module is fetched once a page. DQ3 comes last, as it brings
// `drag` for the page.
import * as DomWard from "@wardic/dom/unstable/DomWard"
import type * as Feature from "@wardic/dom/unstable/Feature"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import * as Keys from "@wardic/dom/unstable/features/Keys"
import type { JSX } from "@solidjs/web"
import type { Accessor } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import { createPress } from "../src/press-sensor.tsx"
import { useFeatureRegistry } from "../src/provider.tsx"
import "./browser-commands.ts"
import { leftOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

// A square inside the test iframe.
const CSS = ".dq-piece{position:absolute;top:60px;left:60px;width:80px;height:80px;background:#9cf}"

/**
 * Each call of drag's load from now on, the one a ward that brings its own Features fetches drag's chunk by in an
 * app, counted until `stop`. A test's page has drag's module already (`@wardic/dom`'s own graph imports it), so
 * what's counted is the load's call, not a fetch.
 */
const dragLoads = () => {
  const loads = DomWard.LOADS as { drag: Feature.FeatureLoad }
  const own = loads.drag
  let calls = 0
  loads.drag = () => {
    calls += 1
    return own()
  }
  return {
    calls: (): number => calls,
    stop: (): void => {
      loads.drag = own
    },
  }
}

/** Whether `key`'s Feature was built on `registry`. */
const built = (registry: Feature.FeatureRegistry, key: Parameters<typeof GestureFeatures.hasService>[1]): boolean => GestureFeatures.hasService(registry.built(), key)

/** A piece for the ward `make` makes, with nothing set up, and the page's Feature registry, read where it mounts. */
const mountPiece = (make: () => HookWard): { readonly piece: () => HTMLElement; readonly registry: () => Feature.FeatureRegistry } => {
  let registry!: Feature.FeatureRegistry
  const Piece = (): JSX.Element => {
    registry = useFeatureRegistry()
    const ward = make()
    return <div class="dq-piece" data-piece {...ward} />
  }
  const { host } = mount(() => (
    <section>
      <style>{CSS}</style>
      <Piece />
    </section>
  ))
  return { piece: () => host.querySelector<HTMLElement>("[data-piece]")!, registry: () => registry }
}

describe("a drag's events ask for nothing (#1124's PR 4, Q49)", () => {
  it("DQ1: createPress(ward) on a ward that doesn't drag hears its press, and drag's chunk is neither fetched nor built", async () => {
    const loads = dragLoads()
    try {
      let pressed!: Accessor<boolean>
      const scene = mountPiece(() => {
        const ward = createWard({ initial: { opacity: 1 } })
        pressed = createPress(ward)
        return ward
      })
      await until(() => built(scene.registry(), Keys.PressGesture), 5000, "`press` brought")
      await settle()
      const at = centreOf(scene.piece())
      await mouse.move(at)
      await mouse.down(at)
      await until(pressed, 2000, "pressed")
      await mouse.up(at)
      await until(() => !pressed(), 2000, "let go")
      // Past where a load it started would have landed.
      await wait(300)
      expect(loads.calls(), "drag's chunk not fetched").toBe(0)
      expect(built(scene.registry(), Keys.DragGesture), "drag not built").toBe(false)
    } finally {
      loads.stop()
    }
  })

  it("DQ2: on(\"dragStart\"), on(\"drag\") and on(\"dragEnd\") on a ward that doesn't drag bring no drag, and it's ready", async () => {
    const loads = dragLoads()
    try {
      let ward!: HookWard
      const scene = mountPiece(() => {
        ward = createWard({ initial: { opacity: 1 } })
        ward.on("dragStart", () => undefined)
        ward.on("drag", () => undefined)
        ward.on("dragEnd", () => undefined)
        return ward
      })
      await ward.next("ready")
      await wait(300)
      expect(loads.calls(), "drag's chunk not fetched").toBe(0)
      expect(built(scene.registry(), Keys.DragGesture), "drag not built").toBe(false)
    } finally {
      loads.stop()
    }
  })

  it("DQ3: a ward whose `drag` drags brings it and hears its start, and createPress(ward) is false once the drag takes its press over", async () => {
    let ward!: HookWard
    let pressed!: Accessor<boolean>
    const heard: Array<string> = []
    const scene = mountPiece(() => {
      ward = createWard({ drag: "x", dragMomentum: false })
      ward.on("dragStart", () => void heard.push("dragStart"))
      pressed = createPress(ward)
      return ward
    })
    await until(() => built(scene.registry(), Keys.DragGesture), 5000, "`drag` brought")
    await ward.next("ready")
    await settle()
    const piece = scene.piece()
    const from = leftOf(piece)
    const at = centreOf(piece)
    await mouse.move(at)
    await mouse.down(at)
    await until(pressed, 2000, "pressed")
    await glide(at, add(at, 60, 0), 6)
    await until(() => heard.length > 0, 2000, "its drag's start heard")
    expect(pressed(), "the drag took its press over").toBe(false)
    await settle()
    expect(leftOf(piece) - from, "dragged").toBeGreaterThan(40)
    await mouse.up(add(at, 60, 0))
    await settle()
    expect(pressed(), "still over at its release").toBe(false)
    expect(heard).toEqual(["dragStart"])
  })
})
