// `@wardic/solid/three`, wards first (the Stage API rethink's grills of 2026-12-06): a scene's ward and
// its attach, on `TestStage` in Node. Run on Solid's development build and on its production one.
//
// - S1: a ward before and after its attach (Q1, Q24, Q28). Before: nothing moves, a read gives its
//   `initial`, else the key's identity, else nothing; its waits wait; `animate` starts nothing, said once.
//   After: it moves its Subject at once, and its reads, its waits and its `stage()` are its Stage's. A
//   bare read in its component's body before the attach runs the component once.
// - S2: attach's rules (Q2): one Subject a ward and one ward a Subject; an accessor Subject, followed; its
//   end with the owner it's called under; no `subject` key.
// - S3: coming and going (Q5, Q29): a `show` ward's Subject hidden once its exit has landed and shown as it
//   comes back, `visible` untouched at the attach and at the component's end; given `parent`, it joins and
//   leaves the scene, disposed after with `dispose`.
import { animate, createWard, type StageWard } from "@wardic/solid/three"
import { createEffect, createRoot, createSignal, untrack } from "solid-js"
import { Group } from "three"
import { describe, expect, it, vi } from "vitest"
import { LINEAR, meshOf, mounted, stageOf } from "./harness.tsx"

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
      stage.attach(mesh, crate)
      expect(untrack(crate.stage), "its Stage at once").toBe(stage)
    })
    await frames(1)
    expect(mesh.position.x, "its initial, written before its first frame is drawn").toBeGreaterThanOrEqual(0.5)
    await frames(14)
    expect(mesh.position.x, "it ran to its target").toBeCloseTo(2)
    expect(untrack(crate.read("x")), "its read follows its Subject").toBeCloseTo(2)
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
      attach = () => stage.attach(mesh, crate)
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
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    let crate!: StageWard
    let settledAtOnce = false
    mounted(() => {
      crate = createWard()
      void animate(crate, { x: 3 }, LINEAR).then(() => {
        settledAtOnce = true
      })
      void animate(crate, { x: 3 }, LINEAR)
      stage.attach(mesh, crate)
    })
    await frames(2)
    expect(settledAtOnce, "resolved at once").toBe(true)
    expect(mesh.position.x, "started nothing").toBe(0)
    // Development's word alone: a production build says nothing.
    expect(warn.mock.calls.filter((call) => String(call[0]).includes("WARDIC_RUN_WITHOUT_SUBJECT")).length, "said once, at most").toBeLessThanOrEqual(1)
    warn.mockRestore()
    void animate(crate, { x: 3 }, LINEAR)
    await frames(14)
    expect(mesh.position.x, "after the attach it runs").toBeCloseTo(3)
  })

  it("S1: a ward read bare in its component's body, then attached: the component runs once, and an effect still follows the attach", async () => {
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
      stage.attach(mesh, crate)
    })
    await frames(14)
    expect(runs, "the component ran once").toBe(1)
    expect(mesh.position.x, "and its ward ran").toBeCloseTo(2)
    expect(seen.at(-1), "an effect over the same read follows the attach").toBe(true)
  })
})

describe("attach's rules (S2)", () => {
  it("S2: a second attach of a ward, and a second ward on a Subject, each throw", () => {
    const { mesh, stage } = stageOf()
    mounted(() => {
      const crate = createWard({ animate: { x: 1 } })
      stage.attach(mesh, crate)
      expect(() => stage.attach(meshOf(), crate), "a second attach of the ward").toThrow(/has a Subject already/)
      expect(() => stage.attach(mesh, createWard({ animate: { y: 1 } })), "a second ward on the Subject").toThrow(/has a ward already/)
    })
  })

  it("S2: it returns nothing, and a ward given a `subject` is refused", () => {
    const { mesh, stage } = stageOf()
    mounted(() => {
      expect(stage.attach(mesh, createWard()), "nothing").toBeUndefined()
      const keyed = createWard({ subject: meshOf() } as never)
      expect(() => stage.attach(meshOf(), keyed)).toThrow(/takes no `subject`/)
    })
  })

  it("S2: an accessor Subject is followed: the next one starts as the ward did", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const other = meshOf()
    scene.add(other)
    const [which, setWhich] = createSignal(mesh)
    // eslint-disable-next-line solid/reactivity -- a component's body: the accessor itself is the Subject the ward follows
    mounted(() => {
      stage.attach(which, createWard({ initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR }))
    })
    await frames(14)
    expect(mesh.position.x).toBeCloseTo(1)
    setWhich(other)
    await frames(14)
    expect(other.position.x, "the next Subject ran too").toBeCloseTo(1)
  })

  it("S2: it ends with the owner it's called under: the Subject is free for another ward, and the ward for another Subject", async () => {
    const { mesh, stage, frames } = stageOf()
    let crate!: StageWard
    mounted(() => {
      crate = createWard({ animate: { x: 1 }, transition: LINEAR })
    })
    const end = createRoot((dispose) => {
      stage.attach(mesh, crate)
      return dispose
    })
    await frames(14)
    expect(mesh.position.x).toBeCloseTo(1)
    end()
    expect(untrack(crate.stage), "its Stage gone with the attach").toBeUndefined()
    createRoot(() => {
      expect(() => stage.attach(mesh, crate), "attached again").not.toThrow()
    })
  })
})

describe("coming and going (S3)", () => {
  it("S3: a `show` ward's Subject is hidden once its exit has landed, and shown as it comes back", async () => {
    const { mesh, stage, frames } = stageOf()
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(mesh, createWard({ show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: -1 }, transition: LINEAR }))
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

  it("S3: `visible` is the app's at the attach and at the component's end", async () => {
    const { scene, mesh, stage, frames } = stageOf()
    const shown = meshOf()
    scene.add(shown)
    // The app's own choice, which the attach leaves alone.
    mesh.visible = false
    const end = mounted(() => {
      stage.attach(mesh, createWard({ show: () => true, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR }))
      stage.attach(shown, createWard({ show: () => true, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR }))
    })
    await frames(14)
    expect(mesh.visible, "not shown by the attach").toBe(false)
    end()
    await frames(2)
    expect(shown.visible, "not hidden by its component's end").toBe(true)
  })

  it("S3: given `parent`, it joins the scene while it's on show, leaves once its exit has landed, and joins again", async () => {
    const { scene, stage, frames } = stageOf()
    const board = new Group()
    scene.add(board)
    const card = meshOf()
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(card, createWard({ show: open, initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR }), { parent: board })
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

  it("S3: with `dispose`, its geometry and material are disposed once it has left", async () => {
    const { scene, stage, frames } = stageOf()
    const card = meshOf()
    const disposed: Array<string> = []
    card.geometry.addEventListener("dispose", () => disposed.push("geometry"))
    card.material.addEventListener("dispose", () => disposed.push("material"))
    const [open, setOpen] = createSignal(true)
    mounted(() => {
      stage.attach(card, createWard({ show: open, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR }), { parent: scene, dispose: true })
    })
    await frames(14)
    expect(disposed).toEqual([])
    setOpen(false)
    await frames(18)
    expect(disposed.sort()).toEqual(["geometry", "material"])
  })
})
