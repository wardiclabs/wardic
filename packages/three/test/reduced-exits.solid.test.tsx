// A leave on a Stage under reduced motion (#1108, ADR-0029 *Amendment (#1108)*), on `TestStage` in Node with
// no DOM: its Positional keys hold where they are while the rest of its exit plays, and land as the rest
// lands. They landed at its first frame, as every run's do (Motion's rule): an exit to `{ x: -1, opacity: 0 }`
// jumped to -1, then faded there.
//
// - RXS1: a Stage hook ward hidden by its `show`: `x` stays while its opacity fades, then it's gone.
// - RXS2: a Scene object whose owner ends: `x` stays while its opacity fades, then it leaves the scene.
import { WardicStage } from "@wardic/solid"
import { createSceneObject, TestStage } from "@wardic/three/solid"
import type { JSX } from "@solidjs/web"
import { children, createRenderEffect, createRoot, createSignal, flush, Show } from "solid-js"
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"
import { afterEach, describe, expect, it } from "vitest"

const disposers: Array<() => void> = []
/** What a renderer does with the tree: read it inside a root, tracked. */
const mountTree = (tree: () => JSX.Element): void =>
  createRoot((dispose) => {
    const resolved = children(tree)
    createRenderEffect(
      () => resolved(),
      () => undefined,
    )
    disposers.push(dispose)
  })
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
})

const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
/** 0.2 s: twelve frames. */
const LINEAR = { type: "tween", duration: 0.2, ease: "linear" } as const
const meshOf = () => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ transparent: true }))

/** A scene with a mesh in it, on a `TestStage` under reduced motion. */
const stageOf = () => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
  camera.position.set(0, 0, 8)
  camera.updateMatrixWorld()
  const mesh = meshOf()
  const stage = TestStage.make({ scene, camera, size: { width: 800, height: 600 }, reducedMotion: "always" })
  disposers.push(() => stage.dispose())
  /** `n` frames of the Host loop, Solid's updates applied before each, and the promises they settle after. */
  const frames = async (n: number): Promise<void> => {
    flush()
    await later()
    for (let i = 0; i < n; i++) {
      flush()
      stage.frame()
    }
    flush()
    await later()
  }
  /** `x` and opacity, each frame of the next `n`. */
  const drawn = async (n: number): Promise<ReadonlyArray<{ readonly x: number; readonly opacity: number; readonly on: boolean }>> => {
    const seen: Array<{ readonly x: number; readonly opacity: number; readonly on: boolean }> = []
    flush()
    await later()
    for (let i = 0; i < n; i++) {
      flush()
      stage.frame()
      seen.push({ x: mesh.position.x, opacity: (mesh.material as MeshBasicMaterial).opacity, on: mesh.parent !== null })
    }
    return seen
  }
  return { scene, mesh, stage, frames, drawn }
}

describe("under reduced motion, a leave on a Stage holds its positional keys", () => {
  it("RXS1: a Stage hook ward hidden by its show: x stays while its opacity fades", async () => {
    const { scene, mesh, stage, frames, drawn } = stageOf()
    scene.add(mesh)
    const [open, setOpen] = createSignal(true)
    const Crate = () => {
      stage.createWard(mesh, { show: open, initial: { x: 1, opacity: 0 }, animate: { x: 1, opacity: 1 }, exit: { x: -1, opacity: 0 }, transition: LINEAR })
      return null
    }
    mountTree(() => <Crate />)
    await frames(14)
    expect(mesh.material.opacity, "shown").toBeCloseTo(1, 3)
    setOpen(false)
    const seen = await drawn(16)
    const visible = seen.filter((frame) => frame.opacity > 0.01)
    expect(visible.some((frame) => frame.opacity < 0.8), "the fade played").toBe(true)
    expect(visible.map((frame) => frame.x), "x held where it stood").toEqual(visible.map(() => 1))
  })

  it("RXS2: a Scene object whose owner ends: x stays while its opacity fades, then it leaves", async () => {
    const { scene, mesh, stage, frames, drawn } = stageOf()
    const Card = () => createSceneObject(mesh, { initial: { x: 2, opacity: 0 }, animate: { x: 2, opacity: 1 }, exit: { x: 0, opacity: 0 }, transition: LINEAR }).held
    const [shown, setShown] = createSignal(true)
    mountTree(() => (
      <WardicStage value={stage}>
        <Show when={shown()}>
          <Card />
        </Show>
      </WardicStage>
    ))
    await frames(14)
    expect(mesh.parent, "in the scene").toBe(scene)
    expect(mesh.material.opacity, "shown").toBeCloseTo(1, 3)
    setShown(false)
    const seen = await drawn(16)
    const visible = seen.filter((frame) => frame.on && frame.opacity > 0.01)
    expect(visible.some((frame) => frame.opacity < 0.8), "the fade played").toBe(true)
    expect(visible.map((frame) => frame.x), "x held where it stood").toEqual(visible.map(() => 2))
    expect(seen.at(-1)?.on, "it left the scene once it faded").toBe(false)
  })
})
