// What a component did for an element that the hooks do too, hydrated (probe: hooks-first, the gap grill's
// elements; `hooks-first-elements.browser.test.tsx` has DW1 to DW3).
//
// - DW4, hydrated (its server half in `hooks-first-elements.ssr.test.tsx`): a ward spread on an element the
//   server rendered, and one that follows it on another, warn nothing in development as the page hydrates:
//   each is handed its element by its `ref`. What the `ref` wrote, Solid tells only once the hydration's
//   writes land, after its owner has settled; the warning that went by it took every hooks ward in the
//   storefront's dev smoke for one spread on a component that drops its `ref`.
import type { MockInstance } from "vitest"
import { afterEach, describe, expect, it, vi } from "vitest"
import * as F from "./hooks-first-hydrate-fixtures.tsx"
import { type Hydrated2, hydrateFixture2 } from "./hydrate.ts"

const FIXTURES = "./test/hooks-first-hydrate-fixtures.tsx"

let hydrated: Hydrated2 | undefined
afterEach(() => {
  hydrated?.dispose()
  hydrated = undefined
})

/** The warnings for a `ref` that wasn't forwarded, given to `warn` so far. */
const unforwardedIn = (warn: MockInstance<typeof console.warn>): ReadonlyArray<string> =>
  warn.mock.calls.map((call) => String(call[0])).filter((message) => /props\.ref/.test(message))

/** A few frames: long past the page's settling. */
const aFewFrames = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 300))

describe("a hook ward on an element, hydrated (probe: hooks-first)", () => {
  it("DW4, hydrated: a ward spread on an element the server rendered, and one that follows it, warn nothing as the page hydrates", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const page = await hydrateFixture2("HSpread", F.HSpread, { file: FIXTURES })
      hydrated = page
      expect([page.claimed("card"), page.claimed("tag")], "the server's elements, claimed").toEqual([true, true])
      await aFewFrames()
      expect(unforwardedIn(warn), "nothing").toEqual([])
    } finally {
      warn.mockRestore()
    }
  })
})
