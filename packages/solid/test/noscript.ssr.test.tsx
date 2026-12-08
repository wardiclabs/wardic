// A page's `noscript: "css"` on Solid 2's server (#1111): each element's Starting style written behind the
// page's switch, so a page without JavaScript shows what its CSS gives, and the page's rule in the head,
// once, with the provider's `nonce`. dom's `Style.forNoscript` and `NOSCRIPT_RULE` (its NS tests) are what
// the markup must carry; here, that every server path writes them.
//
// - NR1: a provider's element: its style switched, its class kept, the head's rule with the nonce.
// - NR2 (the grill's Q5, as revised): an element playing an Appear animation is switched too, its slot kept.
// - NR3 (Q7): a custom property stays as it is; an SVG element's attributes too, its transform switched.
// - NR4 (guard): with no `noscript`, or `"starting"`, the markup and head as before.
// - NR5: a page set up by `makeWard`: its wards switched, the rule in its head once.
// - NR6 (Q8): a Batch's members, switched as their elements' are.
// - NR7 (Q8): a `createWardicScope` inside a provider that sets none: its wards switched, the rule once.
import { DomLive } from "@wardic/dom"
import * as Style from "@wardic/dom/Style"
import { createBatch, domAnimation, wardic, WardicProvider } from "@wardic/solid"
import { type JSX, renderToString } from "@solidjs/web"
import { For } from "solid-js"
import { describe, expect, it } from "vitest"
import { createWardicScope, makeWard } from "../src/hooks/index.ts"
import { noscriptStylesOf, switched } from "./markup.ts"
import { tagsOf } from "./ssr.ts"

type ProviderProps = Partial<Omit<Parameters<typeof WardicProvider>[0], "children">>

/** A whole document, as a start-mode app renders it. */
const document = (ui: () => JSX.Element): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>{ui()}</body>
    </html>
  ))

/** A whole document, its provider given `provider`. */
const page = (ui: () => JSX.Element, provider: ProviderProps = {}): string =>
  document(() => (
    <WardicProvider env={DomLive} {...provider}>
      {ui()}
    </WardicProvider>
  ))

const tag = (html: string, k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)!

describe("noscript: \"css\" on Solid 2's server (#1111)", () => {
  it("NR1: a provider's element is switched, and the head carries the rule with the nonce", () => {
    const html = page(() => <wardic.span data-k="thumb" class="thumb" initial={false} animate={{ x: 20 }} />, { noscript: "css", nonce: "r4nd0m" })
    const thumb = tag(html, "thumb")
    expect(thumb.attrs.class).toBe("thumb")
    expect(thumb.style).toEqual({ "--wardic-js": "", ...switched("transform", "translateX(20px)") })
    const styles = noscriptStylesOf(html)
    expect(styles, "one rule, in the head").toHaveLength(1)
    expect(styles[0]).toContain('nonce="r4nd0m"')
    expect(styles[0]).toContain(`>${Style.NOSCRIPT_RULE}</style>`)
    expect(html.indexOf(styles[0]!), "in the head").toBeLessThan(html.indexOf("</head>"))
  })

  it("NR2: an element playing an Appear animation is switched too, its slot kept", () => {
    const html = page(() => <wardic.div data-k="card" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} />, { noscript: "css" })
    const card = tag(html, "card")
    expect(card.style.animation, "its slot").toMatch(/^var\(--wardic-a/)
    expect(card.style).toMatchObject({ "--wardic-js": "", ...switched("transform", "translateY(40px)"), ...switched("opacity", "0") })
  })

  it("NR3: a custom property stays as it is, and an SVG element's attributes; its transform is switched", () => {
    const html = page(
      () => (
        <>
          <wardic.div data-k="vars" initial={{ "--eased": 0, opacity: 0.5 }} animate={{ "--eased": 1, opacity: 1 }} />
          <svg>
            <wardic.circle data-k="dot" initial={{ r: 2, rotate: 45 }} animate={{ r: 4, rotate: 0 }} />
          </svg>
        </>
      ),
      { noscript: "css", appear: false },
    )
    expect(tag(html, "vars").style).toEqual({ "--wardic-js": "", "--eased": "0", ...switched("opacity", "0.5") })
    const dot = tag(html, "dot")
    expect(dot.attrs.r, "an attribute, as before").toBe("2")
    expect(dot.style).toEqual({ "--wardic-js": "", ...switched("transform", "rotate(45deg)"), "transform-box": "fill-box", "transform-origin": "50% 50%" })
  })

  it("NR4 (guard): with no noscript, or \"starting\", the markup and head are as before", () => {
    for (const provider of [{}, { noscript: "starting" as const }]) {
      const html = page(() => <wardic.span data-k="thumb" initial={false} animate={{ x: 20 }} />, provider)
      expect(tag(html, "thumb").style).toEqual({ transform: "translateX(20px)" })
      expect(noscriptStylesOf(html)).toEqual([])
    }
  })

  it("NR5: a page set up by makeWard: its wards switched, the rule in its head once", () => {
    const { createWard } = makeWard({ env: DomLive, features: domAnimation, noscript: "css", nonce: "n0" })
    const Thumb = (props: { readonly k: string }) => {
      const thumb = createWard({ initial: false, animate: { x: 20 } })
      return <span data-k={props.k} {...thumb} />
    }
    const html = document(() => (
      <>
        <Thumb k="a" />
        <Thumb k="b" />
      </>
    ))
    expect(tag(html, "a").style).toEqual({ "--wardic-js": "", ...switched("transform", "translateX(20px)") })
    expect(tag(html, "b").style).toEqual({ "--wardic-js": "", ...switched("transform", "translateX(20px)") })
    const styles = noscriptStylesOf(html)
    expect(styles, "once").toHaveLength(1)
    expect(styles[0]).toContain('nonce="n0"')
  })

  it("NR6: a Batch's members are switched as their elements are", () => {
    const html = page(
      () => {
        const grid = createBatch({ count: 2, initial: { x: 10, opacity: 0 }, animate: (i) => ({ x: i * 10, opacity: 1 }) })
        return <For each={[0, 1]}>{(i) => <div data-k={`m${i}`} {...grid.at(i)} />}</For>
      },
      { noscript: "css" },
    )
    expect(tag(html, "m0").style).toEqual({ "--wardic-js": "", ...switched("transform", "translateX(10px)"), ...switched("opacity", "0") })
  })

  it("NR7: a createWardicScope's wards are switched, and two scopes write the rule once", () => {
    const Scoped = (props: { readonly k: string }) =>
      createWardicScope({ noscript: "css" }).within(() => <wardic.span data-k={props.k} initial={false} animate={{ x: 20 }} />)
    const html = page(() => (
      <>
        <Scoped k="a" />
        <Scoped k="b" />
      </>
    ))
    expect(tag(html, "a").style).toEqual({ "--wardic-js": "", ...switched("transform", "translateX(20px)") })
    expect(noscriptStylesOf(html), "keyed: once").toHaveLength(1)
  })
})
