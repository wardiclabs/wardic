// `follow` and a leader's names, on a server (probe: behaviour-runes, the follow fix's Q1 to Q9).
//
// - FO2: a leader whose `animate` is a function of names, and its follower, render on a server, the
//   follower at the name the function gives, where the server threw #398's error for a Listening ward.
// - FO3 (its server half): a follower of a leader that names nothing renders, and development says so
//   once for that leader there too.
import { type JSX, renderToString } from "@solidjs/web"
import { describe, expect, it, vi } from "vitest"
import { createRune, createWard } from "../src/hooks/index.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { tagsOf } from "./ssr.ts"

const STATE = { true: "open", false: "closed" } as const

/** The hooks' word for a leader that names nothing (the follow grill's Q2), as the browser's half has it. */
const NAMES_NOTHING =
  "[WARDIC_FOLLOW_LEADER_UNNAMED] createWard({ follow }): the ward it follows names no states, so there's nothing to follow; give it `variants`, or name its states in `animate`."

const page = (ui: () => JSX.Element): string =>
  renderToString(() => (
    <html>
      <head>
        <title>t</title>
      </head>
      <body>{ui()}</body>
    </html>
  ))

const tag = (html: string, k: string) => tagsOf(html).find((t) => t.attrs["data-k"] === k)

/** A panel whose state is `open`, and a chevron that follows it. */
const Parts = (props: { readonly open: boolean }): JSX.Element => {
  const panel = createWard({ initial: false, animate: () => STATE[String(props.open) as "true" | "false"] })
  const chevron = createWard({ follow: panel }, createRune({ variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } } }))
  return (
    <section>
      <div data-k="panel" {...panel} />
      <div data-k="chevron" {...chevron} />
    </section>
  )
}

describe("follow on a server (probe: behaviour-runes)", () => {
  it("FO2: a leader naming its states from a function renders with its follower, at the name it gives", () => {
    expect(tag(page(() => <Parts open={false} />), "chevron")?.style.opacity, "closed").toBe("0.2")
    expect(tag(page(() => <Parts open />), "chevron")?.style.opacity, "open").toBe("1")
  })

  it("FO3: a follower of a leader that names nothing renders, and development warns once for that leader on a server too", () => {
    allowDiagnostic("WARDIC_FOLLOW_LEADER_UNNAMED", "FO3 makes it on purpose")
    const warn = vi.spyOn(console, "warn")
    try {
      const Glow = (): JSX.Element => {
        const glow = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        const halo = createWard({ follow: glow }, createRune({ variants: { on: { scale: 1.2 } } }))
        const ring = createWard({ follow: glow }, createRune({ variants: { on: { scale: 1.4 } } }))
        return (
          <section>
            <div data-k="glow" {...glow} />
            <div data-k="halo" {...halo} />
            <div data-k="ring" {...ring} />
          </section>
        )
      }
      const html = page(() => <Glow />)
      expect(tag(html, "halo"), "the follower renders").toBeDefined()
      // Its first line: the code and the message, before the owner's path and the footer.
      const said = warn.mock.calls.map((call) => String(call[0]).split("\n")[0]!).filter((message) => message.includes("follow"))
      expect(said, "once, for the one leader, in the hooks' words").toEqual([NAMES_NOTHING])
    } finally {
      warn.mockRestore()
    }
  })
})
