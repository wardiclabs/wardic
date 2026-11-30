// Grips on a server (probe: behaviour-runes).
//
// - GP2 (its server half): a row whose grip is made before the row's spread is read renders no
//   touch-action and no tab stop of its own; its grip renders the touch-action of the row's axis and is
//   the tab stop (Q22, Q27).
import { renderToString } from "@solidjs/web"
import { For } from "solid-js"
import { describe, expect, it } from "vitest"
import { createGrip, createReorder, createWard } from "../src/hooks/index.ts"
import { tagsOf } from "./ssr.ts"

describe("createGrip on a server (probe: behaviour-runes)", () => {
  it("GP2: a row with a grip renders no touch-action or tab stop of its own; its grip renders its axis's touch-action and the tab stop", () => {
    const html = renderToString(() => {
      const list = createReorder({ each: () => ["a", "b"], onReorder: () => undefined })
      return (
        <ul {...list}>
          <For each={["a", "b"]}>
            {(item) => {
              const row = createWard(list.item(item))
              const grip = createWard(createGrip(row))
              return (
                <li data-value={item} {...row}>
                  <button data-grip={item} {...grip} />
                  {item}
                </li>
              )
            }}
          </For>
        </ul>
      )
    })
    const tags = tagsOf(html)
    const row = tags.find((tag) => tag.attrs["data-value"] === "a")
    const grip = tags.find((tag) => tag.attrs["data-grip"] === "a")
    expect(row?.style["touch-action"], "the row scrolls by touch: none of its own").toBeUndefined()
    expect(row?.attrs["tabindex"], "the row no tab stop").toBeUndefined()
    expect(grip?.style["touch-action"], "a column's grip keeps sideways panning").toBe("pan-x")
    expect(grip?.attrs["tabindex"], "the grip the tab stop").toBe("0")
  })
})
