/**
 * What a moving DOM element allocates per frame in dom's Flush gate and Renderer (#1030, ADR-0025 decision 3,
 * ADR-0034 *Amendment (#1030)*): no patch made for it, and each transform function's text made once.
 * `frame-bytes.run.ts` measures it in a `node` of its own, with the flags a measurement needs, on 1,000 stand-in
 * elements whose style takes what the renderer writes.
 *
 * - FB1: an element moving `opacity` allocates at most 72 B per frame.
 * - FB2: an element moving `opacity`, `x` and `y` allocates at most 344 B per frame.
 * - FB3: an element its layout projection moves and scales allocates at most 560 B per frame.
 */
// What's left reads 48, 321 and 538 B on Node 22 and 24 (#1030; 136, 584 and 900 before): the strings
// `setProperty` is given, each new number's text and box, and the joins between them, the remainder
// ADR-0034's *Amendment (#1030)* names. Each bound allows a JIT mode that boxes once more (+16 B) and fails
// if one of #1030's sites comes back, the smallest of them the patch object's 56 B.

import { describe, expect, it } from "@effect/vitest"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const PROBE = fileURLToPath(new URL("./frame-bytes.run.ts", import.meta.url))
const FLAGS = ["--conditions=@wardic/source", "--experimental-strip-types", "--no-warnings", "--expose-gc", "--max-semi-space-size=256"]

interface Measured {
  readonly bytes: number
  readonly lowest: number
  readonly highest: number
}

const measured = (): Record<"opacity" | "opacityXY" | "projection", Measured> =>
  JSON.parse(execFileSync(process.execPath, [...FLAGS, PROBE], { encoding: "utf8", timeout: 120_000 })) as Record<"opacity" | "opacityXY" | "projection", Measured>

const reading = ({ lowest, highest }: Measured): string => `B per element per frame, the median of its blocks (${lowest.toFixed(1)} to ${highest.toFixed(1)})`

describe("a moving DOM element's bytes per frame in dom's gate and Renderer (#1030)", () => {
  const cases = measured()

  it("FB1: an element moving `opacity` allocates at most 72 B a frame", () => {
    expect(cases.opacity.bytes, reading(cases.opacity)).toBeLessThanOrEqual(72)
  })

  it("FB2: an element moving `opacity`, `x` and `y` allocates at most 344 B a frame", () => {
    expect(cases.opacityXY.bytes, reading(cases.opacityXY)).toBeLessThanOrEqual(344)
  })

  it("FB3: an element its layout projection moves and scales allocates at most 560 B a frame", () => {
    expect(cases.projection.bytes, reading(cases.projection)).toBeLessThanOrEqual(560)
  })
})
