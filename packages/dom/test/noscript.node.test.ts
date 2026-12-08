// A page's `noscript: "css"` (#1111): a server render's Starting style written so it applies only where
// scripts run. Each `style` key reads its value through a switch, `--wardic-js`, that the element sets and
// the page's rule turns off under `@media (scripting: none)`; the key then falls back to `revert-layer`, the
// app's own CSS. A custom property is left as it is (Firefox gives no class's value back through a
// `var()` fallback), and so are `transform-box` and `transform-origin`, which shape a transform rather
// than draw one. The rule also has an element playing an Appear animation fill backwards, so with no
// script its delay shows its first frame (the grill's Q5, as revised).
//
// The expected strings are the probes' (`.tmp/probe-1111*.mjs`, Chromium, Firefox and WebKit).
import * as Style from "@wardic/dom/Style"
import { pipe } from "effect/Function"
import { describe, expect, it } from "vitest"

describe("noscript: \"css\" (#1111)", () => {
  it("NS1: each style key reads its value through the switch, falling back to the app's CSS", () => {
    expect(Style.forNoscript({ transform: "translateX(20px)", opacity: 0 }, "css")).toEqual({
      "--wardic-js": " ",
      "--wardic-s-transform": "var(--wardic-js) translateX(20px)",
      transform: "var(--wardic-s-transform, revert-layer)",
      "--wardic-s-opacity": "var(--wardic-js) 0",
      opacity: "var(--wardic-s-opacity, revert-layer)",
    })
    // `dual`: piped, as a binding lays it under the app's style.
    expect(pipe({ "background-color": "rgba(255, 0, 0, 1)" }, Style.forNoscript("css"))).toEqual({
      "--wardic-js": " ",
      "--wardic-s-background-color": "var(--wardic-js) rgba(255, 0, 0, 1)",
      "background-color": "var(--wardic-s-background-color, revert-layer)",
    })
  })

  it("NS2: a custom property, transform-box and transform-origin are left as they are", () => {
    const svg = { transform: "rotate(45deg)", "transform-box": "fill-box", "transform-origin": "50% 50%", "--eased": 0 }
    expect(Style.forNoscript(svg, "css")).toEqual({
      "--wardic-js": " ",
      "--wardic-s-transform": "var(--wardic-js) rotate(45deg)",
      transform: "var(--wardic-s-transform, revert-layer)",
      "transform-box": "fill-box",
      "transform-origin": "50% 50%",
      "--eased": 0,
    })
    // Nothing to switch: the style as it is, the same object, with no switch on the element.
    const unswitched = { "--eased": 1, "transform-origin": "0 0" }
    expect(Style.forNoscript(unswitched, "css")).toBe(unswitched)
    const empty = {}
    expect(Style.forNoscript(empty, "css")).toBe(empty)
  })

  it("NS3 (guard): \"starting\", the default, and none leave the style as it is", () => {
    const style = { transform: "translateX(20px)", opacity: 0 }
    expect(Style.forNoscript(style, "starting")).toBe(style)
    expect(Style.forNoscript(style, undefined)).toBe(style)
  })

  it("NS4: the page's rule turns the switch off, and fills an Appear animation backwards, with no script", () => {
    expect(Style.NOSCRIPT_RULE).toBe(
      "@media (scripting: none){*{--wardic-js:initial!important}[style*=\"var(--wardic-a\"]{animation-fill-mode:both!important}}",
    )
    expect(Style.NOSCRIPT_ATTRIBUTE).toBe("data-wardic-noscript")
  })
})
