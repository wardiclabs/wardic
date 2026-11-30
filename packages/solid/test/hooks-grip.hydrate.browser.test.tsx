// Grips hydrated (probe: behaviour-runes), with real Playwright mouse input.
//
// - GP7: hydration claims the server's list, its rows and their grips, with no mismatch, and then a row
//   drags by its grip, not by its body.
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
})
