// A grip's drag controls (#1129): `createGrip(row)` carries `start`, `stop` and `cancel`, Motion's drag controls, and a
// grip outside its row drives the row by its own presses. With real Playwright mouse input and keys.
//
// - GC1: a grip outside its row, in a portal, drags the row; while it's on the page the row's body doesn't, and
//   nothing is said of it.
// - GC2: a Reorder row's grip outside the row: a drag from it reorders, and it's what a grip inside is: its row's
//   axis's touch-action, the tab stop described by the group, and its keys move the row.
// - GC3: the row's first `start(e, { snapToCursor, distanceThreshold })`, from a track that's no grip, drags it from
//   that press: its centre under the pointer at the press, its start held back until the pointer passes the threshold.
// - GC4: `stop()` is a release, as letting go is: `dragEnd` told, `whileDrag` off, `dragging()` off as a pointer's
//   release turns it off on this row, the row springing back to its origin, and the pointer moves it no more.
// - GC5: `cancel()` ends the drag where it is: no `dragEnd`, `whileDrag` and `dragging()` off at once, no snap to its
//   origin; a `layout` row goes back to its slot.
// - GC6: the methods do nothing where there's nothing to do: `stop()` and `cancel()` with no drag and during a release,
//   `start` with a pointer that isn't pressed, on a row off the page, on a row leaving, and on a grip of a row that
//   doesn't drag.
// - GC7: a grip given to no ward is its API alone: its row drags by its body, and `cancel()` (Escape) cancels it.
// - GC8: a grip made after its row's drag started, outside the row: its presses and its controls drive the row (its
//   row keeps what its controls are made of only once a grip is made, the review's word, so its drag starts again).
//
// Its server's half (GP10, GP11) is in `hooks-grip.ssr.test.tsx`, its hydration's (GP12) in
// `hooks-grip.hydrate.browser.test.tsx`.
import { type JSX, Portal } from "@solidjs/web"
import { createSignal, flush, For, Show } from "solid-js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { commands } from "vitest/browser"
import { type AnyRune, createGrip, createPresence, createReorder, createWard, createWards, type DraggingWard, type HookWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, type Pt, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS =
  ".gc-row{position:fixed;left:200px;top:120px;width:60px;height:60px;background:teal}" +
  ".gc-handle{position:fixed;left:20px;top:120px;width:40px;height:40px;background:gray;border:0;padding:0}" +
  ".gc-track{position:fixed;left:20px;top:240px;width:120px;height:40px;background:#ccc}" +
  ".gc-list{position:fixed;left:120px;top:40px;display:flex;flex-direction:column;gap:10px;margin:0;padding:0;width:200px}" +
  ".gc-item{display:flex;width:200px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf;list-style:none}" +
  ".gc-grips{position:fixed;left:40px;top:40px;display:flex;flex-direction:column;gap:10px}" +
  ".gc-grip{width:40px;height:50px;background:gray;border:0;padding:0}"

const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await raf()
}

/** How far `el` is drawn from its place. */
const translateOf = (el: Element): Pt => {
  const m = new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, "matrix(1, 0, 0, 1, 0, 0)"))
  return { x: m.m41, y: m.m42 }
}

const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)

/** What a hooks ward tells of its drag, as each is told. */
interface Heard {
  readonly starts: Array<{ readonly x: number }>
  readonly ends: Array<{ readonly x: number }>
}

/** A row's ward, made from `config`, its drag's starts and ends heard. */
const heardRow = (config: AnyRune): { readonly row: DraggingWard; readonly heard: Heard } => {
  const row = createWard(config) as DraggingWard
  const heard: Heard = { starts: [], ends: [] }
  row.on("dragStart", (e: { readonly offset: Pt }) => void heard.starts.push({ x: e.offset.x }))
  row.on("dragEnd", (e: { readonly offset: Pt }) => void heard.ends.push({ x: e.offset.x }))
  return { row, heard }
}

type Grip = ReturnType<typeof createGrip>

/**
 * A row made from `config` and its grip, the grip given to a ward of its own rendered outside the row, in a portal,
 * where `handle`; and a track outside the row whose press calls `grip.start(e, options)`, where `track`.
 */
const mountScene = (config: AnyRune, given: { readonly handle?: boolean; readonly track?: Parameters<Grip["start"]>[1] }) => {
  let grip!: Grip
  let row!: DraggingWard
  let heard!: Heard
  const Scene = (): JSX.Element => {
    ;({ row, heard } = heardRow(config))
    grip = createGrip(row)
    const handle = createWard(grip)
    return (
      <div>
        <style>{CSS}</style>
        <div class="gc-row" data-row {...row} />
        <Show when={given.handle === true}>
          <Portal>
            <button class="gc-handle" data-handle {...handle} />
          </Portal>
        </Show>
        <Show when={given.track}>
          {(options) => <div class="gc-track" data-track onPointerDown={(e) => grip.start(e, options())} />}
        </Show>
      </div>
    )
  }
  const { host } = mount(() => <Scene />)
  return {
    el: () => host.querySelector<HTMLElement>("[data-row]") as HTMLElement,
    handle: () => document.querySelector<HTMLElement>("[data-handle]") as HTMLElement,
    track: () => host.querySelector<HTMLElement>("[data-track]") as HTMLElement,
    grip: () => grip,
    row: () => row,
    heard: () => heard,
  }
}

/** The most `el` is drawn right while `act` runs. */
const mostRightWhile = async (el: HTMLElement, act: () => Promise<void>): Promise<number> => {
  let most = 0
  let watching = true
  const watch = (): void => {
    most = Math.max(most, translateOf(el).x)
    if (watching) requestAnimationFrame(watch)
  }
  requestAnimationFrame(watch)
  await act()
  watching = false
  return most
}

/** Press at `from`, glide 60 px right, and let go. */
const pressAndDrag = async (from: Pt): Promise<void> => {
  await mouse.down(from)
  await glide(from, add(from, 60, 0), 6)
  await wait(100)
  await mouse.up(add(from, 60, 0))
  await settle()
  window.getSelection()?.removeAllRanges()
}

/** Press at `from` and glide `by` px right, held there. */
const pressAndHold = async (from: Pt, by: number): Promise<void> => {
  await mouse.down(from)
  await glide(from, add(from, by, 0), 6)
  await settle()
}

/** Whether `warn` was called with a word of `createGrip`'s. */
const toldOfGrips = (warn: { readonly mock: { readonly calls: ReadonlyArray<ReadonlyArray<unknown>> } }): number =>
  warn.mock.calls.filter((call) => String(call[0]).includes("createGrip")).length

describe("a grip's drag controls (#1129)", () => {
  it("GC1: a grip outside its row, in a portal, drags it; while it's on the page the row's body doesn't, and nothing is said", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const s = mountScene({ drag: "x", dragSnapToOrigin: true, dragMomentum: false, transition: { type: "tween", duration: 0.05 } }, { handle: true })
      await settle()
      expect(await mostRightWhile(s.el(), () => pressAndDrag(centreOf(s.handle()))), "by its grip outside it").toBeGreaterThan(30)
      await until(() => Math.abs(translateOf(s.el()).x) < 0.5, 3000, "the row back at its place")
      expect(await mostRightWhile(s.el(), () => pressAndDrag(centreOf(s.el()))), "not by its body").toBeLessThan(5)
      expect(s.heard().starts, "one drag").toHaveLength(1)
      expect(toldOfGrips(warn), "nothing said of the grip").toBe(0)
    } finally {
      warn.mockRestore()
    }
  })

  it("GC2: a Reorder row's grip outside the row reorders it by a drag, and is its axis's touch-action, its tab stop and its keys", async () => {
    const [order, setOrder] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const reorders: Array<string> = []
    const { host } = mount(() => {
      const list = createReorder({
        each: order,
        onReorder: (next) => {
          reorders.push(next.join(""))
          setOrder(next)
        },
      })
      const rows = createWards(order, (row) => list.item(row.item))
      return (
        <div>
          <style>{CSS}</style>
          <ul class="gc-list" {...list}>
            <For each={rows()}>
              {(row) => (
                <li class="gc-item" data-value={row.item} {...row}>
                  {row.item}
                </li>
              )}
            </For>
          </ul>
          <div class="gc-grips">
            <For each={rows()}>{(row) => <button class="gc-grip" data-grip={row.item} {...createWard(createGrip(row))} />}</For>
          </div>
        </div>
      )
    })
    await settle()
    const grip = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-grip="${value}"]`) as HTMLElement
    const row = (value: string): HTMLElement => host.querySelector<HTMLElement>(`[data-value="${value}"]`) as HTMLElement
    expect(grip("a").style.getPropertyValue("touch-action"), "a column's grip keeps sideways panning").toBe("pan-x")
    expect(grip("a").getAttribute("tabindex"), "the tab stop").toBe("0")
    expect(grip("a").getAttribute("aria-describedby"), "described by the group").toBeTruthy()
    expect(row("a").getAttribute("tabindex"), "the row isn't").toBeNull()
    const from = centreOf(grip("a"))
    await mouse.down(from)
    await glide(from, add(from, 0, 70), 7)
    await wait(100)
    await mouse.up(add(from, 0, 70))
    await settle()
    expect(reorders, "a drag from the grip outside it").toEqual(["bac"])
    grip("b").focus()
    await commands.realKey("press", "Space")
    await frames(2)
    await commands.realKey("press", "ArrowDown")
    await frames(2)
    await commands.realKey("press", "Space")
    await settle()
    expect(reorders, "its keys").toEqual(["bac", "abc"])
  })

  it("GC3: the row's first start(e, { snapToCursor, distanceThreshold }) from a track drags it from that press: under the pointer, held back to the threshold", async () => {
    const s = mountScene({ drag: true, dragMomentum: false }, { track: { snapToCursor: true, distanceThreshold: 30 } })
    await settle()
    const at = centreOf(s.track())
    await mouse.down(at)
    await frames(2)
    expect(centreOf(s.el()).x, "its centre under the pointer").toBeCloseTo(at.x, 0)
    expect(centreOf(s.el()).y).toBeCloseTo(at.y, 0)
    await glide(at, add(at, 20, 0), 4)
    await frames(3)
    expect(s.heard().starts, "not past 30 px").toHaveLength(0)
    expect(centreOf(s.el()).x).toBeCloseTo(at.x, 0)
    await glide(add(at, 20, 0), add(at, 50, 0), 3)
    await until(() => s.heard().starts.length === 1, 2000, "its start")
    expect(s.heard().starts[0]?.x).toBeCloseTo(40, 0)
    await mouse.up(add(at, 50, 0))
    await settle()
    expect(centreOf(s.el()).x, "followed from the snap").toBeCloseTo(at.x + 50, 0)
  })

  it("GC4: stop() is a release, as letting go is: dragEnd told, whileDrag and dragging() off, back to its origin, and the pointer moves it no more", async () => {
    const s = mountScene({ drag: "x", dragSnapToOrigin: true, dragMomentum: false, whileDrag: { opacity: 0.5 } }, { handle: true })
    await settle()
    const from = centreOf(s.handle())
    await pressAndHold(from, 40)
    expect(s.row().dragging(), "dragging").toBe(true)
    s.grip().stop()
    await frames(1)
    expect(s.heard().ends, "dragEnd told").toHaveLength(1)
    expect(s.heard().ends[0]?.x).toBeCloseTo(40, 0)
    // As a pointer's release turns it on this row, which springs back to its origin as it's let go.
    expect(s.row().dragging(), "dragging() off as it's released").toBe(false)
    expect(translateOf(s.el()).x, "released from where it was").toBeGreaterThan(30)
    await glide(add(from, 40, 0), add(from, 100, 0), 3)
    await until(() => opacityOf(s.el()) > 0.99, 2000, "whileDrag off")
    await until(() => Math.abs(translateOf(s.el()).x) < 0.5, 3000, "back at its origin, the pointer moving it no more")
    await mouse.up(add(from, 100, 0))
    await settle()
    expect(translateOf(s.el()).x, "where it landed").toBeCloseTo(0, 0)
    expect(s.heard().ends, "told once").toHaveLength(1)
  })

  it("GC5: cancel() ends it where it is: no dragEnd, whileDrag and dragging() off at once, no snap to its origin; a layout row goes back to its slot", async () => {
    const s = mountScene({ drag: "x", dragSnapToOrigin: true, whileDrag: { opacity: 0.5 }, transition: { duration: 0.05 } }, { handle: true })
    await settle()
    const from = centreOf(s.handle())
    await pressAndHold(from, 60)
    expect(s.row().dragging(), "dragging").toBe(true)
    s.grip().cancel()
    flush()
    expect(s.row().dragging(), "dragging() off at once").toBe(false)
    await until(() => opacityOf(s.el()) > 0.99, 2000, "whileDrag off")
    await wait(300)
    expect(translateOf(s.el()).x, "where it was").toBeCloseTo(60, 0)
    await mouse.up(add(from, 60, 0))
    await settle()
    expect(s.heard().ends, "no dragEnd").toHaveLength(0)
    await resetScene()
    await settle()

    const l = mountScene({ drag: "x", layout: true, whileDrag: { opacity: 0.5 }, transition: { duration: 0.05 } }, { handle: true })
    await settle()
    const slot = centreOf(l.el())
    const at = centreOf(l.handle())
    await pressAndHold(at, 60)
    expect(centreOf(l.el()).x, "dragged").toBeGreaterThan(slot.x + 40)
    l.grip().cancel()
    await until(() => Math.abs(centreOf(l.el()).x - slot.x) < 0.5, 3000, "the layout row back at its slot")
    await mouse.up(add(at, 60, 0))
    await settle()
    expect(l.heard().ends, "no dragEnd").toHaveLength(0)
  })

  it("GC6: the methods do nothing with nothing to do: no drag, a pointer not pressed, a row off the page or leaving, a row that doesn't drag", async () => {
    // With no drag.
    const s = mountScene({ drag: "x", dragMomentum: false }, { handle: true })
    await settle()
    s.grip().stop()
    s.grip().cancel()
    await frames(2)
    expect(s.heard().ends, "stop and cancel with no drag tell nothing").toHaveLength(0)
    await resetScene()
    await settle()

    // During a release: it lands as it would, and nothing more is told.
    const r = mountScene({ drag: "x", dragSnapToOrigin: true, dragMomentum: false }, { handle: true })
    await settle()
    const at = centreOf(r.handle())
    await pressAndHold(at, 60)
    await mouse.up(add(at, 60, 0))
    await frames(2)
    expect(translateOf(r.el()).x, "releasing, not landed yet").toBeGreaterThan(5)
    r.grip().stop()
    r.grip().cancel()
    await until(() => Math.abs(translateOf(r.el()).x) < 0.5, 3000, "landed at its origin as it would")
    expect(r.heard().ends, "its release's one dragEnd").toHaveLength(1)
    await resetScene()
    await settle()

    // A pointer that isn't pressed.
    const p = mountScene({ drag: "x", dragMomentum: false }, { handle: true })
    await settle()
    p.grip().start(new PointerEvent("pointermove", { clientX: 30, clientY: 130, buttons: 0, pointerId: 1, isPrimary: true }))
    await mouse.move({ x: 90, y: 130 })
    await frames(3)
    expect(p.heard().starts, "a pointer not pressed starts nothing").toHaveLength(0)
    expect(translateOf(p.el()).x).toBeCloseTo(0, 0)
    await resetScene()
    await settle()

    // A row off the page, and a row leaving.
    const [shown, setShown] = createSignal<string | undefined>("row")
    const [onPage, setOnPage] = createSignal(true)
    let grip!: Grip
    let heard!: Heard
    const { host } = mount(() => {
      const made = heardRow({ drag: "x", dragMomentum: false, exit: { opacity: 0, transition: { duration: 0.8 } } })
      heard = made.heard
      grip = createGrip(made.row)
      const present = createPresence(made.row, shown)
      return (
        <div>
          <style>{CSS}</style>
          <Show when={onPage()}>
            <Show when={present()}>
              <div class="gc-row" data-row {...made.row} />
            </Show>
          </Show>
          <div class="gc-track" data-track onPointerDown={(e) => grip.start(e)} />
        </div>
      )
    })
    await settle()
    const track = centreOf(host.querySelector<HTMLElement>("[data-track]") as HTMLElement)
    setShown(undefined)
    flush()
    await frames(2)
    expect(host.querySelector("[data-row]"), "leaving").not.toBeNull()
    await pressAndDrag(track)
    expect(heard.starts, "a row leaving starts nothing").toHaveLength(0)
    setShown("row")
    flush()
    await settle()
    setOnPage(false)
    flush()
    await settle()
    await pressAndDrag(track)
    expect(heard.starts, "a row off the page starts nothing").toHaveLength(0)
    await resetScene()
    await settle()

    // A grip of a row that doesn't drag.
    allowDiagnostic("WARDIC_GRIP_ROW_DOESNT_DRAG", "GC6 makes one on purpose")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      let still!: Grip
      mount(() => {
        const ward = createWard({ animate: { opacity: 1 } }) as unknown as DraggingWard
        still = createGrip(ward)
        return <div {...(ward as unknown as HookWard)} />
      })
      await settle()
      expect(() => {
        still.start(new PointerEvent("pointerdown", { clientX: 30, clientY: 130, buttons: 1, pointerId: 1, isPrimary: true }))
        still.stop()
        still.cancel()
      }, "a grip of a row that doesn't drag: its methods do nothing").not.toThrow()
    } finally {
      warn.mockRestore()
    }
  })

  it("GC7: a grip given to no ward is its API alone: its row drags by its body, and cancel() (Escape) cancels it", async () => {
    let grip!: Grip
    let row!: DraggingWard
    let heard!: Heard
    const { host } = mount(() => {
      ;({ row, heard } = heardRow({ drag: "x", dragSnapToOrigin: true, transition: { duration: 0.05 } }))
      grip = createGrip(row)
      return (
        <div>
          <style>{CSS}</style>
          <div class="gc-row" data-row {...row} />
        </div>
      )
    })
    await settle()
    const el = host.querySelector<HTMLElement>("[data-row]") as HTMLElement
    const from = centreOf(el)
    await pressAndHold(from, 60)
    expect(translateOf(el).x, "by its body").toBeCloseTo(60, 0)
    grip.cancel()
    await wait(300)
    expect(translateOf(el).x, "cancelled where it was").toBeCloseTo(60, 0)
    expect(row.dragging(), "dragging() off").toBe(false)
    await mouse.up(add(from, 60, 0))
    await settle()
    expect(heard.ends, "no dragEnd").toHaveLength(0)
  })

  it("GC8: a grip made after its row's drag started, outside the row: its presses and its controls drive the row", async () => {
    const [shown, setShown] = createSignal(false)
    let row!: DraggingWard
    let heard!: Heard
    let grip: Grip | undefined
    /** A grip made where it's shown, after its row is on the page and its drag has started. */
    const Handle = (): JSX.Element => {
      grip = createGrip(row)
      const handle = createWard(grip)
      return <button class="gc-handle" data-handle {...handle} />
    }
    mount(() => {
      ;({ row, heard } = heardRow({ drag: "x", dragSnapToOrigin: true, transition: { duration: 0.05 } }))
      return (
        <div>
          <style>{CSS}</style>
          <div class="gc-row" data-row {...row} />
          <Show when={shown()}>
            <Portal>
              <Handle />
            </Portal>
          </Show>
        </div>
      )
    })
    await settle()
    const el = document.querySelector<HTMLElement>("[data-row]") as HTMLElement
    setShown(true)
    flush()
    await settle()
    const from = centreOf(document.querySelector<HTMLElement>("[data-handle]") as HTMLElement)
    await pressAndHold(from, 60)
    expect(translateOf(el).x, "by its grip outside it").toBeCloseTo(60, 0)
    grip?.cancel()
    await wait(300)
    expect(translateOf(el).x, "its cancel: where it was").toBeCloseTo(60, 0)
    await mouse.up(add(from, 60, 0))
    await settle()
    expect(heard.ends, "no dragEnd").toHaveLength(0)
  })
})
