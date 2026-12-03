// What a component did for an element that the hooks do too, on a server (probe: hooks-first, the gap
// grill's elements, Q26 to Q33).
//
// - DW4: a server's render reads a ward's `style` and never calls its `ref`, on a component that keeps
//   it as on an element: no warning for a `ref` that wasn't forwarded (Q29), which is a browser's. Its
//   hydrated half is in `hooks-first-elements.hydrate.browser.test.tsx`.
// - DW5 (probe: behaviour-runes, the wardRef gap's B): a ward `createWard` made, given to a component's
//   `wardRef` to drive (`wardic.<tag>`, `wardic.create(Component)`), is refused, naming its spread: driven,
//   its refs, its props and its element's reads never reached the element. A ward `ward(config)` made
//   still drives. Its types are in `hooks-first-types.ts`.
// - VF3: a card that follows a grid and names a gesture of its own is still a Variant child on a server
//   (Q26): its Starting style is the grid's `initial` name, resolved against its own variants.
import { type JSX, renderToString } from "@solidjs/web"
import { ward, wardic } from "@wardic/solid"
import { describe, expect, it, vi } from "vitest"
import { createWard } from "../src/hooks/index.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { serve } from "./ssr.ts"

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

  it("DW5: a ward createWard made, given to a component's wardRef to drive, is refused, naming its spread; one ward(config) made still drives", () => {
    allowDiagnostic("WARDIC_HOOK_WARD_IN_WARDREF", "DW5 makes it on purpose")
    const refused = /a ward createWard made isn't given to wardRef to drive\. Spread it on the element/
    const onATag = (): string =>
      serve(() => {
        const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return <wardic.p wardRef={panel as never}>a</wardic.p>
      })
    expect(onATag, "on wardic.<tag>").toThrow(refused)
    const Paragraph = (props: JSX.HTMLAttributes<HTMLParagraphElement>): JSX.Element => <p {...props} />
    const WardicParagraph = wardic.create(Paragraph)
    const onACreated = (): string =>
      serve(() => {
        const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return <WardicParagraph wardRef={panel as never}>a</WardicParagraph>
      })
    expect(onACreated, "on wardic.create(Component)").toThrow(refused)
    const html = serve(() => {
      const card = ward({ initial: { opacity: 0 }, animate: { opacity: 1 } })
      return <wardic.p wardRef={card}>a</wardic.p>
    })
    expect(html, "a ward(config) still drives: its Starting style in the markup").toContain("opacity:0")
  })
})
