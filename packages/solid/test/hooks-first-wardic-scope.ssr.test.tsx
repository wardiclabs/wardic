// A Wardic scope on a server (probe: behaviour-runes, the scopes round's GS5, the gap grill's Q45).
//
// - GS5: a server render writes its entrances' `<style>` with the scope's `nonce`, and none without one.
import { type JSX, renderToString } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { describe, expect, it } from "vitest"
import { createWard, createWardicScope } from "../src/hooks/index.ts"

/** A ward that rises in, as a page's would. */
const Rise = (): JSX.Element => {
  const rise = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
  return <div {...rise}>Risen</div>
}

/** A whole document, its body under a Wardic scope made with `nonce`. */
const page = (nonce: string | undefined): string => {
  const Body = (): JSX.Element => createWardicScope({ env: DomLive, nonce }).within(() => <Rise />)
  return renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>
        <Body />
      </body>
    </html>
  ))
}

describe("createWardicScope on a server (probe: behaviour-runes)", () => {
  it("GS5: its entrances' `<style>` carries its `nonce`", () => {
    const html = page("r4nd0m")
    expect(html).toContain("Risen")
    expect(html, "the head's style").toMatch(/<style data-wardic-appear[^>]*nonce="r4nd0m"/)
    expect(page(undefined), "none without one").not.toContain("nonce=")
  })
})
