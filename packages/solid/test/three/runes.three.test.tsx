// `@wardic/solid/three`'s runes (S4; the Stage API rethink's Q4, Q13), on `TestStage` in Node, on both of
// Solid's builds.
//
// - S4: a rune's `ref` is handed its Subject while that's on show, then its Stage, and undone as it goes.
// - S4: a function rune is called as its ward is made, with the ward itself: its `on`, `when`, `next`, `read`
//   and `stage()` taken in its body are the ward's own once it's attached, and its `drag.onPress` hears a
//   press on its Subject. What it reads in its body it reads where it's followed.
// - S4: a rune carrying an API (`createRuneWith`) is a rune, its API read live.
import { createRune, createRuneWith, createWard, type ThreeStage } from "@wardic/solid/three"
import { createEffect, createSignal } from "solid-js"
import { describe, expect, it } from "vitest"
import { LINEAR, mounted, stageOf } from "./harness.tsx"

describe("a rune reaches its Stage (S4)", () => {
  it("S4: a rune's `ref` is handed its Subject and its Stage, and undone once its Subject is off show", async () => {
    const { mesh, stage, frames } = stageOf()
    const handed: Array<unknown> = []
    const [open, setOpen] = createSignal(true)
    const marks = createRune({
      ref: (subject, given) => {
        handed.push(subject, given)
        return () => void handed.push("undone")
      },
    })
    mounted(() => {
      stage.attach(createWard(marks, { show: open, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR }), mesh)
    })
    await frames(1)
    expect(handed[0], "its Subject").toBe(mesh)
    expect(handed[1], "then its Stage").toBe(stage)
    setOpen(false)
    await frames(18)
    expect(handed[2], "undone once its exit has landed").toBe("undone")
  })

  it("S4: a function rune is called as its ward is made, and what it takes in its body is the ward's once attached", async () => {
    const { mesh, stage, frames } = stageOf()
    const told: Array<string> = []
    const stages: Array<ThreeStage | undefined> = []
    const xs: Array<number> = []
    const SCALE = { true: 1.5, false: 1 } as const
    let calls = 0
    const listens = createRune((ward) => {
      calls++
      ward.on("panStart", () => told.push("on panStart"))
      void ward.next("panEnd").then(() => told.push("next panEnd"))
      ward.drag.onPress(() => told.push("press"))
      createEffect(ward.when("pan"), () => void told.push("when pan"))
      createEffect(
        () => ward.stage(),
        (now) => void stages.push(now),
      )
      const x = ward.read("x")
      createEffect(x, (now) => void xs.push(now as number))
      // A target's accessor over the ward's own read: what it gave follows its hover.
      return { animate: () => ({ x: 1, scale: SCALE[String(ward.hovering()) as "true" | "false"] }), transition: LINEAR }
    })
    let attach!: () => void
    mounted(() => {
      const handle = createWard(listens)
      expect(calls, "called as the ward is made, before any Stage").toBe(1)
      attach = () => stage.attach(handle, mesh)
      attach()
    })
    await frames(14)
    expect(stages.at(-1), "its `stage()`, followed from its body's effect").toBe(stage)
    expect(xs.at(-1), "its `read`, followed from its body's effect, is its Subject's once attached").toBeCloseTo(1)
    stage.pointer.over(mesh)
    // The hover is told at a frame's raycast, and the run it starts begins a task later.
    await frames(1)
    await frames(14)
    expect(mesh.scale.x, "a target's accessor in what it gave follows its ward").toBeCloseTo(1.5)
    stage.pointer.down()
    const from = stage.pointer.position()
    stage.pointer.at(from.x + 30, from.y)
    await frames(2)
    stage.pointer.up()
    await frames(2)
    expect(told.filter((each) => each === "press").length, "its drag's press").toBe(1)
    expect(told).toContain("on panStart")
    expect(told).toContain("when pan")
    expect(told).toContain("next panEnd")
    expect(calls, "called once").toBe(1)
  })

  it("S4: a rune carrying an API moves its Subject as its API says, read live", async () => {
    const { mesh, stage, frames } = stageOf()
    const [to, setTo] = createSignal(0)
    const pusher = createRuneWith(
      {
        get animate() {
          return { x: to() }
        },
        transition: LINEAR,
      },
      {
        push: (): void => {
          setTo(1)
        },
      },
    )
    mounted(() => {
      stage.attach(createWard(pusher), mesh)
    })
    await frames(14)
    expect(mesh.position.x, "where its getter says first").toBe(0)
    pusher.push()
    await frames(14)
    expect(mesh.position.x, "where its API sent it, read live").toBeCloseTo(1)
    expect(Object.keys({ ...pusher }), "a spread of it: its rune's keys alone").toEqual(["animate", "transition"])
  })
})
