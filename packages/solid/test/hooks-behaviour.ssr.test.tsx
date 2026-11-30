// A behaviour is a rune (probe: behaviour-runes), on a server: what a behaviour's keys give its ward's
// element as the server renders it.
//
// - BV3 (its server half): a ward whose behaviour listens for keys with `describedBy` renders a tab stop
//   described by it, and an app's own `tabindex` wins there too.
import { renderToString } from "@solidjs/web"
import { describe, expect, it } from "vitest"
import { createRune, createWard } from "../src/hooks/index.ts"
import { tagsOf } from "./ssr.ts"

describe("a behaviour's ward.drag on a server (probe: behaviour-runes)", () => {
  it("BV3: a behaviour listening for keys renders a tab stop described by what it's given, an app's own tabindex winning", () => {
    const keys = createRune((ward) => {
      ward.drag.onKey(() => undefined, { describedBy: () => "bv-hint" })
      return { drag: "y" as const }
    })
    const html = renderToString(() => {
      const row = createWard(keys)
      const own = createWard(keys, { props: { tabindex: -1 } })
      return (
        <div>
          <div data-id="row" {...row} />
          <div data-id="own" {...own} />
        </div>
      )
    })
    const [, row, own] = tagsOf(html)
    expect(row?.attrs["tabindex"], "a tab stop").toBe("0")
    expect(row?.attrs["aria-describedby"], "described by what it's given").toBe("bv-hint")
    expect(own?.attrs["tabindex"], "the app's own tabindex wins").toBe("-1")
  })
})
