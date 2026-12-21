// `@wardic/solid/three`, wards first (the Stage API rethink's grills of 2026-12-06): a scene's ward and
// its attach, on `TestStage` in Node. Run on Solid's development build, where a diagnostic Solid only
// reports fails a test, and on its production one.
//
// - S1: a ward before and after its attach (Q1, Q24, Q28). Before: nothing moves, a read gives its
//   `initial`, else the key's identity, else nothing; its waits wait; `animate` starts nothing, said once.
//   After: it moves its Subject at once, and its reads, its waits and its `stage()` are its Stage's. A
//   bare read in its component's body before the attach runs the component once, and an effect over its
//   `mounted()` or `shown()`, made before the attach, follows its `show` after.
// - S2: attach's rules (Q2): one Subject a ward and one ward a Subject; an accessor Subject, followed; its
//   end with the owner it's called under, a `show` ward's too, and attached again after; no `subject` key.
//   The Stage reads its scene and camera, and says so of a Subject in no scene with nowhere to join.
// - S3: coming and going (Q5, Q29): a `show` ward's Subject hidden once its exit has landed and shown as it
//   comes back, `visible` untouched at the attach and at the component's end, and hidden at once where its
//   `show` is off from the start; given `parent`, it joins and leaves the scene, disposed after with `dispose`.
import { animate, createFrameEffect, createRune, createStage, createWard, type StageWard } from "@wardic/solid/three"
import * as WardicThree from "@wardic/three/WardicThree"
import { createEffect, createRoot, createSignal, DEV, flush, untrack } from "solid-js"
import { Group } from "three"
import { describe, expect, it, vi } from "vitest"
import { allowDiagnostic } from "../diagnostics.ts"
import { coded, later, LINEAR, meshOf, mounted, stageOf } from "./harness.tsx"

/** Turn the vase's spin: a turn every 40 s, on and on. */
const SPIN = { rotateY: [0, 360] }
const SPINNING = { duration: 40, ease: "linear", repeat: Infinity } as const

/** `radians` in degrees. */
const degreesOf = (radians: number): number => (radians * 180) / Math.PI

describe("a ward before and after its attach (S1)", () => {
  it("S1: before its attach nothing moves, and a read gives its initial, else the key's identity, else nothing", async () => {
    const { mesh, frames } = stageOf()
    let crate!: StageWard
    mounted(() => {
      crate = createWard({ initial: { x: 0.5 }, animate: { x: 2 }, transition: LINEAR })
    })
    await frames(14)
    expect(mesh.position.x, "nothing moved").toBe(0)
    expect(untrack(crate.read("x")), "its initial").toBe(0.5)
    expect(untrack(crate.read("scale")), "a scale's identity").toBe(1)
    expect(untrack(crate.read("y")), "a transform key's identity").toBe(0)
    expect(untrack(crate.read("roughness")), "nothing for a key with neither").toBeUndefined()
    expect(untrack(crate.stage), "no Stage").toBeUndefined()
    expect(untrack(crate.mounted), "on show, as a ward with no `show` is").toBe(true)
    expect(untrack(crate.hovering), "at rest").toBe(false)
  })

  it("S1: attached, it moves its Subject at once, and its reads and its `stage()` are its Stage's", async () => {
    const { mesh, stage, frames } = stageOf()
    let crate!: StageWard
    mounted(() => {
      crate = createWard({ initial: { x: 0.5 }, animate: { x: 2 }, transition: LINEAR })
      stage.attach(crate, mesh)
      expect(untrack(crate.stage), "its Stage at once").toBe(stage)
    })
    await frames(1)
    expect(mesh.position.x, "its initial, written before its first frame is drawn").toBeGreaterThanOrEqual(0.5)
    await frames(14)
    expect(mesh.position.x, "it ran to its target").toBeCloseTo(2)
    expect(untrack(crate.read("x")), "its read follows its Subject").toBeCloseTo(2)
  })

  it("S1: an Atom asked before the attach is refused, and after it holds its Subject's value", async () => {
    allowDiagnostic("WARDIC_ATOM_BEFORE_ATTACH", "the test asks a ward for an Atom before its attach, to hear it refused")
    const { mesh, stage, frames } = stageOf()
    let crate!: StageWard
    mounted(() => {
      crate = createWard({ initial: { x: 0.5 }, animate: { x: 2 }, transition: LINEAR })
      expect(() => crate.atom("x"), "before its attach").toThrow(coded("WARDIC_ATOM_BEFORE_ATTACH", /isn't attached yet/))
      stage.attach(crate, mesh)
      expect(() => crate.atom("x"), "once attached").not.toThrow()
    })
    await frames(14)
    expect(mesh.position.x).toBeCloseTo(2)
  })

  it("S1: a wait started before the attach hears what comes after it", async () => {
    const { mesh, stage, frames } = stageOf()
    const heard: Array<string> = []
    let crate!: StageWard
    let attach!: () => void
    mounted(() => {
      crate = createWard({ animate: { x: 1 }, transition: LINEAR })
      void crate.next("settled").then(() => heard.push("next"))
      crate.on("hoverStart", () => heard.push("on"))
      createEffect(crate.when("hoverStart"), () => void heard.push("when"))
      attach = () => stage.attach(crate, mesh)
    })
    await frames(14)
    expect(heard, "nothing before the attach").toEqual([])
    createRoot(() => attach())
    await frames(14)
    stage.pointer.over(mesh)
    await frames(2)
    expect(heard.sort()).toEqual(["next", "on", "when"])
  })

  it("S1: animate before the attach starts nothing, resolved at once and said once; after it, it runs", async () => {
    const { mesh, stage, frames } = stageOf()
    allowDiagnostic("WARDIC_RUN_WITHOUT_SUBJECT", "the test runs a ward before its attach, to hear it said once")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    let crate!: StageWard
    let settledAtOnce = false
    mounted(() => {
      crate = createWard()
      void animate(crate, { x: 3 }, LINEAR).then(() => {
        settledAtOnce = true
      })
      void animate(crate, { x: 3 }, LINEAR)
      stage.attach(crate, mesh)
    })
    await frames(2)
    expect(settledAtOnce, "resolved at once").toBe(true)
    expect(mesh.position.x, "started nothing").toBe(0)
    // Development's word alone, once for the two runs: a production build says nothing.
    const said = warn.mock.calls.filter((call) => String(call[0]).includes("WARDIC_RUN_WITHOUT_SUBJECT")).length
    if (DEV) expect(said, "said once").toBe(1)
    else expect(said, "nothing said in production").toBe(0)
    warn.mockRestore()
    void animate(crate, { x: 3 }, LINEAR)
    await frames(14)
    expect(mesh.position.x, "after the attach it runs").toBeCloseTo(3)
  })

  // #1128: the Turn the vase page's spin, begun before the ward had mounted its Subject, was never stopped by
  // a later `animate`, which landed and then gave way to it again.
  it("S1: animate in its component's body, after the attach, runs on as the ward mounts, and a later one takes its keys", async () => {
    const { mesh, stage, frames } = stageOf()
    let turns!: StageWard
    mounted(() => {
      turns = createWard()
      stage.attach(turns, mesh)
      void animate(turns, SPIN, SPINNING)
    })
    await frames(3)
    expect(mesh.rotation.y, "it spins").toBeGreaterThan(0)
    void animate(turns, { rotateY: 90 }, { duration: 0 })
    await frames(3)
    expect(degreesOf(mesh.rotation.y)).toBeCloseTo(90)
  })

  it("S1: a pan's moves turn a Subject spinning from its component's body, as Turn the vase's do", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const turntable = new Group()
    turntable.add(mesh)
    scene.add(turntable)
    // Turn the vase's rune: each move turns it by how far the pointer has gone since the pan began.
    const turnsByPan = (turns: StageWard) =>
      createRune((ward) => {
        const turned = turns.read("rotateY")
        let from: number | undefined
        createFrameEffect(ward.when("pan"), (pan) => {
          if (from === undefined) from = turned() as number
          void animate(turns, { rotateY: from + pan.offset.x * 0.5 }, { duration: 0 })
        })
        return {}
      })
    let turns!: StageWard
    mounted(() => {
      turns = createWard()
      stage.attach(turns, turntable)
      stage.attach(createWard(turnsByPan(turns)), mesh)
      void animate(turns, SPIN, SPINNING)
    })
    await frames(3)
    stage.pointer.over(mesh)
    stage.pointer.down()
    const at = stage.pointer.position()
    const before = degreesOf(turntable.rotation.y)
    stage.pointer.at(at.x + 40, at.y)
    await frames(1)
    stage.pointer.at(at.x + 80, at.y)
    await frames(5)
    expect(degreesOf(turntable.rotation.y), "turned 0.5° a pixel, and held").toBeCloseTo(before + 40, 0)
    stage.pointer.up()
  })

  it("S1: a ward read bare in its component's body, then attached: the component runs once, and an effect still follows the attach", async () => {
    allowDiagnostic("STRICT_READ_UNTRACKED", "the test reads its ward bare in its component's body, which Solid reports: what the read then does is what's checked")
    const { mesh, stage, frames } = stageOf()
    let runs = 0
    const seen: Array<boolean> = []
    mounted(() => {
      runs++
      const crate = createWard({ initial: { x: 0.5 }, animate: { x: 2 }, transition: LINEAR })
      void crate.stage()
      void crate.read("x")()
      createEffect(
        () => crate.stage() !== undefined,
        (attached) => void seen.push(attached),
      )
      stage.attach(crate, mesh)
    })
    await frames(14)
    expect(runs, "the component ran once").toBe(1)
    expect(mesh.position.x, "and its ward ran").toBeCloseTo(2)
    expect(seen.at(-1), "an effect over the same read follows the attach").toBe(true)
  })

  it("S1: an effect over `mounted()` and `shown()`, made before the attach, follows the ward's `show` once it's attached", async () => {
    const { mesh, stage, frames } = stageOf()
    const [open, setOpen] = createSignal(true)
    const on: Array<boolean> = []
    const shown: Array<boolean> = []
    mounted(() => {
      const crate = createWard({ show: open, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR })
      createEffect(
        () => crate.mounted(),
        (now) => void on.push(now),
      )
      createEffect(
        () => crate.shown(),
        (now) => void shown.push(now),
      )
      stage.attach(crate, mesh)
    })
    await frames(14)
    setOpen(false)
    await frames(2)
    expect(shown.at(-1), "its `shown()` follows its `show`").toBe(false)
    await frames(18)
    expect(on.at(-1), "its `mounted()` turns as its exit lands").toBe(false)
  })
})

describe("attach's rules (S2)", () => {
  it("S2: a second attach of a ward, and a second ward on a Subject, each throw", () => {
    allowDiagnostic("WARDIC_WARD_ATTACHED_TWICE", "the test attaches a ward twice, to hear the second refused")
    allowDiagnostic("WARDIC_SUBJECT_HAS_A_WARD", "the test attaches a second ward to a Subject, to hear it refused")
    const { mesh, stage } = stageOf()
    mounted(() => {
      const crate = createWard({ animate: { x: 1 } })
      stage.attach(crate, mesh)
      expect(() => stage.attach(crate, meshOf()), "a second attach of the ward").toThrow(coded("WARDIC_WARD_ATTACHED_TWICE", /has a Subject already/))
      expect(() => stage.attach(createWard({ animate: { y: 1 } }), mesh), "a second ward on the Subject").toThrow(coded("WARDIC_SUBJECT_HAS_A_WARD", /has a ward already/))
    })
  })

  it("S2: it returns nothing, and a ward given a `subject` is refused", () => {
    allowDiagnostic("WARDIC_SCENE_KEY_NOT_CARRIED", "the test gives a scene's ward a `subject`, to hear it refused")
    const { mesh, stage } = stageOf()
    mounted(() => {
      expect(stage.attach(createWard(), mesh), "nothing").toBeUndefined()
      const keyed = createWard({ subject: meshOf() } as never)
      expect(() => stage.attach(keyed, meshOf())).toThrow(coded("WARDIC_SCENE_KEY_NOT_CARRIED", /takes no `subject`/))
    })
  })

  it("S2: what a scene's ward doesn't carry is refused as it's attached: `follow`, `props`, `tag`, and in development the page's focus and viewport keys", () => {
    allowDiagnostic("WARDIC_SCENE_KEY_NOT_CARRIED", "the test gives a scene's ward each key a scene doesn't carry, to hear each refused")
    const { scene, stage } = stageOf()
    // In the scene, as the one attach that goes on wants its Subject to be.
    const drawn = meshOf()
    scene.add(drawn)
    mounted(() => {
      const leader = createWard({ animate: { x: 1 } })
      expect(() => stage.attach(createWard({ follow: leader } as never), meshOf()), "follow").toThrow(coded("WARDIC_SCENE_KEY_NOT_CARRIED", /`follow` isn't carried/))
      expect(() => stage.attach(createWard({ props: { role: "dialog" } } as never), meshOf()), "props").toThrow(/`props` isn't carried/)
      expect(() => stage.attach(createWard({ tag: "circle" } as never), meshOf()), "tag").toThrow(/`tag` isn't carried/)
      // Every key of Wardic's a scene's rune may have, its Stage's ward takes.
      const every = createWard({
        initial: { x: 0 },
        animate: { x: 1 },
        exit: { x: 0 },
        variants: { on: { x: 1 } },
        transition: LINEAR,
        custom: 1,
        inherit: false,
        whileHover: { x: 2 },
        whileTap: { x: 3 },
        whileDrag: { x: 4 },
        show: () => true,
        enter: false,
      })
      expect(() => stage.attach(every, drawn), "its own keys").not.toThrow()
      if (!DEV) return
      // What its types leave out, its Stage's ward throws for in development: a scene has no focus and no viewport.
      expect(() => stage.attach(createWard({ whileFocus: { x: 1 } } as never), meshOf()), "whileFocus").toThrow(/the page's/)
      expect(() => stage.attach(createWard({ whileFocusWithin: { x: 1 } } as never), meshOf()), "whileFocusWithin").toThrow(/the page's/)
      expect(() => stage.attach(createWard({ whileInView: { x: 1 } } as never), meshOf()), "whileInView").toThrow(/the page's/)
    })
  })

  it("S2: what's attached comes first: a Subject there, its ward after it, is refused", () => {
    allowDiagnostic("WARDIC_NOT_A_SCENE_WARD", "the test attaches a Subject first, to hear it refused")
    const { mesh, stage } = stageOf()
    mounted(() => {
      const crate = createWard({ animate: { x: 1 } })
      expect(() => stage.attach(mesh as never, crate as never), "the Subject first").toThrow(coded("WARDIC_NOT_A_SCENE_WARD", /give it a ward `createWard` made, or the rows/))
      expect(() => stage.attach(crate, mesh), "the ward is still free to attach").not.toThrow()
    })
  })

  it("S2: an accessor Subject is followed: the next one starts as the ward did", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const other = meshOf()
    scene.add(other)
    const [which, setWhich] = createSignal(mesh)
    // eslint-disable-next-line solid/reactivity -- a component's body: the accessor itself is the Subject the ward follows
    mounted(() => {
      stage.attach(createWard({ initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR }), which)
    })
    await frames(14)
    expect(mesh.position.x).toBeCloseTo(1)
    setWhich(other)
    await frames(14)
    expect(other.position.x, "the next Subject ran too").toBeCloseTo(1)
  })

  // #1152: an animation of the Subject through the ward, as the ward moved on to the next, was left on the ward's
  // spine: it stopped where it was, and never landed.
  it("S2: an accessor Subject moved on from: the Stage's animation of it through the ward runs on, and a later one takes its keys", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const other = meshOf()
    scene.add(other)
    const [which, setWhich] = createSignal(mesh)
    // eslint-disable-next-line solid/reactivity -- a component's body: the accessor itself is the Subject the ward follows
    mounted(() => {
      stage.attach(createWard(), which)
    })
    await frames(2)
    void stage.animate(mesh, SPIN, SPINNING)
    await frames(3)
    setWhich(other)
    await frames(3)
    const left = mesh.rotation.y
    await frames(3)
    expect(mesh.rotation.y, "it spins on").toBeGreaterThan(left)
    void stage.animate(mesh, { rotateY: 90 }, { duration: 0 })
    await frames(3)
    expect(degreesOf(mesh.rotation.y)).toBeCloseTo(90)
  })

  it("S2: it ends with the owner it's called under: the Subject is free for another ward, and the ward for another Subject", async () => {
    const { mesh, stage, frames } = stageOf()
    let crate!: StageWard
    mounted(() => {
      crate = createWard({ animate: { x: 1 }, transition: LINEAR })
    })
    const end = createRoot((dispose) => {
      stage.attach(crate, mesh)
      return dispose
    })
    await frames(14)
    expect(mesh.position.x).toBeCloseTo(1)
    end()
    expect(untrack(crate.stage), "its Stage gone with the attach").toBeUndefined()
    createRoot(() => {
      expect(() => stage.attach(crate, mesh), "attached again").not.toThrow()
    })
  })

  it("S2: a `show` ward is attached again after its attach has ended, and what follows its `stage()` hears both", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const other = meshOf()
    scene.add(other)
    const stages: Array<boolean> = []
    let crate!: StageWard
    mounted(() => {
      crate = createWard({ show: () => true, initial: { x: 0 }, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR })
      createEffect(
        () => crate.stage() !== undefined,
        (attached) => void stages.push(attached),
      )
    })
    const end = createRoot((dispose) => {
      stage.attach(crate, mesh)
      return dispose
    })
    await frames(14)
    expect(mesh.position.x).toBeCloseTo(1)
    end()
    await frames(1)
    expect(stages.at(-1), "what follows its `stage()` hears the attach end").toBe(false)
    createRoot((dispose) => {
      expect(() => stage.attach(crate, other), "a `show` ward attached again").not.toThrow()
      return dispose
    })
    await frames(14)
    expect(other.position.x, "and it runs on its next Subject").toBeCloseTo(1)
    expect(stages.at(-1)).toBe(true)
  })
})

describe("coming and going (S3)", () => {
  it("S3: a `show` ward's Subject is hidden once its exit has landed, and shown as it comes back", async () => {
    const { mesh, stage, frames } = stageOf()
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(createWard({ show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR }), mesh)
    })
    await frames(14)
    expect(mesh.visible).toBe(true)
    setOpen(false)
    await frames(4)
    expect(mesh.visible, "still drawn while it leaves").toBe(true)
    await frames(16)
    expect(mesh.visible, "hidden once its exit has landed").toBe(false)
    expect(mesh.parent, "the scene's graph left alone").not.toBeNull()
    setOpen(true)
    await frames(3)
    expect(mesh.visible, "shown as it comes back").toBe(true)
  })

  it("S3: a leave is its exit laid over its animate: a key its exit doesn't name keeps its shown value", async () => {
    const { mesh, stage, frames } = stageOf()
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(createWard({ show: open, initial: { x: 0, y: 0 }, animate: { x: 1, y: 0.5 }, exit: { x: 0 }, transition: LINEAR }), mesh)
    })
    await frames(14)
    expect(mesh.position.x).toBeCloseTo(1)
    expect(mesh.position.y).toBeCloseTo(0.5)
    setOpen(false)
    await frames(3)
    expect(mesh.position.x, "x on its way out").toBeLessThan(1)
    expect(mesh.position.y, "y kept at its shown value, not taken back to its initial").toBeCloseTo(0.5)
  })

  it("S3: `visible` is the app's at the attach and at the component's end", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const shown = meshOf()
    scene.add(shown)
    // The app's own choice, which the attach leaves alone.
    mesh.visible = false
    const end = mounted(() => {
      stage.attach(createWard({ show: () => true, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR }), mesh)
      stage.attach(createWard({ show: () => true, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR }), shown)
    })
    await frames(14)
    expect(mesh.visible, "not shown by the attach").toBe(false)
    end()
    await frames(2)
    expect(shown.visible, "not hidden by its component's end").toBe(true)
  })

  it("S3: a ward whose `show` is off from the start has its Subject hidden at once, and shown as it first comes", async () => {
    const { mesh, stage, frames } = stageOf()
    const [open, setOpen] = createSignal(false)
    mounted(() => {
      stage.attach(createWard({ show: open, initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR }), mesh)
    })
    await frames(2)
    expect(mesh.visible, "off show from the start: hidden").toBe(false)
    setOpen(true)
    await frames(3)
    expect(mesh.visible, "shown as it comes").toBe(true)
  })

  it("S3: under reduced motion, a leave holds its Positional keys where they are while the rest of its exit plays (#1108)", async () => {
    const { mesh, stage, frames } = stageOf(undefined, { reducedMotion: "always" })
    mesh.material.transparent = true
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(createWard({ show: open, initial: { x: 1, opacity: 0 }, animate: { x: 1, opacity: 1 }, exit: { x: -1, opacity: 0 }, transition: LINEAR }), mesh)
    })
    await frames(14)
    expect(mesh.material.opacity, "shown").toBeCloseTo(1, 3)
    setOpen(false)
    flush()
    await later()
    const seen: Array<{ readonly x: number; readonly opacity: number }> = []
    for (let i = 0; i < 16; i++) {
      flush()
      stage.frame()
      seen.push({ x: mesh.position.x, opacity: mesh.material.opacity })
    }
    const visible = seen.filter((frame) => frame.opacity > 0.01)
    expect(visible.some((frame) => frame.opacity < 0.8), "the fade played").toBe(true)
    expect(visible.map((frame) => frame.x), "x held where it stood").toEqual(visible.map(() => 1))
  })

  it("S3: given `parent`, it joins the scene while it's on show, leaves once its exit has landed, and joins again", async () => {
    const { scene, stage, frames } = stageOf()
    const board = new Group()
    scene.add(board)
    const card = meshOf()
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(createWard({ show: open, initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR }), card, { parent: board })
    })
    await frames(14)
    expect(card.parent, "joined its parent").toBe(board)
    expect(card.scale.x).toBeCloseTo(1)
    setOpen(false)
    await frames(18)
    expect(card.parent, "left once its exit landed").toBeNull()
    expect(card.visible, "taken out, not hidden").toBe(true)
    setOpen(true)
    await frames(3)
    expect(card.parent, "joined again").toBe(board)
  })

  it("S3: on a Stage adopting a runtime, a Subject with no parent and none given has nowhere to join, and its attach says so", () => {
    allowDiagnostic("WARDIC_SUBJECT_NOWHERE_TO_JOIN", "the test attaches a parentless Subject with `dispose` on a Stage with no scene, to hear it refused")
    const made = WardicThree.make()
    const end = mounted(() => {
      const adopting = createStage({ wardic: made })
      expect(() => adopting.attach(createWard({ animate: { x: 1 } }), meshOf(), { dispose: true })).toThrow(coded("WARDIC_SUBJECT_NOWHERE_TO_JOIN", /Say where it joins/))
      const group = new Group()
      expect(() => adopting.attach(createWard({ animate: { x: 1 } }), meshOf(), { parent: group, dispose: true }), "given a parent").not.toThrow()
      expect(group.children.length, "it joined the parent given").toBe(1)
    })
    // The runtime is its maker's: ended after the Stage that adopted it.
    end()
    made.dispose()
  })

  it("S3: with `dispose`, its geometry and material are disposed once it has left", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    const disposed: Array<string> = []
    card.geometry.addEventListener("dispose", () => disposed.push("geometry"))
    card.material.addEventListener("dispose", () => disposed.push("material"))
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(createWard({ show: open, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR }), card, { parent: scene, dispose: true })
    })
    await frames(14)
    expect(disposed).toEqual([])
    setOpen(false)
    await frames(18)
    expect(disposed.sort()).toEqual(["geometry", "material"])
  })
})

describe("the Stage (S2)", () => {
  it("S2: it reads its scene and its camera now", () => {
    const { scene, camera, stage } = stageOf()
    expect(stage.scene()).toBe(scene)
    expect(stage.camera()).toBe(camera)
  })

  it("S2: a Subject in no scene, attached with nowhere to join, is said in development; one given `parent`, or in the scene, isn't", () => {
    allowDiagnostic("WARDIC_SUBJECT_IN_NO_SCENE", "the test attaches a Subject in no scene, to hear it said")
    const { scene, mesh, stage } = stageOf()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const said = (): number => warn.mock.calls.filter((call) => String(call[0]).includes("[WARDIC_SUBJECT_IN_NO_SCENE]")).length
    mounted(() => {
      stage.attach(createWard({ animate: { x: 1 } }), mesh)
      stage.attach(createWard({ animate: { x: 1 } }), meshOf(), { parent: scene })
      expect(said(), "neither is said").toBe(0)
      stage.attach(createWard({ animate: { x: 1 } }), meshOf())
    })
    if (DEV) expect(said(), "said once, of the one in no scene").toBe(1)
    else expect(said(), "nothing said in production").toBe(0)
    warn.mockRestore()
  })
})
