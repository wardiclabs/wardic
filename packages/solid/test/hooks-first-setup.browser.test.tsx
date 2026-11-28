// A page's settings with no Features listed (probe: hooks-first), in a real browser: `setupWard`,
// called once as the page's module loads, gives the page a setting a provider took, and the hooks
// imported by name still bring the Features their own configs use, loaded at their first use.
//
// - HW1: `setupWard({ reducedMotion: "always" })`: a ward made by the `createWard` imported by name
//   moves to its target at once, where its transition would take ten seconds.
import { flush } from "solid-js"
import { describe, expect, it } from "vitest"
import { createWard, setupWard } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

setupWard({ reducedMotion: "always" })

describe("setupWard: a page's settings, its Features brought as they're used", () => {
  it("HW1: reducedMotion always: a ward of the hooks imported by name lands at once", async () => {
    const Card = () => {
      const card = createWard({ initial: { x: 0 }, animate: { x: 100 }, transition: { type: "tween", duration: 10, ease: "linear" } })
      return <div data-card {...card} />
    }
    const { host, unmount } = mount(() => <Card />)
    flush()
    const card = host.querySelector<HTMLElement>("[data-card]")!
    // Ten seconds of a linear tween would be at 10 px after one; with reduced motion it's there.
    await until(() => card.style.transform === "translateX(100px)", 1000, `the card at 100 px, its transform "${card.style.transform}"`)
    expect(card.style.transform).toBe("translateX(100px)")
    unmount()
  })
})
