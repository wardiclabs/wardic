// A hooks ward's keys that ask, still loading as it's made (#1124's PR 4, Q59, Q63): core asks for a gesture by the
// keys its runes give (core's `while` keys, and its Environment's own `drag`), with no value read in its component's
// body, and what its first need reads of their values to work out its place among the wards it leads and follows is
// read in the computation that attaches it, tracked: a value still loading holds that computation, never its
// component, and it's attached once it lands. In a real browser with a real mouse and keyboard; the Solid 2 gate
// fails a test on a diagnostic.
//
// For each of core's keys that ask (`whileHover`, `whileTap`, `whilePress`, `whileFocus`, `whileFocusWithin`,
// `whileInView` and `whileDrag`), given as an accessor of a memo still loading, under a `<Loading>`:
// - AK1: one made above the ward's component: the component renders at once, once, with no fallback; once its value
//   lands, its gesture works (its look shows), and the component never renders again. Read as it was, the component
//   waited for it, and rendered again once it landed.
// - AK2: one made in the ward's own component: the same. Read as it was, each wait made its memo again, loading
//   again, and the component rendered again and again, the dev build's and the production build's.
// - AK3 and AK4, each of them and `drag`: given as a plain value, and as a signal holding it, its gesture works as it
//   did, the component rendered once.
// - AK5: `drag` still loading, made above its component and in it: its ward reads it as it's made too, for its drag's
//   defaults, as it reads `animate` (`hooks-first-async`' AS1), and a key it reads then holds its `<Loading>` until it
//   lands. The component renders once, and once `drag` lands it drags. Read as it was, the component rendered again,
//   and made in it, again and again.
// - AK6: a `whileDrag` given as it is, its `drag` still loading in the component: the same, its look on as it drags.
// - AK7: a follower of a leader with variants, its `whileHover` reading a memo its own component makes: a follower
//   with no variants of its own reads none of its names to take its place; rendered at once, once, its look shows
//   once it lands. Read as it was, it rendered again and again.
// - AK8: a ward with variants of its own, its `whileHover` reading a memo its component makes: rendered at once,
//   once, its attach held for the value its node needs, its look on once it lands. Read as it was, it rendered again
//   and again; read as it was attached, Solid halted.
// - AK9: a ward made in a `<Show>`'s child as its item comes, its `whileHover` reading the item: it reads the item the
//   update renders with, not the one before it, which is none.
// - AK10: a `whileHover` given as a signal holding none is asked for as the ward is made, its gesture's code
//   fetched and watched: the pointer resting on it as its look comes, the look shows with no move.
// - AK11: a `whilePress` given with no value is asked for as the ward is made, its press's code brought, and gives its
//   element no tab stop while it has no look (the review of PR 4, Q75): the look decides the tab stop, not the key.
// - AK12: a leader with no variants whose `whileHover` names a variant through a memo its component makes, and a
//   follower with variants in a child component: the follower reads its leader's context as it's made as the hooks
//   read a key (no reader), the leader's name still loading holds the boundary, and each component renders once; once
//   it lands, the leader hovered lights its follower. Read as it was, the follower's body read the leader's name, and
//   the leader rendered again and again.
// - AK13: the same where the leader has variants and names of its own, its `whileHover` its only name still loading:
//   its follower's read of its context, its first need, stops before it makes anything, and the leader is attached
//   once its name lands; each component renders once, and the leader hovered lights its follower.
// - AK14: a leader's followers, each with variants, take their places with it before any of them is attached, where
//   its binding reads what their first needs read: their entrance is staggered, as each counts from its leader's first
//   Retarget.
//
// `whilePress` has no look of its own: what its ask does is a press's watch, and while its value is one, the element's
// tab stop (the Keyboard press), and that's what's read.
import type * as Feature from "@wardic/dom/unstable/Feature"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import * as Keys from "@wardic/dom/unstable/features/Keys"
import type { JSX } from "@solidjs/web"
import { type Accessor, createMemo, createSignal, Loading, Show } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import { useFeatureRegistry } from "../src/provider.tsx"
import "./browser-commands.ts"
import { leftOf, opacityOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { add, centreOf, glide, mouse, OFF, resetScene, settle } from "./reorder-scene.tsx"

afterEach(async () => {
  ;(document.activeElement as HTMLElement | null)?.blur()
  await resetScene()
})

// A square inside the test iframe, a button before it and one inside it, for the keyboard's focus.
const CSS = ".ak-piece{position:absolute;top:60px;left:60px;width:80px;height:80px;background:#9cf}"

const FAST = { duration: 0.05 } as const

/** Its look under its gesture. */
const LOOK = { opacity: 0.5 } as const

/** Core's keys that ask for a gesture. */
type WhileKey = "whileHover" | "whileTap" | "whilePress" | "whileFocus" | "whileFocusWithin" | "whileInView" | "whileDrag"

/** The keys that ask for a gesture: core's, and the page's own `drag`. */
type Key = WhileKey | "drag"

const WHILE_KEYS: ReadonlyArray<WhileKey> = ["whileHover", "whileTap", "whilePress", "whileFocus", "whileFocusWithin", "whileInView", "whileDrag"]

const KEYS: ReadonlyArray<Key> = [...WHILE_KEYS, "drag"]

/** A mounted piece. */
interface Scene {
  readonly piece: () => HTMLElement
  readonly before: () => HTMLElement
  readonly inside: () => HTMLElement
  /** How many times its component has rendered. */
  readonly renders: () => number
  /** Whether its `<Loading>`'s fallback shows. */
  readonly waiting: () => boolean
}

/** What a key is tried with: what the ward is given beside it, its value once landed, and its gesture driven. */
interface Case {
  readonly base: object
  readonly landed: unknown
  /** What the piece is given beside its ward: a tab stop, where it takes the keyboard's focus of itself. */
  readonly attrs: object
  /** Its gesture driven on the piece, until what the key does shows. */
  readonly works: (scene: Scene) => Promise<void>
}

/** Tabs until `el` has the focus: the first Tab may land on the test's own frame. */
const tabTo = async (el: Element): Promise<void> => {
  for (let i = 0; i < 6; i++) {
    if (document.activeElement === el) return
    await commands.realKey("press", "Tab")
  }
  expect(document.activeElement, "tabbed to it").toBe(el)
}

/** The piece at its look. */
const looks = (scene: Scene, what: string): Promise<void> => until(() => opacityOf(scene.piece()) < 0.55, 2000, what)

/** The pointer onto the piece, from off it. */
const onto = async (scene: Scene): Promise<void> => {
  await mouse.move(OFF)
  await mouse.move(centreOf(scene.piece()))
}

/** The piece under the pointer at its hover look. */
const hovered = async (scene: Scene): Promise<void> => {
  await onto(scene)
  await looks(scene, "its hover look on")
}

/** A drag of the piece 60 px right, held, and the piece moved with it. */
const dragged = async (scene: Scene): Promise<void> => {
  const from = leftOf(scene.piece())
  const at = centreOf(scene.piece())
  await mouse.move(at)
  await mouse.down(at)
  await glide(at, add(at, 60, 0), 6)
  await until(() => leftOf(scene.piece()) - from > 40, 2000, "dragged")
}

const CASES: Readonly<Record<Key, Case>> = {
  whileHover: { base: {}, landed: LOOK, attrs: {}, works: hovered },
  whileTap: {
    base: {},
    landed: LOOK,
    attrs: {},
    works: async (scene) => {
      await onto(scene)
      await mouse.down(centreOf(scene.piece()))
      await looks(scene, "its tap look on")
      await mouse.up(centreOf(scene.piece()))
    },
  },
  whilePress: {
    base: {},
    landed: LOOK,
    attrs: {},
    works: (scene) => until(() => scene.piece().getAttribute("tabindex") === "0", 2000, "a press watched: its tab stop"),
  },
  whileFocus: {
    base: {},
    landed: LOOK,
    attrs: { tabindex: "0" },
    works: async (scene) => {
      scene.before().focus()
      await tabTo(scene.piece())
      await looks(scene, "its focus look on")
    },
  },
  whileFocusWithin: {
    base: {},
    landed: LOOK,
    attrs: {},
    works: async (scene) => {
      scene.before().focus()
      await tabTo(scene.inside())
      await looks(scene, "its focus-within look on")
    },
  },
  whileInView: { base: {}, landed: LOOK, attrs: {}, works: (scene) => looks(scene, "its in-view look on") },
  whileDrag: {
    base: { drag: "x", dragMomentum: false },
    landed: LOOK,
    attrs: {},
    works: async (scene) => {
      await dragged(scene)
      await looks(scene, "its drag look on")
    },
  },
  drag: { base: { dragMomentum: false }, landed: "x", attrs: {}, works: dragged },
}

/** A value that lands when the test says so. */
const later = <A,>() => {
  let land!: (value: A) => void
  const promise = new Promise<A>((resolve) => {
    land = resolve
  })
  return { promise, land }
}

/**
 * The piece, its ward made by `make` in its component, under a `<Loading>`: `above` made in the component above it,
 * handed down. A component that renders more than 20 times renders a stub, so a page that would render again and
 * again comes back.
 */
const mountWith = (attrs: object, above: () => Accessor<unknown> | undefined, make: (above: Accessor<unknown> | undefined) => HookWard): Scene => {
  let renders = 0
  const Piece = (props: { readonly above: Accessor<unknown> | undefined }): JSX.Element => {
    renders += 1
    if (renders > 20) return <p data-looped>looped</p>
    const ward = make(props.above)
    return (
      <div class="ak-piece" data-piece {...attrs} {...ward}>
        <button data-inside>in</button>
      </div>
    )
  }
  const Page = (): JSX.Element => {
    const given = above()
    return (
      <Loading fallback={<p data-waiting>waiting</p>}>
        <Piece above={given} />
      </Loading>
    )
  }
  const { host } = mount(() => (
    <section>
      <style>{CSS}</style>
      <button data-before>before</button>
      <Page />
    </section>
  ))
  return {
    piece: () => host.querySelector<HTMLElement>("[data-piece]")!,
    before: () => host.querySelector<HTMLElement>("[data-before]")!,
    inside: () => host.querySelector<HTMLElement>("[data-inside]")!,
    renders: () => renders,
    waiting: () => host.querySelector("[data-waiting]") !== null,
  }
}

/** The piece, its ward given `key` as `valueOf` gives it beside the key's case's own. */
const mountCase = (key: Key, above: () => Accessor<unknown> | undefined, valueOf: (above: Accessor<unknown> | undefined) => unknown): Scene =>
  mountWith(CASES[key].attrs, above, (given) => createWard({ initial: { opacity: 1 }, transition: FAST, ...CASES[key].base, [key]: valueOf(given) } as Parameters<typeof createWard>[0]))

/** The piece made at once, once, with no fallback. */
const madeAtOnce = (scene: Scene): void => {
  expect(scene.waiting(), "no fallback: its component didn't wait").toBe(false)
  expect(scene.piece(), "the piece rendered at once").not.toBeNull()
  expect(scene.renders(), "its component rendered once").toBe(1)
}

/** Its `<Loading>` holding the piece back, its component rendered once. */
const heldOnce = (scene: Scene): void => {
  expect(scene.waiting(), "its fallback while the key loads").toBe(true)
  expect(scene.renders(), "its component rendered once").toBe(1)
}

/** Where a key's memo is made: above the ward's component, handed down, or in it. */
const SHAPES = {
  above: {
    above: (promise: Promise<unknown>) => (): Accessor<unknown> => createMemo(() => promise),
    valueOf: (_promise: Promise<unknown>) => (above: Accessor<unknown> | undefined) => () => above!(),
  },
  inside: {
    above: (_promise: Promise<unknown>) => (): undefined => undefined,
    valueOf: (promise: Promise<unknown>) => () => {
      const value = createMemo(() => promise)
      return () => value()
    },
  },
} as const

describe("a hooks ward's keys that ask, still loading as it's made (#1124's PR 4, Q59)", () => {
  it.each(WHILE_KEYS)("AK1 (%s): a memo still loading, made above its component: rendered at once, once, its gesture asked for as the value lands", async (key) => {
    const { promise, land } = later<unknown>()
    const scene = mountCase(key, SHAPES.above.above(promise), SHAPES.above.valueOf(promise))
    await settle()
    madeAtOnce(scene)
    land(CASES[key].landed)
    await settle()
    await CASES[key].works(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it.each(WHILE_KEYS)("AK2 (%s): a memo still loading, made in its own component: rendered at once, once, its gesture asked for as the value lands", async (key) => {
    const { promise, land } = later<unknown>()
    const scene = mountCase(key, SHAPES.inside.above(promise), SHAPES.inside.valueOf(promise))
    await settle()
    madeAtOnce(scene)
    land(CASES[key].landed)
    await settle()
    await CASES[key].works(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it.each(KEYS)("AK3 (%s): given as a plain value, its gesture works", async (key) => {
    const scene = mountCase(
      key,
      () => undefined,
      () => CASES[key].landed,
    )
    await settle()
    madeAtOnce(scene)
    await CASES[key].works(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it.each(KEYS)("AK4 (%s): given as a signal holding it, its gesture works, and its value taken away tells nothing", async (key) => {
    let set: (value: unknown) => void = () => {}
    const scene = mountCase(
      key,
      () => undefined,
      () => {
        const [value, setValue] = createSignal<unknown>(CASES[key].landed)
        set = (next) => void setValue(() => next)
        return value
      },
    )
    await settle()
    madeAtOnce(scene)
    await CASES[key].works(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
    await resetScene()
    set(undefined)
    await settle()
  })

  it.each(["above", "inside"] as const)("AK5 (%s): a `drag` still loading holds its `<Loading>` as the keys its ward reads as it's made do; rendered once, it drags once it lands", async (shape) => {
    const { promise, land } = later<unknown>()
    const scene = mountCase("drag", SHAPES[shape].above(promise), SHAPES[shape].valueOf(promise))
    await settle()
    heldOnce(scene)
    land("x")
    await settle()
    await dragged(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it("AK6: a `whileDrag` given as it is, its `drag` still loading in its component: rendered once, it drags with its look once `drag` lands", async () => {
    const { promise, land } = later<unknown>()
    const scene = mountWith({}, SHAPES.inside.above(promise), () => {
      const drags = createMemo(() => promise)
      return createWard({ initial: { opacity: 1 }, transition: FAST, whileDrag: LOOK, drag: () => drags() as "x", dragMomentum: false })
    })
    await settle()
    heldOnce(scene)
    land("x")
    await settle()
    await dragged(scene)
    await looks(scene, "its drag look on")
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it("AK7: a follower whose `whileHover` reads a memo its own component makes: rendered at once, once, its look on once it lands", async () => {
    const { promise, land } = later<unknown>()
    let renders = 0
    const Piece = (props: { readonly leader: HookWard }): JSX.Element => {
      renders += 1
      if (renders > 20) return <p data-looped>looped</p>
      const look = createMemo(() => promise)
      const ward = createWard({ follow: props.leader, initial: { opacity: 1 }, transition: FAST, whileHover: () => look() as typeof LOOK })
      return <div class="ak-piece" data-piece {...ward} />
    }
    const Leader = (): JSX.Element => {
      const leader = createWard({ variants: { rest: {}, lit: {} }, initial: "rest", animate: "rest" })
      return (
        <section {...leader}>
          <Piece leader={leader} />
        </section>
      )
    }
    const { host } = mount(() => (
      <div>
        <style>{CSS}</style>
        <Loading fallback={<p data-waiting>waiting</p>}>
          <Leader />
        </Loading>
      </div>
    ))
    const scene: Scene = {
      piece: () => host.querySelector<HTMLElement>("[data-piece]")!,
      before: () => host.querySelector<HTMLElement>("[data-piece]")!,
      inside: () => host.querySelector<HTMLElement>("[data-piece]")!,
      renders: () => renders,
      waiting: () => host.querySelector("[data-waiting]") !== null,
    }
    await settle()
    madeAtOnce(scene)
    land(LOOK)
    await settle()
    await hovered(scene)
    expect(renders, "its component rendered once").toBe(1)
  })

  it("AK8: a ward with variants of its own, its `whileHover` reading a memo its component makes: rendered at once, once, its look on once it lands", async () => {
    const { promise, land } = later<unknown>()
    const scene = mountWith({}, SHAPES.inside.above(promise), () => {
      const look = createMemo(() => promise)
      return createWard({ variants: { rest: { opacity: 1 } }, initial: "rest", animate: "rest", transition: FAST, whileHover: () => look() as typeof LOOK })
    })
    await settle()
    madeAtOnce(scene)
    land(LOOK)
    await settle()
    await hovered(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it("AK9: a ward made in a `<Show>`'s child as its item comes, its `whileHover` reading the item, reads the item the update renders with", async () => {
    const [item, setItem] = createSignal<{ readonly opacity: number } | undefined>(undefined)
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Show when={item()}>
          {(it) => {
            const ward = createWard({ initial: { opacity: 1 }, transition: FAST, whileHover: () => ({ opacity: it().opacity }) })
            return <div class="ak-piece" data-piece {...ward} />
          }}
        </Show>
      </section>
    ))
    await settle()
    setItem({ opacity: 0.5 })
    await settle()
    const piece = (): HTMLElement => host.querySelector<HTMLElement>("[data-piece]")!
    expect(piece(), "made with its item").not.toBeNull()
    await hovered({ piece, before: piece, inside: piece, renders: () => 1, waiting: () => false })
  })

  it("AK10: a `whileHover` given as a signal holding none is asked for as the ward is made: resting on it as its look comes, the look shows", async () => {
    let set: (look: typeof LOOK | undefined) => void = () => {}
    const scene = mountCase(
      "whileHover",
      () => undefined,
      () => {
        const [look, setLook] = createSignal<typeof LOOK | undefined>(undefined)
        set = (next) => void setLook(() => next)
        return look
      },
    )
    await settle()
    madeAtOnce(scene)
    await onto(scene)
    await settle()
    set(LOOK)
    await looks(scene, "its hover look on, the pointer resting on it")
  })

  it("AK11: a `whilePress` given with no value is asked for as the ward is made, its press brought, and gives no tab stop", async () => {
    let registry!: Feature.FeatureRegistry
    const Piece = (): JSX.Element => {
      registry = useFeatureRegistry()
      const ward = createWard({ initial: { opacity: 1 }, transition: FAST, whilePress: () => undefined } as Parameters<typeof createWard>[0])
      return <div class="ak-piece" data-piece {...ward} />
    }
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Piece />
      </section>
    ))
    await until(() => GestureFeatures.hasService(registry.built(), Keys.PressGesture), 5000, "its press brought")
    await settle()
    expect(host.querySelector("[data-piece]")?.hasAttribute("tabindex"), "no tab stop: its look is none").toBe(false)
  })

  it("AK12: a leader whose hover name reads a memo its component makes, its follower with variants in a child: the boundary holds, each renders once, and its follower lights once it lands", async () => {
    const { promise, land } = later<unknown>()
    let renders = 0
    const Child = (props: { readonly leader: HookWard }): JSX.Element => {
      const child = createWard({ follow: props.leader, variants: { rest: { opacity: 1 }, lit: { opacity: 0.5 } }, transition: FAST })
      return <div class="ak-child" data-child {...child} />
    }
    const Parent = (): JSX.Element => {
      renders += 1
      if (renders > 20) return <p data-looped>looped</p>
      const name = createMemo(() => promise)
      const parent = createWard({ whileHover: () => name() as string })
      return (
        <div class="ak-piece" data-piece {...parent}>
          <Child leader={parent} />
        </div>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{`${CSS}.ak-child{width:40px;height:40px;background:#fc9}`}</style>
        <Loading fallback={<p data-waiting>waiting</p>}>
          <Parent />
        </Loading>
      </section>
    ))
    const scene: Scene = {
      piece: () => host.querySelector<HTMLElement>("[data-piece]")!,
      before: () => host.querySelector<HTMLElement>("[data-piece]")!,
      inside: () => host.querySelector<HTMLElement>("[data-piece]")!,
      renders: () => renders,
      waiting: () => host.querySelector("[data-waiting]") !== null,
    }
    await settle()
    heldOnce(scene)
    land("lit")
    await settle()
    const child = host.querySelector<HTMLElement>("[data-child]")!
    await onto(scene)
    await until(() => opacityOf(child) < 0.55, 2000, "the follower lit by its leader's hover name")
    expect(renders, "the leader rendered once").toBe(1)
  })

  it("AK13: a leader with variants and names of its own whose hover name reads a memo its component makes, its follower in a child: each renders once, and its follower lights once it lands", async () => {
    const { promise, land } = later<unknown>()
    let renders = 0
    const Child = (props: { readonly leader: HookWard }): JSX.Element => {
      const child = createWard({ follow: props.leader, variants: { rest: { opacity: 1 }, lit: { opacity: 0.5 } }, transition: FAST })
      return <div class="ak-child" data-child {...child} />
    }
    const Parent = (): JSX.Element => {
      renders += 1
      if (renders > 20) return <p data-looped>looped</p>
      const name = createMemo(() => promise)
      const parent = createWard({ variants: { rest: {}, lit: {} }, initial: "rest", animate: "rest", whileHover: () => name() as string })
      return (
        <div class="ak-piece" data-piece {...parent}>
          <Child leader={parent} />
        </div>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{`${CSS}.ak-child{width:40px;height:40px;background:#fc9}`}</style>
        <Loading fallback={<p data-waiting>waiting</p>}>
          <Parent />
        </Loading>
      </section>
    ))
    const scene: Scene = {
      piece: () => host.querySelector<HTMLElement>("[data-piece]")!,
      before: () => host.querySelector<HTMLElement>("[data-piece]")!,
      inside: () => host.querySelector<HTMLElement>("[data-piece]")!,
      renders: () => renders,
      waiting: () => host.querySelector("[data-waiting]") !== null,
    }
    await settle()
    expect(scene.renders(), "the leader rendered once").toBe(1)
    land("lit")
    await settle()
    const child = host.querySelector<HTMLElement>("[data-child]")!
    await onto(scene)
    await until(() => opacityOf(child) < 0.55, 2000, "the follower lit by its leader's hover name")
    expect(renders, "the leader rendered once").toBe(1)
  })

  it("AK14: a leader's followers with variants take their places before any of them is attached: their entrance staggered", async () => {
    const variants = { closed: { opacity: 0 }, open: { opacity: 1 } }
    const Follower = (props: { readonly leader: HookWard; readonly i: number }): JSX.Element => {
      const follower = createWard({ follow: props.leader, variants, transition: { duration: 0.3, ease: "linear" } })
      return <div class="ak-child" data-follower={props.i} {...follower} />
    }
    const Leader = (): JSX.Element => {
      const leader = createWard({ variants, initial: "closed", animate: "open", transition: { staggerChildren: 0.15 } })
      return (
        <section {...leader}>
          <Follower leader={leader} i={0} />
          <Follower leader={leader} i={1} />
          <Follower leader={leader} i={2} />
        </section>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{".ak-child{width:20px;height:20px;background:#fc9}"}</style>
        <Leader />
      </section>
    ))
    const followers = (): ReadonlyArray<HTMLElement> => [0, 1, 2].map((i) => host.querySelector<HTMLElement>(`[data-follower="${i}"]`)!)
    const crossed = [-1, -1, -1]
    let frame = 0
    await until(
      () => {
        frame += 1
        followers().forEach((el, i) => {
          if (crossed[i]! < 0 && opacityOf(el) >= 0.5) crossed[i] = frame
        })
        return crossed.every((at) => at >= 0)
      },
      3000,
      "each follower half in",
    )
    expect(crossed[0], "the first in before the second").toBeLessThan(crossed[1]!)
    expect(crossed[1], "the second in before the third").toBeLessThan(crossed[2]!)
  })
})
