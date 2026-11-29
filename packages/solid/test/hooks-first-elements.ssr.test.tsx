// What a component did for an element that the hooks do too, on a server (probe: hooks-first, the gap
// grill's elements, Q26 to Q33).
//
// - DW4: a server's render reads a ward's `style` and never calls its `ref`, on a component that keeps
//   it as on an element: no warning for a `ref` that wasn't forwarded (Q29), which is a browser's.
// - VF3: a card that follows a grid and names a gesture of its own is still a Variant child on a server
//   (Q26): its Starting style is the grid's `initial` name, resolved against its own variants.
import { type JSX, renderToString } from "@solidjs/web"
import { describe, expect, it, vi } from "vitest"
import { createWard } from "../src/hooks/index.ts"

describe("a hook ward on what a component renders, on a server (probe: hooks-first)", () => {
  it("DW4: a server's render, which reads a ward's style and calls no ref, warns nothing of a ref not forwarded", () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const Dropping = (props: { readonly style?: JSX.CSSProperties | string }): JSX.Element => <div class="dropping" style={props.style} />
      const html = renderToString(() => {
        const dropped = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        const plain = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return (
          <section>
            <Dropping {...dropped} />
            <div class="plain" {...plain} />
          </section>
        )
      })
      expect(html, "its style read: the Starting style is in the markup").toContain("opacity:0")
      expect(warn.mock.calls.map((call) => String(call[0])).filter((message) => /props\.ref/.test(message)), "nothing").toEqual([])
    } finally {
      warn.mockRestore()
    }
  })

  it("VF3: a card that follows a grid and names a gesture of its own starts at the grid's initial name, resolved against its own variants", () => {
    const html = renderToString(() => {
      const grid = createWard({ variants: { hidden: {}, shown: {} }, initial: "hidden", animate: "shown" })
      const card = createWard({ follow: grid, variants: { hidden: { opacity: 0.25 }, shown: { opacity: 1 }, lift: { y: -8 } }, whileHover: "lift" })
      return (
        <div {...grid}>
          <div class="card" {...card} />
        </div>
      )
    })
    const tag = /<div[^>]*class="card"[^>]*>/.exec(html)?.[0]
    expect(tag, "the card's markup").toBeDefined()
    expect(tag, "its Starting style the grid's hidden, as the card's own variant has it").toContain("opacity:0.25")
  })
})
