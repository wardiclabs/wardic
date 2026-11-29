// A hook ward on an SVG element, in a browser (probe: hooks-first, the gap grill's Q22): its `tag` page
// key routes its Starting style on the client's first render, before the engine has written anything.
//
// - SG2: a ward given `tag: "circle"` is on the page with its attribute keys as attributes, none in its
//   style, and animates them as attributes.
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { describe, expect, it } from "vitest"
import { makeWard } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

describe("a hook ward on an SVG element, in a browser (probe: hooks-first)", () => {
  it("SG2: a ward given tag circle starts with its attribute keys as attributes, none in its style, and animates them as attributes", async () => {
    const Dot = () => {
      const dot = createWard({ tag: "circle", initial: { cx: 10, r: 5 }, animate: { cx: 40 }, transition: { type: "tween", duration: 0.2 } })
      return (
        <svg width="100" height="100">
          <circle {...dot} />
        </svg>
      )
    }
    const { host, unmount } = mount(() => <Dot />)
    const dot = host.querySelector("circle")!
    expect([dot.getAttribute("cx"), dot.getAttribute("r")], "attributes on its first render").toEqual(["10", "5"])
    expect(dot.style.getPropertyValue("cx"), "not in its style").toBe("")
    await until(() => dot.getAttribute("cx") === "40", 2000, "animated as an attribute")
    expect(dot.style.getPropertyValue("cx"), "nor once it has").toBe("")
    unmount()
  })
})
