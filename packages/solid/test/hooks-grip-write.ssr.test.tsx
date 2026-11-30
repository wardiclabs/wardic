// A grip on a server writes no signal (probe: behaviour-runes).
//
// - GP8: rows with grips render on a server with no signal written (Solid's SERVER_WRITE), and a row with
//   a grip still renders no touch-action of its own: a grip counts itself as it's made, and a server's count
//   is a plain number. In a file of its own: Solid reports a code once in a module graph, and each test file
//   has its own, so this is the first to make it here, if anything does.
import { renderToString } from "@solidjs/web"
import { For, OBSERVE } from "solid-js"
import { describe, expect, it } from "vitest"
import { createGrip, createReorder, createWard } from "../src/hooks/index.ts"
import { tagsOf } from "./ssr.ts"

describe("a grip on a server (probe: behaviour-runes)", () => {
  it("GP8: rows with grips render with no signal written, each row with no touch-action of its own", () => {
    if (OBSERVE === undefined) throw new Error("GP8: Solid's server build has no diagnostics channel")
    const codes: Array<string> = []
    const off = OBSERVE.diagnostics.subscribe((event) => void codes.push(String(event.code)))
    try {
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
      expect(codes, "no signal written on the server").not.toContain("SERVER_WRITE")
      const row = tagsOf(html).find((tag) => tag.attrs["data-value"] === "a")
      expect(row?.style["touch-action"], "the row counted its grip: no touch-action of its own").toBeUndefined()
    } finally {
      off()
    }
  })
})
