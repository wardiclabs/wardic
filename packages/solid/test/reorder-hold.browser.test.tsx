// A Reorder group's holds on Solid 2 (#348, ADR-0020 *Amendment (#348)*): an item in a user's hand,
// from its drag's start or its keyboard lift to its end, told as `list.each("holdStart")` and
// `list.each("holdEnd")`, with `reorderEnd` between when it moved. Real mouse, real keys, real frames.
//
// - HD1: a drag's start is told at the drag's start, not the press; at its release, reorderEnd, then
//   the end (`drop`).
// - HD2: a click is no hold. HD3: a drag dropped back ends with no reorderEnd.
// - HD4: a keyboard lift is a hold: dropped elsewhere, reorderEnd then its end. HD5: Escape ends it
//   as a `cancel`. HD6: focus leaving drops it.
// - HD7: one at a time: a drag of another item, its press moving no focus, ends the lift first; each
//   hold ends once.
// - HD8: the dragged item unmounting mid-drag ends its hold as an `unmount`; its release tells nothing.
// - HD9: another item unmounting mid-drag leaves the hold be. HD10: an item unmounting after its
//   hold ended tells nothing more. HD11: a lift outlives a re-read of the values that changes nothing.
// - HD12 (#1042): a drag the page takes away (a `pointercancel`) keeps the order it reached and ends
//   as a drop, its item going to its slot with no fling past it; a release on the move flings it.
import type { ReorderGroup } from "@wardic/solid"
import { createSignal } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import "./browser-commands.ts"
import { raf } from "./browser-helpers.ts"
import { add, centreOf, flick, glide, mountReorder, mouse, type Pt, resetScene, sampleFrames, type Scene, type SceneOptions, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await raf()
}

/** The group's holdStart, reorderEnd and holdEnd from now on, in order, as `start a 0`, `reorder a 0→2`, `end a 0→2 drop`. */
const record = (list: ReorderGroup<string>): ReadonlyArray<string> => {
  const log: Array<string> = []
  void (async () => {
    for await (const start of list.each("holdStart")) log.push(`start ${start.value} ${start.from}`)
  })()
  void (async () => {
    for await (const end of list.each("reorderEnd")) log.push(`reorder ${end.value} ${end.from}→${end.to}`)
  })()
  void (async () => {
    for await (const end of list.each("holdEnd")) log.push(`end ${end.value} ${end.from}→${end.to} ${end.how}`)
  })()
  return log
}

/** The real mouse's `pointerId`, read from its next down. */
const nextDownId = (): Promise<number> =>
  new Promise((resolve) => window.addEventListener("pointerdown", (event) => resolve(event.pointerId), { once: true, capture: true }))

/** The page taking the pointer away at `at`, as it does a touch it scrolls by: a `pointercancel`, not a release. */
const cancelPointer = (on: Element, pointerId: number, at: Pt): void => {
  on.dispatchEvent(new PointerEvent("pointercancel", { pointerId, pointerType: "mouse", isPrimary: true, clientX: at.x, clientY: at.y, bubbles: true }))
}

/** `el`'s top at each frame from the next, until it settles. */
const topsTillSettled = async (el: Element): Promise<ReadonlyArray<number>> => {
  const tops = sampleFrames(() => el.getBoundingClientRect().top)
  await wait(600)
  return tops.stop().map((frame) => frame.v)
}

/** How far (px) `el` paints past where it was at the first frame from now, down, until it settles. */
const downPastFirstFrame = async (el: Element): Promise<number> => {
  const tops = await topsTillSettled(el)
  return Math.max(...tops) - tops[0]!
}

/** How far (px) `el` paints past `from`, down, from the next frame until it settles. */
const downPast = async (el: Element, from: number): Promise<number> => Math.max(...(await topsTillSettled(el))) - from

/** How far HD12's flick takes the pointer down, in px: five moves, then the release. */
const FLICK_PX = 70

const SCENE = (o: SceneOptions = {}): Promise<Scene> => mountReorder({ factories: false, ...o })
const LOG = (s: Scene): ReadonlyArray<string> => record(s.list())

describe("a Reorder group's holds on Solid 2 (#348)", () => {
  it("HD1: a drag tells its start at the drag's start, not the press; at the release, reorderEnd, then its end", async () => {
    const s = await SCENE()
    const log = LOG(s)
    const g = centreOf(s.item("a"))
    await mouse.down(g)
    await mouse.move(add(g, 0, 1))
    await wait(100)
    expect([...log], "nothing at the press").toEqual([])
    await glide(add(g, 0, 1), add(g, 0, 130), 14)
    await wait(300)
    expect([...log], "the start, once the drag started").toEqual(["start a 0"])
    await mouse.up(add(g, 0, 130))
    await settle()
    const to = s.order().indexOf("a")
    expect(to, "moved down").toBeGreaterThan(1)
    expect([...log]).toEqual(["start a 0", `reorder a 0→${to}`, `end a 0→${to} drop`])
  })

  it("HD2: a click is no hold", async () => {
    const s = await SCENE()
    const log = LOG(s)
    const g = centreOf(s.item("a"))
    await mouse.down(g)
    await mouse.up(g)
    await settle()
    expect([...log]).toEqual([])
  })

  it("HD3: a drag dropped back where it began ends, with no reorderEnd", async () => {
    const s = await SCENE()
    const log = LOG(s)
    const g = centreOf(s.item("a"))
    await mouse.down(g)
    await glide(g, add(g, 0, 130), 14)
    await wait(200)
    await glide(add(g, 0, 130), g, 14)
    await wait(200)
    await mouse.up(g)
    await settle()
    expect([...log]).toEqual(["start a 0", "end a 0→0 drop"])
  })

  it("HD4: a keyboard lift is a hold: dropped elsewhere, reorderEnd, then its end", async () => {
    const s = await SCENE()
    const log = LOG(s)
    s.item("b").focus()
    await commands.realKey("press", "Space")
    await frames(2)
    expect([...log]).toEqual(["start b 1"])
    await commands.realKey("press", "ArrowDown")
    await frames(3)
    await commands.realKey("press", "ArrowDown")
    await frames(3)
    await commands.realKey("press", "Space")
    await frames(2)
    expect([...log]).toEqual(["start b 1", "reorder b 1→3", "end b 1→3 drop"])
  })

  it("HD5: Escape ends a lift as a cancel, the order put back, with no reorderEnd", async () => {
    const s = await SCENE()
    const log = LOG(s)
    s.item("b").focus()
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await frames(3)
    await commands.realKey("press", "Escape")
    await frames(2)
    expect([...log]).toEqual(["start b 1", "end b 1→1 cancel"])
  })

  it("HD6: focus leaving a lifted item drops it: its end", async () => {
    const s = await SCENE()
    const log = LOG(s)
    s.item("b").focus()
    await commands.realKey("press", "Space")
    await commands.realKey("press", "ArrowDown")
    await frames(3)
    s.item("b").blur()
    await frames(2)
    expect([...log]).toEqual(["start b 1", "reorder b 1→2", "end b 1→2 drop"])
  })

  it("HD7: one hold at a time: a drag of another item, its press moving no focus, ends the lift first", async () => {
    const s = await SCENE()
    const log = LOG(s)
    // Keep the press from moving focus, so nothing but the drag's start ends the lift.
    s.item("d").addEventListener("mousedown", (event) => event.preventDefault())
    s.item("b").focus()
    await commands.realKey("press", "Space")
    await frames(2)
    const g = centreOf(s.item("d"))
    await mouse.down(g)
    await glide(g, add(g, 0, -60), 10)
    await wait(200)
    expect(log.slice(0, 3), "the lift's end, then the drag's start").toEqual(["start b 1", "end b 1→1 drop", "start d 3"])
    await mouse.up(add(g, 0, -60))
    await settle()
    expect(log.filter((line) => line.startsWith("end")).length, "each hold ended once").toBe(2)
  })

  it("HD8: the dragged item unmounting mid-drag ends its hold as an unmount", async () => {
    const s = await SCENE()
    const log = LOG(s)
    const g = centreOf(s.item("a"))
    await mouse.down(g)
    await glide(g, add(g, 0, 20), 6)
    await wait(100)
    expect([...log]).toEqual(["start a 0"])
    s.setOrder(s.order().filter((value) => value !== "a"))
    await settle()
    expect([...log]).toEqual(["start a 0", "end a 0→-1 unmount"])
    await mouse.up(add(g, 0, 20))
    await settle()
    expect(log.length, "its release tells nothing more").toBe(2)
  })

  it("HD9: another item unmounting mid-drag leaves the hold be", async () => {
    const s = await SCENE()
    const log = LOG(s)
    const g = centreOf(s.item("a"))
    await mouse.down(g)
    await glide(g, add(g, 0, 20), 6)
    await wait(100)
    s.setOrder(s.order().filter((value) => value !== "e"))
    await settle()
    expect([...log], "still held").toEqual(["start a 0"])
    await mouse.up(add(g, 0, 20))
    await settle()
    expect([...log]).toEqual(["start a 0", "end a 0→0 drop"])
  })

  it("HD10: an item unmounting after its hold ended tells nothing more", async () => {
    const s = await SCENE()
    const log = LOG(s)
    s.item("b").focus()
    await commands.realKey("press", "Space")
    await frames(2)
    await commands.realKey("press", "Space")
    await frames(2)
    expect([...log]).toEqual(["start b 1", "end b 1→1 drop"])
    s.setOrder(s.order().filter((value) => value !== "b"))
    await settle()
    expect([...log], "each hold ends once").toEqual(["start b 1", "end b 1→1 drop"])
  })

  it("HD11: a lift outlives a re-read of the values that changes nothing", async () => {
    const [tick, setTick] = createSignal(0)
    const s = await SCENE({ alsoRead: tick })
    const log = LOG(s)
    s.item("b").focus()
    await commands.realKey("press", "Space")
    await frames(2)
    setTick(1)
    await frames(2)
    expect([...log], "still lifted").toEqual(["start b 1"])
    await commands.realKey("press", "ArrowDown")
    await frames(3)
    await commands.realKey("press", "Space")
    await frames(2)
    expect([...log]).toEqual(["start b 1", "reorder b 1→2", "end b 1→2 drop"])
  })

  it("HD12 (#1042): a pointercancel keeps the order reached and ends as a drop, with no fling; a release on the move flings", async () => {
    const s = await SCENE()
    const log = LOG(s)
    const g = centreOf(s.item("a"))
    const id = nextDownId()
    await mouse.down(g)
    const pointerId = await id
    await glide(g, add(g, 0, 100), 10)
    await glide(add(g, 0, 100), add(g, 0, 130), 3, 0)
    const reached = [...s.order()]
    expect(reached.indexOf("a"), "moved on the way").toBeGreaterThan(1)
    // Taken away on the move: a release here would fling it on down.
    const flung = downPastFirstFrame(s.item("a"))
    cancelPointer(s.item("a"), pointerId, add(g, 0, 130))
    expect(await flung, "no fling past where it was taken").toBeLessThanOrEqual(1)
    await settle()
    const to = reached.indexOf("a")
    expect([...s.order()], "the order it reached").toEqual(reached)
    expect([...log]).toEqual(["start a 0", `reorder a 0→${to}`, `end a 0→${to} drop`])
    // The same drag let go on the move: a release, flung on. Its press, moves and release are one command
    // (#1059), each event stamped 16 ms after the one before (#1180): a separate up followed the last move
    // by a round trip, which a loaded runner stretched to 70 ms and more, and Playwright's own moves are
    // each answered a frame apart, which long frames spread to 60 ms; either way the release lost the
    // moves' velocity. Measured past where the release lets it go, the grab's top and the FLICK_PX it
    // follows the pointer: one let go there at rest goes no further.
    await mouse.up(add(g, 0, 130))
    const h = centreOf(s.item("a"))
    const releasedAt = s.item("a").getBoundingClientRect().top + FLICK_PX
    const released = downPast(s.item("a"), releasedAt)
    await flick([h, ...[1, 2, 3, 4, 5].map((k) => add(h, 0, (FLICK_PX * k) / 5))])
    expect(await released, "a release on the move flings it on").toBeGreaterThan(5)
  })
})
