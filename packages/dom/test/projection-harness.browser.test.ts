// The projection harness's own guarantee (#1028): a frame it fires is on time to Wardic, whatever the real
// clock reads. The DOM's Frame loop tells a frame late by how long after its timestamp its callback ran,
// on `performance.now()` (#1026's rule), so a harness that moved only its frames' timestamps read them late
// once the real clock passed them, and a new run's second step then left the "late" time out. That is how
// AT4 (`projection-ancestor-transforms`) flaked in CI: its two runs, compared exactly, ran one on each side.
//
// - PH1: one projection run on stubbed frames, with the real clock first behind its frames and then far
//   past them, writes the same values, exactly. Its frames are a 30 Hz display's, so a frame read late
//   would take its new run's second step from 1/30 s to 1/60, not by a rounding error, as at 60 Hz.
import { describe, expect, it } from "@effect/vitest"
import { afterEach, beforeEach } from "vitest"
import type * as ProjectionSystem from "@wardic/dom/ProjectionSystem"
import { clearStages, el, endOfTask, type Engine, fireFrameAfter, FRAMES_FROM, makeEngine, makeSink, realNow, stage, stubFrames, unstubFrames, wait } from "./projection-harness.ts"
import * as Option from "effect/Option"

beforeEach(stubFrames)

afterEach(() => {
  unstubFrames()
  clearStages()
})

const register = (e: Engine, id: string, element: HTMLElement): ProjectionSystem.NodeHandle =>
  e.system.register({ id, element, layoutId: "twin", transition: () => Option.some({ type: "spring" }) })

/** A 30 Hz display's frame, in ms. */
const FRAME = 1000 / 30

/**
 * AT4's run on a 30 Hz display, its frames stamped from `start` (ms): a thumbnail's twin crossfades into
 * a modal scaled and rotated for 20 frames. Every write of the thumbnail's delta, in order.
 */
const crossfade = async (start: number): Promise<ReadonlyArray<ReadonlyArray<number>>> => {
  unstubFrames()
  stubFrames()
  fireFrameAfter(start - FRAMES_FROM)
  const sk = makeSink()
  const e = makeEngine(sk.sink)
  const root = stage()
  register(e, "thumb", el(root, "position:absolute;left:20px;top:300px;width:60px;height:40px"))
  await endOfTask()
  fireFrameAfter(FRAME)
  const values: Record<string, unknown> = { scale: 0.8, rotate: 10 }
  const modal = el(root, "position:absolute;left:300px;top:100px;width:300px;height:240px")
  modal.style.transform = "scale(0.8) rotate(10deg)"
  e.system.registerValues(modal, () => values)
  register(e, "big", el(modal, "position:absolute;left:50px;top:40px;width:200px;height:150px"))
  await endOfTask()
  for (let i = 1; i <= 20; i++) fireFrameAfter(FRAME)
  e.dispose()
  clearStages()
  return sk.of("thumb").map((w) => [w.tx, w.ty, w.sx, w.sy])
}

describe("the projection harness's frames (#1028)", () => {
  it("PH1: a run writes the same values with the real clock behind its frames and far past them", async () => {
    // Frames stamped from half a second ahead of the real clock, then, the real clock moved past them all
    // (21 frames, 700 ms) and the 40 ms line, the same frames again.
    const start = Math.ceil(realNow()) + 500
    const behind = await crossfade(start)
    await wait(start + 800 - realNow())
    const past = await crossfade(start)
    expect(past).toEqual(behind)
  })
})
