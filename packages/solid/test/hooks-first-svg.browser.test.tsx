// A hook ward on an SVG element, in a browser (probe: hooks-first, the gap grill's Q22): its `tag` page
// key routes its Starting style on the client's first render, before the engine has written anything.
//
// - SG2: a ward given `tag: "circle"` is on the page with its attribute keys as attributes, none in its
//   style, and animates them as attributes.
// - SB1: a ward given an SVG element as its `subject` (the gap grill's Q23) is put on it, routed by the
//   element's own tag: its attribute keys never in its style, its first frame included.
// - SB2: the same given as a resolved child (`children()`), its one SVG element beside a text node.
// - SP1: a list of circles that pop (the gap grill's Q24): nothing inside an `<svg>` is in a flow, so a
//   leaving circle keeps its place while it fades, and so does the one after it.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { children, createSignal, flush, For } from "solid-js"
import { describe, expect, it } from "vitest"
import { makeWard } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const { createWard, createWards } = makeWard({ env: DomLive, features: [domAnimation] })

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

  it("SB1: a ward given an SVG element as its subject is put on it, its attribute keys never in its style, and animates them as attributes", async () => {
    let dot!: SVGCircleElement
    const Dot = () => {
      // The element is the app's own, made first, and the ward is never spread on it.
      dot = (<circle r="5" />) as SVGCircleElement
      createWard({ subject: dot, initial: { cx: 10 }, animate: { cx: 40 }, transition: { type: "tween", duration: 0.2 } })
      return (
        <svg width="100" height="100">
          {dot}
        </svg>
      )
    }
    const { unmount } = mount(() => <Dot />)
    expect(dot.getAttribute("cx"), "an attribute on its first frame").toBe("10")
    expect(dot.style.getPropertyValue("cx"), "not in its style").toBe("")
    await until(() => dot.getAttribute("cx") === "40", 2000, "animated as an attribute")
    expect(dot.style.getPropertyValue("cx"), "nor once it has").toBe("")
    unmount()
  })

  it("SB2: the same given as a resolved child, its one SVG element beside a text node", async () => {
    const Wrapped = (props: { readonly children?: JSX.Element }) => {
      const resolved = children(() => props.children)
      createWard({ subject: resolved, initial: { cx: 10 }, animate: { cx: 40 }, transition: { type: "tween", duration: 0.2 } })
      return (
        <svg width="100" height="100">
          {resolved()}
        </svg>
      )
    }
    const { host, unmount } = mount(() => (
      <Wrapped>
        a dot
        <circle r="5" />
      </Wrapped>
    ))
    const dot = host.querySelector("circle")!
    expect(dot.getAttribute("cx"), "an attribute on its first frame").toBe("10")
    expect(dot.style.getPropertyValue("cx"), "not in its style").toBe("")
    await until(() => dot.getAttribute("cx") === "40", 2000, "animated as an attribute")
    unmount()
  })

  it("SP1: a list of circles that pop: a leaving circle keeps its place while it fades, and so does the one after it", async () => {
    const [list, setList] = createSignal<ReadonlyArray<number>>([0, 1, 2])
    const Dots = () => {
      const rows = createWards(list, { tag: "circle", pop: true, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <svg width="120" height="40">
          <For each={rows()}>{(row) => <circle data-dot={row.item} cx={20 + row.item * 40} cy="20" r="10" {...row} />}</For>
        </svg>
      )
    }
    const { host, unmount } = mount(() => <Dots />)
    const dot = (n: number): SVGCircleElement => host.querySelector<SVGCircleElement>(`[data-dot="${n}"]`)!
    const placeOf = (el: Element): string => {
      const box = el.getBoundingClientRect()
      return `${box.left.toFixed(1)},${box.top.toFixed(1)},${box.width.toFixed(1)}`
    }
    const leaving = dot(1)
    const after = dot(2)
    const was = { leaving: placeOf(leaving), after: placeOf(after) }
    setList([0, 2])
    flush()
    const seen: Array<{ readonly leaving: string; readonly after: string }> = []
    await until(
      () => {
        const opacity = Number(getComputedStyle(leaving).opacity)
        if (leaving.isConnected && opacity > 0.05 && opacity < 0.95) seen.push({ leaving: placeOf(leaving), after: placeOf(after) })
        return !leaving.isConnected
      },
      3000,
      "the leaving circle gone",
    )
    expect(seen.length, "seen while it faded").toBeGreaterThan(0)
    expect(new Set(seen.map((place) => place.leaving)), "the leaving circle where it was").toEqual(new Set([was.leaving]))
    expect(new Set(seen.map((place) => place.after)), "the one after it where it was").toEqual(new Set([was.after]))
    unmount()
  })
})
