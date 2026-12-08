// `@wardic/solid/three`'s drag and grips (S7; the Stage API rethink's Q11, Q15), on `TestStage` in Node, on
// both of Solid's builds.
//
// - S7: a ward given `drag` drags on a Stage given `stageDrag`, from the start. On one given none, the
//   attach says so in development, naming the feature.
// - S7: `createGrip(row)`: a press on a grip's child mesh starts its row's drag, and while the grip is on
//   show the row drags from its grips alone.
import { createGrip, createWard, stageDrag } from "@wardic/solid/three"
import { DEV, Errored } from "solid-js"
import type { Mesh } from "three"
import { describe, expect, it } from "vitest"
import { allowDiagnostic } from "../diagnostics.ts"
import { coded, meshOf, mounted, mountTree, stageOf } from "./harness.tsx"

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

describe("a ward that drags (S7)", () => {
  it("S7: on a Stage given `stageDrag`, it drags from the start", async () => {
    const { mesh, stage, frames } = stageOf([stageDrag])
    mounted(() => {
      stage.attach(createWard({ drag: "x" }), mesh)
    })
    await frames(1)
    await dragFrom(stage, mesh, frames, 80)
    expect(mesh.position.x, "the drag moved it").toBeGreaterThan(0)
  })

  it("S7: on a Stage given none, its attach says so in development, naming the feature", () => {
    allowDiagnostic("WARDIC_STAGE_DRAG_NOT_GIVEN", "the test attaches a ward that drags on a Stage with no drag, to hear it refused")
    const { mesh, stage } = stageOf()
    let said: unknown
    mounted(() => {
      try {
        stage.attach(createWard({ drag: "x" }), mesh)
      } catch (error) {
        said = error
      }
    })
    // Development's word alone: a production build drags nothing, and says nothing.
    if (DEV) expect(String(said)).toMatch(/\[WARDIC_STAGE_DRAG_NOT_GIVEN\].*features: \[stageDrag\]/)
    else expect(said).toBeUndefined()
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
      stage.attach(crate, mesh)
      stage.attach(createWard(createGrip(crate)), knob)
    })
    await frames(2)
    await dragFrom(stage, mesh, frames, 80)
    expect(mesh.position.x, "a press on the crate, off its grip, drags nothing").toBe(0)
    await dragFrom(stage, knob, frames, 80)
    expect(mesh.position.x, "a press on its grip drags the crate").toBeGreaterThan(0)
  })

  it("S7: a grip shown before its row is attached is refused, naming the order", async () => {
    allowDiagnostic("WARDIC_GRIP_ROW_NOT_ATTACHED", "the test attaches a grip before its row, to hear it refused")
    const { mesh, stage, frames } = stageOf([stageDrag])
    const knob = meshOf()
    mesh.add(knob)
    let caught = ""
    // Its `ref` runs in an effect, so what it throws is its boundary's to catch.
    const Grip = () => {
      const crate = createWard({ drag: "x" })
      stage.attach(createWard(createGrip(crate)), knob)
      return null
    }
    mountTree(() => (
      <Errored
        fallback={(err) => {
          caught = String((err() as Error).message)
          return null
        }}
      >
        <Grip />
      </Errored>
    ))
    await frames(2)
    expect(caught).toMatch(coded("WARDIC_GRIP_ROW_NOT_ATTACHED", /Attach the row before its grips/))
  })
})
