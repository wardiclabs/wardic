// `@wardic/solid/three`'s Stage, its host (#885's PR 1; ADR-0073 decisions 11–13, *Amendment (#885)* Q2–Q4;
// the Stage API rethink's step 7, which moved it here from `@wardic/three/solid`), in Node with no DOM:
// `createStage` over a stand-in renderer, wards attached. On both of Solid's builds.
//
// - CS1: `frameloop: "always"` renders every frame, after Wardic's frame; a ward attached moves a mesh,
//   colours in three's linear light included.
// - CS2: `frameloop: "demand"` renders its first frame, then only while something moves or after `invalidate()`.
// - CS3: a renderer factory is called once the page has settled, and an input watched before then connects
//   as the canvas is made. `canvas()` is its renderer's, once that's made.
// - CS4: `{ wardic: made }` adopts a runtime: a ward attached runs on it, and the Stage runs no loop of its own.
// - CS5: the Stage ends with its owner: the loop stops and the runtime is disposed.
// - CS7: under a `<WardicStage>`, `@wardic/solid`'s own `ward(mesh, config)` and `createHover(mesh)`, the
//   main entry's 2.x forms, find a wards-first Stage and run on it.
// - CS8: an accessor Subject's colour is split on the Subject it gives, read untracked: no Solid diagnostic
//   (the development build's gate).
// - CS9: demand draws the frame a Frame effect applies in, with nothing moving: an app's own write to the
//   scene from a signal.
// - CS10: a ward whose key can't be written is an error naming it, and a ward after it still moves (#968).
// - CS11: an imperative call refused at the call takes nothing from a ward (#973).
// - CS12: the Stage's end takes each Subject that joined the scene out of it, an exit in flight or not, one
//   whose leave throws reported, and the rest of its end still runs (#979, #981).
// - CS13: a render that throws is reported once until one draws, and the loop goes on (#979).
import * as InputSource from "@wardic/core/InputSource"
import { createHover, ward as pageWard } from "@wardic/solid"
import { createFrameEffect, createStage, createWard, type ThreeStage, WardicStage } from "@wardic/solid/three"
import * as WardicThree from "@wardic/three/WardicThree"
import { createSignal, Errored, flush } from "solid-js"
import { BoxGeometry, Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"
import { describe, expect, it } from "vitest"
import { reportsDuring } from "../../../object/test/reports.ts"
import { lateInput } from "../../src/three/host.ts"
import { later, mounted, mountTree, stageOf } from "./harness.tsx"

/**
 * A renderer standing in for three's: a canvas that hears nothing, its loop the test's to run, its renders
 * counted. `onRender` runs as each render does, as three calls an object's `onBeforeRender` there.
 */
const standIn = (onRender: () => void = () => undefined) => {
  let removed = 0
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    remove: () => {
      removed++
    },
    parentElement: null,
  })
  let loop: ((time: number) => void) | null = null
  let renders = 0
  let time = 0
  const renderer = {
    domElement: canvas as unknown as HTMLCanvasElement,
    setSize: () => undefined,
    setAnimationLoop: (callback: ((time: number) => void) | null) => {
      loop = callback
    },
    render: () => {
      onRender()
      renders++
    },
  }
  return {
    renderer,
    renders: () => renders,
    running: () => loop !== null,
    removed: () => removed,
    /** `n` frames of the loop, Solid's updates applied before each, a task waited first for a run to start. */
    frames: async (n: number): Promise<void> => {
      flush()
      await later()
      for (let i = 0; i < n; i++) {
        flush()
        time += 1000 / 60
        loop?.(time)
      }
      flush()
    },
  }
}

const meshOf = (): Mesh<BoxGeometry, MeshBasicMaterial> => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())

const sceneOf = () => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
  camera.position.set(0, 0, 8)
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: "#ff0000" }))
  scene.add(mesh)
  return { scene, camera, mesh }
}

const LINEAR = { type: "tween", duration: 0.2, ease: "linear" } as const

describe("@wardic/solid/three's Stage, its host (#885's PR 1)", () => {
  it("CS1: always renders every frame; a ward attached moves a mesh, its colour in linear light", async () => {
    const { scene, camera, mesh } = sceneOf()
    const stand = standIn()
    mounted(() => {
      const stage = createStage({ renderer: stand.renderer, scene, camera })
      stage.attach(createWard({ initial: { x: 0 }, animate: { x: 2, color: "#0000ff" }, transition: LINEAR }), mesh)
    })
    await stand.frames(3)
    expect(stand.renders()).toBe(3)
    await stand.frames(20)
    expect(mesh.position.x).toBeCloseTo(2, 5)
    expect(mesh.material.color.getHex()).toBe(new Color("#0000ff").getHex())
  })

  it("CS2: demand renders its first frame, then only while something moves or after invalidate()", async () => {
    const { scene, camera, mesh } = sceneOf()
    const stand = standIn()
    let stage!: ThreeStage
    mounted(() => {
      stage = createStage({ renderer: stand.renderer, scene, camera, frameloop: "demand" })
    })
    await stand.frames(5)
    expect(stand.renders(), "the first frame alone").toBe(1)
    stage.invalidate()
    await stand.frames(5)
    expect(stand.renders(), "and one after invalidate()").toBe(2)
    void stage.wardic!.animate(mesh, { x: 1 }, LINEAR)
    await stand.frames(20)
    const moving = stand.renders()
    expect(moving, "a frame for each it moved").toBeGreaterThan(8)
    await stand.frames(10)
    expect(stand.renders(), "none once it's landed").toBe(moving)
  })

  it("CS9: demand draws the frame a Frame effect applies in, with nothing moving", async () => {
    const { scene, camera, mesh } = sceneOf()
    const stand = standIn()
    const [turn, setTurn] = createSignal(0)
    let drawnBefore = -1
    mounted(() => {
      const stage = createStage({ renderer: stand.renderer, scene, camera, frameloop: "demand" })
      createFrameEffect(stage, turn, (degrees) => {
        mesh.rotation.z = degrees
        drawnBefore = stand.renders()
      })
    })
    await stand.frames(5)
    expect(stand.renders(), "the first frame alone").toBe(1)
    setTurn(30)
    await stand.frames(5)
    expect(mesh.rotation.z).toBe(30)
    expect(stand.renders(), "the frame it applied in, drawn after its apply").toBe(drawnBefore + 1)
    expect(stand.renders()).toBe(2)
  })

  it("CS3: a renderer factory is made once the page has settled; an input watched before then connects", async () => {
    const source = lateInput()
    const heard: Array<string> = []
    const stop = source.source.pointer("crate")((event) => void heard.push(event.type), () => undefined)
    const cancelled = source.source.pointer("crate")((event) => void heard.push(`cancelled ${event.type}`), () => undefined)
    cancelled()
    let emit: ((event: InputSource.PointerLikeEvent) => void) | undefined
    source.attach({
      pointer: () => (next) => {
        emit = next
        return () => undefined
      },
      keyboard: () => () => () => undefined,
      focus: () => () => () => undefined,
      adoptPointer: () => ({ _tag: "None" }) as never,
    })
    emit?.(InputSource.makePointerLikeEvent({ type: "enter" }))
    expect(heard).toEqual(["enter"])
    stop()

    const { scene, camera } = sceneOf()
    const stand = standIn()
    let made = 0
    let stage!: ThreeStage
    mounted(() => {
      stage = createStage({
        renderer: () => {
          made++
          return stand.renderer
        },
        scene,
        camera,
      })
    })
    expect(made, "not while rendering").toBe(0)
    expect(stage.canvas(), "no canvas before its renderer").toBeUndefined()
    await stand.frames(1)
    expect(made, "once settled").toBe(1)
    expect(stand.running()).toBe(true)
    expect(stage.canvas(), "its renderer's canvas").toBe(stand.renderer.domElement)
  })

  it("CS4: { wardic: made } adopts a runtime: a ward attached runs on it, and the Stage runs no loop", async () => {
    const { mesh } = sceneOf()
    const made = WardicThree.make()
    let stage!: ThreeStage
    mounted(() => {
      stage = createStage({ wardic: made })
      stage.attach(createWard({ animate: { x: 3 }, transition: LINEAR }), mesh)
    })
    expect(stage.wardic).toBe(made)
    expect([stage.scene(), stage.camera(), stage.canvas()], "it has no view of its own").toEqual([undefined, undefined, undefined])
    flush()
    await later()
    for (let t = 16; t < 600; t += 16) made.frame(t)
    expect(mesh.position.x).toBeCloseTo(3, 5)
  })

  it("CS5: the Stage ends with its owner: its loop stops and its runtime is disposed", async () => {
    const { scene, camera, mesh } = sceneOf()
    const stand = standIn()
    let stage!: ThreeStage
    const dispose = mounted(() => {
      stage = createStage({ renderer: stand.renderer, scene, camera })
    })
    await stand.frames(2)
    expect(stand.running()).toBe(true)
    const moving = stage.wardic!.animate(mesh, { x: 8 }, { type: "tween", duration: 5, ease: "linear" })
    await stand.frames(2)
    expect(moving.state).toBe("running")
    dispose()
    expect(stand.running()).toBe(false)
    expect(stand.removed(), "its canvas taken off the page").toBe(1)
    expect(moving.state, "the runtime disposed").not.toBe("running")
  })

  it("CS8: an accessor Subject's colour is split on the Subject it gives", async () => {
    const { scene, camera, mesh } = sceneOf()
    const stand = standIn()
    const subject = (): typeof mesh | undefined => mesh
    mounted(() => {
      const stage = createStage({ renderer: stand.renderer, scene, camera })
      stage.attach(createWard({ animate: { color: "#0000ff" }, transition: LINEAR }), subject)
    })
    await stand.frames(20)
    expect(mesh.material.color.getHex()).toBe(new Color("#0000ff").getHex())
  })

  it("CS10: a ward whose key can't be written is an error naming it, and a ward after it still moves (#968)", async () => {
    const { mesh } = sceneOf()
    const other = meshOf()
    const made = WardicThree.make()
    const said: Array<string> = []
    const log = console.log
    console.log = (...args: Array<unknown>) => void said.push(args.map(String).join(" "))
    let caught = ""
    try {
      let stage!: ThreeStage
      // The mesh's `id` first: before #968, its write threw each frame and the flush stopped there.
      const Stuck = () => {
        stage.attach(createWard({ animate: { id: 5 } as never, transition: LINEAR }), mesh)
        return null
      }
      const Crate = () => {
        stage.attach(createWard({ animate: { x: 3 }, transition: LINEAR }), other)
        return null
      }
      mountTree(() => {
        stage = createStage({ wardic: made })
        return (
          <>
            <Errored
              fallback={(err) => {
                caught = String((err() as Error).message)
                return null
              }}
            >
              <Stuck />
            </Errored>
            <Crate />
          </>
        )
      })
      flush()
      await later()
      for (let t = 16; t < 600; t += 16) made.frame(t)
    } finally {
      console.log = log
    }
    expect(caught).toMatch(/a Mesh's "id" can't be written/)
    expect(other.position.x).toBeCloseTo(3, 5)
    expect(said.filter((line) => line.includes("a flush failed"))).toEqual([])
  })

  it("CS11: an imperative call refused at the call takes nothing from a ward: its own animation of the mesh lands (#973)", async () => {
    const { mesh } = sceneOf()
    const made = WardicThree.make()
    mounted(() => {
      const stage = createStage({ wardic: made })
      stage.attach(createWard({ initial: { x: 0 }, animate: { x: 3 }, transition: { type: "tween", duration: 0.5, ease: "linear" } }), mesh)
    })
    flush()
    await later()
    let time = 0
    for (; time < 160; time += 16) made.frame(time)
    const mid = mesh.position.x
    expect(mid, "the ward's own animation mid-flight").toBeGreaterThan(0.2)
    expect(mid).toBeLessThan(2.8)
    // Its `x` before `id`, which three can't write: the call takes `x` from the ward before it's refused, unless it reads first.
    expect(() => made.animate(mesh, { x: 1, id: 5 } as never)).toThrow(/a Mesh's "id" can't be written/)
    for (; time < 1200; time += 16) made.frame(time)
    expect(mesh.position.x).toBeCloseTo(3, 5)
  })

  it("CS12: the Stage's end takes each joined Subject out, one whose leave throws reported, and its cleanup still runs: the loop, the canvas, the runtime (#979, #981)", async () => {
    const { scene, camera } = sceneOf()
    const stand = standIn()
    const first = meshOf()
    const second = meshOf()
    const other = meshOf()
    scene.add(other)
    first.addEventListener("removed", () => {
      throw new Error("its removed listener broke")
    })
    const slow = { type: "tween", duration: 5, ease: "linear" } as const
    const [firstShown, setFirstShown] = createSignal(true)
    const [secondShown, setSecondShown] = createSignal(true)
    let stage!: ThreeStage
    const dispose = mounted(() => {
      stage = createStage({ renderer: stand.renderer, scene, camera })
      stage.attach(createWard({ show: firstShown, animate: { x: 1 }, exit: { x: 0 }, transition: slow }), first, { parent: scene })
      stage.attach(createWard({ show: secondShown, animate: { x: 1 }, exit: { x: 0 }, transition: slow }), second, { parent: scene })
    })
    await stand.frames(2)
    setFirstShown(false)
    await stand.frames(2)
    setSecondShown(false)
    await stand.frames(2)
    expect([first.parent, second.parent], "exiting").toEqual([scene, scene])
    const moving = stage.wardic!.animate(other, { x: 8 }, slow)
    await stand.frames(2)
    expect(moving.state).toBe("running")
    // Before #979, the first leave's throw ended the cleanup there.
    const reports = await reportsDuring(dispose)
    expect(second.parent).toBeNull()
    expect(stand.running()).toBe(false)
    expect(stand.removed()).toBe(1)
    expect(moving.state, "the runtime disposed").not.toBe("running")
    expect(reports).toEqual(["wardic.stage: a Subject's leave failed"])
  })

  it("CS13: a render that throws, an object's onBeforeRender, is reported once until one draws, and the loop goes on: a ward still moves (#979)", async () => {
    const { scene, camera, mesh } = sceneOf()
    const broken = { on: true }
    mesh.onBeforeRender = () => {
      if (broken.on) throw new Error("its onBeforeRender broke")
    }
    const stand = standIn(() => scene.traverse((object) => object.onBeforeRender(undefined as never, scene, camera, undefined as never, undefined as never, undefined as never)))
    mounted(() => {
      const stage = createStage({ renderer: stand.renderer, scene, camera })
      stage.attach(createWard({ initial: { x: 0 }, animate: { x: 2 }, transition: LINEAR }), mesh)
    })
    const reports = await reportsDuring(async () => {
      // Before #979, each frame's render threw out of the loop.
      await stand.frames(20)
      expect(mesh.position.x).toBeCloseTo(2, 5)
      expect(stand.renders()).toBe(0)
      broken.on = false
      await stand.frames(2)
      expect(stand.renders()).toBe(2)
      // Broken again once a render drew: reported again.
      broken.on = true
      await stand.frames(3)
    })
    expect(reports).toEqual(["wardic.stage: a render failed", "wardic.stage: a render failed"])
  })

  it("CS7: under a <WardicStage>, `@wardic/solid`'s own `ward(mesh, config)` and `createHover(mesh)` find a wards-first Stage", async () => {
    const { mesh, stage, frames } = stageOf()
    let over!: () => boolean
    const Crate = () => {
      over = createHover(mesh)
      return pageWard(mesh, { initial: { x: 0 }, animate: { x: 1 }, whileHover: { y: 0.5 }, transition: LINEAR }).held
    }
    mountTree(() => (
      <WardicStage value={stage}>
        <Crate />
      </WardicStage>
    ))
    await frames(14)
    expect(mesh.position.x, "the main entry's ward moved the mesh").toBeCloseTo(1)
    stage.pointer.over(mesh)
    // The hover is told at a frame's raycast, and the run it starts begins a task later.
    await frames(1)
    await frames(14)
    expect(over(), "its sensor reads the scene's hover").toBe(true)
    expect(mesh.position.y, "and its `whileHover` plays").toBeCloseTo(0.5)
  })
})
