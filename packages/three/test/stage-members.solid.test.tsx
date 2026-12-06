// A scene's hooks as its Stage's members (the Stage round, Q1–Q24): on `TestStage`, in Node with no DOM.
//
// - SM3: a Stage hook ward's own type and events: its reads follow its Subject's gestures through the
//   scene's raycast, and a ward a hook shows (`show`, a list's row, a presence's value) tells its own
//   exits, `exitStart` as it starts to leave and `exitComplete` once it has gone.
import { TestStage } from "@wardic/three/solid"
import type { JSX } from "@solidjs/web"
import { type Accessor, children, createRenderEffect, createRoot, createSignal, flush } from "solid-js"
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"
import { afterEach, describe, expect, it } from "vitest"
import type { stageHooksOf as StageHooksOf, StageHookWard, StageRowWard } from "@wardic/solid/hooks/stage"
// The hooks over a Stage before they're its members (the round's step 2): their source at run time,
// typed by the package's declarations, which see three's Subjects (`tsconfig.test.json`'s `paths`).
import { stageHooksOf as stageHooksFrom } from "../../solid/src/hooks/stage.ts"

const stageHooksOf = stageHooksFrom as unknown as typeof StageHooksOf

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

/** Reads `value` where a renderer would, so a list's rows are made and kept as on the page. */
const rendered = <A,>(value: Accessor<A>): void => {
  createRenderEffect(
    () => value(),
    () => undefined,
  )
}

/** `body` run in a component, mounted. */
const mounted = (body: () => void): void => {
  const Hooks = () => {
    body()
    return null
  }
  mountTree(() => <Hooks />)
}

const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
/** 0.2 s: twelve frames. */
const LINEAR = { type: "tween", duration: 0.2, ease: "linear" } as const
const meshOf = () => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())

const stageOf = () => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
  camera.position.set(0, 0, 8)
  camera.updateMatrixWorld()
  const mesh = meshOf()
  scene.add(mesh)
  const stage = TestStage.make({ scene, camera, size: { width: 800, height: 600 } })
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
  return { scene, mesh, stage, frames, hooks: stageHooksOf(stage) }
}

/** The names `ward` tells of its exits, in order, from now on. */
const exitsTold = (ward: StageHookWard): ReadonlyArray<string> => {
  const told: Array<string> = []
  void ward.next("exitStart").then(() => told.push("exitStart"))
  void ward.next("exitComplete").then(() => told.push("exitComplete"))
  return told
}

describe("a Stage hook ward's own type and events (SM3)", () => {
  it("SM3: its reads follow its Subject's gestures through the scene's raycast", async () => {
    const { mesh, stage, frames, hooks } = stageOf()
    let crate!: StageHookWard
    mounted(() => {
      crate = hooks.createWard(mesh, { animate: { x: 1 }, transition: LINEAR })
      // Read where it's tracked, as an app renders it: its first read is at rest.
      rendered(crate.animating)
    })
    await frames(1)
    expect(crate.animating(), "on its way to its `animate`").toBe(true)
    expect([crate.hovering(), crate.pressing(), crate.dragging()]).toEqual([false, false, false])
    await frames(14)
    expect(crate.animating(), "landed").toBe(false)
    stage.pointer.over(mesh)
    await frames(1)
    expect(crate.hovering(), "the pointer over its mesh").toBe(true)
    stage.pointer.down()
    await frames(1)
    expect(crate.pressing(), "pressed").toBe(true)
    stage.pointer.up()
    await frames(1)
    expect(crate.pressing(), "released").toBe(false)
    stage.pointer.leave()
    await frames(1)
    expect(crate.hovering(), "the pointer gone").toBe(false)
  })

  it("SM3: a `show` ward tells its exit's start as it's hidden, and its end once it has gone", async () => {
    const { mesh, frames, hooks } = stageOf()
    const [open, setOpen] = createSignal(true)
    let crate!: StageHookWard
    mounted(() => {
      crate = hooks.createWard(mesh, { show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
    })
    await frames(14)
    const told = exitsTold(crate)
    setOpen(false)
    await frames(3)
    expect(told, "on its way out").toEqual(["exitStart"])
    expect(crate.exiting()).toBe(true)
    expect(mesh.position.x, "leaving for its exit").toBeLessThan(1)
    await frames(14)
    expect(told).toEqual(["exitStart", "exitComplete"])
    expect(crate.mounted()).toBe(false)
  })

  it("SM3: a list's row tells its exits as its item is taken out", async () => {
    const { scene, frames, hooks } = stageOf()
    const first = meshOf()
    const second = meshOf()
    scene.add(first, second)
    const [list, setList] = createSignal<ReadonlyArray<Mesh>>([first, second])
    let rows!: Accessor<ReadonlyArray<StageRowWard<Mesh>>>
    mounted(() => {
      rows = hooks.createWards(list, (row) => ({ subject: row.item }), { initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
      rendered(rows)
    })
    await frames(14)
    const leaving = rows()[1] as StageRowWard<Mesh>
    const told = exitsTold(leaving)
    setList([first])
    await frames(3)
    expect(told, "on its way out").toEqual(["exitStart"])
    await frames(14)
    expect(told).toEqual(["exitStart", "exitComplete"])
    expect(rows().map((row) => row.item)).toEqual([first])
  })

  it("SM3: a presence's value tells its exits as the next one takes its place", async () => {
    const { mesh, frames, hooks } = stageOf()
    const [value, setValue] = createSignal<"one" | "two">("one")
    let current!: Accessor<StageRowWard<"one" | "two"> | undefined>
    mounted(() => {
      current = hooks.createPresence(value, { subject: mesh, initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
      rendered(current)
    })
    await frames(14)
    const one = current() as StageRowWard<"one" | "two">
    const told = exitsTold(one)
    setValue("two")
    await frames(3)
    expect(told, "on its way out").toEqual(["exitStart"])
    await frames(14)
    expect(told).toEqual(["exitStart", "exitComplete"])
    expect(current()?.item, "the next one there").toBe("two")
  })
})
