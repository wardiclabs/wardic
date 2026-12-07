// `@wardic/solid/three`'s drag and grips (S7; the Stage API rethink's Q11, Q15), on `TestStage` in Node, on
// both of Solid's builds.
//
// - S7: drag's code is fetched the first time a ward that drags is attached, and never by a scene whose
//   wards don't drag; the drag works once it has arrived. Given up front, `features: [stageDrag]`, it
//   works from the start, and the chunk isn't asked for.
// - S7: `createGrip(row)`: a press on a grip's child mesh starts its row's drag, and while the grip is on
//   show the row drags from its grips alone.
import { createGrip, createWard, stageDrag } from "@wardic/solid/three"
import type { Mesh } from "three"
import { describe, expect, it, vi } from "vitest"
import { later, meshOf, mounted, stageOf } from "./harness.tsx"

// How often drag's chunk was loaded: its module's own factory, run as it's first imported.
const loads = vi.hoisted(() => ({ count: 0 }))
vi.mock("../../src/three/drag.ts", async (original) => {
  loads.count++
  return await original()
})

type Frames = (n: number) => Promise<void>
type Pointing = ReturnType<typeof stageOf>["stage"]

/** A drag of `dx` pixels from `target`'s middle, a frame a move. */
const dragFrom = async (stage: Pointing, target: Mesh, frames: Frames, dx: number): Promise<void> => {
  stage.pointer.over(target)
  await frames(1)
  const { x, y } = stage.pointer.position()
  stage.pointer.down()
  await frames(1)
  for (let i = 1; i <= 4; i++) {
    stage.pointer.at(x + (dx * i) / 4, y)
    await frames(1)
  }
  stage.pointer.up()
  await frames(2)
}

/** A dynamic import's arrival: tasks until the chunk has loaded `wanted` times, for as long as two seconds, then a few more. */
const arrived = async (wanted = 0): Promise<void> => {
  const until = Date.now() + 2000
  while (loads.count < wanted && Date.now() < until) await later()
  for (let i = 0; i < 20; i++) await later()
}

describe("drag's code on first use (S7)", () => {
  it("S7: a scene whose wards don't drag fetches none of it", async () => {
    const { mesh, stage, frames } = stageOf()
    mounted(() => {
      stage.attach(mesh, createWard({ animate: { x: 1 } }))
    })
    await frames(4)
    await arrived()
    expect(loads.count).toBe(0)
  })

  it("S7: given up front, it drags from the start, and the chunk isn't asked for", async () => {
    const { mesh, stage, frames } = stageOf([stageDrag])
    mounted(() => {
      stage.attach(mesh, createWard({ drag: "x" }))
    })
    await frames(1)
    await dragFrom(stage, mesh, frames, 80)
    expect(mesh.position.x, "the drag moved it").toBeGreaterThan(0)
    expect(loads.count, "not fetched").toBe(0)
  })

  it("S7: fetched as a ward that drags is attached, once, and the drag works once it has arrived", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const other = meshOf()
    other.position.set(0, -3, 0)
    scene.add(other)
    mounted(() => {
      stage.attach(mesh, createWard({ drag: "x" }))
      stage.attach(other, createWard({ drag: "x" }))
    })
    await frames(1)
    await arrived(1)
    expect(loads.count, "fetched once for the two").toBe(1)
    // Its watch starts once the chunk has arrived, which nothing here is told of: a drag before then moves
    // nothing, so drag until one does, for a while.
    for (let tries = 0; tries < 25 && mesh.position.x === 0; tries++) {
      await arrived()
      await dragFrom(stage, mesh, frames, 80)
    }
    expect(mesh.position.x, "the drag moved it").toBeGreaterThan(0)
    expect(loads.count, "still fetched once").toBe(1)
  })
})

describe("a grip (S7)", () => {
  it("S7: a press on a grip's child mesh starts its row's drag, and the row drags from its grips alone", async () => {
    const { mesh, stage, frames } = stageOf([stageDrag])
    // A knob in front of the crate's top right corner: the grip's.
    const knob = meshOf()
    knob.scale.setScalar(0.3)
    knob.position.set(0.3, 0.3, 0.6)
    mesh.add(knob)
    mounted(() => {
      const crate = createWard({ drag: "x" })
      stage.attach(mesh, crate)
      stage.attach(knob, createWard(createGrip(crate)))
    })
    await frames(2)
    await dragFrom(stage, mesh, frames, 80)
    expect(mesh.position.x, "a press on the crate, off its grip, drags nothing").toBe(0)
    await dragFrom(stage, knob, frames, 80)
    expect(mesh.position.x, "a press on its grip drags the crate").toBeGreaterThan(0)
  })
})
