// A hook ward on an SVG element, on a server (probe: hooks-first, the gap grill's Q22): its `tag` page key
// routes its attribute keys, as a `wardic.*` component's own tag does.
//
// - SG1: a ward given `tag: "circle"` renders its attribute keys (`cx`, `r`) and a presentation attribute
//   (`opacity`) as attributes, none of them in its style; the same ward without a `tag` renders them as
//   style, as an HTML element's.
// - SG3: a tag given by a second rune, or by a function rune, routes the same; the last rune to give
//   one wins, over an earlier one's.
// - SG4: a tagged ward's entrance plays its attribute keys as CSS from the server's keyframes, defined
//   under one `@supports`, its Starting style staying attributes (AR12, for a hook ward).
// - SG5: a ward given `tag: "path"` starts its `pathLength` as a normalised stroke dash, in attributes.
// - SG6: a `createReorder` row given `tag: "g"` renders a presentation attribute as an attribute.
import { type JSX, renderToString } from "@solidjs/web"
import { For } from "solid-js"
import { describe, expect, it } from "vitest"
import { createReorder, createRune, createWard, createWards } from "../src/hooks/index.ts"
import { headCss, propertyOf } from "./appear-markup.ts"
import { tagsOf } from "./ssr.ts"

const page = (ui: () => JSX.Element): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>{ui()}</body>
    </html>
  ))

const tag = (html: string, k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)

const DOT = { initial: { cx: 10, r: 5, opacity: 0.5 }, animate: { cx: 40 } } as const

describe("a hook ward on an SVG element, on a server (probe: hooks-first)", () => {
  it("SG1: a ward given tag circle renders its attribute keys as attributes; without a tag, as style", () => {
    const Dots = () => {
      const tagged = createWard({ tag: "circle", ...DOT })
      const untagged = createWard(DOT)
      // A ward with no tag is an HTML element's, in its types too: one spread on a `<circle>` is an error.
      return (
        <>
          <svg>
            <circle data-k="tagged" {...tagged} />
          </svg>
          <div data-k="untagged" {...untagged} />
        </>
      )
    }
    const html = page(() => <Dots />)
    const tagged = tag(html, "tagged")
    expect([tagged?.attrs.cx, tagged?.attrs.r, tagged?.attrs.opacity], "as attributes").toEqual(["10", "5", "0.5"])
    expect([tagged?.style.cx, tagged?.style.r, tagged?.style.opacity], "none in its style").toEqual([undefined, undefined, undefined])
    const untagged = tag(html, "untagged")
    expect(untagged?.attrs.cx, "no attribute without a tag").toBeUndefined()
    expect(untagged?.style.opacity, "its style, as an HTML element's").toBe("0.5")
  })

  it("SG3: a tag given by a second rune, or by a function rune, routes the same; the last to give one wins", () => {
    const circle = createRune({ tag: "circle" })
    const Dots = () => {
      const second = createWard(DOT, circle)
      const byFunction = createWard(
        DOT,
        createRune(() => ({ tag: "circle" })),
      )
      const last = createWard({ tag: "div", ...DOT }, circle)
      return (
        <svg>
          <circle data-k="second" {...second} />
          <circle data-k="function" {...byFunction} />
          <circle data-k="last" {...last} />
        </svg>
      )
    }
    const html = page(() => <Dots />)
    for (const k of ["second", "function", "last"]) {
      expect(tag(html, k)?.attrs.cx, `${k}: an attribute`).toBe("10")
      expect(tag(html, k)?.style.cx, `${k}: none in its style`).toBeUndefined()
    }
  })

  it("SG4: a tagged ward's entrance plays its attribute keys as CSS, defined under one @supports, its Starting style staying attributes", () => {
    const Dot = () => {
      const dot = createWard({ tag: "circle", initial: { cx: 0, r: 4 }, animate: { cx: 50, r: 20 } })
      return (
        <svg>
          <circle data-k="dot" {...dot} />
        </svg>
      )
    }
    const html = page(() => <Dot />)
    const dot = tag(html, "dot")
    expect([dot?.attrs.cx, dot?.attrs.r], "its Starting style stays attributes").toEqual(["0", "4"])
    const css = headCss(html)
    expect(css, "its keyframes play them as CSS").toMatch(/@keyframes wardic-\w+\{0%\{cx:0px;r:4px\}/)
    const property = propertyOf(dot?.style.animation)
    expect(property, "its entrance plays from the server's CSS").not.toBe("")
    const guarded = /@supports \(cx:0px\) and \(r:0px\)\{:root\{([^}]*)\}\}/.exec(css)?.[1] ?? ""
    expect(guarded, "defined where a browser plays geometry as CSS").toContain(`${property}:`)
  })

  it("SG5: a ward given tag path starts its pathLength as a normalised stroke dash, in attributes", () => {
    const Line = () => {
      const line = createWard({ tag: "path", initial: { pathLength: 0 }, animate: { pathLength: 1 } })
      return (
        <svg>
          <path data-k="line" d="M0 0L10 10" {...line} />
        </svg>
      )
    }
    const line = tag(page(() => <Line />), "line")
    expect([line?.attrs.pathlength ?? line?.attrs.pathLength, line?.attrs["stroke-dasharray"], line?.attrs["stroke-dashoffset"]]).toEqual(["1", "0 1", "0"])
  })

  it("SG6: a createReorder row given tag g renders a presentation attribute as an attribute", () => {
    const Rows = () => {
      const list = createReorder({ each: () => ["a", "b"], onReorder: () => {} })
      // Its rows the app's (probe: behaviour-runes, Q10): `createWards` of each item's behaviour.
      const rows = createWards(() => ["a", "b"], (row) => list.item(row.item), { tag: "g", initial: { opacity: 0.5 } })
      // The group's own ward is left off: what it's spread on isn't this test's.
      return (
        <svg>
          <g>
            <For each={rows()}>{(row) => <g data-k={`row-${row.item}`} {...row} />}</For>
          </g>
        </svg>
      )
    }
    const row = tag(page(() => <Rows />), "row-a")
    expect(row?.attrs.opacity, "an attribute").toBe("0.5")
    expect(row?.style.opacity, "none in its style").toBeUndefined()
  })
})
