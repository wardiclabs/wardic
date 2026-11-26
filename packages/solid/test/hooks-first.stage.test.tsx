// The hooks over a Stage (probe: hooks-first): `createWard`, `createWards` and `createPresence` whose
// wards are a Stage's, over `@wardic/object`, in Node with no DOM, on frames the test pumps as a Host
// loop would. What the page's hooks share with another Environment's, run where nothing of the page's
// can help: no element, no style, no Feature, no provider.
//
// - HS1: parts join over a Stage's ward, its Subject given first: `initial` from one part, `animate`
//   and `transition` from another, and the Subject lands.
// - HS2: `show`: not shown, it leaves to its `initial` (it has no `exit`), `shown()` false at once and
//   `mounted()` false once it has landed.
// - HS3: a list's rows, each its item's Subject: an item taken out stays among the rows until its
//   exit has landed, then goes.
// - HS4: one value at a time on one Subject: the value that was leaves before the next one enters.
// - HS5: what isn't carried is an error that says so: a ward with no Subject, and `follow`.
// - HS6: a Stage's part, by its type, says only words its ward takes: each one given, none throws, and
//   a focus's and a view's, which the type leaves out, do.
import * as InputSource from "@wardic/core/InputSource"
import * as WardicObject from "@wardic/object/WardicObject"
import { type Stage, stageWard } from "@wardic/solid"
import { TestInput } from "@wardic/test"
import type { JSX } from "@solidjs/web"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { type Accessor, children, createRenderEffect, createRoot, createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import type { HookWard } from "../src/hooks/index.ts"
import { stageHooksOf, type StagePart } from "../src/hooks/stage.ts"
import type { StageDragConfig } from "../src/stage.ts"

interface Box {
  readonly isBox: true
  readonly name: string
  x: number
}

// The test Stage's Subjects, as an Environment adds its own: a scene's hooks take a Subject by its type.
declare module "@wardic/solid" {
  interface StageSubjects {
    readonly named: Box
  }
}

const box = (name: string, x = 0): Box => ({ isBox: true, name, x })

const LINEAR = { type: "tween", duration: 0.1, ease: "linear" } as const

/** A task: what the runtime's scheduler starts a run in. */
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const FRAME = 1000 / 60

/** A Stage over `@wardic/object`, on frames the test pumps, as `stage-ward.stage.test.tsx` makes one. */
const makeStage = () => {
  const wardic = WardicObject.make()
  const pushed = Effect.runSync(TestInput.pushable())
  const input = Effect.runSync(Effect.scoped(Layer.build(pushed.layer))).pipe(Context.get(InputSource.InputSource))
  const environment = wardic.stageEnvironment
  const stage: Stage = {
    isSubject: (value) => (value as { readonly isBox?: boolean } | undefined)?.isBox === true,
    ward: stageWard({ ...environment, input }),
    animate: wardic.animate as Stage["animate"],
    frameEffects: environment.frameEffects,
    input,
  }
  const clock = { time: 0 }
  /** `n` frames of the Host loop, Solid's updates applied before each. */
  const frames = async (n: number): Promise<void> => {
    flush()
    await later()
    for (let i = 0; i < n; i++) {
      flush()
      clock.time += FRAME
      wardic.frame(clock.time)
    }
    flush()
  }
  return { hooks: stageHooksOf(stage), frames }
}

/** What a renderer does with the tree: read it inside a root, tracked. */
const disposers: Array<() => void> = []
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

/** Reads `rows` where a renderer would, so they're made and kept as a list on the page's are. */
const rendered = <A,>(rows: Accessor<A>): void => {
  createRenderEffect(
    () => rows(),
    () => undefined,
  )
}

describe("the hooks over a Stage's ward (probe: hooks-first)", () => {
  it("HS1: parts join over a Stage's ward, its Subject first", async () => {
    const { hooks, frames } = makeStage()
    const crate = box("crate", 50)
    const Crate = () => {
      hooks.createWard(crate, { initial: { x: 0 } }, { animate: { x: 100 }, transition: LINEAR })
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(1)
    expect(crate.x, "its `initial`, from the first part").toBeLessThan(50)
    await frames(12)
    expect(crate.x, "its `animate`, from the second").toBe(100)
  })

  it("HS2: a ward not shown leaves to its initial, and isn't mounted once it has landed", async () => {
    const { hooks, frames } = makeStage()
    const crate = box("crate")
    const [shown, setShown] = createSignal(true)
    let made!: HookWard
    const Crate = () => {
      made = hooks.createWard(crate, { show: shown, initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR })
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(12)
    expect(crate.x).toBe(100)
    expect(made.mounted()).toBe(true)
    setShown(false)
    await frames(3)
    expect(made.shown(), "not shown from the moment it starts to leave").toBe(false)
    expect(crate.x, "on its way out").toBeLessThan(100)
    expect(made.mounted(), "and there until it has gone").toBe(true)
    await frames(12)
    expect(crate.x, "it left to its `initial`").toBe(0)
    expect(made.mounted()).toBe(false)
  })

  it("HS3: an item taken out of a list stays among its rows until its exit has landed", async () => {
    const { hooks, frames } = makeStage()
    const first = box("first")
    const second = box("second")
    const [list, setList] = createSignal<ReadonlyArray<Box>>([first, second])
    let rows!: Accessor<ReadonlyArray<{ readonly item: Box }>>
    const Crates = () => {
      rows = hooks.createWards(list, (row) => ({ subject: row.item }), { initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR })
      rendered(rows)
      return undefined
    }
    mountTree(() => <Crates />)
    await frames(12)
    expect([first.x, second.x], "each row's ward moved its own item").toEqual([100, 100])
    setList([first])
    await frames(3)
    expect(rows().map((row) => row.item.name), "the one leaving is still a row").toEqual(["first", "second"])
    expect(second.x, "on its way out").toBeLessThan(100)
    expect(first.x, "and the one that stays hasn't moved").toBe(100)
    await frames(12)
    expect(second.x).toBe(0)
    expect(rows().map((row) => row.item.name), "gone once it has landed").toEqual(["first"])
  })

  it("HS4: one value at a time: the value that was leaves before the next one enters", async () => {
    const { hooks, frames } = makeStage()
    const label = box("label")
    const [value, setValue] = createSignal<"one" | "two">("one")
    let current!: Accessor<{ readonly item: "one" | "two" } | undefined>
    const Label = () => {
      current = hooks.createPresence(value, { subject: label, initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR })
      rendered(current)
      return undefined
    }
    mountTree(() => <Label />)
    await frames(12)
    expect(label.x).toBe(100)
    expect(current()?.item).toBe("one")
    setValue("two")
    await frames(3)
    expect(current()?.item, "the one leaving is still the one there").toBe("one")
    expect(label.x, "on its way out").toBeLessThan(100)
    await frames(8)
    expect(current()?.item, "the next came once it had gone").toBe("two")
    await frames(14)
    expect(label.x, "and entered, on the same Subject").toBe(100)
  })

  it("HS5: a ward with no Subject, and `follow`, are errors that say so", () => {
    const { hooks } = makeStage()
    const crate = box("crate")
    createRoot((dispose) => {
      expect(() => hooks.createWard({ animate: { x: 1 } }), "no Subject").toThrow(/its Subject/)
      const leader = hooks.createWard(crate, { animate: { x: 1 } })
      // @ts-expect-error `follow` is no word of a Stage's part: its types say so before its ward does.
      expect(() => hooks.createWard(box("other"), { follow: leader }), "follow").toThrow(/`follow` isn't carried/)
      dispose()
    })
  })

  it("HS6: every word of Wardic's a Stage's part may say, its ward takes, and a focus's and a view's it throws for", () => {
    const { hooks } = makeStage()
    createRoot((dispose) => {
      // Each word of Wardic's a Stage's part has, by its type: a word added to the type is an error on
      // this object until it's here too, and then its ward has to take it. Its drag's keys aren't
      // here: they're the Stage's own type, and this Stage has nothing to drag with.
      const every = {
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
      } satisfies Required<Omit<StagePart, keyof StageDragConfig | "subject">>
      expect(() => hooks.createWard(box("every"), every), "its own words").not.toThrow()
      // What its types leave out, its ward throws for: the check above isn't passing for want of one.
      // @ts-expect-error a Stage's part has no `whileFocus`.
      expect(() => hooks.createWard(box("focus"), { whileFocus: { x: 1 } }), "whileFocus").toThrow(/the page's/)
      // @ts-expect-error nor a `whileInView`.
      expect(() => hooks.createWard(box("view"), { whileInView: { x: 1 } }), "whileInView").toThrow(/the page's/)
      dispose()
    })
  })
})
