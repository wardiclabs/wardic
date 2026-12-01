// A ward's drag on Solid 2 (#209 PR 3a, ADR-0004, ADR-0016), in a real browser: the drag track the
// Solid 1 binding runs (dom's `unstable/DragTrack`), on a ward. Ports of the Solid 1 binding's drag tests.
//
// - DG1: a free drag direct-sets `x` to the pointer's offset.
// - DG2: `whileDrag` through a kept ward animates while held, and returns after the release.
// - DG3: `drag: "y"` keeps `x` at 0 while `y` follows.
// - DG4: constraints: hard with `dragElastic: 0`; pulled back by Motion's 0.35 by default (#140).
// - DG5: `dragSnapToOrigin` springs back to 0 after the release.
// - DG6: `dragMomentum: false` rests where it was let go.
// - DG6b: a `whileTap` `y` the drag then moves stays where it was dropped, not returned (ADR-0022).
// - DG7: a layout drag follows through the projection, not a raw `x`, and FLIPs back to its slot.
// - DG8: Motion's drag defaults (#36): on `wardic.div`, by axis, under the user's style, none
//   without `drag`, through a kept ward's spread, and on a `wardic.create(Component)` wrap's element.
// - DG9: a flick carries on past the release; with `dragMomentum: false` it doesn't (#139). Pushed with
//   its own timestamps (#783, as RT7's is for #778): on the real mouse a loaded runner can land the up
//   late, and the release reads low.
// - DG13 (#1042): a flick the platform cancels (a `pointercancel`) stops where it was taken, with no fling,
//   and its `dragEnd` says it ended by `"cancel"`; one let go flings, as before, ended by `"release"`.
// - DG10: a claiming `createDrag` on the parent is refused while the ward drags; `claim: false` sees it (#29).
// - DG11: with `dragPropagation`, the ward claims nothing: the parent's claiming `createDrag` sees it too.
// - DG12 (#691): in the lab's s12 scene, a `layoutRoot` alone rides its dragged item's layout animation:
//   on the item at its place in every frame, through a grab mid-flight and the release, as Motion's.
//   DG12b: a `layout layoutRoot` is at its new place at that grab, and at its place in the item at the end.
import { DomLive } from "@wardic/dom"
import type { JSX } from "@solidjs/web"
import { createDrag, type Ward, ward, wardic, type WardicEnv, WardicProvider } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import * as Option from "effect/Option"
import { createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import "./browser-commands.ts"
import { afterPaint, leftOf, paintedReads, raf, retryGesture, topOf, until } from "./browser-helpers.ts"
import { pushedFling, pushedPointer } from "./pushed-pointer.ts"
import { mount } from "./mount.tsx"

const termOf = (el: HTMLElement, pattern: RegExp, none: number): number =>
  Option.match(Option.fromNullOr(pattern.exec(el.style.transform)), { onNone: () => none, onSome: (match) => Number(match[1]) })
const translateXOf = (el: HTMLElement): number => termOf(el, /translateX\(([-\d.]+)px\)/, 0)
const translateYOf = (el: HTMLElement): number => termOf(el, /translateY\(([-\d.]+)px\)/, 0)
const scaleOf = (el: HTMLElement): number => termOf(el, /scale\(([-\d.]+)\)/, 1)

const pointer = { pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true } as const
const down = (x: number, y: number): PointerEvent => new PointerEvent("pointerdown", { clientX: x, clientY: y, buttons: 1, ...pointer })
const move = (x: number, y: number): PointerEvent => new PointerEvent("pointermove", { clientX: x, clientY: y, buttons: 1, ...pointer })
const up = (x: number, y: number): PointerEvent => new PointerEvent("pointerup", { clientX: x, clientY: y, buttons: 0, ...pointer })

/** Grab `el` at (0, 0) and drag to `(x, y)`, retried until `took()` (the recognizer attaches its listener in a fiber). */
const dragTo = (el: HTMLElement, x: number, y: number, took = () => translateXOf(el) !== 0 || translateYOf(el) !== 0): Promise<void> =>
  retryGesture(
    () => {
      el.dispatchEvent(down(0, 0))
      el.dispatchEvent(move(x, y))
    },
    () => el.dispatchEvent(up(x, y)),
    took,
  )

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await raf()
  await afterPaint()
}

/** `wardic.div` with `props`, in a provider; the element. */
const wardicDiv = (props: Record<string, unknown>): (() => HTMLElement) => {
  let el!: HTMLElement
  mount(() => (
    <WardicProvider env={DomLive}>
      <wardic.div ref={(n: HTMLElement) => (el = n)} style={{ width: "40px", height: "40px" }} {...props} />
    </WardicProvider>
  ))
  return () => el
}

describe("a ward's drag on Solid 2 (ADR-0004)", () => {
  it("DG1: a free drag direct-sets x to the pointer's offset", async () => {
    const el = wardicDiv({ drag: true })
    await dragTo(el(), 50, 0)
    expect(translateXOf(el())).toBeCloseTo(50, 0)
  })

  it("DG2: whileDrag through a kept ward animates while held and returns after the release", async () => {
    let el!: HTMLElement
    const Box = () => {
      const card = ward({ drag: true, animate: { scale: 1 }, whileDrag: { scale: 1.1 }, dragMomentum: false, style: { width: "40px", height: "40px" } })
      return <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Box />
      </WardicProvider>
    ))
    await dragTo(el, 20, 0)
    await until(() => scaleOf(el) > 1.02)
    expect(scaleOf(el)).toBeGreaterThan(1.02)
    el.dispatchEvent(up(20, 0))
    await until(() => Math.abs(scaleOf(el) - 1) < 0.002)
    expect(scaleOf(el)).toBeCloseTo(1, 2)
  })

  it("DG3: drag y keeps x at 0 while y follows", async () => {
    const el = wardicDiv({ drag: "y" })
    await dragTo(el(), 40, 40)
    expect(translateXOf(el())).toBe(0)
    expect(translateYOf(el())).toBeCloseTo(40, 0)
  })

  it("DG4: constraints hold hard with dragElastic 0, and pull back by 0.35 by default (#140)", async () => {
    const hard = wardicDiv({ drag: true, dragConstraints: { left: 0, right: 100 }, dragElastic: 0 })
    await dragTo(hard(), 200, 0)
    expect(translateXOf(hard())).toBeCloseTo(100, 0)
    hard().dispatchEvent(up(200, 0))
    const elastic = wardicDiv({ drag: true, dragConstraints: { left: 0, right: 100 } })
    await dragTo(elastic(), 200, 0)
    // 100 past the bound, pulled back to 100 + 100 × 0.35.
    expect(translateXOf(elastic())).toBeCloseTo(135, 0)
  })

  it("DG5: dragSnapToOrigin springs x back to 0 after the release", async () => {
    const el = wardicDiv({ drag: true, dragSnapToOrigin: true })
    await dragTo(el(), 60, 0)
    expect(translateXOf(el())).toBeCloseTo(60, 0)
    el().dispatchEvent(up(60, 0))
    await until(() => Math.abs(translateXOf(el())) < 0.3)
    expect(Math.abs(translateXOf(el()))).toBeLessThan(0.5)
  })

  it("DG6: dragMomentum false rests where it was let go", async () => {
    const el = wardicDiv({ drag: true, dragMomentum: false })
    await dragTo(el(), 70, 0)
    el().dispatchEvent(up(70, 0))
    await wait(500)
    expect(translateXOf(el())).toBeCloseTo(70, 0)
  })

  it("DG6b: a whileTap y the drag then moves stays where it was dropped, not returned (ADR-0022)", async () => {
    const el = wardicDiv({ drag: true, dragMomentum: false, whileTap: { y: 2 } })
    await retryGesture(
      () => el().dispatchEvent(down(0, 0)),
      () => el().dispatchEvent(up(0, 0)),
      () => translateYOf(el()) > 0.5,
    )
    el().dispatchEvent(move(40, 30))
    el().dispatchEvent(up(40, 30))
    await wait(800)
    expect(translateXOf(el()), "x where dropped").toBeCloseTo(40, 0)
    expect(translateYOf(el()), "y where dropped, not returned to 0").toBeGreaterThan(29)
  })

  it("DG7: a layout drag follows through the projection, not a raw x, and FLIPs back to its slot", async () => {
    let el!: HTMLElement
    mount(() => (
      <WardicProvider env={DomLive}>
        <div style={{ position: "absolute", top: "50px", left: "50px", width: "300px", height: "300px" }}>
          <wardic.div ref={(n: HTMLElement) => (el = n)} layout drag style={{ width: "40px", height: "40px" }} />
        </div>
      </WardicProvider>
    ))
    await settle()
    const startLeft = leftOf(el)
    const startTop = topOf(el)
    await dragTo(el, 100, 60, () => Math.abs(leftOf(el) - (startLeft + 100)) < 5)
    expect(Math.abs(leftOf(el) - (startLeft + 100))).toBeLessThan(5)
    expect(Math.abs(topOf(el) - (startTop + 60))).toBeLessThan(5)
    expect(el.style.transform).not.toContain("translateX")
    el.dispatchEvent(up(100, 60))
    await until(() => Math.abs(leftOf(el) - startLeft) < 2 && Math.abs(topOf(el) - startTop) < 2)
    expect(Math.abs(leftOf(el) - startLeft)).toBeLessThan(2)
    expect(Math.abs(topOf(el) - startTop)).toBeLessThan(2)
  })
})

describe("a drag element's defaults on Solid 2 (#36)", () => {
  const BOX = { width: "120px", height: "80px" } as const
  const expectDefaults = (el: HTMLElement, touchAction: string): void => {
    expect(el.style.getPropertyValue("touch-action")).toBe(touchAction)
    expect(el.style.getPropertyValue("user-select")).toBe("none")
    expect(el.getAttribute("draggable")).toBe("false")
  }

  it("DG8a: wardic.div gets them, by axis, under the user's style; none without drag", async () => {
    const free = wardicDiv({ drag: true, style: BOX })
    const x = wardicDiv({ drag: "x", style: BOX })
    const y = wardicDiv({ drag: "y", style: BOX })
    const over = wardicDiv({ drag: true, style: { ...BOX, "user-select": "text" } })
    const none = wardicDiv({ animate: { opacity: 1 }, style: BOX })
    await settle()
    expectDefaults(free(), "none")
    expect(x().style.getPropertyValue("touch-action")).toBe("pan-y")
    expect(y().style.getPropertyValue("touch-action")).toBe("pan-x")
    expect(over().style.getPropertyValue("user-select")).toBe("text")
    expect(over().style.getPropertyValue("touch-action")).toBe("none")
    expect(none().style.getPropertyValue("touch-action")).toBe("")
    expect(none().style.getPropertyValue("user-select")).toBe("")
    expect(none().hasAttribute("draggable")).toBe(false)
  })

  it("DG8b: a kept ward's spread carries them", async () => {
    let el!: HTMLElement
    const Box = () => {
      const card = ward({ drag: true, style: BOX })
      return <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Box />
      </WardicProvider>
    ))
    await settle()
    expectDefaults(el, "none")
  })

  it("DG8c: a wardic.create(Component) wrap whose component passes no style gets them on its element", async () => {
    let el!: HTMLElement
    // Forwards only `ref`: no `style`, no `draggable`.
    const Plain = (props: { readonly ref?: JSX.Ref<HTMLDivElement> }): JSX.Element => <div ref={props.ref} style={{ width: "120px", height: "80px" }} />
    const Wrapped = wardic.create(Plain)
    mount(() => (
      <WardicProvider env={DomLive}>
        <Wrapped ref={(n: HTMLElement) => (el = n)} drag="x" />
      </WardicProvider>
    ))
    await settle()
    expectDefaults(el, "pan-y")
  })
})

describe("a fling on Solid 2 (ADR-0004, Amendment (#139))", () => {
  /** A 120x80 free drag box at (40, 400), on `env`: each box on its own pushed pointer's. */
  const mountBox = async (momentum: boolean, env: WardicEnv) => {
    let el!: HTMLElement
    mount(() => (
      <WardicProvider env={env}>
        <div style={{ position: "absolute", top: "400px", left: "40px" }}>
          <wardic.div ref={(n: HTMLElement) => (el = n)} drag dragMomentum={momentum} style={{ position: "relative", width: "120px", height: "80px" }} />
        </div>
      </WardicProvider>
    ))
    await settle()
    const slot = el.getBoundingClientRect()
    return { dx: () => el.getBoundingClientRect().left - slot.left }
  }

  it("DG13: a flick the platform cancels stops where it was taken, its dragEnd ended by cancel; one let go flings, ended by release", async () => {
    let box!: Ward
    const pointer = pushedPointer()
    mount(() => (
      <WardicProvider env={pointer.env}>
        <div style={{ position: "absolute", top: "400px", left: "40px" }}>
          <wardic.div data-box drag wardRef={(given: Ward) => (box = given)} style={{ position: "relative", width: "120px", height: "80px" }} />
        </div>
      </WardicProvider>
    ))
    await settle()
    const el = document.querySelector<HTMLElement>("[data-box]") as HTMLElement
    const slot = el.getBoundingClientRect()
    const dx = (): number => el.getBoundingClientRect().left - slot.left
    const cancelledEnd = box.next("dragEnd")
    const end = await pushedFling(pointer, { fast: 50 })
    const taken = dx()
    // The page took the pointer, as it does a touch it scrolls by: a pointercancel, not a release.
    pointer.push("cancel", end, 5)
    expect((await cancelledEnd).endedBy, "told how it ended").toBe("cancel")
    await wait(1500)
    expect(Math.abs(dx() - taken), "it didn't fling: it stayed where it was taken").toBeLessThan(0.5)
    const releasedEnd = box.next("dragEnd")
    const end2 = await pushedFling(pointer, { from: end, fast: 50 })
    const released = dx()
    pointer.push("up", end2, 5)
    expect((await releasedEnd).endedBy, "let go").toBe("release")
    await wait(1500)
    expect(dx() - released, "a release flings, as before").toBeGreaterThan(30)
  })

  it("DG9: a flick carries on past where it was let go; with dragMomentum false it stays", async () => {
    const pointer = pushedPointer()
    const free = await mountBox(true, pointer.env)
    const end = await pushedFling(pointer, { fast: 50 })
    const released = free.dx()
    pointer.push("up", end, 5)
    await wait(1500)
    expect(free.dx() - released, "carried past the release").toBeGreaterThan(30)
    // The first box carried on to the right: the second, on its own pointer, is flung where it is.
    const pointer2 = pushedPointer()
    const still = await mountBox(false, pointer2.env)
    const end2 = await pushedFling(pointer2, { fast: 50 })
    const released2 = still.dx()
    pointer2.push("up", end2, 5)
    await wait(600)
    expect(Math.abs(still.dx() - released2), "it stayed").toBeLessThan(0.5)
  })
})

describe("drag claims on Solid 2 (#29)", () => {
  it("DG10: a claiming createDrag on the parent is refused while the ward drags; claim: false sees the gesture", async () => {
    let inner!: HTMLElement
    let claimed!: ReturnType<typeof createDrag>
    let watched!: ReturnType<typeof createDrag>
    const Scene = () => {
      claimed = createDrag()
      watched = createDrag({ claim: false })
      return (
        <div ref={[claimed, watched]} style={{ padding: "20px", width: "100px", height: "100px" }}>
          <wardic.div ref={(n: HTMLElement) => (inner = n)} drag dragMomentum={false} style={{ width: "40px", height: "40px" }} />
        </div>
      )
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    await dragTo(inner, 60, 30)
    expect(translateXOf(inner)).toBeCloseTo(60, 0)
    expect(watched(), "the watcher sees the drag while held").not.toBeNull()
    inner.dispatchEvent(up(60, 30))
    await until(() => watched()?.phase === "end")
    expect(watched()?.phase, "the watcher saw the release").toBe("end")
    expect(claimed(), "the claiming sensor was refused: no sample at all").toBeNull()
  })

  it("DG11: with dragPropagation the ward claims nothing: the parent's claiming createDrag sees the gesture too", async () => {
    let inner!: HTMLElement
    let claimed!: ReturnType<typeof createDrag>
    const Scene = () => {
      claimed = createDrag()
      return (
        <div ref={claimed} style={{ padding: "20px", width: "100px", height: "100px" }}>
          <wardic.div ref={(n: HTMLElement) => (inner = n)} drag dragPropagation dragMomentum={false} style={{ width: "40px", height: "40px" }} />
        </div>
      )
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    await dragTo(inner, 60, 30, () => translateXOf(inner) !== 0 && claimed() !== null)
    expect(translateXOf(inner)).toBeCloseTo(60, 0)
    expect(claimed()?.offset).toEqual({ x: 60, y: 30 })
  })
})

describe("a layoutRoot in a dragged item on Solid 2 (#691)", () => {
  interface Offset {
    readonly x: number
    readonly y: number
  }
  afterEach(async () => {
    await commands.realMouse("move", 5, 5)
    window.getSelection()?.removeAllRanges()
  })

  /** How far apart two offsets are, on either axis. */
  const apartBy = (a: Offset, b: Offset): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))

  /** R's offset from D, with D's top and R's top, read in one frame. */
  interface Placed {
    readonly off: Offset
    readonly dTop: number
    readonly rTop: number
  }

  /** How far D's slot moves at `layoutRootScene`'s toggle: the `layout` sibling above it grows 20 → 70 px. */
  const SLOT_MOVE = 50

  /**
   * The lab's s12, as Solid 1's T19 scene: a `layout` sibling above the draggable `layout` item D, which
   * holds C1 (`layout`), C2 (`layoutAnchor: false`), M (`layout`, its `layoutDependency` flipped at each
   * press), and R, a `layoutRoot` (with `layout` too, given `rootLayout`) holding its own `layout` child G.
   * `grabMidFlight` moves D's slot at rest (the lab's X), grabs D `wait` frames into its FLIP with the real
   * mouse, drags it `hold` moves 16 ms apart and releases it: R's offset from D with both tops in every frame
   * painted from the X and at the first paint after the grab, R's offset at the end, and G's from R at the end.
   */
  const layoutRootScene = async (rootLayout: boolean) => {
    const [tall, setTall] = createSignal(false)
    const [mRight, setMRight] = createSignal(false)
    let d!: HTMLElement
    let r!: HTMLElement
    let g!: HTMLElement
    const child = (left: number, top: number): JSX.CSSProperties => ({ position: "absolute", left: `${left}px`, top: `${top}px`, width: "28px", height: "28px" })
    mount(() => (
      <WardicProvider env={DomLive}>
        <div style={{ position: "relative", width: "340px", height: "260px", overflow: "hidden", "margin-top": "40px", "margin-left": "40px" }}>
          <div style={{ padding: "16px 20px" }}>
            <wardic.div layout style={{ width: "200px", height: Bool.match(tall(), { onTrue: () => "70px", onFalse: () => "20px" }) }} />
            <wardic.div
              layout
              drag
              ref={(n: HTMLElement) => (d = n)}
              style={{ position: "relative", width: "220px", height: "96px", "touch-action": "none", "user-select": "none" }}
              onPointerDown={() => setMRight((v) => !v)}
            >
              <wardic.div layout style={child(10, 10)} />
              <wardic.div layout layoutAnchor={false} style={child(50, 10)} />
              <wardic.div layout={rootLayout} layoutRoot ref={(n: HTMLElement) => (r = n)} style={{ ...child(90, 10), width: "40px", height: "40px" }}>
                <wardic.div layout ref={(n: HTMLElement) => (g = n)} style={{ ...child(8, 8), width: "12px", height: "12px" }} />
              </wardic.div>
              <wardic.div
                layout
                layoutDependency={mRight()}
                transition={{ stiffness: 30, damping: 12 }}
                style={{ ...child(Bool.match(mRight(), { onTrue: () => 180, onFalse: () => 10 }), 60), width: "24px", height: "24px" }}
              />
            </wardic.div>
          </div>
        </div>
      </WardicProvider>
    ))
    await settle()
    const placeOf = (): Placed => {
      const dBox = d.getBoundingClientRect()
      const rBox = r.getBoundingClientRect()
      return { off: { x: rBox.left - dBox.left, y: rBox.top - dBox.top }, dTop: dBox.top, rTop: rBox.top }
    }
    const rest = placeOf()
    const grabMidFlight = async (wait: number, hold: number) => {
      const sampling = paintedReads(placeOf, 130)
      await raf()
      setTall((t) => !t) // D's slot moves 50 px at rest, and D FLIPs to it
      flush()
      for (let i = 0; i < wait; i++) await raf()
      const box = d.getBoundingClientRect()
      const x0 = box.left + box.width / 2
      const y0 = box.top + box.height / 2
      await commands.realMouse("down", x0, y0)
      await afterPaint()
      const atGrab = placeOf()
      for (let k = 1; k <= hold; k++) {
        await commands.realMouse("move", x0 + 6 * k, y0 + 4 * k)
        await new Promise((resolve) => setTimeout(resolve, 16))
      }
      await commands.realMouse("up", x0 + 6 * hold, y0 + 4 * hold)
      const frames = await sampling
      const gBox = g.getBoundingClientRect()
      const rBox = r.getBoundingClientRect()
      return { frames, atGrab, end: placeOf().off, g: { x: gBox.left - rBox.left, y: gBox.top - rBox.top } }
    }
    return { rest, grabMidFlight }
  }

  it("DG12: a layoutRoot alone rides D's layout animation: on D at its place in every frame, through a grab mid-flight and the release", async () => {
    const scene = await layoutRootScene(false)
    const run = await scene.grabMidFlight(4, 6)
    const worst = Math.max(...run.frames.map((f) => apartBy(f.off, scene.rest.off)))
    expect.soft(worst, `R's offset from D, worst off its ${JSON.stringify(scene.rest.off)} (Motion's: 0 every frame)`).toBeLessThan(1)
    expect.soft(apartBy(run.g, { x: 8, y: 8 }), "G on R").toBeLessThan(1)
  })

  it("DG12b: a layout layoutRoot is at its new place at a grab mid-flight, and at its place in D once D's flight has ended", async () => {
    const scene = await layoutRootScene(true)
    const run = await scene.grabMidFlight(4, 6)
    // R jumped to its new place at the toggle and holds it while D flies there, as Motion's. Both tops are read
    // in one frame, so when the press lands (#782: late under load) sets only how far D still has to fly.
    const remaining = scene.rest.dTop + SLOT_MOVE - run.atGrab.dTop
    expect.soft(remaining, "D still in flight at the grab (a press landing after D's flight tests nothing: #782)").toBeGreaterThan(2)
    expect.soft(Math.abs(run.atGrab.rTop - (scene.rest.rTop + SLOT_MOVE)), `R at its new place at the grab, D ${remaining.toFixed(1)} px short of it`).toBeLessThan(1)
    expect.soft(apartBy(run.end, scene.rest.off), `R's offset from D at the end: ${JSON.stringify(run.end)}`).toBeLessThan(1)
    expect.soft(apartBy(run.g, { x: 8, y: 8 }), "G on R").toBeLessThan(1)
  })
})
