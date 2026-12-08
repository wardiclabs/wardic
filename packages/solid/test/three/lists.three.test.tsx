// `@wardic/solid/three`'s lists and presence (S6; the Stage API rethink's Q6, Q14, Q30), on `TestStage` in
// Node, on both of Solid's builds.
//
// - S6: a list's rows, attached by `stage.attach(rows, (row) => subject, { parent })`: none before the
//   attach; each joins `parent` as it's made and leaves once its exit has landed; a row's ward has its
//   `stage()`; a row's own target follows its place; with no `parent`, a row that goes is hidden.
// - S6: rows read bare in their component's body, then attached: the component runs once. Rows are
//   attached once at a time, and again once their attach has ended. A Frame effect over a row's read, made
//   in the row's own function rune, runs on the row's Stage.
// - S6: a presence, one ward for a value at a time: the last value's Subject leaves before the next one's
//   enters, the ward the same throughout; nothing shows for `undefined`; with no `parent`, the last one's
//   Subject is hidden and the next one's shown; a value made again under its `key` is the same value. A
//   ward with a `show` of its own, one taken already, and one attached already are refused.
import { createFrameEffect, createPresence, createRune, createWard, createWards } from "@wardic/solid/three"
import { type Accessor, createEffect, createRoot, createSignal, untrack } from "solid-js"
import { Group, type Mesh } from "three"
import { describe, expect, it } from "vitest"
import { allowDiagnostic } from "../diagnostics.ts"
import { coded, LINEAR, meshOf, mounted, rendered, stageOf } from "./harness.tsx"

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
      stage.attach(made, (row) => row.item, { parent: shelf })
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
      stage.attach(made, (row) => row.item)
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
    allowDiagnostic("STRICT_READ_UNTRACKED", "the test reads its rows bare in its component's body, which Solid reports: what the read then does is what's checked")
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
      stage.attach(rows, (row) => row.item, { parent: scene })
    })
    await frames(4)
    expect(runs, "the component ran once").toBe(1)
    expect(counts.at(-1), "an effect over the rows follows the attach").toBe(2)
  })

  it("S6: rows are attached once at a time: again once their attach has ended", async () => {
    allowDiagnostic("WARDIC_WARD_ATTACHED_TWICE", "the test attaches its rows twice, to hear the second refused")
    const { scene, stage, frames } = stageOf()
    const crates = [meshOf(), meshOf()]
    let rows!: ReturnType<typeof createWards<Mesh, [{ animate: { x: number } }]>>
    mounted(() => {
      rows = createWards(() => crates, { animate: { x: 1 } })
    })
    const end = createRoot((dispose) => {
      stage.attach(rows, (row) => row.item, { parent: scene })
      expect(() => stage.attach(rows, (row) => row.item, { parent: scene })).toThrow(coded("WARDIC_WARD_ATTACHED_TWICE", /attached already/))
      rendered(rows)
      return dispose
    })
    await frames(2)
    expect(untrack(rows).length).toBe(2)
    end()
    expect(untrack(rows), "no rows once their attach has ended").toEqual([])
    createRoot((dispose) => {
      expect(() => stage.attach(rows, (row) => row.item, { parent: scene }), "attached again").not.toThrow()
      rendered(rows)
      return dispose
    })
    await frames(2)
    expect(untrack(rows).length).toBe(2)
  })

  it("S6: a Frame effect over a row's read runs on the row's Stage", async () => {
    const { scene, stage, frames } = stageOf()
    const crates = [meshOf()]
    const seen: Array<number> = []
    // A behaviour of each row, as a function rune: made as the row's ward is, bound as the row is attached.
    const watched = createRune((ward) => {
      createFrameEffect(ward.read("x"), (x) => void seen.push(x as number))
      return {}
    })
    mounted(() => {
      const rows = createWards(() => crates, { initial: { x: 0 }, animate: { x: 1 }, transition: LINEAR }, watched)
      stage.attach(rows, (row) => row.item, { parent: scene })
      rendered(rows)
    })
    await frames(16)
    expect(seen.at(-1), "the row's read, in its Stage's frame").toBeCloseTo(1)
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
        swaps,
        () => {
          const value = now()
          if (value === undefined) return undefined
          return SHAPES[value]
        },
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

  it("S6: with no `parent`, the last value's Subject is hidden once it has gone, and the next one's shown as it comes", async () => {
    const { scene, stage, frames } = stageOf()
    const SHAPES = { box: meshOf(), ball: meshOf() }
    scene.add(SHAPES.box, SHAPES.ball)
    const [shape, setShape] = createSignal<"box" | "ball">("box")
    mounted(() => {
      const swaps = createWard({ initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR })
      const now = createPresence(swaps, shape)
      // eslint-disable-next-line solid/reactivity -- the accessor itself is the Subject the ward follows
      stage.attach(swaps, () => SHAPES[now() ?? "box"])
      rendered(now)
    })
    await frames(14)
    expect(SHAPES.box.scale.x).toBeCloseTo(1)
    setShape("ball")
    await frames(34)
    expect(SHAPES.box.visible, "the one that left is hidden").toBe(false)
    expect(SHAPES.ball.scale.x, "the next one came").toBeCloseTo(1)
    expect(SHAPES.ball.visible).toBe(true)
    setShape("box")
    await frames(34)
    expect(SHAPES.box.visible, "shown again as it comes back").toBe(true)
    expect(SHAPES.ball.visible).toBe(false)
  })

  it("S6: a value matched by its `key`: one made again under the same key is the same value, and nothing leaves", async () => {
    const { scene, stage, frames } = stageOf()
    const tile = meshOf()
    scene.add(tile)
    const [item, setItem] = createSignal({ id: "a", label: "first" })
    let shown!: Accessor<{ readonly id: string; readonly label: string } | undefined>
    mounted(() => {
      const swaps = createWard({ initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR })
      const now = createPresence(swaps, { value: item, key: (each) => each.id })
      stage.attach(swaps, tile)
      rendered(now)
      shown = now
    })
    await frames(14)
    expect(tile.scale.x).toBeCloseTo(1)
    setItem({ id: "a", label: "again" })
    await frames(4)
    expect(tile.scale.x, "the same key: nothing leaves").toBeCloseTo(1)
    expect(untrack(shown)?.label, "and the value on show is the latest under it").toBe("again")
  })

  it("S6: a ward with a `show` of its own, one taken already, and one attached already are each refused", () => {
    allowDiagnostic("WARDIC_PRESENCE_WARD_HAS_SHOW", "the test gives a presence a ward with a `show`, and one taken already, to hear each refused")
    allowDiagnostic("WARDIC_PRESENCE_AFTER_ATTACH", "the test gives a presence a ward that's attached, to hear it refused")
    const { mesh, stage } = stageOf()
    mounted(() => {
      expect(() => createPresence(createWard({ show: () => true }) as never, () => 1), "a `show` of its own").toThrow(coded("WARDIC_PRESENCE_WARD_HAS_SHOW", /`show` of its own/))
      const taken = createWard()
      createPresence(taken, () => 1)
      expect(() => createPresence(taken, () => 2), "taken already").toThrow(coded("WARDIC_PRESENCE_WARD_HAS_SHOW", /taken it already/))
      const attached = createWard()
      stage.attach(attached, mesh)
      expect(() => createPresence(attached, () => 1), "attached already").toThrow(coded("WARDIC_PRESENCE_AFTER_ATTACH", /attached already/))
    })
  })
})
