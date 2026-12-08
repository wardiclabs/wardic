// A provider's `noscript: "css"` on Solid 1's server (#1111): each element's Starting style behind the page's
// switch, and the rule in the head with the provider's `nonce`, as Solid 2's NR tests have it.
//
// - NR1-v1: an element switched, an Appear element too (its slot kept), and a Batch's members; the head's
//   rule with the nonce.
// - NR4-v1 (guard): with no `noscript`, the markup and head as before.
import { DomLive } from "@wardic/dom"
import * as Style from "@wardic/dom/Style"
import { createBatch, wardic, WardicProvider } from "@wardic/solid/v1"
import { For, type JSX } from "solid-js"
import { renderToString } from "solid-js/web"
import { describe, expect, it } from "vitest"
import { noscriptStylesOf, switched } from "../markup.ts"
import { tagsOf } from "./ssr-helpers.ts"

const page = (ui: () => JSX.Element, provider: { readonly noscript?: Style.Noscript; readonly nonce?: string } = {}): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>
        <WardicProvider env={DomLive} {...provider}>
          {ui()}
        </WardicProvider>
      </body>
    </html>
  ))

const tag = (html: string, k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)!

const ui = (): JSX.Element => {
  const grid = createBatch({ count: 1, initial: { opacity: 0 }, animate: () => ({ opacity: 1 }) })
  return (
    <>
      <wardic.span data-k="thumb" initial={false} animate={{ x: 20 }} />
      <wardic.div data-k="card" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} />
      <For each={[0]}>{(i) => <div data-k="member" {...grid.at(i)} />}</For>
    </>
  )
}

describe("noscript: \"css\" on Solid 1's server (#1111)", () => {
  it("NR1-v1: elements, an Appear element and a Batch's members switched; the head's rule with the nonce", () => {
    const html = page(ui, { noscript: "css", nonce: "r4nd0m" })
    expect(tag(html, "thumb").style).toEqual({ "--wardic-js": "", ...switched("transform", "translateX(20px)") })
    const card = tag(html, "card")
    expect(card.style.animation, "its slot").toMatch(/^var\(--wardic-a/)
    expect(card.style).toMatchObject({ "--wardic-js": "", ...switched("transform", "translateY(40px)"), ...switched("opacity", "0") })
    expect(tag(html, "member").style).toEqual({ "--wardic-js": "", ...switched("opacity", "0") })
    const styles = noscriptStylesOf(html)
    expect(styles, "one rule").toHaveLength(1)
    expect(styles[0]).toContain('nonce="r4nd0m"')
    expect(styles[0]).toContain(`>${Style.NOSCRIPT_RULE}</style>`)
    expect(html.indexOf(styles[0]!), "in the head").toBeLessThan(html.indexOf("</head>"))
  })

  it("NR4-v1 (guard): with no noscript, the markup and head as before", () => {
    const html = page(ui)
    expect(tag(html, "thumb").style).toEqual({ transform: "translateX(20px)" })
    expect(tag(html, "member").style).toEqual({ opacity: "0" })
    expect(noscriptStylesOf(html)).toEqual([])
  })
})
