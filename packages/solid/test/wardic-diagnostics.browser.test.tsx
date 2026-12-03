// Wardic's coded diagnostics on Solid 2 (solid-next, the skill grill's Q6, Q17, Q21): a broken rule is
// reported as Solid reports its own, `[WARDIC_…]` and its fix, the owners it happened under, and, on a
// code's first report, a footer naming its page on next.wardic.dev and its section in the
// `wardic-diagnostics` skill. Each also goes on Solid's own channel (`OBSERVE.diagnostics`), where
// `@solidjs/diagnostics`' `captureArtifact` and this repo's test gate read it.
//
// - WD1: a hooks misuse (a grip of a row that doesn't drag) prints one coded line with its fix and its
//   owner path; its first report carries the footer, the next doesn't.
// - WD2: the same finding is on Solid's channel: its code, at `warn`, with an owner path.
// - WD3: a misuse that throws (one ward spread on two elements at once) throws with its code first, and
//   is on the channel too.
// - WD4: a finding from below Solid (dom's: a `transform` string dropped from a `style` that sets a
//   transform key) reaches Solid's channel with its code, through the binding's reporter.
import type { DiagnosticEvent } from "solid-js"
import { Errored, OBSERVE } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createGrip, createWard, type HookWard } from "../src/hooks/index.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"

/** What `capture` saw of `code` while `run` ran and settled. */
const capturedOf = async (code: string, run: () => void): Promise<ReadonlyArray<DiagnosticEvent>> => {
  const capture = OBSERVE!.diagnostics.capture()
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  try {
    run()
    await settle()
  } finally {
    warn.mockRestore()
  }
  return capture.stop().filter((event) => (event.code as string) === code)
}

const CODE = "WARDIC_GRIP_ROW_DOESNT_DRAG"

/** A grip of a ward that doesn't drag, typed loosely, as an app that slipped would write it. */
function LooseGrip() {
  const still: HookWard = createWard({ initial: { opacity: 0 } })
  const grip = createWard(createGrip(still as Parameters<typeof createGrip>[0]))
  return <div {...grip} />
}

describe("Wardic's coded diagnostics on Solid 2", () => {
  it("WD1: a misuse prints one coded line with its fix and owners, the footer on its first report alone", async () => {
    allowDiagnostic(CODE, "WD1 makes it on purpose")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      mount(() => (
        <>
          <LooseGrip />
          <LooseGrip />
        </>
      ))
      await settle()
      const lines = warn.mock.calls.map((call) => String(call[0])).filter((text) => text.startsWith(`[${CODE}]`))
      expect(lines, "one report each").toHaveLength(2)
      const [first, second] = lines as [string, string]
      expect(first, "the fix").toContain("give it `drag`")
      expect(first, "the owners it happened under").toMatch(/\n\s*in .*<LooseGrip>/)
      expect(first, "the footer: its page").toContain("https://next.wardic.dev/diagnostics/wardic_grip_row_doesnt_drag")
      expect(first, "the footer: its skill section").toContain("skills/wardic-diagnostics/SKILL.md#wardic_grip_row_doesnt_drag")
      expect(second, "no footer the second time").not.toContain("next.wardic.dev")
    } finally {
      warn.mockRestore()
    }
  })

  it("WD2: the finding is on Solid's channel, with its code, at warn, under its owners", async () => {
    allowDiagnostic(CODE, "WD2 makes it on purpose")
    const capture = OBSERVE!.diagnostics.capture()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    let events: ReadonlyArray<DiagnosticEvent> = []
    try {
      mount(() => <LooseGrip />)
      await settle()
    } finally {
      events = capture.stop()
      warn.mockRestore()
    }
    const ours = events.filter((event) => (event.code as string) === CODE)
    expect(ours, "one event").toHaveLength(1)
    expect(ours[0]?.severity).toBe("warn")
    expect(ours[0]?.ownerPath, "under its component").toContain("<LooseGrip>")
  })

  it("WD3: a misuse that throws says its code first, and is on the channel too", async () => {
    const code = "WARDIC_WARD_ON_TWO_SUBJECTS"
    allowDiagnostic(code, "WD3 makes it on purpose")
    let thrown = ""
    function Twice() {
      const card = createWard({ animate: { opacity: 1 } })
      return (
        <>
          <div {...card} />
          <div {...card} />
        </>
      )
    }
    const events = await capturedOf(code, () => {
      mount(() => (
        <Errored
          fallback={(error) => {
            thrown = String(error())
            return <p>caught</p>
          }}
        >
          <Twice />
        </Errored>
      ))
    })
    expect(thrown, "its code first").toMatch(new RegExp(`^(Error: )?\\[${code}\\] `))
    expect(thrown, "what to do").toContain("make one for each element")
    expect(events, "on the channel").toHaveLength(1)
  })

  it("WD4: a finding from below Solid reaches its channel with its code, through the binding's reporter", async () => {
    const code = "WARDIC_TRANSFORM_STRING_DROPPED"
    allowDiagnostic(code, "WD4 makes it on purpose")
    const events = await capturedOf(code, () => {
      mount(() => {
        const box = createWard({ style: { transform: "scale(2)", x: 10 } })
        return <div {...box} />
      })
    })
    expect(events, "on the channel").toHaveLength(1)
    expect(events[0]?.message, "what to do").toContain("Give the transform as keys")
  })
})
