// `@wardic/solid/three`'s Frame effects (S5; the Stage API rethink's Q7, Q25) and `animate` (Q8), on
// `TestStage` in Node, on both of Solid's builds.
//
// - S5: a Frame effect runs on the Stage of the ward it reads: by the ward's own accessor, by a compute
//   that reads one, its state's too (`hovering()`), or on the Stage named first; one that reads no ward
//   throws, a compute's own throw its own; one whose wards are on two Stages throws at the attach that
//   makes it so, whichever comes last, leaving its ward as an attach does; one whose owner ended before
//   its ward was attached is never made.
// - S5: a Stage's Frame effects run in the order they were made: one ward's, made before its attach or
//   after; and two wards', whichever was attached first.
// - S5: `animate` takes a sequence whose steps are wards, and refuses anything that isn't one.
import { animate, createFrameEffect, createWard, type StageWard } from "@wardic/solid/three"
import { createRoot, createSignal } from "solid-js"
import type { Mesh } from "three"
import { describe, expect, it } from "vitest"
import { allowDiagnostic } from "../diagnostics.ts"
import { coded, LINEAR, meshOf, mounted, stageOf } from "./harness.tsx"

/** A pan on `mesh`: down, a move and a frame, then the last move and the release with no frame between. */
const quickPan = async (stage: ReturnType<typeof stageOf>["stage"], mesh: Mesh, frames: (n: number) => Promise<void>): Promise<void> => {
  stage.pointer.over(mesh)
  stage.pointer.down()
  const from = stage.pointer.position()
  stage.pointer.at(from.x + 40, from.y)
  await frames(1)
  stage.pointer.at(from.x + 80, from.y)
  stage.pointer.up()
  await frames(1)
}

describe("a Frame effect's Stage (S5)", () => {
  it("S5: a compute that reads a ward runs on its Stage; one named its Stage runs there; one that reads none throws", async () => {
    allowDiagnostic("WARDIC_FRAME_EFFECT_WITHOUT_STAGE", "the test makes a Frame effect that reads no ward, to hear it refused")
    const { mesh, stage, frames } = stageOf()
    const seen: Array<number> = []
    const [speed, setSpeed] = createSignal(1)
    const speeds: Array<number> = []
    mounted(() => {
      const crate = createWard({ initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
      createFrameEffect(
        () => (crate.read("x")() as number) * 2,
        (doubled) => void seen.push(doubled),
      )
      createFrameEffect(stage, speed, (now) => void speeds.push(now))
      expect(() => createFrameEffect(speed, () => undefined), "no ward read").toThrow(/read no ward/)
      stage.attach(crate, mesh)
    })
    await frames(14)
    expect(seen.at(-1), "the compute followed the ward on its Stage").toBeCloseTo(2)
    setSpeed(3)
    await frames(2)
    expect(speeds).toEqual([1, 3])
  })

  it("S5: a compute that reads wards of two Stages throws as it's bound", () => {
    allowDiagnostic("WARDIC_FRAME_EFFECT_TWO_STAGES", "the test reads wards of two Stages in one Frame effect, to hear it refused")
    const first = stageOf()
    const second = stageOf()
    mounted(() => {
      const a = createWard({ animate: { x: 1 } })
      const b = createWard({ animate: { x: 1 } })
      second.stage.attach(b, second.mesh)
      createFrameEffect(
        () => (a.read("x")() as number) + (b.read("x")() as number),
        () => undefined,
      )
      expect(() => first.stage.attach(a, first.mesh)).toThrow(coded("WARDIC_FRAME_EFFECT_TWO_STAGES", /two Stages/))
    })
  })

  it("S5: the same, whichever of its wards is attached last", () => {
    allowDiagnostic("WARDIC_FRAME_EFFECT_TWO_STAGES", "the test reads wards of two Stages in one Frame effect, to hear it refused")
    const first = stageOf()
    const second = stageOf()
    mounted(() => {
      const a = createWard({ animate: { x: 1 } })
      const b = createWard({ animate: { x: 1 } })
      createFrameEffect(
        () => (a.read("x")() as number) + (b.read("x")() as number),
        () => undefined,
      )
      // The ward it read first is attached first, and the other to another Stage after it.
      first.stage.attach(a, first.mesh)
      expect(() => second.stage.attach(b, second.mesh)).toThrow(/two Stages/)
    })
  })

  it("S5: a bind that throws leaves its ward as it was: its other Frame effects are made, and its attach still ends with its owner", async () => {
    allowDiagnostic("WARDIC_FRAME_EFFECT_TWO_STAGES", "the test reads wards of two Stages in one Frame effect, to see what its throw leaves")
    const first = stageOf()
    const second = stageOf()
    const ran: Array<number> = []
    let a!: StageWard
    mounted(() => {
      a = createWard({ initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
      const b = createWard({ animate: { x: 1 } })
      second.stage.attach(b, second.mesh)
      createFrameEffect(
        () => (a.read("x")() as number) + (b.read("x")() as number),
        () => undefined,
      )
      createFrameEffect(a.read("x"), (x) => void ran.push(x as number))
    })
    const end = createRoot((dispose) => {
      expect(() => first.stage.attach(a, first.mesh)).toThrow(/two Stages/)
      return dispose
    })
    await first.frames(14)
    expect(ran.at(-1), "the Frame effect made after the one that threw runs").toBeCloseTo(1)
    end()
    createRoot((dispose) => {
      expect(() => first.stage.attach(a, first.mesh), "attached again once its owner has ended").not.toThrow()
      return dispose
    })
  })

  it("S5: a ward's state read counts as reading it: a compute over `hovering()` runs on its Stage", async () => {
    const { mesh, stage, frames } = stageOf()
    const seen: Array<boolean> = []
    mounted(() => {
      const crate = createWard({ whileHover: { scale: 1.2 } })
      createFrameEffect(
        () => crate.hovering(),
        (now) => void seen.push(now),
      )
      stage.attach(crate, mesh)
    })
    await frames(2)
    stage.pointer.over(mesh)
    await frames(2)
    expect(seen.at(-1)).toBe(true)
  })

  it("S5: a compute that throws before it reads a ward throws its own error, not the one for reading none", () => {
    mounted(() => {
      expect(() =>
        createFrameEffect(
          () => {
            throw new Error("the app's own")
          },
          () => undefined,
        ),
      ).toThrow(/the app's own/)
    })
  })

  it("S5: one whose owner ended before its ward was attached is never made", async () => {
    const { mesh, stage, frames } = stageOf()
    const ran: Array<number> = []
    let crate!: StageWard
    mounted(() => {
      crate = createWard({ initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
    })
    createRoot((dispose) => {
      createFrameEffect(crate.read("x"), (x) => void ran.push(x as number))
      dispose()
    })
    createRoot(() => stage.attach(crate, mesh))
    await frames(14)
    expect(mesh.position.x, "the ward ran").toBeCloseTo(1)
    expect(ran, "the ended Frame effect didn't").toEqual([])
  })
})

describe("a Stage's Frame effects run in the order they were made (S5)", () => {
  it("S5: one ward's, made before its attach: the last move's apply before the end's, in one frame", async () => {
    const { mesh, stage, frames } = stageOf()
    const ran: Array<string> = []
    mounted(() => {
      const dial = createWard({ animate: { x: 0 } })
      createFrameEffect(dial.when("pan"), (pan) => void ran.push(`pan ${pan.offset.x}`))
      createFrameEffect(dial.when("panEnd"), () => void ran.push("panEnd"))
      stage.attach(dial, mesh)
    })
    await frames(1)
    await quickPan(stage, mesh, frames)
    expect(ran).toEqual(["pan 40", "pan 80", "panEnd"])
  })

  it("S5: one ward's, made after its attach, the same", async () => {
    const { mesh, stage, frames } = stageOf()
    const ran: Array<string> = []
    mounted(() => {
      const dial = createWard({ animate: { x: 0 } })
      stage.attach(dial, mesh)
      createFrameEffect(dial.when("pan"), (pan) => void ran.push(`pan ${pan.offset.x}`))
      createFrameEffect(dial.when("panEnd"), () => void ran.push("panEnd"))
    })
    await frames(1)
    await quickPan(stage, mesh, frames)
    expect(ran).toEqual(["pan 40", "pan 80", "panEnd"])
  })

  it("S5: two wards', in the order made, whichever ward was attached first", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const other = meshOf()
    other.position.set(0, -3, 0)
    scene.add(other)
    const ran: Array<string> = []
    const [tick, setTick] = createSignal(0)
    mounted(() => {
      const a = createWard({ animate: { x: 0 } })
      const b = createWard({ animate: { x: 0 } })
      // Made: a's, then b's, then a's again. Attached: b first.
      createFrameEffect(
        () => [a.stage(), tick()] as const,
        () => void ran.push("a first"),
      )
      createFrameEffect(
        () => [b.stage(), tick()] as const,
        () => void ran.push("b second"),
      )
      createFrameEffect(
        () => [a.stage(), tick()] as const,
        () => void ran.push("a third"),
      )
      stage.attach(b, other)
      stage.attach(a, mesh)
    })
    await frames(2)
    ran.length = 0
    setTick(1)
    await frames(1)
    expect(ran, "one frame runs them as they were made").toEqual(["a first", "b second", "a third"])
  })
})

describe("animate takes wards (S5)", () => {
  it("S5: a sequence whose steps are wards plays them in turn", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const other = meshOf()
    scene.add(other)
    mounted(() => {
      const a = createWard()
      const b = createWard()
      stage.attach(a, mesh)
      stage.attach(b, other)
      void animate([
        [a, { x: 1 }, LINEAR],
        [b, { y: 1 }, LINEAR],
      ])
    })
    await frames(14)
    expect(mesh.position.x, "the first step ran").toBeCloseTo(1)
    expect(other.position.y, "the second waits for it").toBeLessThan(0.3)
    await frames(14)
    expect(other.position.y).toBeCloseTo(1)
  })

  it("S5: a step that isn't a ward is refused: a raw mesh, alone or beside a ward", () => {
    allowDiagnostic("WARDIC_NOT_A_SCENE_WARD", "the test runs a raw mesh, to hear it refused")
    const { scene, mesh, stage } = stageOf()
    const other = meshOf()
    scene.add(other)
    mounted(() => {
      const a = createWard()
      stage.attach(a, mesh)
      expect(() => animate([[other, { y: 1 }, LINEAR]] as never)).toThrow(/give it a ward/)
      expect(() =>
        animate([
          [a, { x: 1 }, LINEAR],
          [other, { y: 1 }, LINEAR],
        ] as never),
      ).toThrow(/give it a ward/)
      expect(() => animate(other as never, { y: 1 })).toThrow(coded("WARDIC_NOT_A_SCENE_WARD", /give it a ward/))
    })
  })
})
