// The hooks over a Stage (probe: hooks-first): `createWard`, `createWards` and `createPresence` whose
// wards are a Stage's, over `@wardic/object`, in Node with no DOM, on frames the test pumps as a Host
// loop would. What the page's hooks share with another Environment's, run where nothing of the page's
// can help: no element, no style, no Feature, no provider.
//
// - HS1: runes join over a Stage's ward, its Subject given first: `initial` from one rune, `animate`
//   and `transition` from another, and the Subject lands.
// - HS2: `show`: not shown, it leaves to its `initial` (it has no `exit`), `shown()` false at once and
//   `mounted()` false once it has landed.
// - HS3: a list's rows, each its item's Subject: an item taken out stays among the rows until its
//   exit has landed, then goes.
// - HS4: one value at a time on one Subject: the value that was leaves before the next one enters.
// - HS5: what isn't carried is an error that says so: a ward with no Subject, `follow`, and `props`.
// - HS6: a Stage's rune, by its type, has only keys its ward takes: each one given, none throws, and
//   a focus's and a view's, which the type leaves out, do.
// - HS7: a rune's `ref` is handed its ward's Subject, each rune's in turn; undone once its exit has
//   landed and not as it starts to leave, and run again when it's shown again.
// - HS8: a row's `ref` is handed that row's Subject, and a Subject given as an accessor is followed:
//   the last one's undone and the next one's run.
// - HS9 (the rune-with grill's Q14): a Stage's `createRuneWith`, a rune carrying an API: the ward of it
//   moves its Subject as the API says, its getter read live, and a spread of it is its rune's keys alone.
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
import { type StageHookWard, type StageKeys, stageHooksOf, type StageRune } from "../src/hooks/stage.ts"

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

const box = (name: string, x = 0): Box => ({ isBox: true, name, x, y: 0 })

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
  it("HS1: runes join over a Stage's ward, its Subject first", async () => {
    const { hooks, frames } = makeStage()
    const crate = box("crate", 50)
    const Crate = () => {
      hooks.createWard(crate, { initial: { x: 0 } }, { animate: { x: 100 }, transition: LINEAR })
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(1)
    expect(crate.x, "its `initial`, from the first rune").toBeLessThan(50)
    await frames(12)
    expect(crate.x, "its `animate`, from the second").toBe(100)
  })

  it("HS10: a ward not shown leaves by its exit laid over its animate: a key its exit doesn't name keeps its shown value", async () => {
    const { hooks, frames } = makeStage()
    const crate = box("crate")
    const [shown, setShown] = createSignal(true)
    const Crate = () => {
      hooks.createWard(crate, { show: shown, initial: { x: 0, y: 0 }, animate: { x: 100, y: 50 }, exit: { x: 0 }, transition: LINEAR })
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
    const { hooks, frames } = makeStage()
    const crate = box("crate")
    const [shown, setShown] = createSignal(true)
    let made!: StageHookWard<Box>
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

  it("HS5: a ward with no Subject, `follow` and `props` are errors that say so", () => {
    const { hooks } = makeStage()
    const crate = box("crate")
    createRoot((dispose) => {
      expect(() => hooks.createWard({ animate: { x: 1 } }), "no Subject").toThrow(/its Subject/)
      const leader = hooks.createWard(crate, { animate: { x: 1 } })
      // @ts-expect-error `follow` is no key of a Stage's rune: its types say so before its ward does.
      expect(() => hooks.createWard(box("other"), { follow: leader }), "follow").toThrow(/`follow` isn't carried/)
      // @ts-expect-error nor is `props`: a Stage's Subject is its app's own object, with nothing to spread into.
      expect(() => hooks.createWard(box("marked"), { props: { role: "dialog" } }), "props").toThrow(/`props` isn't carried/)
      // @ts-expect-error nor `tag` (the gap grill's Q22): a Stage's Subject is no element.
      expect(() => hooks.createWard(box("tagged"), { tag: "circle" }), "tag").toThrow(/`tag` isn't carried/)
      dispose()
    })
  })

  it("HS6: every key of Wardic's a Stage's rune may have, its ward takes, and a focus's and a view's it throws for", () => {
    const { hooks } = makeStage()
    createRoot((dispose) => {
      // Each key of Wardic's a Stage's rune has, by its type: a key added to the type is an error on
      // this object until it's here too, and then its ward has to take it. A Stage's own keys aren't
      // here: its drag's, which this Stage has nothing to drag with, and its `subject` and `ref`,
      // which the hooks read and its ward's config never sees.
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
      } satisfies Required<Omit<StageRune, keyof StageKeys>>
      expect(() => hooks.createWard(box("every"), every), "its own keys").not.toThrow()
      // What its types leave out, its ward throws for: the check above isn't passing for want of one.
      // @ts-expect-error a Stage's rune has no `whileFocus`.
      expect(() => hooks.createWard(box("focus"), { whileFocus: { x: 1 } }), "whileFocus").toThrow(/the page's/)
      // @ts-expect-error nor a `whileFocusWithin` (#1110).
      expect(() => hooks.createWard(box("within"), { whileFocusWithin: { x: 1 } }), "whileFocusWithin").toThrow(/the page's/)
      // @ts-expect-error nor a `whileInView`.
      expect(() => hooks.createWard(box("view"), { whileInView: { x: 1 } }), "whileInView").toThrow(/the page's/)
      dispose()
    })
  })

  it("HS7: a rune's ref is handed its ward's Subject, undone once its exit has landed, and run again when it's shown again", async () => {
    const { hooks, frames } = makeStage()
    const crate = box("crate")
    const log: Array<string> = []
    const tells = (rune: string) =>
      hooks.createRune({
        ref: (subject) => {
          log.push(`on ${rune}: ${(subject as Box).name}`)
          return () => void log.push(`off ${rune}`)
        },
      })
    const [shown, setShown] = createSignal(true)
    const Crate = () => {
      hooks.createWard(crate, { show: shown, initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR }, tells("first"), tells("second"))
      return undefined
    }
    mountTree(() => <Crate />)
    await frames(2)
    expect(log, "each rune's, in turn, with the Subject").toEqual(["on first: crate", "on second: crate"])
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
    const { hooks, frames } = makeStage()
    const first = box("first")
    const second = box("second")
    const log: Array<string> = []
    const tells = hooks.createRune({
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
      rendered(hooks.createWards(list, (row) => ({ subject: row.item, initial: { x: 0 }, animate: { x: 100 }, transition: LINEAR }), tells))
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
      hooks.createWard({ subject, animate: { x: 50 }, transition: LINEAR }, tells)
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

  it("HS9: a Stage's rune carrying an API moves its Subject as its API says, read live", async () => {
    const { hooks, frames } = makeStage()
    const crate = box("crate")
    const [to, setTo] = createSignal(0)
    const pusher = hooks.createRuneWith(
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
      hooks.createWard(crate, pusher)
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
