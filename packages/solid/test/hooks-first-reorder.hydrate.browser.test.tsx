// `createReorder` hydrated (probe: hooks-first, the Reorder round's RT6): a list rendered on the server
// by `./hooks-first-hydrate-fixtures.tsx`'s `HReorder` and hydrated in this page.
//
// - RT6: hydration claims the server's list, its rows and the element after it; then the list reorders
//   by a drag, the DOM with it.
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
  F.reordered.length = 0
  await resetScene()
})

describe("createReorder hydrated (probe: hooks-first, the Reorder round)", () => {
  it("RT6: hydration claims the server's list and its rows, and then the list reorders by a drag", async () => {
    const page = await hydrateFixture2("HReorder", F.HReorder, { file: FIXTURES })
    hydrated = page
    expect(Arr.map(["list", "a", "b", "c", "d", "plain"], page.claimed), "the server's elements, each claimed").toEqual([true, true, true, true, true, true])
    await settle()
    const b = page.host.querySelector<HTMLElement>('[data-value="b"]') as HTMLElement
    const g = centreOf(b)
    const to = add(g, 0, 46)
    await mouse.down(g)
    await glide(g, to, 23, 20)
    await wait(400)
    await mouse.up(to)
    await settle()
    expect(F.reordered, "b dragged past c").toEqual(["acbd"])
    expect(Arr.map([...page.host.querySelectorAll<HTMLElement>("[data-value]")], (el) => el.dataset.value).join(""), "the DOM follows").toBe("acbd")
  })
})
