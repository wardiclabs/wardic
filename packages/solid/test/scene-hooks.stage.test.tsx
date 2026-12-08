// A scene's hooks, wards first, on a made-up Environment's Stage (probe: hooks-first; the Stage API
// rethink): `createWard`, `createWards` and `createPresence` whose wards a Stage's `attach` gives their
// Subjects, over `@wardic/object`, in Node with no DOM, on frames the test pumps as a Host loop would.
// What the scene's hooks share with every Environment's, run where nothing of three.js's or the page's
// can help: no element, no style, no Feature, no provider, no scene graph. The Stage here is made as an
// Environment's entry makes its own (`@wardic/solid/three`'s): the low-level Stage, and an `attach` over
// `attachWard` and `attachRows`.
//
// - HS1: runes join in a ward, and its attach gives it its Subject: `initial` from one rune, `animate`
//   and `transition` from another, and the Subject lands.
// - HS2: `show`: not shown, it leaves to its `initial` (it has no `exit`), `shown()` false at once and
//   `mounted()` false once it has landed.
// - HS3: a list's rows, each attached to its item: an item taken out stays among the rows until its
//   exit has landed, then goes.
// - HS4: one value at a time on one Subject: the value that was leaves before the next one enters.
// - HS5: what isn't carried is an error that says so as the ward is attached: `follow`, `props`, `tag`,
//   and a `subject`.
// - HS6: a scene's rune, by its type, has only keys its Stage's ward takes: each one given, none throws,
//   and a focus's and a view's, which the type leaves out, do.
// - HS7: a rune's `ref` is handed its ward's Subject and its Stage, each rune's in turn; undone once its
//   exit has landed and not as it starts to leave, and run again when it's shown again.
// - HS8: a row's `ref` is handed that row's Subject, and a Subject given as an accessor is followed:
//   the last one's undone and the next one's run.
// - HS9 (the rune-with grill's Q14): a rune carrying an API: the ward of it moves its Subject as the API
//   says, its getter read live, and a spread of it is its rune's keys alone.
// - HS10 (the hook-exit grill): a ward not shown leaves by its exit laid over its `animate`, as on the
//   page: a key its exit doesn't name keeps its shown value, not taken back to its `initial`.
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
import { attachRows, attachWard, createSceneWard, isRows, type SceneRuneOf, type SceneRuneWithOf, type SceneWard, type SceneWardOf } from "../src/hooks/scene.ts"
import { createScenePresence, createSceneWards, type SceneAttachOf, type ScenePresenceOf, type SceneWardsOf } from "../src/hooks/scene-lists.ts"
import { createRuneOnStage, createRuneWithOnStage } from "../src/hooks/stage.ts"

interface Box {
  readonly isBox: true
  readonly name: string
  x: number
  y: number
}

// The test Stage's Subjects, as an Environment adds its own: a scene's hooks take a Subject by its type.
declare module "@wardic/solid" {
  interface StageSubjects {
    readonly named: Box
  }
}

/** The test's Stage, as its hooks see it: where a ward meets its Subject. */
interface BoxStage {
  readonly attach: SceneAttachOf<BoxStage, undefined>
}

// The scene's hooks, typed by the test's Stage as an Environment's entry types them by its own.
const createWard = createSceneWard as unknown as SceneWardOf<BoxStage>
const createRune = createRuneOnStage as unknown as SceneRuneOf<BoxStage>
const createRuneWith = createRuneWithOnStage as unknown as SceneRuneWithOf<BoxStage>
const createWards = createSceneWards as unknown as SceneWardsOf<BoxStage>
const createPresence: ScenePresenceOf = createScenePresence

const box = (name: string, x = 0): Box => ({ isBox: true, name, x, y: 0 })

const LINEAR = { type: "tween", duration: 0.1, ease: "linear" } as const

/** A task: what the runtime's scheduler starts a run in. */
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const FRAME = 1000 / 60

/** A Stage over `@wardic/object`, on frames the test pumps, as `stage-ward.stage.test.tsx` makes one, with its `attach`. */
const makeStage = () => {
  const wardic = WardicObject.make()
  const pushed = Effect.runSync(TestInput.pushable())
  const input = Effect.runSync(Effect.scoped(Layer.build(pushed.layer))).pipe(Context.get(InputSource.InputSource))
  const environment = wardic.stageEnvironment
  const base: Stage = {
    isSubject: (value) => (value as { readonly isBox?: boolean } | undefined)?.isBox === true,
    ward: stageWard({ ...environment, input }),
    animate: wardic.animate as Stage["animate"],
    frameEffects: environment.frameEffects,
    input,
  }
  // One object: what a ward's `stage()` gives and what a rune's `ref` is handed is the Stage that attached it.
  const attachOne = (ward: unknown, subject: unknown): void => attachWard(stage, ward, subject, [])
  const attach = (attached: unknown, subject: unknown): void => {
    if (isRows(attached)) return attachRows(attached, subject as (row: never) => unknown, attachOne)
    attachOne(attached, subject)
  }
  const stage: Stage & BoxStage = Object.assign(base, { attach: attach as BoxStage["attach"] })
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
  return { stage, frames }
}

/** `stage`'s attach with its types' check left out: for a ward its types refuse, which it refuses as it runs too. */
const unchecked = (stage: BoxStage): ((ward: unknown, subject: Box) => void) => stage.attach as (ward: unknown, subject: Box) => void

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

describe("a scene's hooks, wards first, on a made-up Environment's Stage", () => {
  it("HS1: runes join in a ward, and its attach gives it its Subject", async () => {
    const { stage, frames } = makeStage()
    const crate = box("crate", 50)
    const Crate = () => {
      stage.attach(createWard({ initial: { x: 0 } }, { animate: { x: 100 }, transition: LINEAR }), crate)
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(1)
    expect(crate.x, "its `initial`, from the first rune").toBeLessThan(50)
    await frames(12)
    expect(crate.x, "its `animate`, from the second").toBe(100)
  })

  it("HS10: a ward not shown leaves by its exit laid over its animate: a key its exit doesn't name keeps its shown value", async () => {
    const { stage, frames } = makeStage()
    const crate = box("crate")
    const [shown, setShown] = createSignal(true)
    const Crate = () => {
      stage.attach(createWard({ show: shown, initial: { x: 0, y: 0 }, animate: { x: 100, y: 50 }, exit: { x: 0 }, transition: LINEAR }), crate)
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(12)
    expect([crate.x, crate.y]).toEqual([100, 50])
    setShown(false)
    await frames(3)
    expect(crate.x, "x on its way out").toBeLessThan(100)
    expect(crate.y, "y kept at its shown 50, not taken back to its initial").toBe(50)
  })

  it("HS2: a ward not shown leaves to its initial, and isn't mounted once it has landed", async () => {
    const { stage, frames } = makeStage()
    const crate = box("crate")
    const [shown, setShown] = createSignal(true)
    let made!: SceneWard<ReadonlyArray<unknown>, BoxStage>
    const Crate = () => {
      made = createWard({ show: shown, initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR })
      stage.attach(made, crate)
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
    const { stage, frames } = makeStage()
    const first = box("first")
    const second = box("second")
    const [list, setList] = createSignal<ReadonlyArray<Box>>([first, second])
    let rows!: Accessor<ReadonlyArray<{ readonly item: Box }>>
    const Crates = () => {
      const made = createWards(list, { initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR })
      stage.attach(made, (row) => row.item)
      rows = made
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
    const { stage, frames } = makeStage()
    const label = box("label")
    const [value, setValue] = createSignal<"one" | "two">("one")
    let current!: Accessor<"one" | "two" | undefined>
    const Label = () => {
      const swaps = createWard({ initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR })
      current = createPresence(swaps, value)
      stage.attach(swaps, label)
      return undefined
    }
    mountTree(() => <Label />)
    await frames(12)
    expect(label.x).toBe(100)
    expect(current()).toBe("one")
    setValue("two")
    await frames(3)
    expect(current(), "the one leaving is still the one there").toBe("one")
    expect(label.x, "on its way out").toBeLessThan(100)
    await frames(8)
    expect(current(), "the next came once it had gone").toBe("two")
    await frames(14)
    expect(label.x, "and entered, on the same Subject").toBe(100)
  })

  it("HS5: `follow`, `props`, `tag` and a `subject` are errors that say so, as the ward is attached", () => {
    const { stage } = makeStage()
    createRoot((dispose) => {
      const leader = createWard({ animate: { x: 1 } })
      // @ts-expect-error `follow` is no key of a scene's rune: its types say so before its attach does.
      const follows = createWard({ follow: leader })
      expect(() => unchecked(stage)(follows, box("other")), "follow").toThrow(/`follow` isn't carried/)
      // @ts-expect-error nor is `props`: a Stage's Subject is its app's own object, with nothing to spread into.
      const marked = createWard({ props: { role: "dialog" } })
      expect(() => unchecked(stage)(marked, box("marked")), "props").toThrow(/`props` isn't carried/)
      // @ts-expect-error nor `tag` (the gap grill's Q22): a Stage's Subject is no element.
      const tagged = createWard({ tag: "circle" })
      expect(() => unchecked(stage)(tagged, box("tagged")), "tag").toThrow(/`tag` isn't carried/)
      // @ts-expect-error nor a `subject`: its Stage gives it one.
      const keyed = createWard({ subject: box("keyed") })
      expect(() => unchecked(stage)(keyed, box("given")), "subject").toThrow(/takes no `subject`/)
      dispose()
    })
  })

  it("HS6: every key of Wardic's a scene's rune may have, its Stage's ward takes, and a focus's and a view's it throws for", () => {
    const { stage } = makeStage()
    createRoot((dispose) => {
      // Each key of Wardic's a scene's rune has: its Stage's ward has to take it. A Stage's own keys
      // aren't here: its drag's, which this Stage has nothing to drag with, and its `ref`, which the
      // hooks read and its ward's config never sees.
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
      expect(() => stage.attach(every, box("every")), "its own keys").not.toThrow()
      // What its types leave out, its Stage's ward throws for: the check above isn't passing for want of one.
      // @ts-expect-error a scene's rune has no `whileFocus`.
      const focused = createWard({ whileFocus: { x: 1 } })
      expect(() => unchecked(stage)(focused, box("focus")), "whileFocus").toThrow(/the page's/)
      // @ts-expect-error nor a `whileFocusWithin` (#1110).
      const within = createWard({ whileFocusWithin: { x: 1 } })
      expect(() => unchecked(stage)(within, box("within")), "whileFocusWithin").toThrow(/the page's/)
      // @ts-expect-error nor a `whileInView`.
      const viewed = createWard({ whileInView: { x: 1 } })
      expect(() => unchecked(stage)(viewed, box("view")), "whileInView").toThrow(/the page's/)
      dispose()
    })
  })

  it("HS7: a rune's ref is handed its ward's Subject and its Stage, undone once its exit has landed, and run again when it's shown again", async () => {
    const { stage, frames } = makeStage()
    const crate = box("crate")
    const log: Array<string> = []
    const stages: Array<unknown> = []
    const tells = (rune: string) =>
      createRune({
        ref: (subject, given) => {
          log.push(`on ${rune}: ${(subject as Box).name}`)
          stages.push(given)
          return () => void log.push(`off ${rune}`)
        },
      })
    const [shown, setShown] = createSignal(true)
    const Crate = () => {
      stage.attach(createWard({ show: shown, initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR }, tells("first"), tells("second")), crate)
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(2)
    expect(log, "each rune's, in turn, with the Subject").toEqual(["on first: crate", "on second: crate"])
    expect(stages, "and the Stage that attached it").toEqual([stage, stage])
    await frames(10)
    setShown(false)
    await frames(3)
    expect(crate.x, "on its way out").toBeLessThan(100)
    expect(log.length, "not undone as it starts to leave").toBe(2)
    await frames(12)
    expect(log.slice(2), "undone once it has gone, in the reverse").toEqual(["off second", "off first"])
    setShown(true)
    await frames(2)
    expect(log.slice(4), "run again as it's shown again").toEqual(["on first: crate", "on second: crate"])
  })

  it("HS8: a row's ref is handed that row's Subject, and a Subject given as an accessor is followed", async () => {
    const { stage, frames } = makeStage()
    const first = box("first")
    const second = box("second")
    const log: Array<string> = []
    const tells = createRune({
      ref: (subject) => {
        const name = (subject as Box).name
        log.push(`on ${name}`)
        return () => void log.push(`off ${name}`)
      },
    })
    const [list, setList] = createSignal<ReadonlyArray<Box>>([first, second])
    const [held, setHeld] = createSignal<Box>(first)
    const [asked, setAsked] = createSignal(0)
    const Crates = () => {
      stage.attach(createWards(list, { initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR }, tells), (row) => row.item)
      return undefined
    }
    mountTree(() => <Crates />)
    await frames(2)
    expect([...log].sort(), "each row's own").toEqual(["on first", "on second"])
    setList([first])
    await frames(16)
    expect(log.slice(2), "the row that left, once it had gone").toEqual(["off second"])
    // One ward over whichever Subject its accessor gives.
    log.length = 0
    const Held = () => {
      // Its accessor reads more than the Subject it gives: asked again, it may give the same one.
      const subject = (): Box => {
        asked()
        return held()
      }
      stage.attach(createWard({ animate: { x: 50 }, transition: LINEAR }, tells), subject)
      return undefined
    }
    mountTree(() => <Held />)
    await frames(2)
    expect(log).toEqual(["on first"])
    setHeld(second)
    await frames(2)
    expect(log, "the last one's undone, the next one's run").toEqual(["on first", "off first", "on second"])
    setAsked(1)
    await frames(2)
    expect(log, "the same Subject again is no change: nothing undone, nothing run").toEqual(["on first", "off first", "on second"])
  })

  it("HS9: a rune carrying an API moves its Subject as its API says, read live", async () => {
    const { stage, frames } = makeStage()
    const crate = box("crate")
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
          setTo(100)
        },
      },
    )
    const Crate = () => {
      stage.attach(createWard(pusher), crate)
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(12)
    expect(crate.x, "where its getter says first").toBe(0)
    pusher.push()
    await frames(12)
    expect(crate.x, "where its API sent it, read live").toBe(100)
    expect(Object.keys({ ...pusher }), "a spread of it: its rune's keys alone").toEqual(["animate", "transition"])
  })
})
