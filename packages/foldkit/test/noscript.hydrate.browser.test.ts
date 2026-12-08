// `Wardic.make({ noscript: "css" })` hydrated, the Foldkit binding (#1111): the view renders the card's Starting
// style behind the page's switch in every render, as the server did, so hydration adopts the server's page
// whole; `wardic.hydrate` moves the rule's `<style>` into the head before it, as it does the Appear chunk.
//
// - NHF1: the server's switch and rule; hydrated, every server element kept (none rebuilt) and the rule in
//   the head; the card at its target, its style keeping nothing of the switch.
import * as Style from "@wardic/dom/Style"
import { afterEach, describe, expect, it } from "vitest"
import { cleanups, runHydrated } from "./hydrate.ts"
import { NOSCRIPT } from "./hydrate-fixtures.ts"

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  for (const style of document.head.querySelectorAll(`style[${Style.NOSCRIPT_ATTRIBUTE}]`)) style.remove()
})

describe("noscript: \"css\" hydrated, the Foldkit binding (#1111)", () => {
  it("NHF1: hydration adopts the server's page whole; the card lands with nothing of the switch left", async () => {
    const run = await runHydrated("NOSCRIPT", NOSCRIPT, { forMs: 2400 })
    expect(run.html, "the server's switch").toContain("--wardic-js")
    expect(run.html, "and its rule").toContain(Style.NOSCRIPT_ATTRIBUTE)
    expect(run.hydrated(), "hydrated").toBe(true)
    // The view's elements: the Appear chunk's `<style>` is copied into the head, its own taken away.
    const view = run.before.filter((el) => el.tagName !== "STYLE")
    expect(view.filter((el) => !el.isConnected).map((el) => el.outerHTML.slice(0, 120)), "every server element kept: nothing rebuilt").toEqual([])
    expect(run.root.querySelector(`style[${Style.NOSCRIPT_ATTRIBUTE}]`), "the rule out of the Provider element").toBeNull()
    expect(document.head.querySelector(`style[${Style.NOSCRIPT_ATTRIBUTE}]`), "and in the head").not.toBeNull()
    const card = run.root.querySelector<HTMLElement>('[data-k="card"]')!
    const last = run.frames.at(-1)!.drawn.card!
    expect(last.opacity).toBeCloseTo(1, 2)
    expect(last.x).toBeCloseTo(200, 1)
    expect(card.getAttribute("style") ?? "", "nothing of the switch").not.toMatch(/--wardic-(js|s-)/)
  })
})
