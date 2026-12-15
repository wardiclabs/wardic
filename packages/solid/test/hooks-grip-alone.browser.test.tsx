// A grip of a ward that drags by its `drag` alone, with no function rune on the page (#1124's PR 4, Q50), in a real
// browser: a drag site's work (what its grips and listeners hear) is given by what makes a site hear anything, a
// function rune or a grip, as each is made. A file of its own: nothing here makes a function rune, as `createReorder`'s
// rows do, so a grip made after its row is on the page is the first to give it.
//
// - GA1: a grip made and shown after its row is on the page: the row drags from it and not from its body, and from its
//   body again once the grip is gone.
// - GA2: a grip made with its row, before the row is on the page, its element hidden and shown by the app while its ward
//   lives on: the row drags by its body while the grip is off the page, and by the grip alone while it's on.
// - GA3: a grip made with its row and rendered outside it is told so in development, once.
import type { JSX } from "@solidjs/web"
import { createSignal, flush, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createGrip, createWard, type DraggingWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const CSS =
  ".ga-row{position:absolute;left:40px;top:40px;display:flex;width:200px;height:50px;box-sizing:border-box;border:1px solid #333;background:#9cf}" +
  ".ga-grip{width:40px;height:50px;background:gray;border:0;padding:0}"

/** How far `el` is drawn right of its place. */
const xOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform).e

/** Press at `from`, glide 60 px right, and let go. */
const pressAndDrag = async (from: { readonly x: number; readonly y: number }): Promise<void> => {
  await mouse.down(from)
  await glide(from, add(from, 60, 0), 6)
  await wait(100)
  await mouse.up(add(from, 60, 0))
  await settle()
  window.getSelection()?.removeAllRanges()
}

/** A row's grip: a ward of `createGrip(row)`, made where it's shown, so it ends as it's hidden. */
const Grip = (props: { readonly row: DraggingWard }): JSX.Element => {
  const grip = createWard(createGrip(untrack(() => props.row)))
  return <button class="ga-grip" data-grip {...grip} />
}

/**
 * One row that drags along x, snapping back to its place, with a grip shown while `shown` is: made where it's shown
 * (`<Grip>`), or, `madeInRow`, as the row is made, its element alone shown.
 */
const mountRow = async (initiallyShown: boolean, madeInRow: boolean) => {
  const [shown, setShown] = createSignal(initiallyShown)
  const rowWard = (): DraggingWard => createWard({ drag: "x", dragSnapToOrigin: true, dragMomentum: false, transition: { type: "tween", duration: 0.05 } }) as DraggingWard
  /** Its grip made as it's made, its element alone shown. */
  const GrippedInRow = (): JSX.Element => {
    const row = rowWard()
    const grip = createWard(createGrip(row))
    return (
      <div class="ga-row" data-row {...row}>
        <Show when={shown()}>
          <button class="ga-grip" data-grip {...grip} />
        </Show>
        row
      </div>
    )
  }
  /** Its grip made where it's shown. */
  const GrippedLater = (): JSX.Element => {
    const row = rowWard()
    return (
      <div class="ga-row" data-row {...row}>
        <Show when={shown()}>
          <Grip row={row} />
        </Show>
        row
      </div>
    )
  }
  const { host } = mount(() => (
    <div>
      <style>{CSS}</style>
      <Show when={madeInRow} fallback={<GrippedLater />}>
        <GrippedInRow />
      </Show>
    </div>
  ))
  await settle()
  const row = host.querySelector<HTMLElement>("[data-row]")!
  /** How far the row went right while it was dragged from `from`: the most it was drawn there. */
  const draggedFrom = async (from: { readonly x: number; readonly y: number }): Promise<number> => {
    // Back at its place from a drag before, its snap landed.
    await until(() => Math.abs(xOf(row)) < 0.5, 3000, "the row at its place")
    let most = 0
    let watching = true
    const watch = (): void => {
      most = Math.max(most, xOf(row))
      if (watching) requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
    await pressAndDrag(from)
    watching = false
    return most
  }
  return {
    row,
    grip: () => host.querySelector<HTMLElement>("[data-grip]"),
    draggedFrom,
    setShown: async (next: boolean) => {
      setShown(next)
      flush()
      await settle()
    },
  }
}

describe("a grip with no function rune on the page (#1124's PR 4, Q50)", () => {
  // First in its file: its row brings `drag` as it's made, so the grip's `ref` runs before the row is mounted, and the
  // word is its row's site's to say once it is.
  it("GA3: a grip made with its row and rendered outside it is told so in development, once", async () => {
    allowDiagnostic("WARDIC_GRIP_OUTSIDE_ROW", "GA3 makes it on purpose")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      mount(() => {
        const row = createWard({ drag: "x" }) as DraggingWard
        const grip = createWard(createGrip(row))
        return (
          <div>
            <style>{CSS}</style>
            <div class="ga-row" {...row}>
              row
            </div>
            <button class="ga-grip" {...grip} />
          </div>
        )
      })
      await until(() => warn.mock.calls.some((call) => String(call[0]).includes("createGrip")), 2000, "the word said")
      await settle()
      const told = warn.mock.calls.filter((call) => String(call[0]).includes("createGrip"))
      expect(told, "told once").toHaveLength(1)
      expect(String(told[0]?.[0])).toContain("isn't inside its row's element")
    } finally {
      warn.mockRestore()
    }
  })

  it("GA1: a grip made and shown after its row is on the page: the row drags from it and not from its body, and from its body again once it's gone", async () => {
    const s = await mountRow(false, false)
    expect(await s.draggedFrom(add(centreOf(s.row), 40, 0)), "with no grip, by its body").toBeGreaterThan(30)
    await s.setShown(true)
    expect(await s.draggedFrom(add(centreOf(s.row), 40, 0)), "a grip shown: not by its body").toBeLessThan(5)
    expect(await s.draggedFrom(centreOf(s.grip()!)), "by its grip").toBeGreaterThan(30)
    await s.setShown(false)
    expect(await s.draggedFrom(add(centreOf(s.row), 40, 0)), "its grip gone: by its body again").toBeGreaterThan(30)
  })

  it("GA2: a grip made with its row, its element hidden and shown by the app while its ward lives on: by its body while it's off the page, by the grip alone while it's on", async () => {
    const s = await mountRow(true, true)
    expect(await s.draggedFrom(add(centreOf(s.row), 40, 0)), "its grip on the page: not by its body").toBeLessThan(5)
    expect(await s.draggedFrom(centreOf(s.grip()!)), "by its grip").toBeGreaterThan(30)
    await s.setShown(false)
    expect(await s.draggedFrom(add(centreOf(s.row), 40, 0)), "its grip off the page: by its body").toBeGreaterThan(30)
    await s.setShown(true)
    expect(await s.draggedFrom(add(centreOf(s.row), 40, 0)), "on the page again: not by its body").toBeLessThan(5)
  })
})
