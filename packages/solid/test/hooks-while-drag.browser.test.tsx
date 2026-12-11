// A `whileDrag` brings no drag (#1124's PR 4, Q55): on the page only a ward's `drag` drags it, so a `whileDrag` with
// no `drag` can never show, and a hooks ward that has one fetches nothing for it. A shared look (`createRune({
// whileHover, whileDrag })`) on cards none of which drags is the case. In a real browser with a real mouse.
//
// - WQ1: a ward of a shared look with a `whileDrag` and no `drag` hovers, and drag's chunk is neither fetched nor
//   built; it's ready with no drag to wait for.
// - WQ2: a ward whose `drag` is a signal, off as it mounts, with a `whileDrag`: it drags once the signal turns on,
//   its `whileDrag` on while it does (its drag's watch, started while `drag` was off, never started again before).
//   When drag's chunk is fetched isn't asked here: a `drag` given as an accessor makes the ward a drag site, whose
//   input comes with drag's code as it mounts (`DomWard.Given.onInput`). dom's D45 pins one that has no site.
// - WQ3: a ward whose `drag` drags from the start drags, its `whileDrag` on while it does and off after.
//
// A file of its own: Features are the page's, and a module is fetched once a page. WQ1 comes first, as it counts
// drag's load before anything has brought it to the page.
import * as DomWard from "@wardic/dom/unstable/DomWard"
import type * as Feature from "@wardic/dom/unstable/Feature"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import * as Keys from "@wardic/dom/unstable/features/Keys"
import type { JSX } from "@solidjs/web"
import { createSignal } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createRune, createWard, type HookWard } from "../src/hooks/index.ts"
import { useFeatureRegistry } from "../src/provider.tsx"
import "./browser-commands.ts"
import { leftOf, opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

// A square inside the test iframe.
const CSS = ".wq-piece{position:absolute;top:60px;left:60px;width:80px;height:80px;background:#9cf}"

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
    return <div class="wq-piece" data-piece {...ward} />
  }
  const { host } = mount(() => (
    <section>
      <style>{CSS}</style>
      <Piece />
    </section>
  ))
  return { piece: () => host.querySelector<HTMLElement>("[data-piece]")!, registry: () => registry }
}

/** `piece` pressed by the real mouse and moved 60 px right, held there: its release. */
const held = async (piece: HTMLElement): Promise<() => Promise<void>> => {
  const at = centreOf(piece)
  await mouse.move(at)
  await mouse.down(at)
  await glide(at, add(at, 60, 0), 6)
  return async () => {
    await mouse.up(add(at, 60, 0))
    await settle()
  }
}

describe("a `whileDrag` brings no drag (#1124's PR 4, Q55)", () => {
  it("WQ1: a ward of a shared look with a `whileDrag` and no `drag` hovers, and drag's chunk is neither fetched nor built", async () => {
    const loads = dragLoads()
    try {
      const look = createRune({ whileHover: { opacity: 0.6 }, whileDrag: { scale: 1.05 }, transition: { duration: 0.05 } })
      let ward!: HookWard
      const scene = mountPiece(() => {
        ward = createWard({ initial: { opacity: 1 } }, look)
        return ward
      })
      await ward.next("ready")
      await settle()
      await mouse.move(centreOf(scene.piece()))
      await until(() => opacityOf(scene.piece()) < 0.7, 2000, "its hover look on")
      // Past where a load it started would have landed.
      await wait(300)
      expect(loads.calls(), "drag's chunk not fetched").toBe(0)
      expect(built(scene.registry(), Keys.DragGesture), "drag not built").toBe(false)
    } finally {
      loads.stop()
    }
  })

  it("WQ2: a ward whose `drag` turns on later drags then, and shows its `whileDrag`", async () => {
    // Core's ward reads what its runes ask for as it's made, in the component's body: a `drag` given as a signal is
    // read there untracked, whatever its `whileDrag` (the base's too, Q55's run).
    allowDiagnostic("STRICT_READ_UNTRACKED", "a `drag` signal read as core's ward is made, in the component's body")
    const [drags, setDrags] = createSignal<false | "x">(false)
    let ward!: HookWard
    const scene = mountPiece(() => {
      ward = createWard({ drag: drags, dragMomentum: false, initial: { opacity: 1 }, whileDrag: { opacity: 0.5 }, transition: { duration: 0.05 } })
      return ward
    })
    await ward.next("ready")
    await settle()
    setDrags("x")
    await until(() => built(scene.registry(), Keys.DragGesture), 5000, "`drag` brought")
    await settle()
    const piece = scene.piece()
    const from = leftOf(piece)
    const release = await held(piece)
    await until(() => ward.dragging(), 2000, "dragging")
    await until(() => opacityOf(piece) < 0.55, 2000, "its `whileDrag` on")
    expect(leftOf(piece) - from, "dragged").toBeGreaterThan(40)
    await release()
  })

  it("WQ3: a ward whose `drag` drags from the start drags, its `whileDrag` on while it does and off after", async () => {
    let ward!: HookWard
    const scene = mountPiece(() => {
      ward = createWard({ drag: "x", dragMomentum: false, initial: { opacity: 1 }, whileDrag: { opacity: 0.5 }, transition: { duration: 0.05 } })
      return ward
    })
    await until(() => built(scene.registry(), Keys.DragGesture), 5000, "`drag` brought")
    await ward.next("ready")
    await settle()
    const piece = scene.piece()
    const from = leftOf(piece)
    const release = await held(piece)
    await until(() => ward.dragging(), 2000, "dragging")
    await until(() => opacityOf(piece) < 0.55, 2000, "its `whileDrag` on")
    expect(leftOf(piece) - from, "dragged").toBeGreaterThan(40)
    await release()
    await until(() => opacityOf(piece) > 0.95, 2000, "its `whileDrag` off")
  })
})
