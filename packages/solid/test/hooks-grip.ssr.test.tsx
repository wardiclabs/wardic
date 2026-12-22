// Grips on a server (probe: behaviour-runes).
//
// - GP2 (its server half): a row whose grip is made before the row's spread is read renders no
//   touch-action and no tab stop of its own; its grip renders the touch-action of the row's axis and is
//   the tab stop (Q22, Q27).
// - GP10 (#1129): a grip given to no ward is its API alone: it doesn't count, so its row renders as one with no
//   grips, and its methods do nothing on a server.
// - GP11 (#1129): a grip counts as it's given to a ward: one made in the component's body counts before its row
//   renders, as does one made in the markup inside its row, whose children a server renders first; one made in the
//   markup after its row, a toolbar's, comes after the row rendered, and is told so in development.
import { renderToString } from "@solidjs/web"
import { For } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createGrip, createReorder, createWard, type DraggingWard } from "../src/hooks/index.ts"
import { allowDiagnostic } from "./diagnostics.ts"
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

describe("a grip's drag controls on a server (#1129)", () => {
  it("GP10: a grip given to no ward doesn't count: its row renders as one with no grips, and its methods do nothing", () => {
    const html = renderToString(() => {
      const list = createReorder({ each: () => ["a", "b"], onReorder: () => undefined })
      return (
        <ul {...list}>
          <For each={["a", "b"]}>
            {(item) => {
              const row = createWard(list.item(item))
              const grip = createGrip(row)
              grip.start({ type: "pointerdown", buttons: 1, pointerId: 1, clientX: 0, clientY: 0 } as unknown as PointerEvent)
              grip.stop()
              grip.cancel()
              return (
                <li data-value={item} {...row}>
                  {item}
                </li>
              )
            }}
          </For>
        </ul>
      )
    })
    const row = tagsOf(html).find((tag) => tag.attrs["data-value"] === "a")
    expect(row?.style["touch-action"], "a column's row keeps sideways panning: no grip counted").toBe("pan-x")
    expect(row?.attrs["tabindex"], "the row the tab stop").toBe("0")
  })

  it("GP11: a grip's ward made in the component's body counts; one made after its row rendered is told so in development", () => {
    allowDiagnostic("WARDIC_GRIP_AFTER_ROW", "GP11 makes one on purpose")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const html = renderToString(() => {
        const list = createReorder({ each: () => ["a", "b"], onReorder: () => undefined })
        return (
          <ul {...list}>
            <For each={["a", "b"]}>
              {(item) => {
                const row = createWard(list.item(item))
                const grip = createGrip(row)
                const handle = createWard(grip)
                return (
                  <li data-value={item} {...row}>
                    <button data-grip={item} {...handle} />
                    {item}
                  </li>
                )
              }}
            </For>
          </ul>
        )
      })
      const row = tagsOf(html).find((tag) => tag.attrs["data-value"] === "a")
      expect(row?.style["touch-action"], "made in the body: counted, no touch-action of the row's").toBeUndefined()
      expect(row?.attrs["tabindex"], "nor its tab stop").toBeUndefined()
      expect(warn.mock.calls.filter((call) => String(call[0]).includes("createGrip")), "nothing said").toHaveLength(0)

      // Inside its row, made in the markup: a server renders the row's children before the row, so it counts in time.
      const inside = renderToString(() => {
        const row = createWard({ drag: "x" }) as DraggingWard
        const grip = createGrip(row)
        return (
          <div data-row {...row}>
            <button {...createWard(grip)} />
          </div>
        )
      })
      expect(tagsOf(inside).find((tag) => "data-row" in tag.attrs)?.style["touch-action"], "inside its row: counted").toBeUndefined()
      expect(warn.mock.calls.filter((call) => String(call[0]).includes("createGrip")), "nothing said of it").toHaveLength(0)

      // In a toolbar after its row, made in the markup: the row has rendered by then.
      renderToString(() => {
        const row = createWard({ drag: "x" }) as DraggingWard
        const grip = createGrip(row)
        return (
          <section>
            <div data-row {...row} />
            <button {...createWard(grip)} />
          </section>
        )
      })
      const told = warn.mock.calls.filter((call) => String(call[0]).includes("WARDIC_GRIP_AFTER_ROW"))
      expect(told, "a grip's ward made after its row rendered: told so").toHaveLength(1)
    } finally {
      warn.mockRestore()
    }
  })
})
