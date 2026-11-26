// A rune's `ref` across a server render (probe: hooks-first): rendered on a server, where no `ref`
// runs (HF11, `hooks-first-auto.ssr.test.tsx`), then hydrated in a real browser.
//
// - HR11: on hydration each rune's `ref` is handed the server's own element, once, in the page; and
//   the elements after its ward still claim the server's, so what runs a `ref` takes no hydration id.
import { afterEach, describe, expect, it } from "vitest"
import { raf, until } from "./browser-helpers.ts"
import * as F from "./hooks-first-hydrate-fixtures.tsx"
import { hydrateFixture2 } from "./hydrate.ts"

const FIXTURES = "./test/hooks-first-hydrate-fixtures.tsx"

afterEach(() => {
  F.handed.length = 0
})

describe("a rune's ref, hydrated (probe: hooks-first)", () => {
  it("HR11: on hydration each ref is handed the server's own element, once, and the keys after its ward are claimed", async () => {
    const page = await hydrateFixture2("HRef", F.HRef, { file: FIXTURES })
    await until(() => F.handed.length >= 2, 3000, "each rune's ref called")
    const card = page.host.querySelector<HTMLElement>('[data-k="card"]')
    expect(page.claimed("card"), "the card is the server's element").toBe(true)
    expect(
      F.handed.map((each) => each.rune),
      "each rune's, in turn",
    ).toEqual(["a constant's", "a function rune's"])
    expect(
      F.handed.map((each) => each.subject),
      "handed that element",
    ).toEqual([card, card])
    expect(
      F.handed.map((each) => each.connected),
      "in the page",
    ).toEqual([true, true])
    expect([page.claimed("after"), page.claimed("plain")], "the elements after it claimed theirs").toEqual([true, true])
    await raf()
    await raf()
    await raf()
    expect(F.handed.length, "once each").toBe(2)
  })
})
