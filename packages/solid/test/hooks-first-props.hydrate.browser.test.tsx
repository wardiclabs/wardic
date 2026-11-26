// A rune's `props` across a server render (probe: hooks-first): rendered on a server, where they're
// in the markup (HF12, `hooks-first-auto.ssr.test.tsx`), then hydrated in a real browser.
//
// - HT13: the server's markup carries a rune's attributes; hydrated, its element is the server's own
//   with them still on it, one that follows a signal follows it from there, and the elements after
//   its ward claim the server's. Through `ward.with()` they're in the server's markup too (HF13):
//   Solid takes a server's attributes as they are, so one left out there would stay out.
// - HT14: a ward given its Subject has nothing in a server's markup, and Solid's spread writes no
//   attribute on a server's element as it hydrates: the hooks write its rune's themselves.
import { flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { until } from "./browser-helpers.ts"
import * as F from "./hooks-first-hydrate-fixtures.tsx"
import { hydrateFixture2 } from "./hydrate.ts"
import { tagsOf } from "./markup.ts"

const FIXTURES = "./test/hooks-first-hydrate-fixtures.tsx"

afterEach(() => {
  F.marking.set = () => undefined
})

describe("a rune's props, hydrated (probe: hooks-first)", () => {
  it("HT13: the server's markup carries them, and hydrated they're on the server's own element and followed from there", async () => {
    const page = await hydrateFixture2("HProps", F.HProps, { file: FIXTURES })
    const served = (k: string) => tagsOf(page.html).find((tag) => tag.attrs["data-k"] === k)
    expect([served("drawer")?.attrs.role, served("drawer")?.attrs["aria-modal"]], "in the server's markup").toEqual(["dialog", "true"])
    expect(Object.keys(served("drawer")?.attrs ?? {}), "one that's false there is off").not.toEqual(expect.arrayContaining(["data-marked"]))
    const drawer = page.host.querySelector<HTMLElement>('[data-k="drawer"]') as HTMLElement
    expect(page.claimed("drawer"), "the drawer is the server's element").toBe(true)
    expect([drawer.getAttribute("role"), drawer.getAttribute("aria-modal"), drawer.hasAttribute("data-marked")], "its attributes as the server wrote them").toEqual(["dialog", "true", false])
    F.marking.set(true)
    flush()
    expect(drawer.getAttribute("data-marked"), "followed, on the server's element").toBe("")
    expect([page.claimed("through"), page.claimed("plain")], "the elements after it claimed theirs").toEqual([true, true])
    const through = page.host.querySelector<HTMLElement>('[data-k="through"]') as HTMLElement
    expect(served("through")?.attrs.role, "through `with`, in the server's markup too").toBe("note")
    expect(through.getAttribute("role"), "and on its element once hydrated").toBe("note")
  })

  it("HT14: a ward given its Subject sets them on the server's own element as the page hydrates, where Solid's spread sets none", async () => {
    const page = await hydrateFixture2("HGiven", F.HGiven, { file: FIXTURES })
    const served = tagsOf(page.html).find((tag) => tag.attrs["data-k"] === "page")
    expect(served?.attrs.role, "the server's markup is the page's own: nothing of the ward's").toBe("note")
    const given = page.host.querySelector<HTMLElement>('[data-k="page"]') as HTMLElement
    expect(page.claimed("page"), "the element is the server's").toBe(true)
    await until(() => given.getAttribute("role") === "main", 3000, "its rune's role set on it")
    expect(given.getAttribute("data-routed"), "and its other names").toBe("")
    expect(page.claimed("plain"), "the element after it claimed its own").toBe(true)
  })
})
