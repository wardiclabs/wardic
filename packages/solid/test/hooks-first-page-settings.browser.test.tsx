// A page's settings for its wards (probe: behaviour-runes, the scopes round's PG1–PG5, the gap grill's
// Q41), in a real browser: `setupWard`'s `transition`, `skipAnimations` and `transformPagePoint`, each
// read where a `<WardicConfig>`'s is, under no provider and no config, and each following a signal.
//
// - PG1: a page `transition` is a hooks ward's when it gives none of its own.
// - PG2: a setting given as an accessor is followed: changed, the next animation's start reads the new one.
// - PG3: `skipAnimations` lands every animation on the next frame.
// - PG4: `transformPagePoint` maps a drag's points.
// - PG5: a ward's own `transition`, and a `<WardicConfig>`'s, each beat the page's.
//
// One `setupWard` for the file, as a page calls it once: each setting reads a signal each test sets.
import type { JSX } from "@solidjs/web"
import type { WardicTransformPoint, WardicVariantTransition } from "@wardic/core/unstable/Config"
import { createEffect, createRoot, createSignal, flush } from "solid-js"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createWard, type HookWard, setupWard } from "../src/hooks/index.ts"
import { WardicConfig } from "../src/wardic-config.tsx"
import "./browser-commands.ts"
import { leftOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

const SLOW: WardicVariantTransition = { type: "tween", duration: 10, ease: "linear" }
const FAST: WardicVariantTransition = { type: "tween", duration: 0.05, ease: "linear" }
const asGiven: WardicTransformPoint = (point) => point

// The page's settings, as signals each test sets: the browser's one page, so made once, in a root of
// their own. The mapping is held in an object: a function given to a signal is its compute.
const settings = createRoot(() => {
  const [transition, setTransition] = createSignal<WardicVariantTransition | undefined>(undefined)
  const [skipped, setSkipped] = createSignal(false)
  const [point, setPoint] = createSignal<{ readonly map: WardicTransformPoint }>({ map: asGiven })
  return { transition, setTransition, skipped, setSkipped, point, setPoint }
})
const setPageTransition = settings.setTransition
const setSkipped = settings.setSkipped
const setPointMap = (map: WardicTransformPoint): void => void settings.setPoint({ map })

setupWard({
  transition: () => settings.transition(),
  skipAnimations: () => settings.skipped(),
  // A function already, called at each drag's start, so it follows what it reads.
  transformPagePoint: (point) => settings.point().map(point),
})

beforeEach(() => {
  setPageTransition(undefined)
  setSkipped(false)
  setPointMap(asGiven)
  flush()
})
afterEach(resetScene)

const CSS = ".pg-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"

/** A piece on the ward `made` gives, under `wrap` if given, its `"ready"` counted. */
const mountPiece = (made: () => HookWard, wrap: (piece: () => JSX.Element) => JSX.Element = (piece) => piece()): { readonly piece: () => HTMLElement; readonly told: () => number; readonly unmount: () => void } => {
  let told = 0
  const Piece = (): JSX.Element => {
    const ward = made()
    createEffect(ward.when("ready"), () => {
      told += 1
    })
    return <div class="pg-piece" data-piece {...ward} />
  }
  const { host, unmount } = mount(() => (
    <section>
      <style>{CSS}</style>
      {wrap(() => <Piece />)}
    </section>
  ))
  return { piece: () => host.querySelector<HTMLElement>("[data-piece]")!, told: () => told, unmount }
}

/** The x a piece is drawn at, from its transform: 0 with none. */
const xOf = (el: HTMLElement): number => new DOMMatrix(getComputedStyle(el).transform).m41

describe("setupWard: a page's settings for its wards (probe: behaviour-runes)", () => {
  it("PG1: a page `transition` is a hooks ward's when it gives none of its own", async () => {
    setPageTransition(SLOW)
    flush()
    const [to, setTo] = createSignal(0)
    const scene = mountPiece(() => createWard({ animate: () => ({ x: to() }) }))
    await settle()
    setTo(100)
    flush()
    await wait(600)
    // Ten seconds of a linear tween are at about 6 px after 0.6 s; a spring, the default, is all but there.
    expect(xOf(scene.piece()), "the piece on the page's ten-second tween").toBeLessThan(30)
    scene.unmount()
  })

  it("PG2: a setting given as an accessor is followed, read again at the next animation's start", async () => {
    setPageTransition(FAST)
    flush()
    const [to, setTo] = createSignal(0)
    const scene = mountPiece(() => createWard({ animate: () => ({ x: to() }) }))
    await settle()
    // The page's transition is changed to the slow one, then the piece moves: its start reads it.
    setPageTransition(SLOW)
    flush()
    setTo(100)
    flush()
    await wait(600)
    expect(xOf(scene.piece()), "the piece on the page's ten-second tween, read at its start").toBeLessThan(30)
    scene.unmount()
  })

  it("PG3: `skipAnimations` lands every animation on the next frame", async () => {
    setSkipped(true)
    flush()
    const [to, setTo] = createSignal(0)
    // Its own ten-second tween: only skipping it lands it at once.
    const scene = mountPiece(() => createWard({ animate: () => ({ x: to() }), transition: SLOW }))
    await settle()
    setTo(100)
    flush()
    await until(() => Math.abs(xOf(scene.piece()) - 100) < 1, 300, `the piece at 100 at once, at ${xOf(scene.piece())}`)
    scene.unmount()
  })

  it("PG4: `transformPagePoint` maps a drag's points: one that doubles them moves the piece twice as far", async () => {
    setPointMap((point) => ({ x: point.x * 2, y: point.y }))
    flush()
    const scene = mountPiece(() => createWard({ drag: "x", dragElastic: 0, dragMomentum: false }))
    await until(() => scene.told() === 1, 5000, "ready: `drag` has arrived")
    const piece = scene.piece()
    const from = leftOf(piece)
    const at = centreOf(piece)
    await mouse.move(at)
    await mouse.down(at)
    await glide(at, add(at, 40, 0), 6)
    await mouse.up(add(at, 40, 0))
    await settle()
    expect(leftOf(piece) - from, "dragged 40 px, mapped to 80").toBeGreaterThan(70)
    scene.unmount()
  })

  it("PG5: a ward's own `transition`, and a `<WardicConfig>`'s, each beat the page's", async () => {
    setPageTransition(SLOW)
    flush()
    // The page's applies: a ward that gives none is on it.
    const [moved, setMoved] = createSignal(0)
    const control = mountPiece(() => createWard({ animate: () => ({ x: moved() }) }))
    await settle()
    setMoved(100)
    flush()
    await wait(600)
    expect(xOf(control.piece()), "a ward giving none, on the page's ten-second tween").toBeLessThan(30)
    control.unmount()
    const [to, setTo] = createSignal(0)
    // Its own: fast, over the page's slow one.
    const own = mountPiece(() => createWard({ animate: () => ({ x: to() }), transition: FAST }))
    await settle()
    setTo(100)
    flush()
    await until(() => Math.abs(xOf(own.piece()) - 100) < 1, 1000, `its own fast tween, at ${xOf(own.piece())}`)
    own.unmount()
    // A config's: fast, between the page and a ward that gives none.
    const [next, setNext] = createSignal(0)
    const configured = mountPiece(
      () => createWard({ animate: () => ({ x: next() }) }),
      (piece) => <WardicConfig transition={FAST}>{piece()}</WardicConfig>,
    )
    await settle()
    setNext(100)
    flush()
    await until(() => Math.abs(xOf(configured.piece()) - 100) < 1, 1000, `the config's fast tween, at ${xOf(configured.piece())}`)
    configured.unmount()
  })
})
