// A layout group on a server (probe: behaviour-runes, the scopes round's LG5, the gap grill's Q44):
// `within` renders what it builds as today's `<LayoutGroup>` does, so a page that moves from one to the
// other hydrates as it did.
//
// - LG5: a page of hooks wards under `within`, and the same under `<LayoutGroup>`, render the same
//   string, a group with an id of its own and one that keeps the id around alike.
import { type JSX, renderToString } from "@solidjs/web"
import { LayoutGroup } from "@wardic/solid"
import { describe, expect, it } from "vitest"
import { createLayoutGroup, createWard } from "../src/hooks/index.ts"

/** Two wards with a `layoutId`, one inside a component of its own, as a page's would be. */
const Tabs = (): JSX.Element => {
  const Tab = (): JSX.Element => {
    const tab = createWard({ layoutId: "underline", initial: { opacity: 0 }, animate: { opacity: 1 } })
    return <li {...tab}>A tab</li>
  }
  const list = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
  return (
    <ul {...list}>
      <Tab />
      <Tab />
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

describe("createLayoutGroup on a server (probe: behaviour-runes)", () => {
  it("LG5: `within` renders as `<LayoutGroup>` does: the same markup and hydration keys", () => {
    const tabs = createLayoutGroup("tabs")
    const underGroup = page(() => tabs.within(() => <Tabs />))
    const underComponent = page(() => (
      <LayoutGroup id="tabs">
        <Tabs />
      </LayoutGroup>
    ))
    expect(underGroup).toContain("A tab")
    expect(underGroup).toBe(underComponent)
    // One that keeps the id around provides none: as no group at all.
    const keeping = createLayoutGroup()
    expect(page(() => keeping.within(() => <Tabs />))).toBe(page(() => <LayoutGroup>{<Tabs />}</LayoutGroup>))
  })
})
