// A Wardic scope (probe: behaviour-runes, the scopes round's GS1–GS4 and GS6, the gap grill's Q45; the
// round's Q11, Q19, Q20), in a real browser: `createWardicScope(options)`, a page of its own inside the
// page, made where it's called and ended with its owner, with `within` alone.
//
// - GS1: a ward made inside `within` runs in the scope's Environment.
// - GS2: its Features, given at once or by a loader, are there.
// - GS3: its runtime ends with its owner, and a layout animation still waiting is rejected with an
//   `AbortError`, as a provider's is.
// - GS4: its settings apply inside it, whatever the page's: the page here sets a ten-second transition.
// - GS6: it builds its Features at idle, once it has settled.
//
// The page's settings are this file's: each test file is a page of its own.
import type { JSX } from "@solidjs/web"
import type { WardicVariantTransition } from "@wardic/core/unstable/Config"
import { DomLive } from "@wardic/dom"
import { drag, layout, w } from "@wardic/solid"
import { createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { useBuiltProjection } from "../src/provider.tsx"
import { createConfigScope, createWard, createWardicScope, type HookWard, setupWard, useAnimateLayout } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { pushedPointer } from "./pushed-pointer.ts"
import { resetScene, settle, wait } from "./reorder-scene.tsx"

const SLOW: WardicVariantTransition = { type: "tween", duration: 10, ease: "linear" }
const THREE_SECONDS: WardicVariantTransition = { type: "tween", duration: 3, ease: "linear" }

// The page's own transition, ten seconds: a ward under a scope takes none of it.
setupWard({ transition: SLOW })

afterEach(resetScene)

const CSS = ".gs-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"
const BOX: JSX.CSSProperties = { width: "80px", height: "80px", background: "#9cf" }

/** The x a piece is drawn at, from its transform: 0 with none. */
const xOf = (el: HTMLElement): number => new DOMMatrix(getComputedStyle(el).transform).m41

/** Down at 0, five moves of 20, up: a drag of 100 along x, on `pointer`. */
const fling = (pointer: ReturnType<typeof pushedPointer>): void => {
  pointer.push("down", 0)
  for (let k = 1; k <= 5; k++) pointer.push("move", 20 * k)
  pointer.push("up", 100)
}

/** A piece moved to `100` once mounted, its ward `made`, built by `around`, and its x read back at `after` ms. */
const movedBy = async (made: (to: () => number) => HookWard, around: (piece: () => JSX.Element) => JSX.Element, after = 600): Promise<number> => {
  const [to, setTo] = createSignal(0)
  const Piece = (): JSX.Element => {
    const ward = made(to)
    return <div class="gs-piece" data-piece {...ward} />
  }
  const { host, unmount } = mount(() => (
    <section>
      <style>{CSS}</style>
      {around(() => <Piece />)}
    </section>
  ))
  await settle()
  setTo(100)
  flush()
  await wait(after)
  const x = xOf(host.querySelector<HTMLElement>("[data-piece]")!)
  unmount()
  return x
}

describe("createWardicScope: a page of its own inside the page, with `within` (probe: behaviour-runes)", () => {
  it("GS1: a ward made inside `within` runs in the scope's Environment", async () => {
    const pointer = pushedPointer()
    const Dragged = (): JSX.Element => {
      const piece = createWard({ drag: "x", dragMomentum: false, style: BOX })
      return <div data-piece {...piece} />
    }
    const Scoped = (): JSX.Element => createWardicScope({ env: pointer.env }).within(() => <Dragged />)
    const inScope = mount(() => <Scoped />)
    await settle()
    const el = inScope.host.querySelector<HTMLElement>("[data-piece]")!
    const x0 = el.getBoundingClientRect().left
    fling(pointer)
    await until(() => el.getBoundingClientRect().left - x0 > 90, 2000, "dragged by the scope's pointer")
    inScope.unmount()
    // The same ward on the page runs on the page's Environment, the DOM's: the pushed pointer reaches it not.
    const onPage = mount(() => <Dragged />)
    await settle()
    const plain = onPage.host.querySelector<HTMLElement>("[data-piece]")!
    const p0 = plain.getBoundingClientRect().left
    fling(pointer)
    await wait(200)
    expect(plain.getBoundingClientRect().left - p0, "on the page's Environment, not dragged").toBe(0)
    onPage.unmount()
  })

  it("GS2: its Features, given at once or by a loader, are there", async () => {
    allowDiagnostic("WARDIC_FEATURE_MISSING", "GS2's last case drags a w.div given no Feature, on purpose")
    const draggedIn = async (features: Parameters<typeof createWardicScope>[0]["features"]): Promise<number> => {
      const pointer = pushedPointer()
      const Scoped = (): JSX.Element =>
        createWardicScope({ env: pointer.env, features }).within(() => <w.div data-piece style={BOX} drag="x" dragMomentum={false} />)
      const { host, unmount } = mount(() => <Scoped />)
      await settle()
      await wait(50)
      const el = host.querySelector<HTMLElement>("[data-piece]")!
      const x0 = el.getBoundingClientRect().left
      fling(pointer)
      await wait(300)
      const moved = el.getBoundingClientRect().left - x0
      unmount()
      return moved
    }
    expect(await draggedIn([drag]), "given at once").toBeGreaterThan(90)
    expect(await draggedIn(() => Promise.resolve(drag)), "by a loader").toBeGreaterThan(90)
    expect(await draggedIn(undefined), "none given: a w.div brings none").toBe(0)
  })

  it("GS3: its runtime ends with its owner: a layout animation still waiting is rejected with an AbortError", async () => {
    const [wide, setWide] = createSignal(false)
    let animateLayout!: ReturnType<typeof useAnimateLayout>
    const Box = (): JSX.Element => {
      animateLayout = useAnimateLayout()
      const box = createWard({ layout: true, transition: { type: "tween", duration: 2 } })
      return (
        <>
          <style>{".gs-box{width:100px;height:40px;background:teal}.gs-box.wide{width:300px}"}</style>
          <div class={{ "gs-box": true, wide: wide() }} {...box} />
        </>
      )
    }
    const Scoped = (): JSX.Element => createWardicScope({ env: DomLive, features: [layout] }).within(() => <Box />)
    const { unmount } = mount(() => <Scoped />)
    await settle()
    const waiting = animateLayout(() => setWide(true))
    await wait(100)
    unmount()
    const reason = await waiting.then(
      () => "resolved",
      (error: unknown) => (error as DOMException).name,
    )
    expect(reason).toBe("AbortError")
  })

  it("GS4: its settings apply inside it, whatever the page's", async () => {
    const piece = (to: () => number): HookWard => createWard({ animate: () => ({ x: to() }) })
    // The page's ten-second transition, as a control.
    expect(await movedBy(piece, (made) => made()), "on the page's transition").toBeLessThan(30)
    // A scope that sets none takes none of the page's: its wards run on their own default.
    expect(await movedBy(piece, (made) => createWardicScope({ env: DomLive }).within(made)), "none of the page's").toBeGreaterThan(90)
    // Its own: a transition, skipping, reduced motion.
    // Three seconds, linear: near 20 at 600 ms, where the default has landed and the page's is near 6.
    const own3s = await movedBy(piece, (made) => createWardicScope({ env: DomLive, transition: THREE_SECONDS }).within(made))
    expect(own3s, "its transition, not the default").toBeLessThan(40)
    expect(own3s, "nor the page's").toBeGreaterThan(12)
    const own = (to: () => number): HookWard => createWard({ animate: () => ({ x: to() }), transition: SLOW })
    expect(await movedBy(own, (made) => createWardicScope({ env: DomLive, skipAnimations: true }).within(made), 150), "skipping").toBeCloseTo(100, 0)
    expect(await movedBy(own, (made) => createWardicScope({ env: DomLive, reducedMotion: "always" }).within(made), 150), "reduced motion").toBeCloseTo(100, 0)
  })

  it("GS4b: nor a config scope's around it, which the page's would reach it through (the owner's word, after the review)", async () => {
    const piece = (to: () => number): HookWard => createWard({ animate: () => ({ x: to() }) })
    // Around it, a config scope made on the page: the page's ten seconds, and its own reduced motion.
    const around = createConfigScope({ reducedMotion: "always" })
    const slowAround = createConfigScope({ transition: SLOW })
    expect(await movedBy(piece, (made) => slowAround.within(made)), "a control: the config around applies outside a scope").toBeLessThan(30)
    expect(await movedBy(piece, (made) => slowAround.within(() => createWardicScope({ env: DomLive }).within(made))), "none of its transition").toBeGreaterThan(90)
    expect(await movedBy(piece, (made) => around.within(() => createWardicScope({ env: DomLive }).within(made))), "nor the page's, through it").toBeGreaterThan(90)
    const own = (to: () => number): HookWard => createWard({ animate: () => ({ x: to() }), transition: SLOW })
    expect(await movedBy(own, (made) => around.within(() => createWardicScope({ env: DomLive }).within(made)), 150), "nor its reduced motion").toBeLessThan(30)
    // A config scope inside it lays over the scope alone.
    const inside = createConfigScope({ transition: { inherit: true, delay: 0 } })
    expect(await movedBy(piece, (made) => slowAround.within(() => createWardicScope({ env: DomLive }).within(() => inside.within(made)))), "one inside lays over nothing of the page's").toBeGreaterThan(90)
  })

  it("GS6: it builds its Features at idle, once it has settled, with no element under it", async () => {
    let built!: () => unknown
    const Probe = (): JSX.Element => {
      built = useBuiltProjection()
      return null
    }
    const Scoped = (): JSX.Element => createWardicScope({ env: DomLive, features: [layout] }).within(() => <Probe />)
    mount(() => <Scoped />)
    expect(built(), "none at its mount").toBeUndefined()
    await until(() => built() !== undefined, 2000, "`layout` built at idle")
  })
})
