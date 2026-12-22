// Grips hydrated (probe: behaviour-runes), with real Playwright mouse input.
//
// - GP7: hydration claims the server's list, its rows and their grips, with no mismatch, and then a row
//   drags by its grip, not by its body.
// - GP12 (#1129): a row with a grip made for its API alone renders on the server as the client renders it, with its
//   own touch-action, and hydrated, it drags by its body and the grip's `cancel()` ends the drag where it is.
import * as Arr from "effect/Array"
import { afterEach, describe, expect, it } from "vitest"
import * as F from "./hooks-first-hydrate-fixtures.tsx"
import { type Hydrated2, hydrateFixture2 } from "./hydrate.ts"
import { add, centreOf, glide, mouse, resetScene, settle, wait } from "./reorder-scene.tsx"

const FIXTURES = "./test/hooks-first-hydrate-fixtures.tsx"

let hydrated: Hydrated2 | undefined
afterEach(async () => {
  hydrated?.dispose()
  hydrated = undefined
  F.gripped.length = 0
  await resetScene()
})

/** Press at `from`, glide 70 px down, and let go. */
const pressAndDrag = async (from: { readonly x: number; readonly y: number }): Promise<void> => {
  await mouse.down(from)
  await glide(from, add(from, 0, 70), 7)
  await wait(100)
  await mouse.up(add(from, 0, 70))
  await settle()
  window.getSelection()?.removeAllRanges()
}

describe("createGrip hydrated (probe: behaviour-runes)", () => {
  it("GP7: hydration claims the server's list, rows and grips, and then a row drags by its grip, not its body", async () => {
    const page = await hydrateFixture2("HGrip", F.HGrip, { file: FIXTURES })
    hydrated = page
    expect(Arr.map(["list", "a", "grip-a", "b", "grip-b", "c", "grip-c"], page.claimed), "the server's elements, each claimed").toEqual([true, true, true, true, true, true, true])
    await settle()
    const a = page.host.querySelector<HTMLElement>('[data-value="a"]') as HTMLElement
    await pressAndDrag(add(centreOf(a), 60, 0))
    expect(F.gripped, "not by its body").toEqual([])
    await pressAndDrag(centreOf(page.host.querySelector<HTMLElement>('[data-grip="a"]') as HTMLElement))
    expect(F.gripped, "by its grip").toEqual(["bac"])
  })

  it("GP12: a row with a grip made for its API alone renders on the server with its own touch-action, and hydrated, drags by its body until cancel()", async () => {
    const page = await hydrateFixture2("HGripApi", F.HGripApi, { file: FIXTURES })
    hydrated = page
    try {
      const served = new DOMParser().parseFromString(page.html, "text/html").querySelector<HTMLElement>('[data-k="row"]')
      expect(served?.style.getPropertyValue("touch-action"), "the server counted no grip: the row's own").toBe("pan-y")
      expect(page.claimed("row"), "claimed").toBe(true)
      await settle()
      const row = page.host.querySelector<HTMLElement>('[data-k="row"]') as HTMLElement
      expect(row.style.getPropertyValue("touch-action"), "hydrated, the same").toBe("pan-y")
      const from = centreOf(row)
      await mouse.down(from)
      await glide(from, add(from, 60, 0), 6)
      await settle()
      expect(new DOMMatrix(getComputedStyle(row).transform).e, "by its body").toBeCloseTo(60, 0)
      F.apiGrips.at(-1)?.cancel()
      await wait(300)
      expect(new DOMMatrix(getComputedStyle(row).transform).e, "cancelled where it was, no snap back").toBeCloseTo(60, 0)
      await mouse.up(add(from, 60, 0))
      await settle()
    } finally {
      F.apiGrips.length = 0
    }
  })
})
