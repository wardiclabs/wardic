// `Wardic.make({ noscript: "css" })` on a server, the Foldkit binding (#1111): each element's Starting style
// behind the page's switch, a Variant child's inherited one too (the walk's), and the rule first among the
// Provider element's children, with the nonce, as Solid's NR tests have it in the head.
//
// - NRF1: an element switched, the app's own style keys left as they are (Foldkit projects them with the
//   Starting style), an Appear element too (its slot kept), and a Variant child's inherited style; the
//   rule's `<style>` with the nonce, among the Provider element's first children.
// - NRF2 (guard): with no `noscript`, the markup as before, and no rule.
import type { Html, HtmlBuilder } from "foldkit/html"
import { describe, expect, it } from "vitest"
import { DomLive } from "@wardic/dom"
import * as Style from "@wardic/dom/Style"
import type * as Ward from "@wardic/foldkit/Ward"
import * as Wardic from "@wardic/foldkit/Wardic"
import { noscriptStylesOf, switched } from "../../solid/test/markup.ts"
import { type Message, rendered, styleOf } from "./ssr.ts"

type W = Wardic.Html<Message, never>
type View = (w: W, h: HtmlBuilder<Message>) => Html

const html = (view: View, options: Omit<Wardic.MakeOptions<never>, "env" | "features"> = {}): Promise<string> => rendered(Wardic.make<never>({ env: DomLive, ...options }), view)

const rise = (w: W): ReadonlyArray<Ward.Attribute> => [w.Initial({ opacity: 0, y: 40 }), w.Animate({ opacity: 1, y: 0 })]

const variants = { hidden: { opacity: 0 }, shown: { opacity: 1 } }

const view: View = (w, h) =>
  w.div([h.Id("root"), w.Provider()], [
    w.span([h.Id("thumb"), h.Style({ width: "40px" }), w.Initial({ x: 20 }), w.Animate({ x: 20 })], []),
    w.p([h.Id("card"), ...rise(w)], ["card"]),
    w.ul([h.Id("list"), w.Variants({ hidden: {}, shown: {} }), w.Initial("hidden"), w.Animate("shown")], [w.li([h.Id("child"), w.Variants(variants)], ["child"])]),
  ])

describe("noscript: \"css\" on a server, the Foldkit binding (#1111)", () => {
  it("NRF1: elements, an Appear element and a Variant child's inherited style switched; the rule with the nonce", async () => {
    const page = await html(view, { noscript: "css", nonce: "n0nce" })
    expect(styleOf(page, "thumb"), "the app's own width as it is").toEqual({ "--wardic-js": "", ...switched("transform", "translateX(20px)"), width: "40px" })
    const card = styleOf(page, "card")!
    expect(card.animation, "its slot").toMatch(/^var\(--wardic-a/)
    expect(card).toMatchObject({ "--wardic-js": "", ...switched("transform", "translateY(40px)"), ...switched("opacity", "0") })
    expect(styleOf(page, "child"), "the walk's").toMatchObject({ "--wardic-js": "", ...switched("opacity", "0") })
    const styles = noscriptStylesOf(page)
    expect(styles, "one rule").toHaveLength(1)
    expect(styles[0]).toContain('nonce="n0nce"')
    expect(styles[0]).toContain(`>${Style.NOSCRIPT_RULE}</style>`)
    expect(page.indexOf(styles[0]!), "inside the Provider element, before its own children").toBeLessThan(page.indexOf('id="thumb"'))
  })

  it("NRF2 (guard): with no noscript, the markup as before, and no rule", async () => {
    const page = await html(view)
    expect(styleOf(page, "thumb")).toEqual({ width: "40px", transform: "translateX(20px)" })
    expect(noscriptStylesOf(page)).toEqual([])
  })
})
