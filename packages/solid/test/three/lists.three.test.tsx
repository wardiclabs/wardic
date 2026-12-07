// `@wardic/solid/three`'s lists and presence (S6; the Stage API rethink's Q6, Q14, Q30), on `TestStage` in
// Node, on both of Solid's builds.
//
// - S6: a list's rows, attached by `stage.attachEach(rows, (row) => subject, { parent })`: none before the
//   attach; each joins `parent` as it's made and leaves once its exit has landed; a row's ward has its
//   `stage()`; a row's own target follows its place; with no `parent`, a row that goes is hidden.
// - S6: rows read bare in their component's body, then attached: the component runs once.
// - S6: a presence, one ward for a value at a time: the last value's Subject leaves before the next one's
//   enters, the ward the same throughout; nothing shows for `undefined`.
import { createPresence, createWard, createWards } from "@wardic/solid/three"
import { type Accessor, createEffect, createSignal, untrack } from "solid-js"
import { Group, type Mesh } from "three"
import { describe, expect, it } from "vitest"
import { LINEAR, meshOf, mounted, rendered, stageOf } from "./harness.tsx"

describe("a list's rows (S6)", () => {
  it("S6: each row joins `parent` as it's made, leaves once its exit has landed, and has its Stage", async () => {
    const { scene, stage, frames } = stageOf()
    const shelf = new Group()
    scene.add(shelf)
    const [crates, setCrates] = createSignal<ReadonlyArray<Mesh>>([meshOf(), meshOf()])
    let rows!: Accessor<ReadonlyArray<{ readonly stage: Accessor<unknown>; readonly item: Mesh }>>
    mounted(() => {
      const made = createWards(crates, (row) => ({ animate: () => ({ scale: 1, x: row.index() }) }), { initial: { scale: 0 }, exit: { scale: 0 }, transition: LINEAR })
      expect(untrack(made), "no rows before the attach").toEqual([])
      stage.attachEach(made, (row) => row.item, { parent: shelf })
      rendered(made)
      rows = made
    })
    await frames(14)
    expect(untrack(rows).length).toBe(2)
    expect(untrack(rows)[1]!.stage(), "a row's ward has its Stage").toBe(stage)
    expect(shelf.children.length, "each row's Subject joined").toBe(2)
    expect(untrack(crates)[1]!.position.x, "a row's own target").toBeCloseTo(1)
    setCrates((list) => list.slice(0, 1))
    await frames(4)
    expect(shelf.children.length, "still there while it leaves").toBe(2)
    await frames(16)
    expect(shelf.children.length, "left once its exit landed").toBe(1)
    setCrates((list) => [...list, meshOf()])
    await frames(14)
    expect(shelf.children.length, "a row added later joins too").toBe(2)
  })

  it("S6: with no `parent`, a row that goes is hidden where it is", async () => {
    const { scene, stage, frames } = stageOf()
    const first = meshOf()
    const second = meshOf()
    scene.add(first, second)
    const [crates, setCrates] = createSignal<ReadonlyArray<Mesh>>([first, second])
    mounted(() => {
      const made = createWards(crates, { initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR })
      stage.attachEach(made, (row) => row.item)
      rendered(made)
    })
    await frames(14)
    expect(second.visible).toBe(true)
    setCrates((list) => list.slice(0, 1))
    await frames(20)
    expect(second.visible, "hidden once its exit has landed").toBe(false)
    expect(second.parent, "the scene's graph left alone").toBe(scene)
    expect(first.visible, "the one that stays is untouched").toBe(true)
  })

  it("S6: rows read bare in their component's body, then attached: the component runs once, and an effect follows them", async () => {
    const { scene, stage, frames } = stageOf()
    let runs = 0
    const counts: Array<number> = []
    mounted(() => {
      runs++
      const rows = createWards(() => [meshOf(), meshOf()], { animate: { x: 1 }, transition: LINEAR })
      void rows()
      createEffect(
        () => rows().length,
        (count) => void counts.push(count),
      )
      stage.attachEach(rows, (row) => row.item, { parent: scene })
    })
    await frames(4)
    expect(runs, "the component ran once").toBe(1)
    expect(counts.at(-1), "an effect over the rows follows the attach").toBe(2)
  })

  it("S6: rows are attached once", () => {
    const { scene, stage } = stageOf()
    mounted(() => {
      const rows = createWards(() => [meshOf()], { animate: { x: 1 } })
      stage.attachEach(rows, (row) => row.item, { parent: scene })
      expect(() => stage.attachEach(rows, (row) => row.item, { parent: scene })).toThrow(/attached already/)
    })
  })
})

describe("a presence (S6)", () => {
  it("S6: one ward, a value at a time: the last one leaves before the next one enters", async () => {
    const { scene, stage, frames } = stageOf()
    const shapes = new Group()
    scene.add(shapes)
    const SHAPES = { box: meshOf(), ball: meshOf() }
    const [shape, setShape] = createSignal<"box" | "ball" | undefined>("box")
    let shown!: Accessor<"box" | "ball" | undefined>
    mounted(() => {
      const swaps = createWard({ initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR })
      const now = createPresence(swaps, shape)
      stage.attach(
        () => {
          const value = now()
          if (value === undefined) return undefined
          return SHAPES[value]
        },
        swaps,
        { parent: shapes },
      )
      rendered(now)
      shown = now
    })
    await frames(14)
    expect(untrack(shown)).toBe("box")
    expect(shapes.children).toEqual([SHAPES.box])
    expect(SHAPES.box.scale.x).toBeCloseTo(1)
    setShape("ball")
    await frames(4)
    expect(shapes.children, "the last one leaves first").toEqual([SHAPES.box])
    expect(untrack(shown), "still the value on show").toBe("box")
    await frames(30)
    expect(untrack(shown)).toBe("ball")
    expect(shapes.children, "then the next one enters").toEqual([SHAPES.ball])
    expect(SHAPES.ball.scale.x, "from its initial, to its target").toBeCloseTo(1)
    setShape(undefined)
    await frames(30)
    expect(untrack(shown), "nothing on show").toBeUndefined()
    expect(shapes.children).toEqual([])
  })
})
