/**
 * What a moving Subject allocates per frame on core's Imperative track (#895, #1031, ADR-0025 decision 3, ADR-0030
 * *Amendments (#895, #1031)*): no object made for it, and no number boxed but each key's, on `@wardic/object`'s
 * runtime in Node.
 *
 * - FB1: 1,000 plain objects, each moving one numeric key on a linear tween, allocate at most 28 B per Subject
 *   per frame.
 * - FB2: moving three numeric keys, at most 60 B.
 * - FB3: moving one numeric key through three keyframes, at most 28 B.
 *
 * `frame-bytes.run.ts` measures each in a `node` of its own, with the flags a measurement needs, three times:
 * the lowest reading counts.
 */
// What's left reads 20.8 B with one key and 52.8 with three on Node 22 and 24 (#1031): each key's number, boxed
// as it's stored into the blend's record (16 B a key), and the Clock's 4.8 KB a frame shared out. On main
// before #1031: 36.8, 68.8 and 132.8 B. Its `node` compiles optimised code on the main thread
// (`--no-concurrent-recompilation`): compiled in the background, whether a run's step was inlined turned on
// when that finished, which a loaded machine moved, and a number passed to a step left out was boxed (+16 B,
// #895's "JIT mode that boxes once more"). The lowest of three processes is read, and each bound sits 7 B over
// what's left: one of #1031's sites coming back, the smallest of them a box at 16 B, fails it.

import { describe, expect, it } from "@effect/vitest"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const PROBE = fileURLToPath(new URL("./frame-bytes.run.ts", import.meta.url))
const FLAGS = ["--conditions=@wardic/source", "--experimental-strip-types", "--no-warnings", "--expose-gc", "--max-semi-space-size=256", "--no-concurrent-recompilation"]
const PROCESSES = 3

/** One process's reading: the median of its blocks, in B per Subject per frame. */
const once = (args: ReadonlyArray<string>): number =>
  (JSON.parse(execFileSync(process.execPath, [...FLAGS, PROBE, ...args], { encoding: "utf8", timeout: 60_000 })) as { readonly bytes: number }).bytes

/** The lowest of `PROCESSES` processes' readings, and every reading, for the message. */
const measured = (args: ReadonlyArray<string>): { readonly bytes: number; readonly readings: string } => {
  const readings = Array.from({ length: PROCESSES }, () => once(args))
  return { bytes: Math.min(...readings), readings: readings.map((bytes) => bytes.toFixed(1)).join(", ") }
}

const message = (readings: string): string => `B per Subject per frame, the lowest of ${PROCESSES} processes (${readings})`

describe("a moving Subject's bytes per frame on the Imperative track (#895, #1031)", () => {
  it("FB1: 1,000 Subjects each moving one numeric key on a tween allocate at most 28 B a Subject a frame", () => {
    const { bytes, readings } = measured([])
    expect(bytes, message(readings)).toBeLessThanOrEqual(28)
  }, 240_000)

  it("FB2: moving three numeric keys, at most 60 B a Subject a frame", () => {
    const { bytes, readings } = measured(["case=three"])
    expect(bytes, message(readings)).toBeLessThanOrEqual(60)
  }, 240_000)

  it("FB3: moving one numeric key through three keyframes, at most 28 B a Subject a frame", () => {
    const { bytes, readings } = measured(["case=keyframes"])
    expect(bytes, message(readings)).toBeLessThanOrEqual(28)
  }, 240_000)
})
