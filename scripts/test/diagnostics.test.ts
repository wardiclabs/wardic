// Wardic's coded diagnostics' registry (solid-next, the skill grill's Q12, Q18): each package keeps its
// codes (core's, dom's, solid's), and the `wardic-diagnostics` skill and the docs' pages for them are
// generated from those registries (`scripts/diagnostics.ts`), so a code's report, its page and its
// skill section never drift apart.
//
// - DX1: every code the packages' sources report is registered, and every registered code is reported.
// - DX2: every entry says what happened, why it's a problem and how to fix it, in a group.
// - DX3: the skill and the docs' pages on disk are what the registries generate (`bun run diagnostics`).
import { describe, expect, it } from "vitest"
import { generated, onDisk, registered, reportedCodes, strays } from "../diagnostics.ts"

describe("Wardic's coded diagnostics' registry", () => {
  it("DX1: every code the sources report is registered, and every registered one is reported", () => {
    const codes = registered().map((entry) => entry.code)
    const reported = reportedCodes()
    expect(reported.filter((code) => !codes.includes(code)), "reported, with no entry").toEqual([])
    expect(codes.filter((code) => !reported.includes(code)), "registered, never reported").toEqual([])
    expect(codes.length, "one entry a code").toBe(new Set(codes).size)
  })

  it("DX2: every entry says what happened, why and how to fix it, in a group", () => {
    const thin = registered().filter((entry) => [entry.group, entry.summary, entry.why, entry.repair].some((text) => text.trim() === ""))
    expect(thin.map((entry) => entry.code)).toEqual([])
  })

  it("DX3: the skill and the docs' pages are what the registries generate", () => {
    const stale = [...generated()].filter(([path, text]) => onDisk(path) !== text).map(([path]) => path)
    expect(stale, "run `bun run diagnostics`").toEqual([])
    expect(strays(), "a page no code generates").toEqual([])
  })
})
