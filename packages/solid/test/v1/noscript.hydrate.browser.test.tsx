// `noscript: "css"` hydrated on Solid 1 (#1111), as Solid 2's NH1: Solid 1 writes an element's style as it
// hydrates, the same switched Starting style the server wrote, so the look holds; its first write after
// takes the switch off.
//
// - NH1-v1: hydrated, an element starts at its starting look and animates as before; once it's landed, its
//   style keeps nothing of the switch.
// - NH2-v1 (the grill's Q5, as revised): a staggered item that can play an Appear animation, switched as every
//   element is: once it's landed, nothing of the switch.
import { describe, expect, it } from "vitest"
import { until } from "../browser-helpers.ts"
import { hydrateFixture } from "./hydrate-harness.ts"
import * as Fixtures from "./noscript-fixtures.tsx"

const FILE = "./test/v1/noscript-fixtures.tsx"

describe("noscript: \"css\" hydrated on Solid 1 (#1111)", () => {
  it("NH1-v1: hydrated, it starts at its starting look and animates; landed, its style keeps nothing of the switch", async () => {
    const page = await hydrateFixture("NFade", Fixtures.NFade, { file: FILE })
    expect(page.threw).toBe("")
    const card = page.host.querySelector<HTMLElement>('[data-k="card"]')!
    expect(page.serverAttributes.get(card)?.style ?? "", "the server's switch").toContain("--wardic-js")
    expect(getComputedStyle(card).opacity, "its starting look as it hydrates").toBe("0")
    let last = 0
    let fell = false
    await until(() => {
      const now = Number(getComputedStyle(card).opacity)
      if (now < last) fell = true
      last = now
      return now === 1
    }, 3000, "the card landing")
    expect(fell, "rising from its starting look, with no jump back").toBe(false)
    expect(card.getAttribute("style") ?? "", "nothing of the switch").not.toMatch(/--wardic-(js|s-)/)
    page.dispose()
  })

  it("NH2-v1: hydrated, a staggered item that can play an Appear animation keeps nothing of the switch once it lands", async () => {
    const page = await hydrateFixture("NAppear", Fixtures.NAppear, { file: FILE })
    expect(page.threw).toBe("")
    const late = page.host.querySelector<HTMLElement>('[data-k="late"]')!
    await until(() => getComputedStyle(late).opacity === "1", 4000, "the late item landing")
    expect(late.getAttribute("style") ?? "", "nothing of the switch").not.toMatch(/--wardic-(js|s-)/)
    page.dispose()
  })
})
