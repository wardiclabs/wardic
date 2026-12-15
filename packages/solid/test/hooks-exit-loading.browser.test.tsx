// A hooks ward's `exit` still loading as it leaves (#1124's PR 4, Q65 (b)): a `show` ward works its exit out where its
// `show`'s watch tracks it, as it's turned off, never in the watch's change. An `exit` still loading then holds the
// watch: the ward stays on show, its element on the page, until the value lands, and then leaves by it. An `exit` given
// as a function names nothing for its node, so its first need doesn't read it: it's attached at once. In a real
// browser; the Solid 2 gate fails a test on a diagnostic.
//
// - XL1: an `exit` reading a memo still loading, made above the ward's component: it mounts and enters at once, its
//   component rendered once; turned off, its element stays, still at rest; once the value lands it leaves by it, and
//   its element goes. Read in the watch's change, it was an error (PENDING_ASYNC_UNTRACKED_READ), Solid halted, and
//   the element stayed.
// - XL2: the same, the memo made in the ward's own component.
// - XL3: an `exit` reading a memo that has landed before the ward leaves: it leaves at once by it, as it did.
// - XL4: an `exit` given as it is: it leaves by it, as it did.
// - XL5: turned off and on again while its `exit` still loads: it stays, never leaving, and leaves by the value once
//   turned off after it lands.
// - XL6: a ward a `<Presence>` takes, its `exit` still loading as it's attached: it mounts and enters, the presence's
//   record of it reading the `exit` given as a function as none, as its node does. Read as it was, Solid halted.
// - XL7: a `show` ward on no element yet, its `exit` still loading, turned off: it's off at once (`mounted()`), with
//   no Subject to leave from and nothing to wait for.
// - XL8: a ward a `<Presence>` takes, its `exit` given as a function (a memo): it leaves by that exit, toward its
//   opacity, not its `initial`'s, its presence reading it as the ward leaves, as its view no longer gives it.
// - XL9: a leader whose only name is a plain `exit` hands it to its follower as it leaves: a plain `exit` still names
//   its own variants, as its view gives it.
// - XL10: a leader whose only name is an `exit` given as a function hands that name to its follower as it leaves
//   (#1124's PR 4, Q67): its node leads from its first need, and the name is handed down as it's turned off, where
//   its leave reads its exit. Reading no function exit as it's attached, it led nothing, and its follower stayed.
// - XL11: the same, the name its exit gives still loading as it's turned off: its follower stays at rest until the
//   name lands, then takes it, and both go.
// - XL12/XL13 (#1124's PR 4, Q68, Q70): a ward a `<Presence>` takes, with no `show` of its own, its `exit` reading a
//   memo still loading as it leaves, made above its component and in it: entered at once, rendered once; taken out,
//   it goes at once, with no exit, and development says so (`WARDIC_EXIT_STILL_LOADING`). Its `<Show>` ends its
//   component as it's taken, so a value made in it never lands, and one made above can't be told from it. Read in
//   its presence's effect, it was an error there (PENDING_ASYNC_UNTRACKED_READ), Solid halted, and the element stayed.
// - XL14 (#1124's PR 4, Q71): a middle ward whose only name is an `exit` given as a function leads its follower
//   itself (XL10's), so its own leader's hover name isn't handed through it: the icon following it stays at rest
//   while a follower of the top leader takes the name.
// - XL15 (the review of #1124's PR 4, Q72): a `createPresence`'s ward, its `exit` reading a memo still loading as its
//   value goes, made above its component and in it: its `show` is its presence's, which keeps its component, so it
//   waits as a `show` ward does (Q70): entered at once, rendered once; its value gone, it stays at rest until the
//   value lands, then leaves by it, toward its opacity, not its `initial`'s.
import type { JSX } from "@solidjs/web"
import * as Bool from "effect/Boolean"
import * as Predicate from "effect/Predicate"
import { type Accessor, createMemo, createSignal, DEV, Loading, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createPresence, createWard, Presence } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, paintedReads, until } from "./browser-helpers.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { centreOf, mouse, OFF, settle } from "./reorder-scene.tsx"

const CSS = ".xl-piece{position:absolute;top:60px;left:60px;width:80px;height:80px;background:#9cf}"

const FAST = { duration: 0.2 } as const

/** A value that lands when the test says so. */
const later = <A,>() => {
  let land!: (value: A) => void
  const promise = new Promise<A>((resolve) => {
    land = resolve
  })
  return { promise, land }
}

/** A mounted `show` ward's piece. */
interface Scene {
  readonly piece: () => HTMLElement | null
  readonly renders: () => number
  readonly waiting: () => boolean
  readonly show: (on: boolean) => void
}

/**
 * The piece of a `show` ward at rest at opacity 1, its `exit` as `exitOf` gives it, under a `<Loading>`: `above` made
 * in the component above it. Under a `<Presence>` (`presence`), it has no `show`: the presence takes it as its
 * `<Show>` turns off. One that renders more than 20 times renders a stub.
 */
const mountPiece = (above: () => Accessor<number> | undefined, exitOf: (above: Accessor<number> | undefined) => unknown, presence = false): Scene => {
  let renders = 0
  const [shown, setShown] = createSignal(true)
  const Piece = (props: { readonly above: Accessor<number> | undefined }): JSX.Element => {
    renders += 1
    if (renders > 20) return <p data-looped>looped</p>
    if (presence) {
      const taken = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: FAST, exit: exitOf(props.above) } as Parameters<typeof createWard>[0])
      return <div class="xl-piece" data-piece {...taken} />
    }
    const ward = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: FAST, exit: exitOf(props.above), show: shown } as Parameters<typeof createWard>[0])
    return (
      <Show when={ward.mounted()}>
        <div class="xl-piece" data-piece {...ward} />
      </Show>
    )
  }
  const Page = (): JSX.Element => {
    const given = above()
    if (presence) {
      return (
        <Loading fallback={<p data-waiting>waiting</p>}>
          <Presence>
            <Show when={shown()}>
              <Piece above={given} />
            </Show>
          </Presence>
        </Loading>
      )
    }
    return (
      <Loading fallback={<p data-waiting>waiting</p>}>
        <Piece above={given} />
      </Loading>
    )
  }
  const { host } = mount(() => (
    <section>
      <style>{CSS}</style>
      <Page />
    </section>
  ))
  return {
    piece: () => host.querySelector<HTMLElement>("[data-piece]"),
    renders: () => renders,
    waiting: () => host.querySelector("[data-waiting]") !== null,
    show: (on) => void setShown(on),
  }
}

/** Entered, at rest at opacity 1, rendered once with no fallback. */
const entered = async (scene: Scene): Promise<void> => {
  expect(scene.waiting(), "no fallback").toBe(false)
  await until(() => {
    const piece = scene.piece()
    return piece !== null && opacityOf(piece) === 1
  }, 2000, "entered, at rest")
  expect(scene.renders(), "its component rendered once").toBe(1)
}

/** Turned off with its `exit` still loading: its element stays, at rest. */
const stays = async (scene: Scene): Promise<void> => {
  const reads = await paintedReads(() => {
    const piece = scene.piece()
    if (piece === null) return -1
    return opacityOf(piece)
  }, 12)
  expect(Math.min(...reads), "still on the page, at rest").toBe(1)
}

/** Gone from the page, having left by its exit: its last opacity on the way there under 1. */
const leaves = async (scene: Scene): Promise<void> => {
  let lowest = 1
  await until(() => {
    const piece = scene.piece()
    if (piece === null) return true
    lowest = Math.min(lowest, opacityOf(piece))
    return false
  }, 2000, "gone, its exit run")
  expect(lowest, "left by its exit").toBeLessThan(1)
}

/** Where its exit's memo is made: above the ward's component, handed down, or in it. */
const SHAPES = {
  above: {
    above: (promise: Promise<number>) => (): Accessor<number> => createMemo(() => promise),
    exitOf: (_promise: Promise<number>) => (above: Accessor<number> | undefined) => () => ({ opacity: above!() }),
  },
  inside: {
    above: (_promise: Promise<number>) => (): undefined => undefined,
    exitOf: (promise: Promise<number>) => () => {
      const to = createMemo(() => promise)
      return () => ({ opacity: to() })
    },
  },
} as const

describe("a hooks ward's `exit` still loading as it leaves (#1124's PR 4, Q65 (b))", () => {
  it.each(["above", "inside"] as const)("XL1/XL2 (%s): an `exit` still loading: entered at once, turned off it stays, and it leaves once the value lands", async (shape) => {
    const { promise, land } = later<number>()
    const scene = mountPiece(SHAPES[shape].above(promise), SHAPES[shape].exitOf(promise))
    await settle()
    await entered(scene)
    scene.show(false)
    await settle()
    await stays(scene)
    land(0.2)
    await leaves(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it.each(["above", "inside"] as const)("XL15 (%s): a `createPresence`'s ward, its `exit` still loading as its value goes: it stays until the value lands, then leaves by it", async (shape) => {
    const { promise, land } = later<number>()
    const [value, setValue] = createSignal<string | undefined>("a")
    let renders = 0
    const exitOf = SHAPES[shape].exitOf(promise)
    const Piece = (props: { readonly above: Accessor<number> | undefined }): JSX.Element => {
      renders += 1
      const ward = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: FAST, exit: exitOf(props.above) } as Parameters<typeof createWard>[0])
      const shown = createPresence(ward, value)
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <div class="xl-piece" data-piece {...ward}>
              {name}
            </div>
          )}
        </Show>
      )
    }
    const made = SHAPES[shape].above(promise)
    const Page = (): JSX.Element => {
      const given = made()
      return (
        <Loading fallback={<p data-waiting>waiting</p>}>
          <Piece above={given} />
        </Loading>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Page />
      </section>
    ))
    const scene: Scene = {
      piece: () => host.querySelector<HTMLElement>("[data-piece]"),
      renders: () => renders,
      waiting: () => host.querySelector("[data-waiting]") !== null,
      show: (on) => void setValue(Bool.match(on, { onTrue: () => "a", onFalse: () => undefined })),
    }
    await settle()
    await entered(scene)
    scene.show(false)
    await settle()
    await stays(scene)
    land(0.6)
    let lowest = 1
    await until(() => {
      const piece = scene.piece()
      if (piece === null) return true
      lowest = Math.min(lowest, opacityOf(piece))
      return false
    }, 2000, "gone, its exit run")
    expect(lowest, "left by its exit").toBeLessThan(0.95)
    expect(lowest, "toward its exit's opacity, not its initial's").toBeGreaterThan(0.45)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it("XL3: an `exit` whose memo landed before it leaves: it leaves at once by it", async () => {
    const { promise, land } = later<number>()
    const scene = mountPiece(SHAPES.inside.above(promise), SHAPES.inside.exitOf(promise))
    land(0.2)
    await settle()
    await entered(scene)
    scene.show(false)
    await leaves(scene)
  })

  it("XL4: an `exit` given as it is: it leaves by it", async () => {
    const scene = mountPiece(
      () => undefined,
      () => ({ opacity: 0.2 }),
    )
    await settle()
    await entered(scene)
    scene.show(false)
    await leaves(scene)
  })

  it("XL5: turned off and on again while its `exit` still loads, it stays; turned off once it lands, it leaves by it", async () => {
    const { promise, land } = later<number>()
    const scene = mountPiece(SHAPES.inside.above(promise), SHAPES.inside.exitOf(promise))
    await settle()
    await entered(scene)
    scene.show(false)
    await settle()
    scene.show(true)
    await settle()
    land(0.2)
    await settle()
    await stays(scene)
    scene.show(false)
    await leaves(scene)
    expect(scene.renders(), "its component rendered once").toBe(1)
  })

  it("XL6: a ward a `<Presence>` takes, its `exit` still loading as it's attached: it mounts and enters", async () => {
    const { promise } = later<number>()
    let renders = 0
    const Piece = (): JSX.Element => {
      renders += 1
      const to = createMemo(() => promise)
      const ward = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: FAST, exit: () => ({ opacity: to() }) })
      return <div class="xl-piece" data-piece {...ward} />
    }
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Presence>
          <Piece />
        </Presence>
      </section>
    ))
    await until(() => {
      const piece = host.querySelector<HTMLElement>("[data-piece]")
      return piece !== null && opacityOf(piece) === 1
    }, 2000, "entered, at rest")
    expect(renders, "its component rendered once").toBe(1)
  })

  it("XL7: a `show` ward on no element, its `exit` still loading, turned off: off at once", async () => {
    const { promise } = later<number>()
    const [shown, setShown] = createSignal(true)
    let ward!: ReturnType<typeof createWard>
    const Piece = (): JSX.Element => {
      const to = createMemo(() => promise)
      ward = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: FAST, exit: () => ({ opacity: to() }), show: shown })
      return <p data-other>no element of its own</p>
    }
    mount(() => <Piece />)
    await settle()
    expect(ward.mounted(), "on show").toBe(true)
    setShown(false)
    await settle()
    expect(ward.mounted(), "off at once, nothing to leave from").toBe(false)
  })

  it("XL8: a ward a `<Presence>` takes, its `exit` given as a function: it leaves by it", async () => {
    const [on, setOn] = createSignal(true)
    const to = createMemo(() => 0.5)
    const Piece = (): JSX.Element => {
      const ward = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: FAST, exit: () => ({ opacity: to() }) })
      return <div class="xl-piece" data-piece {...ward} />
    }
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Presence>
          <Show when={on()}>
            <Piece />
          </Show>
        </Presence>
      </section>
    ))
    const piece = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-piece]")
    await until(() => {
      const el = piece()
      return el !== null && opacityOf(el) === 1
    }, 2000, "entered, at rest")
    setOn(false)
    let lowest = 1
    await until(() => {
      const el = piece()
      if (el === null) return true
      lowest = Math.min(lowest, opacityOf(el))
      return false
    }, 2000, "gone, its exit run")
    expect(lowest, "left by its exit").toBeLessThan(0.95)
    expect(lowest, "toward its exit's opacity, not its initial's").toBeGreaterThan(0.45)
  })

  it("XL9: a leader whose only name is a plain `exit` hands it to its follower as it leaves", async () => {
    const [open, setOpen] = createSignal(true)
    const Panel = (): JSX.Element => {
      const panel = createWard({ show: open, exit: "gone" })
      const dot = createWard({ follow: panel, variants: { gone: { opacity: 0.3, transition: FAST } } })
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel}>
            <span class="xl-piece" data-dot {...dot} />
          </div>
        </Show>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Panel />
      </section>
    ))
    const dot = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-dot]")
    await until(() => dot() !== null, 2000, "mounted")
    await settle()
    expect(dot()!.style.opacity, "at rest, no look of its own").toBe("")
    setOpen(false)
    let lowest = 1
    await until(() => {
      const el = dot()
      if (el === null) return true
      if (el.style.opacity !== "") lowest = Math.min(lowest, opacityOf(el))
      return false
    }, 2000, "gone, its leader's exit run")
    expect(lowest, "handed `gone` as its leader left").toBeLessThan(0.5)
  })

  /** A panel whose only name is the `exit` `exitOf` gives, and a dot following it with a look under `gone`. */
  const mountLeader = (exitOf: () => unknown): { readonly dot: () => HTMLElement | null; readonly close: () => void } => {
    const [open, setOpen] = createSignal(true)
    const Panel = (): JSX.Element => {
      const panel = createWard({ show: open, exit: exitOf() } as Parameters<typeof createWard>[0])
      const dot = createWard({ follow: panel, variants: { gone: { opacity: 0.3, transition: FAST } } })
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel}>
            <span class="xl-piece" data-dot {...dot} />
          </div>
        </Show>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{CSS}</style>
        <Panel />
      </section>
    ))
    return { dot: () => host.querySelector<HTMLElement>("[data-dot]"), close: () => void setOpen(false) }
  }

  /** The dot takes `gone` from its leader as that leaves, then goes. */
  const takesGone = async (dot: () => HTMLElement | null): Promise<void> => {
    let lowest = 1
    await until(() => {
      const el = dot()
      if (el === null) return true
      if (el.style.opacity !== "") lowest = Math.min(lowest, opacityOf(el))
      return false
    }, 2000, "gone, its leader's exit run")
    expect(lowest, "handed `gone` as its leader left").toBeLessThan(0.5)
  }

  it("XL10: a leader whose only name is an `exit` given as a function hands it to its follower as it leaves", async () => {
    const scene = mountLeader(() => () => "gone")
    await until(() => scene.dot() !== null, 2000, "mounted")
    await settle()
    expect(scene.dot()!.style.opacity, "at rest, no look of its own").toBe("")
    scene.close()
    await takesGone(scene.dot)
  })

  it("XL11: the name its function `exit` gives still loading as it leaves: its follower takes it once it lands", async () => {
    const { promise, land } = later<string>()
    const scene = mountLeader(() => {
      const name = createMemo(() => promise)
      return () => name()
    })
    await until(() => scene.dot() !== null, 2000, "mounted")
    await settle()
    scene.close()
    const reads = await paintedReads(() => {
      const el = scene.dot()
      if (el === null) return "gone"
      return el.style.opacity
    }, 12)
    expect(reads, "still on the page, at rest, while its leader's exit loads").toEqual(Array.from({ length: reads.length }, () => ""))
    land("gone")
    await takesGone(scene.dot)
  })

  it.each(["above", "inside"] as const)("XL12/XL13 (%s): a ward a `<Presence>` takes, its `exit` still loading as it leaves: it goes at once, with no exit", async (shape) => {
    allowDiagnostic("WARDIC_EXIT_STILL_LOADING", "XL12/XL13 make it on purpose")
    const { promise } = later<number>()
    const scene = mountPiece(SHAPES[shape].above(promise), SHAPES[shape].exitOf(promise), true)
    await settle()
    await entered(scene)
    scene.show(false)
    let lowest = 1
    await until(() => {
      const piece = scene.piece()
      if (piece === null) return true
      lowest = Math.min(lowest, opacityOf(piece))
      return false
    }, 500, "gone at once")
    expect(lowest, "no exit run").toBe(1)
    expect(scene.renders(), "its component rendered once").toBe(1)
    const said = seenDiagnostics().filter((seen) => seen.code === "WARDIC_EXIT_STILL_LOADING").length
    expect(said, "development says so, once").toBe(Bool.match(Predicate.isNotUndefined(DEV), { onTrue: () => 1, onFalse: () => 0 }))
  })

  it("XL14: a middle ward whose only name is a function `exit` leads its follower: its leader's hover name isn't handed through it", async () => {
    const Top = (): JSX.Element => {
      const top = createWard({ variants: { lifted: { opacity: 0.9 } }, whileHover: "lifted", transition: FAST })
      const middle = createWard({ follow: top, exit: () => ({ opacity: 0 }) })
      const icon = createWard({ follow: middle, variants: { lifted: { opacity: 0.4 } }, transition: FAST })
      const badge = createWard({ follow: top, variants: { lifted: { opacity: 0.4 } }, transition: FAST })
      return (
        <div class="xl-piece" data-top {...top}>
          <div data-middle {...middle}>
            <span class="xl-dot" data-icon {...icon} />
          </div>
          <span class="xl-dot" data-badge {...badge} />
        </div>
      )
    }
    const { host } = mount(() => (
      <section>
        <style>{`${CSS}.xl-dot{display:block;width:20px;height:20px;background:#fc9}`}</style>
        <Top />
      </section>
    ))
    await settle()
    const top = host.querySelector<HTMLElement>("[data-top]")!
    const icon = host.querySelector<HTMLElement>("[data-icon]")!
    const badge = host.querySelector<HTMLElement>("[data-badge]")!
    await mouse.move(OFF)
    await mouse.move(centreOf(top))
    await until(() => opacityOf(badge) < 0.55, 2000, "the top leader's follower takes its hover name")
    const reads = await paintedReads(() => icon.style.opacity, 12)
    expect(reads, "the icon following the middle ward stays at rest").toEqual(Array.from({ length: reads.length }, () => ""))
    await mouse.move(OFF)
  })
})
