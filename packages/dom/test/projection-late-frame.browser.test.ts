// A layout animation that starts while the projection's coordinator is running takes none of a long task's
// time from before it began (#1028, #1026's rule per node; ADR-0027 *Amendment (#1028)*). A long task holds a
// Refresh frame, whose timestamp is from before it, so the frame after holds the task's time in its dt; a
// node already moving catches up by it, as before, and one that began in the task leaves it out.
// Checked against a fake ProjectionSink with every frame fired by hand (`projection-harness.ts`), each node
// on a linear 1 s tween over 200 px, so its x translate tells the time it has stepped: -200 × (1 - t).
//
// - PL1: a node moved in a long task while another moves: its second step leaves the task's time out, a
//   frame's step as on time; the moving one steps the task's time.
// - PL2: a node moved in the Late window of a frame a long task delayed, which an after-tick pass steps in
//   that frame: its first step is the frame's dt, and its second leaves the task's time out. Its frames are
//   a 30 Hz display's, so a step that left it out of the first would show (1/60 s, not 1/30).
// - PL3: PL2's node, the coordinator stepping again at dt 0 after a Late round (a run started in the
//   frame's tick): that step leaves what the node owes as it was.
// - PL4: a drag's release in a long task keeps the frames' time: its Release offset steps as core's inertia
//   at each frame's dt, the task's time included (Q7), as a gesture that was moving goes on.
import { describe, expect, it } from "@effect/vitest"
import * as Easing from "@wardic/core/Easing"
import type * as Frame from "@wardic/core/Frame"
import * as FrameLoop from "@wardic/core/FrameLoop"
import * as Machine from "@wardic/core/Machine"
import * as ProjectionSystem from "@wardic/dom/ProjectionSystem"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Scope from "effect/Scope"
import { afterEach, beforeEach } from "vitest"
import { clearStages, el, endOfTask, type Engine, fireFrame, fireFrameAfter, fireLateFrame, makeEngine, makeSink, stage, stubFrames, unstubFrames } from "./projection-harness.ts"

beforeEach(stubFrames)

afterEach(() => {
  unstubFrames()
  clearStages()
})

/** A 60 Hz frame, and a 30 Hz one, in ms. */
const F60 = 1000 / 60
const F30 = 1000 / 30

/** How long the long task holds its frame, in ms: past the DOM's line (`LateFramesDomLive`). */
const HELD = 60

const LINEAR = () => Option.some({ type: "tween" as const, duration: 1, ease: Easing.linear })

/** Where a node 200 px from its new box is, on its linear 1 s tween, `ms` into it: its x translate. */
const at = (ms: number): number => -200 * (1 - ms / 1000)

/** How far a node on its linear 1 s tween over 200 px moves in a step of `ms`. */
const stepOf = (ms: number): number => 200 * (ms / 1000)

/** Two boxes in a stage, each a node on {@link LINEAR}, registered and drawn once. */
const twoNodes = async () => {
  const sk = makeSink()
  const e = makeEngine(sk.sink)
  const root = stage()
  const a = el(root, "position:absolute;left:0;top:0;width:100px;height:50px")
  const b = el(root, "position:absolute;left:0;top:100px;width:100px;height:50px")
  const nodeA = e.system.register({ id: "a", element: a, transition: LINEAR })
  const nodeB = e.system.register({ id: "b", element: b, transition: LINEAR })
  await endOfTask()
  fireFrame()
  await endOfTask()
  const txOf = (id: string): number => sk.of(id).at(-1)?.tx ?? Number.NaN
  return { e, a, b, nodeA, nodeB, txOf }
}

/** `e`'s Frame loop. */
const loopOf = (e: Engine) => e.runtime.runSync(Effect.service(FrameLoop.FrameLoop))

/** `hook` once, at the end of the next tick of `e`'s Frame loop, after the engine's own: inside the tick. */
const onNextTick = (e: Engine, hook: () => void): void => {
  let armed = true
  const once = (): undefined => {
    if (!armed) return undefined
    armed = false
    hook()
    return undefined
  }
  e.runtime.runSync(loopOf(e).afterTick(once).pipe(Scope.provide(Scope.makeUnsafe())))
}

/** Whether each of `e`'s Measure passes ran in the Frame loop's Late window, in order. */
const passesInWindow = (e: Engine): Array<boolean> => {
  const loop = loopOf(e)
  const seen: Array<boolean> = []
  e.system.onPassEnd(() => {
    seen.push(loop.inLateWindow())
  })
  return seen
}

/** A run on the loop that settles at its first step: added in a tick, it takes a Late step there. */
const once: Machine.Machine<Frame.Frame<number>> = Machine.make({
  settles: true,
  span: { name: "test.once", attributes: {} },
  start: () => () => ({ value: 0, done: true }),
})

/**
 * The late frame's run for PL2 and PL3, on 30 Hz frames: `a` moving, then `b` moved inside the late frame's
 * tick, and with `lateRun`, a run started there too. `b`'s x translate after its first step and its second,
 * `a`'s step between them, and whether `b`'s pass ran in the Late window.
 */
const movedInHeldFrame = async (lateRun: boolean) => {
  const { e, a, b, nodeA, nodeB, txOf } = await twoNodes()
  a.style.left = "200px"
  nodeA.notify()
  await endOfTask()
  for (let i = 0; i < 6; i++) {
    fireFrameAfter(F30)
    await endOfTask()
  }
  const inWindow = passesInWindow(e)
  // b moves inside the late frame's tick, so its pass runs after the tick, in the frame's Late window.
  onNextTick(e, () => {
    b.style.left = "200px"
    nodeB.notify()
    if (lateRun) e.runtime.runFork(loopOf(e).run(once, () => undefined))
  })
  fireLateFrame(HELD, F30)
  await endOfTask()
  const first = txOf("b")
  const aBefore = txOf("a")
  fireFrameAfter(F30)
  await endOfTask()
  const result = { first, second: txOf("b"), aStep: txOf("a") - aBefore, inWindow: [...inWindow] }
  e.dispose()
  return result
}

describe("a layout animation started while others run (#1028)", () => {
  it("PL1: a node moved in a long task leaves the task's time out of its second step; the moving one catches up", async () => {
    const { e, a, b, nodeA, nodeB, txOf } = await twoNodes()
    a.style.left = "200px"
    nodeA.notify()
    await endOfTask()
    for (let i = 0; i < 6; i++) {
      fireFrame()
      await endOfTask()
    }
    // The long task: b moves, and the frame it delays runs HELD ms late.
    b.style.left = "200px"
    nodeB.notify()
    await endOfTask()
    fireLateFrame(HELD)
    await endOfTask()
    expect(txOf("b"), "b's first step: a frame's").toBeCloseTo(at(F60), 6)
    const aBefore = txOf("a")
    // The frame after holds the task's time.
    fireFrame()
    await endOfTask()
    expect(txOf("b"), "b's second step: a frame's, the task's time left out").toBeCloseTo(at(2 * F60), 6)
    expect(txOf("a") - aBefore, "a, moving, steps the task's time").toBeCloseTo(stepOf(HELD + F60), 6)
    fireFrame()
    expect(txOf("b"), "b's third: a frame's").toBeCloseTo(at(3 * F60), 6)
    e.dispose()
  })

  it("PL2: a node moved in a late frame's Late window steps that frame's dt, then leaves the task's time out", async () => {
    const run = await movedInHeldFrame(false)
    expect(run.inWindow, "b's pass ran in the Late window").toEqual([true])
    expect(run.first, "b's first step, after the tick: the frame's dt").toBeCloseTo(at(F30), 6)
    expect(run.second, "b's second step: a frame's, the task's time left out").toBeCloseTo(at(2 * F30), 6)
    expect(run.aStep, "a, moving, steps the task's time").toBeCloseTo(stepOf(HELD + F30), 6)
  })

  it("PL3: the coordinator's dt-0 step after a Late round leaves what a node owes", async () => {
    const run = await movedInHeldFrame(true)
    expect(run.inWindow, "b's pass ran in the Late window").toEqual([true])
    expect(run.first, "b's first step: the frame's dt, and nothing at dt 0").toBeCloseTo(at(F30), 6)
    expect(run.second, "b's second step: still a frame's").toBeCloseTo(at(2 * F30), 6)
  })

  it("PL4: a drag's release in a long task steps at the frames' dts, the task's time included", async () => {
    const sk = makeSink()
    const e = makeEngine(sk.sink)
    const box = el(stage(), "position:absolute;left:0;top:0;width:100px;height:50px")
    const node = e.system.register({ id: "a", element: box, transition: LINEAR })
    await endOfTask()
    fireFrame()
    // A drag over a few frames: the coordinator runs under it.
    node.dragStart()
    await endOfTask()
    for (let i = 1; i <= 4; i++) {
      node.dragMove({ x: 20 * i, y: 0 })
      fireFrame()
      await endOfTask()
    }
    // The long task: the release, and the frame it delays runs HELD ms late.
    node.dragEnd()
    await endOfTask()
    fireLateFrame(HELD)
    await endOfTask()
    const first = sk.of("a").at(-1)!.tx
    fireFrame()
    const second = sk.of("a").at(-1)!.tx
    // RL1's release, core's inertia from 80 px to the slot on Motion's drag transition, stepped by hand.
    const step = Machine.inertia(80, 0, { ...ProjectionSystem.DEFAULT_DRAG_TRANSITION, min: 0, max: 0 }).start()
    expect(first, "its first step: a frame's").toBeCloseTo(step(F60 / 1000).value, 9)
    expect(second, "its second: the frame's dt, the task's time included").toBeCloseTo(step((HELD + F60) / 1000).value, 9)
    e.dispose()
  })
})
