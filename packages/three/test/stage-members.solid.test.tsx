// A scene's hooks as its Stage's members (the Stage round, Q1–Q24): on `TestStage`, in Node with no DOM.
//
// - SM1: the members: `stage.createWard` moves its mesh, and `stage.createFrameEffect` runs in the
//   Stage's frame; taken off the Stage they still work; a ward ends with its component; and a member a
//   feature brings (`stageLists`' `createWards` and `createPresence`) is there only with it.
// - SM2: the Stage's `animate` takes its ward, as the page's `animate(ward, …)` does: it moves the ward's
//   Subject, and holds the keys it moved until the ward's own target for them changes; a ward with no
//   Subject yet, or one leaving, starts nothing and resolves at once (the first reported, once); a
//   sequence takes a ward as a step's subject, a list's row too.
// - SM3: a Stage hook ward's own type and events: its reads follow its Subject's gestures through the
//   scene's raycast, it hears a pan on its Subject (`when("pan")` turns a dial), and a ward a hook shows (`show`, a list's row, a presence's value) tells its own
//   exits, `exitStart` as it starts to leave and `exitComplete` once it has gone; its `on` listeners
//   write the app's state (OW4, #1115).
// - SM4: a Stage's function rune (`createRune((ward) => config)`): its `ward.drag` hears the Stage's
//   drag sample by sample and a press on its Subject, until the owner it's given under ends; its ward
//   reads as the finished ward where it's followed (a target's accessor follows its hover).
// - SM5: a Stage's grips (`stage.createGrip(row)`, with `stageDrag`): a press on a grip's child mesh
//   starts its row's drag, and while it's on show the row drags from its grips alone, from anywhere
//   again once it's gone; development says so of a grip of a ward that doesn't drag, and of one whose
//   mesh isn't under its row's.
// - SM6: a Stage's membership (`stage.member(config)`): its object joins the Stage's scene once it's on
//   show (from its `initial`), the `parent` given or its own, and leaves once its exit lands, a list's
//   row too, to join where it was as it's shown again; `dispose: true` disposes it once it has left;
//   without it nothing joins, leaves or hides; a material's ward given it joins nothing.
// - SM7: development's word: the page's `createWard` handed a three.js object (a rune, its `subject`),
//   and the page's `createPresence` and `createGrip` handed a Stage's ward, point at the Stage's member;
//   a member a Stage's features didn't bring names the feature that does. The page's `animate` handed
//   either is the page's: packages/solid/test/hooks-ward-subject.browser.test.tsx.
import type { StageHookWard, StageRowWard } from "@wardic/solid"
import { createGrip as pageGrip, createPresence as pagePresence, createWard as pageWard } from "@wardic/solid/hooks"
import { createRune, stageDrag, type StageFeature, stageLists, TestStage } from "@wardic/three/solid"
import type { JSX } from "@solidjs/web"
import { type Accessor, children, createRenderEffect, createRoot, createSignal, type DiagnosticEvent, flush, OBSERVE } from "solid-js"
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"
import { afterEach, describe, expect, it, vi } from "vitest"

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

/** `body` run in a component of its own root, and that root's end. */
const mountedAlone = (body: () => void): (() => void) =>
  createRoot((dispose) => {
    const Hooks = () => {
      body()
      return null
    }
    const resolved = children(() => <Hooks />)
    createRenderEffect(
      () => resolved(),
      () => undefined,
    )
    return dispose
  })

const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
/** 0.2 s: twelve frames. */
const LINEAR = { type: "tween", duration: 0.2, ease: "linear" } as const
const meshOf = () => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())

/** A scene with a mesh in it, on a `TestStage` with `features`. */
const stageOf = <const F extends ReadonlyArray<StageFeature<object>>>(features: F) => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
  camera.position.set(0, 0, 8)
  camera.updateMatrixWorld()
  const mesh = meshOf()
  scene.add(mesh)
  const stage = TestStage.make({ scene, camera, size: { width: 800, height: 600 }, features })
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
  return { scene, mesh, stage, frames }
}

/** How many times `code` was reported on Solid's channel while `run` ran, its printing held back. */
const codesDuring = async (code: string, run: () => Promise<void>): Promise<number> => {
  const capture = OBSERVE!.diagnostics.capture()
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  let events: ReadonlyArray<DiagnosticEvent> = []
  try {
    await run()
  } finally {
    events = capture.stop()
    warn.mockRestore()
  }
  return events.filter((event) => (event.code as string) === code).length
}

/** The names `ward` tells of its exits, in order, from now on. */
const exitsTold = (ward: StageHookWard): ReadonlyArray<string> => {
  const told: Array<string> = []
  void ward.next("exitStart").then(() => told.push("exitStart"))
  void ward.next("exitComplete").then(() => told.push("exitComplete"))
  return told
}

describe("the Stage's members (SM1)", () => {
  it("SM1: `stage.createWard` moves its mesh, and `stage.createFrameEffect` runs in the Stage's frame", async () => {
    const { mesh, stage, frames } = stageOf([])
    const [turn, setTurn] = createSignal(0)
    mounted(() => {
      stage.createWard(mesh, { initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
      stage.createFrameEffect(turn, (degrees) => {
        mesh.rotation.z = degrees
      })
    })
    await frames(14)
    expect(mesh.position.x, "landed on its `animate`").toBe(1)
    setTurn(30)
    expect(mesh.rotation.z, "not before the Stage's frame").toBe(0)
    await frames(1)
    expect(mesh.rotation.z).toBe(30)
  })

  it("SM1: taken off the Stage, each member still works", async () => {
    const { mesh, stage, frames } = stageOf([stageLists])
    const { createWard, createFrameEffect, createWards, createPresence } = stage
    const [list] = createSignal<ReadonlyArray<Mesh>>([meshOf()])
    const [value] = createSignal("one")
    const label = meshOf()
    let applied = false
    let rows!: Accessor<ReadonlyArray<StageRowWard<Mesh>>>
    let current!: Accessor<StageRowWard<string> | undefined>
    mounted(() => {
      createWard(mesh, { animate: { x: 1 }, transition: LINEAR })
      createFrameEffect(
        () => true,
        () => {
          applied = true
        },
      )
      rows = createWards(list, (row) => ({ subject: row.item }), { animate: { x: 1 }, transition: LINEAR })
      current = createPresence(value, { subject: label, animate: { x: 1 }, transition: LINEAR })
      rendered(rows)
      rendered(current)
    })
    await frames(14)
    expect([mesh.position.x, list()[0]?.position.x, label.position.x]).toEqual([1, 1, 1])
    expect(applied).toBe(true)
    expect(current()?.item).toBe("one")
  })

  it("SM1: a ward ends with its component", async () => {
    const { mesh, stage, frames } = stageOf([])
    const [to, setTo] = createSignal(1)
    const end = mountedAlone(() => {
      stage.createWard(mesh, { animate: () => ({ x: to() }), transition: LINEAR })
    })
    await frames(14)
    expect(mesh.position.x).toBe(1)
    end()
    setTo(2)
    await frames(14)
    expect(mesh.position.x, "its ward ended with its component, and moves it no more").toBe(1)
  })

  it("SM1: a feature's members are there with it alone", () => {
    const { stage: bare } = stageOf([])
    const { stage: listed } = stageOf([stageLists])
    expect(["createWard" in bare, "createFrameEffect" in bare]).toEqual([true, true])
    // Without `stageLists`, no lists: in development, a stand-in for each that names it (SM7).
    const absent = bare as unknown as Readonly<Record<"createWards" | "createPresence", () => void>>
    expect([thrownBy(absent.createWards), thrownBy(absent.createPresence)], "no lists without `stageLists`").toEqual([expect.stringMatching(/stageLists/), expect.stringMatching(/stageLists/)])
    expect(["createWards" in listed, "createPresence" in listed]).toEqual([true, true])
  })
})

describe("the Stage's `animate` takes its ward (SM2)", () => {
  it("SM2: `stage.animate(ward, target)` moves the ward's Subject, and its controls resolve as it lands", async () => {
    const { mesh, stage, frames } = stageOf([])
    let crate!: StageHookWard
    mounted(() => {
      crate = stage.createWard(mesh, { animate: { x: 1 }, transition: LINEAR })
    })
    await frames(14)
    let landed = false
    void stage.animate(crate, { y: 2 }, LINEAR).then(() => {
      landed = true
    })
    await frames(6)
    expect(mesh.position.y, "on its way").toBeGreaterThan(0)
    expect(landed).toBe(false)
    await frames(8)
    expect([mesh.position.x, mesh.position.y]).toEqual([1, 2])
    expect(landed).toBe(true)
  })

  it("SM2: a run holds the keys it moved until the ward's own target for them changes", async () => {
    const { mesh, stage, frames } = stageOf([])
    const [slide, setSlide] = createSignal(1)
    const [lift, setLift] = createSignal(0)
    let crate!: StageHookWard
    mounted(() => {
      crate = stage.createWard(mesh, { animate: () => ({ x: slide(), y: lift() }), transition: LINEAR })
    })
    await frames(14)
    void stage.animate(crate, { x: 3 }, LINEAR)
    await frames(14)
    expect(mesh.position.x, "the run's").toBe(3)
    setLift(2)
    await frames(14)
    expect([mesh.position.x, mesh.position.y], "x held as the ward's own target moves y").toEqual([3, 2])
    setSlide(-1)
    await frames(14)
    expect(mesh.position.x, "the ward's own target for x changed").toBe(-1)
  })

  it("SM2: a run on a ward with no Subject yet starts nothing and resolves at once, reported once for the ward", async () => {
    const { scene, stage, frames } = stageOf([])
    const model = meshOf()
    scene.add(model)
    const [loaded, setLoaded] = createSignal<Mesh | undefined>(undefined)
    let crate!: StageHookWard
    mounted(() => {
      crate = stage.createWard({ subject: loaded }, { animate: { x: 1 }, transition: LINEAR })
    })
    await frames(1)
    let landed = 0
    const reported = await codesDuring("WARDIC_RUN_WITHOUT_SUBJECT", async () => {
      void stage.animate(crate, { y: 2 }, LINEAR).then(() => (landed += 1))
      void stage.animate(crate, { y: 2 }, LINEAR).then(() => (landed += 1))
      await frames(0)
    })
    expect(landed, "both resolved with no frame drawn").toBe(2)
    expect(reported, "once for the ward").toBe(1)
    setLoaded(model)
    await frames(14)
    void stage.animate(crate, { y: 2 }, LINEAR)
    await frames(14)
    expect([model.position.x, model.position.y], "its Subject there, a run moves it").toEqual([1, 2])
  })

  it("SM2: a run on a leaving ward starts nothing and resolves at once, unreported, and its exit plays on", async () => {
    const { mesh, stage, frames } = stageOf([])
    const [open, setOpen] = createSignal(true)
    let crate!: StageHookWard
    mounted(() => {
      crate = stage.createWard(mesh, { show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
    })
    await frames(14)
    const told = exitsTold(crate)
    setOpen(false)
    await frames(3)
    let landed = false
    const reported = await codesDuring("WARDIC_RUN_WITHOUT_SUBJECT", async () => {
      void stage.animate(crate, { y: 2 }, LINEAR).then(() => (landed = true))
      await frames(0)
    })
    expect(landed, "resolved with no frame drawn").toBe(true)
    expect(reported).toBe(0)
    const leftAt = mesh.position.x
    await frames(3)
    expect(mesh.position.x, "its exit plays on").toBeLessThan(leftAt)
    expect(mesh.position.y, "the run moved nothing").toBe(0)
    await frames(14)
    expect(told).toEqual(["exitStart", "exitComplete"])
    expect(mesh.position.y).toBe(0)
  })

  it("SM2: a sequence takes a ward as a step's subject, a list's row too", async () => {
    const { scene, mesh, stage, frames } = stageOf([stageLists])
    const other = meshOf()
    scene.add(other)
    const [list] = createSignal<ReadonlyArray<Mesh>>([other])
    let crate!: StageHookWard
    let rows!: Accessor<ReadonlyArray<StageRowWard<Mesh>>>
    mounted(() => {
      crate = stage.createWard(mesh, { animate: { x: 1 }, transition: LINEAR })
      rows = stage.createWards(list, (row) => ({ subject: row.item }), { animate: { x: 1 }, transition: LINEAR })
      rendered(rows)
    })
    await frames(14)
    const row = rows()[0] as StageRowWard<Mesh>
    let landed = false
    void stage
      .animate([
        [crate, { y: 2 }, LINEAR],
        [row, { y: 3 }, LINEAR],
      ])
      .then(() => (landed = true))
    await frames(13)
    expect(mesh.position.y, "the first step landed").toBe(2)
    expect(other.position.y, "the second on its way").toBeLessThan(3)
    await frames(14)
    expect([mesh.position.y, other.position.y]).toEqual([2, 3])
    expect(landed).toBe(true)
  })
})

describe("a Stage's function runes (SM4)", () => {
  /** The pointer down on `mesh`, moved right by `dx` pixels over four frames, and let go. */
  const dragOver = async (stage: TestStage.TestStage, mesh: Mesh, frames: (n: number) => Promise<void>, dx: number): Promise<void> => {
    stage.pointer.over(mesh)
    await frames(1)
    const { x, y } = stage.pointer.position()
    stage.pointer.down()
    await frames(1)
    for (let i = 1; i <= 4; i++) {
      stage.pointer.at(x + (dx * i) / 4, y)
      await frames(1)
    }
    stage.pointer.up()
    await frames(1)
  }

  it("SM4: a function rune's `ward.drag` hears its Stage's drag, sample by sample, and a press on its Subject", async () => {
    const { mesh, stage, frames } = stageOf([stageDrag])
    const heard: Array<string> = []
    const listens = createRune((ward) => {
      ward.drag.onPress(() => heard.push("press"))
      ward.drag.onSample((sample) => heard.push(sample.phase))
      return { drag: true }
    })
    mounted(() => {
      stage.createWard(mesh, listens)
    })
    await frames(1)
    await dragOver(stage, mesh, frames, 80)
    expect(heard[0], "the press first").toBe("press")
    expect(heard.slice(1, 3)).toEqual(["start", "move"])
    expect(heard.at(-1), "its release").toBe("end")
    expect(mesh.position.x, "the drag moved it").toBeGreaterThan(0)
  })

  it("SM4: a function rune's ward reads as the finished ward, in a target's accessor", async () => {
    const { mesh, stage, frames } = stageOf([])
    // Grown, not moved: a mesh that rose would leave the pointer behind and lose its hover.
    const grows = createRune((ward) => ({ animate: () => ({ scale: 1 + Number(ward.hovering()) / 2 }), transition: LINEAR }))
    mounted(() => {
      stage.createWard(mesh, grows)
    })
    await frames(1)
    // The hover is heard at a frame's raycast; the run its new target starts begins after a task.
    stage.pointer.over(mesh)
    await frames(1)
    await frames(14)
    expect(mesh.scale.x, "hovered").toBe(1.5)
    stage.pointer.leave()
    await frames(1)
    await frames(14)
    expect(mesh.scale.x, "the pointer gone").toBe(1)
  })

  it("SM4: its listeners end with the owner they were made under", async () => {
    const { mesh, stage, frames } = stageOf([stageDrag])
    const heard: Array<string> = []
    const listens = createRune((ward) => {
      ward.drag.onPress(() => heard.push("press"))
      return { drag: true }
    })
    const end = mountedAlone(() => {
      stage.createWard(mesh, listens)
    })
    await frames(1)
    end()
    await dragOver(stage, mesh, frames, 40)
    expect(heard, "its ward ended with its component").toEqual([])
  })
})

describe("a Stage's grips (SM5)", () => {
  /** A Stage that drags, its mesh with a small mesh in front of its top right corner: a grip's. */
  const withHandle = () => {
    const made = stageOf([stageDrag])
    const handle = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial())
    handle.position.set(0.35, 0.35, 0.6)
    made.mesh.add(handle)
    return { ...made, handle }
  }
  /** The pointer down where `target` is drawn, moved right by `dx` pixels over four frames, and let go. */
  const dragFrom = async (stage: TestStage.TestStage, target: Mesh, frames: (n: number) => Promise<void>, dx: number): Promise<void> => {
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
    await frames(1)
  }

  it("SM5: a grip on a child mesh starts its row's drag, and the row drags from its grips alone", async () => {
    const { mesh, handle, stage, frames } = withHandle()
    mounted(() => {
      const row = stage.createWard(mesh, { drag: "x" })
      stage.createWard(handle, stage.createGrip(row))
    })
    await frames(1)
    await dragFrom(stage, mesh, frames, 80)
    expect(mesh.position.x, "a press on the row's own mesh, off its grip, starts nothing").toBe(0)
    await dragFrom(stage, handle, frames, 80)
    expect(mesh.position.x, "a press on its grip drags it").toBeGreaterThan(0)
  })

  it("SM5: with its grip off show, its row drags from anywhere again", async () => {
    const { mesh, handle, stage, frames } = withHandle()
    const [gripped, setGripped] = createSignal(true)
    mounted(() => {
      const row = stage.createWard(mesh, { drag: "x" })
      stage.createWard({ subject: () => [undefined, handle][Number(gripped())] }, stage.createGrip(row))
    })
    await frames(1)
    setGripped(false)
    await frames(1)
    await dragFrom(stage, mesh, frames, 80)
    expect(mesh.position.x).toBeGreaterThan(0)
  })

  it("SM5: a grip of a row that doesn't drag drives nothing, and development says so", async () => {
    const { mesh, handle, stage, frames } = withHandle()
    const reported = await codesDuring("WARDIC_GRIP_ROW_DOESNT_DRAG", async () => {
      mounted(() => {
        const row = stage.createWard(mesh, { animate: { x: 0 } })
        stage.createWard(handle, stage.createGrip(row as never))
      })
      await frames(1)
    })
    expect(reported).toBe(1)
    await dragFrom(stage, handle, frames, 80)
    expect(mesh.position.x).toBe(0)
  })

  it("SM5: a grip whose mesh isn't under its row's: development says so", async () => {
    const { scene, mesh, stage, frames } = withHandle()
    const elsewhere = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial())
    elsewhere.position.set(2, 0, 0)
    scene.add(elsewhere)
    const reported = await codesDuring("WARDIC_GRIP_OUTSIDE_ROW", async () => {
      mounted(() => {
        const row = stage.createWard(mesh, { drag: "x" })
        stage.createWard(elsewhere, stage.createGrip(row))
      })
      await frames(1)
    })
    expect(reported).toBe(1)
  })
})

describe("a Stage's membership (SM6)", () => {
  it("SM6: `stage.member()` joins its object to the Stage's scene once it's on show, from its `initial`", async () => {
    const { scene, stage, frames } = stageOf([])
    const card = meshOf()
    mounted(() => {
      stage.createWard(card, stage.member(), { initial: { scale: 0 }, animate: { scale: 1 }, transition: LINEAR })
    })
    await frames(1)
    expect(card.parent, "joined the scene").toBe(scene)
    expect(card.scale.x, "from its `initial`").toBeLessThan(0.2)
  })

  it("SM6: it joins the `parent` given, and an object's own parent keeps it", async () => {
    const { scene, stage, frames } = stageOf([])
    const board = new Group()
    const model = new Group()
    scene.add(board, model)
    const card = meshOf()
    const node = meshOf()
    model.add(node)
    mounted(() => {
      stage.createWard(card, stage.member({ parent: board }))
      stage.createWard(node, stage.member())
    })
    await frames(1)
    expect(card.parent).toBe(board)
    expect(node.parent).toBe(model)
  })

  it("SM6: a `show` ward's object leaves once its exit lands, and joins where it was as it's shown again", async () => {
    const { mesh, stage, frames } = stageOf([])
    const model = new Group()
    model.add(mesh)
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.createWard(mesh, stage.member(), { show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
    })
    await frames(14)
    setOpen(false)
    await frames(3)
    expect(mesh.parent, "on its way out").toBe(model)
    await frames(14)
    expect(mesh.parent, "gone once its exit has landed").toBeNull()
    setOpen(true)
    await frames(1)
    expect(mesh.parent, "back where it was").toBe(model)
  })

  it("SM6: a list's row leaves once its exit lands", async () => {
    const { scene, stage, frames } = stageOf([stageLists])
    const first = meshOf()
    const second = meshOf()
    const [list, setList] = createSignal<ReadonlyArray<Mesh>>([first, second])
    mounted(() => {
      const rows = stage.createWards(list, (row) => ({ subject: row.item }), stage.member(), { initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
      rendered(rows)
    })
    await frames(14)
    expect([first.parent, second.parent], "each joined").toEqual([scene, scene])
    setList([first])
    await frames(3)
    expect(second.parent, "on its way out").toBe(scene)
    await frames(14)
    expect([first.parent, second.parent], "the one taken out gone").toEqual([scene, null])
  })

  it("SM6: `dispose: true` disposes its geometry and material once it has left, as its owner ends", async () => {
    const { mesh, stage, frames } = stageOf([])
    const disposed: Array<string> = []
    mesh.geometry.addEventListener("dispose", () => disposed.push("geometry"))
    mesh.material.addEventListener("dispose", () => disposed.push("material"))
    const end = mountedAlone(() => {
      stage.createWard(mesh, stage.member({ dispose: true }))
    })
    await frames(1)
    expect(disposed).toEqual([])
    end()
    await frames(1)
    expect(mesh.parent, "left as its owner ended").toBeNull()
    expect(disposed).toEqual(["geometry", "material"])
  })

  it("SM6: without it, nothing joins or leaves the scene, and nothing hides", async () => {
    const { scene, mesh, stage, frames } = stageOf([])
    const card = meshOf()
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.createWard(card, { animate: { x: 1 } })
      stage.createWard(mesh, { show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
    })
    await frames(14)
    expect(card.parent, "never joined").toBeNull()
    setOpen(false)
    await frames(20)
    expect([mesh.parent, mesh.visible], "never left, never hidden").toEqual([scene, true])
  })

  it("SM6: a material's ward given it joins nothing, and leaves nothing as it's hidden", async () => {
    const { mesh, stage, frames } = stageOf([])
    const said: Array<string> = []
    const hear = (...args: ReadonlyArray<unknown>): void => void said.push(args.map(String).join(" "))
    const error = vi.spyOn(console, "error").mockImplementation(hear)
    const log = vi.spyOn(console, "log").mockImplementation(hear)
    const [open, setOpen] = createSignal(true)
    try {
      mounted(() => {
        stage.createWard(mesh.material, stage.member({ dispose: true }), { show: open, initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: LINEAR })
      })
      await frames(14)
      setOpen(false)
      await frames(16)
    } finally {
      error.mockRestore()
      log.mockRestore()
    }
    expect(said.filter((line) => line.includes("leave failed")), "no leave to fail").toEqual([])
  })
})

/** What `run` threw, as text: nothing if it threw nothing. */
const thrownBy = (run: () => void): string => {
  try {
    run()
    return ""
  } catch (defect) {
    return String(defect)
  }
}

describe("development's word on a Stage used from the page, and on a member without its feature (SM7)", () => {
  it("SM7: the page's `createWard` handed a three.js object, as a rune or its `subject`, points at the Stage's", async () => {
    const { mesh } = stageOf([])
    const thrown: Array<string> = []
    const reported = await codesDuring("WARDIC_STAGE_SUBJECT_ON_THE_PAGE", async () => {
      mounted(() => {
        thrown.push(thrownBy(() => pageWard(mesh as never, { animate: { x: 1 } })))
        thrown.push(thrownBy(() => pageWard({ subject: mesh, animate: { x: 1 } })))
      })
    })
    expect(thrown[0], "a rune").toMatch(/WARDIC_STAGE_SUBJECT_ON_THE_PAGE[\s\S]*stage\.createWard\(mesh/)
    expect(thrown[1], "its `subject`").toMatch(/WARDIC_STAGE_SUBJECT_ON_THE_PAGE[\s\S]*stage\.createWard\(mesh/)
    expect(reported).toBe(2)
  })

  it("SM7: the page's `createPresence` and `createGrip` handed a Stage's ward point at the Stage's", async () => {
    const { mesh, stage } = stageOf([])
    let thrown = ""
    const doesntDrag = await codesDuring("WARDIC_GRIP_ROW_DOESNT_DRAG", async () => {
      const onThePage = await codesDuring("WARDIC_STAGE_SUBJECT_ON_THE_PAGE", async () => {
        mounted(() => {
          const ward = stage.createWard(mesh, { animate: { x: 1 } })
          thrown = thrownBy(() => pagePresence(ward as never, () => 1))
          pageGrip(stage.createWard(meshOf()) as never)
        })
      })
      expect(onThePage, "the presence's and the grip's").toBe(2)
    })
    expect(thrown).toMatch(/WARDIC_STAGE_SUBJECT_ON_THE_PAGE[\s\S]*stage\.createPresence\(value, \.\.\.runes\)/)
    expect(doesntDrag, "not a grip of a row that doesn't drag").toBe(0)
  })

  it("SM7: a member a Stage's features didn't bring names the feature that does", () => {
    const { stage } = stageOf([])
    const absent = stage as unknown as Readonly<Record<"createWards" | "createPresence" | "createGrip", () => void>>
    expect(thrownBy(() => absent.createWards())).toMatch(/WARDIC_FEATURE_MISSING[\s\S]*stageLists/)
    expect(thrownBy(() => absent.createPresence())).toMatch(/WARDIC_FEATURE_MISSING[\s\S]*stageLists/)
    expect(thrownBy(() => absent.createGrip())).toMatch(/WARDIC_FEATURE_MISSING[\s\S]*stageDrag/)
  })
})

describe("a Stage hook ward's own type and events (SM3)", () => {
  it("SM3: its reads follow its Subject's gestures through the scene's raycast", async () => {
    const { mesh, stage, frames } = stageOf([])
    let crate!: StageHookWard
    mounted(() => {
      crate = stage.createWard(mesh, { animate: { x: 1 }, transition: LINEAR })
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

  it("SM3: it hears a pan on its Subject, which moves nothing: `when(\"pan\")` turns a dial", async () => {
    const { mesh, stage, frames } = stageOf([])
    let dial!: StageHookWard
    const told: Array<string> = []
    mounted(() => {
      dial = stage.createWard(mesh, { animate: { x: 0 } })
      stage.createFrameEffect(dial.when("pan"), (info) => {
        mesh.rotation.z = info.offset.x / 100
      })
    })
    await frames(1)
    void dial.next("panStart").then(() => told.push("panStart"))
    void dial.next("panEnd").then((info) => told.push(`panEnd ${info.endedBy}`))
    stage.pointer.over(mesh)
    stage.pointer.down()
    const from = stage.pointer.position()
    stage.pointer.at(from.x + 40, from.y)
    await frames(1)
    stage.pointer.at(from.x + 80, from.y)
    await frames(1)
    expect(mesh.rotation.z, "turned by the pan's offset, in the Stage's frame").toBeCloseTo(0.8)
    expect([mesh.position.x, mesh.position.y], "a pan moves nothing").toEqual([0, 0])
    stage.pointer.up()
    await frames(1)
    expect(told).toEqual(["panStart", "panEnd release"])
  })

  it("SM3: a `show` ward tells its exit's start as it's hidden, and its end once it has gone", async () => {
    const { mesh, stage, frames } = stageOf([])
    const [open, setOpen] = createSignal(true)
    let crate!: StageHookWard
    mounted(() => {
      crate = stage.createWard(mesh, { show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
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

  it("SM3: a `show` ward's on hears its exits as they're told; its when takes no exits (the callback-form grill)", async () => {
    const { mesh, stage, frames } = stageOf([])
    const [open, setOpen] = createSignal(true)
    const heard: Array<string> = []
    let refused = ""
    mounted(() => {
      const crate = stage.createWard(mesh, { show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
      crate.on("exitStart", () => void heard.push("exitStart"))
      crate.on("exitComplete", () => void heard.push("exitComplete"))
      try {
        ;(crate as unknown as { readonly when: (name: string) => unknown }).when("exitStart")
      } catch (error) {
        refused = (error as Error).message
      }
    })
    await frames(14)
    setOpen(false)
    await frames(3)
    expect(heard, "on its way out").toEqual(["exitStart"])
    await frames(14)
    expect(heard).toEqual(["exitStart", "exitComplete"])
    expect(refused, "a ward's `when` takes no exits").toMatch(/WARDIC_EXIT_WHEN/)
  })

  // #1115: Solid 2's development build refuses a write under an owner, and an `on` call has none.
  it("OW4: a Stage ward's on listeners write the app's signals as its exits are told", async () => {
    const { mesh, stage, frames } = stageOf([])
    const [open, setOpen] = createSignal(true)
    const [told, setTold] = createSignal<ReadonlyArray<string>>([])
    mounted(() => {
      const crate = stage.createWard(mesh, { show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR })
      crate.on("exitStart", () => {
        setTold((all) => [...all, "exitStart"])
      })
      crate.on("exitComplete", () => {
        setTold((all) => [...all, "exitComplete"])
      })
    })
    await frames(14)
    setOpen(false)
    await frames(17)
    flush()
    expect(told(), "both writes landed").toEqual(["exitStart", "exitComplete"])
  })

  it("SM3: a list's row tells its exits as its item is taken out", async () => {
    const { scene, stage, frames } = stageOf([stageLists])
    const first = meshOf()
    const second = meshOf()
    scene.add(first, second)
    const [list, setList] = createSignal<ReadonlyArray<Mesh>>([first, second])
    let rows!: Accessor<ReadonlyArray<StageRowWard<Mesh>>>
    mounted(() => {
      rows = stage.createWards(list, (row) => ({ subject: row.item }), { initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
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
    const { mesh, stage, frames } = stageOf([stageLists])
    const [value, setValue] = createSignal<"one" | "two">("one")
    let current!: Accessor<StageRowWard<"one" | "two"> | undefined>
    mounted(() => {
      current = stage.createPresence(value, { subject: mesh, initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR })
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
