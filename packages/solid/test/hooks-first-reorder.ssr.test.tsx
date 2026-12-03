// `createReorder` on a server (probe: hooks-first, the Reorder round's RT5), with no provider, as the
// hooks' other server tests have it: what a server's markup gives a list before its client takes it.
//
// - RT5: the list's element with `overflow-anchor: none`; its rows in the list's order, each with its
//   runes' Starting style, a Reorder item's drag defaults, and a tab stop with no `aria-describedby`
//   until the client's instructions exist.
// - RG2 (the utilities, found by the round's review): `<Reorder.Item>`'s `key`, and the `drag` and
//   `layoutId` its group sets, never reach its element, as today's component kept them off it.
// - RG3 (the owner's word after the review): a group given to `groupRef`, or a ward given to `wardRef`, to
//   drive, the forms the round dropped (Q6), is an error naming the callback each takes; a callback is
//   handed what each makes.
import { renderToString } from "@solidjs/web"
import * as Arr from "effect/Array"
import { For } from "solid-js"
import { describe, expect, it } from "vitest"
import { Reorder, reorderGroup, ward } from "@wardic/solid"
import { createReorder, createWards } from "../src/hooks/index.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { serve, tagsOf } from "./ssr.ts"

describe("createReorder on a server (probe: hooks-first, the Reorder round)", () => {
  it("RT5: the list's element keeps its anchor; its rows come in order, each with its runes' Starting style, the drag defaults and a tab stop, and no aria-describedby until the client's", () => {
    const html = renderToString(() => {
      const list = createReorder({ each: () => ["a", "b", "c"], onReorder: () => undefined })
      // Its rows the app's (probe: behaviour-runes, Q10): `createWards` of each item's behaviour.
      const rows = createWards(() => ["a", "b", "c"], (row) => list.item(row.item), { initial: { opacity: 0 }, animate: { opacity: 1 } })
      return (
        <ul {...list}>
          <For each={rows()}>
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

  it("RG2: an item's key, and the drag and layoutId its group sets, never reach its element", () => {
    const html = serve(() => (
      <Reorder.Group values={["a"]} onReorder={() => undefined}>
        <Reorder.Item value="a" data-value="a" key="kept" {...({ drag: "x", layoutId: "twin" } as object)} />
      </Reorder.Group>
    ))
    const [, item] = tagsOf(html)
    expect(item?.attrs["data-value"]).toBe("a")
    expect([item?.attrs.key, item?.attrs.drag, item?.attrs.layoutid, item?.attrs.layoutId], "none on the element").toEqual([undefined, undefined, undefined, undefined])
  })

  it("RG3: a group given to groupRef, or a ward given to wardRef, to drive is an error naming the callback each takes", () => {
    allowDiagnostic("WARDIC_REORDER_REF_NOT_FUNCTION", "RG3 makes it on purpose")
    const group = () =>
      serve(() => {
        const made = reorderGroup({ values: ["a"], onReorder: () => undefined })
        return <Reorder.Group values={["a"]} onReorder={() => undefined} groupRef={made as never} />
      })
    expect(group).toThrow(/Reorder\.Group: groupRef takes a function/)
    const item = () =>
      serve(() => (
        <Reorder.Group values={["a"]} onReorder={() => undefined}>
          {(() => {
            const card = ward({ animate: { opacity: 1 } })
            return <Reorder.Item value="a" wardRef={card as never} />
          })()}
        </Reorder.Group>
      ))
    expect(item).toThrow(/Reorder\.Item: wardRef takes a function/)
    // A callback is handed what each makes.
    let handed = 0
    serve(() => (
      <Reorder.Group values={["a"]} onReorder={() => undefined} groupRef={() => void handed++}>
        <Reorder.Item value="a" wardRef={() => void handed++} />
      </Reorder.Group>
    ))
    expect(handed, "each callback handed once").toBe(2)
  })
})
