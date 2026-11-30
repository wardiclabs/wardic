/**
 * What a moving Subject allocates per frame on core's Imperative track (#895, ADR-0025 decision 3, ADR-0030
 * *Amendment (#895)*): no object made for it, on `@wardic/object`'s runtime in Node.
 *
 * - FB1: 1,000 plain objects, each moving one numeric key on a linear tween, allocate at most 60 B per
 *   Subject per frame. `frame-bytes.run.ts` measures it in a `node` of its own, with the flags a measurement
 *   needs.
 */
// What's left reads 36.8 B on Node 22 and 24 (#895): no object, but V8 boxing the blend's numbers, 16 B
// a Subject and 16 a key (#1031), and the Clock's 4.8 KB a frame shared out. 60 B allows a JIT mode that
// boxes once more (+16 B, seen with three loaded) and fails if any of #895's sites comes back, the
// smallest of them the Flush gate's lists' 29 B.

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

const measured = (): Measured => JSON.parse(execFileSync(process.execPath, [...FLAGS, PROBE], { encoding: "utf8", timeout: 60_000 })) as Measured

describe("a moving Subject's bytes per frame on the Imperative track (#895)", () => {
  it("FB1: 1,000 Subjects each moving one numeric key on a tween allocate at most 60 B a Subject a frame", () => {
    const { bytes, lowest, highest } = measured()
    expect(bytes, `B per Subject per frame, the median of its blocks (${lowest.toFixed(1)} to ${highest.toFixed(1)})`).toBeLessThanOrEqual(60)
  }, 90_000)
})
