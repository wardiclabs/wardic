// `createRuneWith(rune, api)` on a server (probe: behaviour-runes, the rune-with grill):
//
// - CW4: a ward of a rune carrying an API renders the rune's keys in its markup, its Starting style, and a
//   spread of the value is its rune's keys alone.
import { renderToString } from "@solidjs/web"
import { describe, expect, it } from "vitest"
import { createRuneWith, createWard } from "../src/hooks/index.ts"
import { tagsOf } from "./ssr.ts"

describe("createRuneWith on a server (probe: behaviour-runes, the rune-with grill)", () => {
  it("CW4: a ward of a rune carrying an API renders its rune's keys, and a spread of it is those keys alone", () => {
    const dimmed = createRuneWith({ initial: { opacity: 0.5 }, animate: { opacity: 1 } }, { brighten: (): void => undefined, level: (): number => 1 })
    const html = renderToString(() => {
      const card = createWard(dimmed)
      return <div data-id="card" {...card} />
    })
    const [card] = tagsOf(html)
    expect(card?.attrs["style"], "its rune's `initial`, as its Starting style").toMatch(/opacity:\s*0?\.5/)
    expect(Object.keys({ ...dimmed }), "a spread of the value: its rune's keys alone").toEqual(["initial", "animate"])
  })
})
