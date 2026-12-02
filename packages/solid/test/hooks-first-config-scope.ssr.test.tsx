// A config scope on a server (probe: behaviour-runes, the scopes round's CS5, the gap grill's Q43):
// `within` renders what it builds as today's `<WardicConfig>` does, its markup and its hydration keys
// the same, so a page that moves from one to the other hydrates as it did.
//
// - CS5: a page of hooks wards under `within`, and the same page under `<WardicConfig>`, render the same
//   string: every element, attribute, Starting style and hydration key.
import { type JSX, renderToString } from "@solidjs/web"
import { describe, expect, it } from "vitest"
import { createConfigScope, createWard } from "../src/hooks/index.ts"
import { WardicConfig } from "@wardic/solid"

const TRANSITION = { type: "tween", duration: 0.3 } as const

/** Two wards, one inside a component of its own, as a page's would be. */
const Cards = (): JSX.Element => {
  const Card = (): JSX.Element => {
    const card = createWard({ initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } })
    return <li {...card}>A card</li>
  }
  const list = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
  return (
    <ul {...list}>
      <Card />
      <Card />
    </ul>
  )
}

const page = (ui: () => JSX.Element): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>{ui()}</body>
    </html>
  ))

describe("createConfigScope on a server (probe: behaviour-runes)", () => {
  it("CS5: `within` renders as `<WardicConfig>` does: the same markup and hydration keys", () => {
    const scope = createConfigScope({ transition: TRANSITION })
    const underScope = page(() => scope.within(() => <Cards />))
    const underConfig = page(() => (
      <WardicConfig transition={TRANSITION}>
        <Cards />
      </WardicConfig>
    ))
    expect(underScope).toContain("A card")
    expect(underScope).toBe(underConfig)
  })
})
