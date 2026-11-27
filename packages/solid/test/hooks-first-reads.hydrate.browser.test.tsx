// What a function rune reads of its ward across a server render (probe: hooks-first): rendered on a
// server, where it's right in the markup (HF14, `hooks-first-auto.ssr.test.tsx`), then hydrated in a
// real browser.
//
// - HD16: a ward shown as the page opens says so in the server's markup, by what its function rune
//   reads; hydrated, its element is the server's own and says so still; an effect made in the rune's
//   body is told the ward's state once, as it is; and both follow the ward as it leaves.
import { flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { until } from "./browser-helpers.ts"
import { distinct, GONE, last, LEAVING, SHOWN } from "./hook-ward-states.ts"
import * as F from "./hooks-first-hydrate-fixtures.tsx"
import { hydrateFixture2 } from "./hydrate.ts"
import { tagsOf } from "./markup.ts"

const FIXTURES = "./test/hooks-first-hydrate-fixtures.tsx"

afterEach(() => {
  F.showing.set = () => undefined
  F.told.length = 0
})

describe("what a function rune reads of its ward, hydrated (probe: hooks-first)", () => {
  it("HD16: shown in the server's markup and on its own element once hydrated, and followed from there as it leaves", async () => {
    const page = await hydrateFixture2("HReads", F.HReads, { file: FIXTURES })
    const served = tagsOf(page.html).find((tag) => tag.attrs["data-k"] === "drawer")
    expect(served?.attrs["data-shown"], "in the server's markup").toBe("")
    expect(Object.keys(served?.attrs ?? {}), "and not inert there").not.toEqual(expect.arrayContaining(["inert"]))
    const drawer = page.host.querySelector<HTMLElement>('[data-k="drawer"]') as HTMLElement
    expect([page.claimed("drawer"), page.claimed("plain")], "the server's own elements").toEqual([true, true])
    expect([drawer.hasAttribute("data-shown"), drawer.hasAttribute("inert")], "as the server wrote them").toEqual([true, false])
    await until(() => F.told.length > 0, 3000, "the rune's effect has run")
    expect(distinct(F.told), "told it's shown, and nothing else first").toEqual([SHOWN])
    F.showing.set(false)
    flush()
    await until(() => drawer.hasAttribute("inert"), 2000, "inert as it leaves")
    expect(drawer.hasAttribute("data-shown"), "and shown no more").toBe(false)
    await until(() => last(F.told) === GONE, 3000, "its exit landed")
    expect(drawer.hasAttribute("inert"), "gone: inert no more").toBe(false)
    expect(distinct(F.told), "each state in turn").toEqual([SHOWN, LEAVING, GONE])
  })
})
