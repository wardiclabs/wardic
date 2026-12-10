// A hooks ward's start is its spread's (#1124's PR 4, Q35: whoever renders the Subject writes its start; core
// writes it only where nothing did). The spread draws its start as its Starting style, so its ward writes none
// of its own as it's attached: nothing writes to its element's style before its first frame, as `wardWith`'s
// wrote nothing there.
//
// - SR1: a ward that moves goes from what its spread drew straight to its first frame: its start is never written
//   over its Starting style first. (On core's ward before Q35, its start, written at its attach, was committed at
//   the next frame: its spread's style taken off and the same values written back, a frame before it moved.)
//
// It moves every key it has: a key already at its target is written at its start by its first Retarget (#448),
// whoever drew it. The hydrated case is HH6 (`hooks-hydrate.hydrate.browser.test.tsx`); a ward on an element
// nothing rendered, whose start core's ward still writes, is dom's D39 (`packages/dom/test/ward.browser.test.ts`).
import { describe, expect, it } from "vitest"
import { createWard } from "../src/hooks/index.ts"
import { drawnByStyle, styleWrites, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const BOX = { width: "40px", height: "40px" }

describe("a hooks ward's start, its spread's (Q35)", () => {
  it("SR1: a ward that moves goes from what its spread drew straight to its first frame: its start is never written over it", async () => {
    const Card = () => {
      const card = createWard({ initial: { opacity: 0, x: 0 }, animate: { opacity: 1, x: 100 }, transition: { type: "tween", duration: 1, ease: "linear" }, style: BOX })
      return <div data-k {...card} />
    }
    const { host } = mount(() => <Card />)
    const el = host.querySelector<HTMLElement>("[data-k]")!
    expect(drawnByStyle(el.getAttribute("style") ?? ""), "its spread drew its start").toEqual({ opacity: 0, x: 0 })
    const writes = styleWrites(el)
    await until(() => writes.batches.length > 0, 2000, "its first write")
    writes.stop()
    const first = drawnByStyle(writes.batches[0]!.style)
    expect(first.opacity, "its first write, its first frame's").toBeGreaterThan(0)
    expect(first.x, "its first write, its first frame's").toBeGreaterThan(0)
  })
})
