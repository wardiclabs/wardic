// `createReorder` on a server (probe: hooks-first, the Reorder round's RT5), with no provider, as the
// hooks' other server tests have it: what a server's markup gives a list before its client takes it.
//
// - RT5: the list's element with `overflow-anchor: none`; its rows in the list's order, each with its
//   runes' Starting style, a Reorder item's drag defaults, and a tab stop with no `aria-describedby`
//   until the client's instructions exist.
import { renderToString } from "@solidjs/web"
import * as Arr from "effect/Array"
import { For } from "solid-js"
import { describe, expect, it } from "vitest"
import { createReorder } from "../src/hooks/index.ts"
import { tagsOf } from "./ssr.ts"

describe("createReorder on a server (probe: hooks-first, the Reorder round)", () => {
  it("RT5: the list's element keeps its anchor; its rows come in order, each with its runes' Starting style, the drag defaults and a tab stop, and no aria-describedby until the client's", () => {
    const html = renderToString(() => {
      const list = createReorder({ each: () => ["a", "b", "c"], onReorder: () => undefined }, { initial: { opacity: 0 }, animate: { opacity: 1 } })
      return (
        <ul {...list}>
          <For each={list.rows()}>
            {(row) => (
              <li data-value={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      )
    })
    const [group, ...rows] = tagsOf(html)
    expect(group?.name).toBe("ul")
    expect(group?.style["overflow-anchor"], "the group's style").toBe("none")
    expect(Arr.map(rows, (row) => [row.name, row.attrs["data-value"]])).toEqual([
      ["li", "a"],
      ["li", "b"],
      ["li", "c"],
    ])
    Arr.forEach(rows, (row) => {
      const value = row.attrs["data-value"]
      expect(row.style.opacity, `${value}: its runes' Starting style`).toBe("0")
      expect(row.style["touch-action"], `${value}: a column's touch-action`).toBe("pan-x")
      expect(row.style["user-select"], `${value}: user-select`).toBe("none")
      expect(row.attrs.draggable, `${value}: draggable`).toBe("false")
      expect(row.attrs.tabindex, `${value}: a tab stop`).toBe("0")
      expect(row.attrs["aria-describedby"], `${value}: no instructions until the client's`).toBeUndefined()
    })
  })
})
