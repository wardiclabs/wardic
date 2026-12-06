// `follow` and a leader's names, in a browser (probe: behaviour-runes, the follow fix's Q1 to Q9). A hook
// ward carries its variants whatever its config sets: its config is all its runes, so it's never the
// Listening ward #398 guards against, and a follower joins it however it names its states.
//
// - FO1: a leader whose `animate` is a function of names is followed: the follower starts at the name it
//   gives and follows it as it changes; and a function giving several names hands the follower each.
// - FO3: a follower with variants of its own, of a leader that names nothing (no `variants`, no name and no
//   function at any target key), is made, and development warns once for that leader in the hooks' words,
//   however many follow it; one following a leader that names its states through a function or a getter
//   warns nothing, and neither does one with no variants, which follows only to leave with it (Q12).
// - FO4: a leader made of a function rune (`createRune(fn)`), whose ward is finished over a holder, is
//   followed as a plain one is, with nothing said: its follower takes the names its function gives.
//   Written after the fix, and seen to fail with the hooks' word on carrying taken out; its "nothing
//   said" seen to fail where a function rune was read as naming nothing (the review's).
// - FO5 (#1099): a follower with an exit of its own, taken by its leader as that leaves (Q12), hears its exits:
//   its start as the leader begins to leave, its end as its own exit lands, by `next` and by an effect over
//   `when`, its component staying.
import type { JSX } from "@solidjs/web"
import { createEffect, createSignal, flush, Show } from "solid-js"
import { describe, expect, it, type MockInstance, vi } from "vitest"
import { createRune, createWard } from "../src/hooks/index.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

/** The hooks' word for a leader that names nothing (the follow fix's Q2). */
const NAMES_NOTHING =
  "[WARDIC_FOLLOW_LEADER_UNNAMED] createWard({ follow }): the ward it follows names no states, so there's nothing to follow; give it `variants`, or name its states in `animate`."

/** What development has said of `follow` so far: each report's first line, its code and what happened. */
const followWarningsIn = (warn: MockInstance<typeof console.warn>): ReadonlyArray<string> =>
  warn.mock.calls.map((call) => String(call[0]).split("\n")[0]!).filter((message) => message.includes("follow"))

const STATE = { true: "open", false: "closed" } as const
const BRIGHT = { true: "bright", false: "dim" } as const
const WIDE = { true: "wide", false: "narrow" } as const

/** The name `names` gives for `on`. */
const nameOf = <N extends Readonly<Record<"true" | "false", string>>>(names: N, on: boolean): N["true" | "false"] => names[String(on) as "true" | "false"]

/** An element's drawn scale, from its transform. */
const scaleOf = (el: HTMLElement): number => new DOMMatrix(getComputedStyle(el).transform).a

const at = (host: HTMLElement, name: string): HTMLElement => host.querySelector(`[data-part="${name}"]`) as HTMLElement

describe("follow, and how a leader names its states (probe: behaviour-runes)", () => {
  it("FO1: a leader whose names come from a function is followed, one name or several", async () => {
    const [open, setOpen] = createSignal(false)
    const [bright, setBright] = createSignal(false)
    const [wide, setWide] = createSignal(false)
    const Parts = (): JSX.Element => {
      const panel = createWard({ initial: false, animate: () => nameOf(STATE, open()) })
      const chevron = createWard({ follow: panel }, createRune({ variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } } }))
      const card = createWard({ initial: false, animate: () => [nameOf(BRIGHT, bright()), nameOf(WIDE, wide())] })
      const badge = createWard({ follow: card }, createRune({ variants: { bright: { opacity: 1 }, dim: { opacity: 0.3 }, wide: { scale: 1.5 }, narrow: { scale: 1 } } }))
      return (
        <section>
          <div data-part="panel" {...panel} />
          <div data-part="chevron" {...chevron} />
          <div data-part="card" {...card} />
          <div data-part="badge" {...badge} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    await until(() => Math.abs(opacityOf(at(host, "chevron")) - 0.2) < 0.01, 1000, "the chevron at the panel's first name, closed")
    setOpen(true)
    await until(() => opacityOf(at(host, "chevron")) > 0.99, 2000, "the chevron following the panel open")
    setOpen(false)
    await until(() => opacityOf(at(host, "chevron")) < 0.21, 2000, "and closed again")
    expect(Math.abs(opacityOf(at(host, "badge")) - 0.3), "the badge at the card's first names: dim").toBeLessThan(0.01)
    expect(scaleOf(at(host, "badge")), "and narrow").toBeCloseTo(1, 2)
    setBright(true)
    setWide(true)
    await until(() => opacityOf(at(host, "badge")) > 0.99 && scaleOf(at(host, "badge")) > 1.49, 2000, "the badge taking both names: bright and wide")
    unmount()
  })

  it("FO3: a leader that names nothing is followed with one warning for it, and a leader naming through a function or a getter, or one followed only to leave with it, with none", () => {
    allowDiagnostic("WARDIC_FOLLOW_LEADER_UNNAMED", "FO3 makes it on purpose")
    const warn = vi.spyOn(console, "warn")
    try {
      // What the function and the getter below read: their leaders are closed throughout.
      const open = (): boolean => false
      const Parts = (): JSX.Element => {
        // Animating to an object, with no `variants`: nothing to follow.
        const glow = createWard({ animate: { opacity: 1 } })
        const halo = createWard({ follow: glow }, createRune({ variants: { on: { scale: 1.2 } } }))
        const ring = createWard({ follow: glow }, createRune({ variants: { on: { scale: 1.4 } } }))
        // Naming its states through a function, and through a getter.
        const panel = createWard({ animate: () => nameOf(STATE, open()) })
        const chevron = createWard({ follow: panel }, createRune({ variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } } }))
        const drawer = createWard({
          get animate() {
            return nameOf(STATE, open())
          },
        })
        const handle = createWard({ follow: drawer }, createRune({ variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } } }))
        // Following a leader that names nothing only to leave with it (Q12, Q20): no variants of its own.
        const toast = createWard({ animate: { opacity: 1 }, exit: { opacity: 0 } })
        const shadow = createWard({ follow: toast }, createRune({ exit: { opacity: 0 } }))
        return (
          <section>
            <div data-part="glow" {...glow} />
            <div data-part="halo" {...halo} />
            <div data-part="ring" {...ring} />
            <div data-part="panel" {...panel} />
            <div data-part="chevron" {...chevron} />
            <div data-part="drawer" {...drawer} />
            <div data-part="handle" {...handle} />
            <div data-part="toast" {...toast} />
            <div data-part="shadow" {...shadow} />
          </section>
        )
      }
      const { host, unmount } = mount(() => <Parts />)
      expect(at(host, "halo"), "the follower is made").not.toBeNull()
      expect(followWarningsIn(warn), "one warning, for the leader that names nothing").toEqual([NAMES_NOTHING])
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  it("FO4: a leader made of a function rune is followed, with no warning: its follower takes the names its function gives", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const [open, setOpen] = createSignal(false)
      // A function rune: a function of its ward, giving the names it animates by.
      const opens = createRune(() => ({ initial: false, animate: () => nameOf(STATE, open()) }))
      const Parts = (): JSX.Element => {
        const row = createWard(opens)
        const shadow = createWard({ follow: row }, createRune({ variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } } }))
        return (
          <section>
            <div data-part="row" {...row} />
            <div data-part="shadow" {...shadow} />
          </section>
        )
      }
      const { host, unmount } = mount(() => <Parts />)
      expect(followWarningsIn(warn), "nothing said of a function rune's names").toEqual([])
      await until(() => Math.abs(opacityOf(at(host, "shadow")) - 0.2) < 0.01, 1000, "the shadow at the row's first name, closed")
      setOpen(true)
      await until(() => opacityOf(at(host, "shadow")) > 0.99, 2000, "the shadow following the row open")
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  it("FO5 (#1099): a follower with an exit of its own, taken by its leader as that leaves, hears its exits by next, and by an effect over when, its component staying", async () => {
    const [open, setOpen] = createSignal(true)
    const heard: Array<string> = []
    const Panel = (): JSX.Element => {
      const leader = createWard({ show: open, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.05 } })
      const follower = createWard({ follow: leader, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      follower.next("exitStart").then(
        () => void heard.push("next: exitStart"),
        () => void heard.push("next: exitStart, rejected"),
      )
      follower.next("exitComplete").then(
        () => void heard.push("next: exitComplete"),
        () => void heard.push("next: exitComplete, rejected"),
      )
      createEffect(follower.when("exitStart"), () => void heard.push("when: exitStart"))
      createEffect(follower.when("exitComplete"), () => void heard.push("when: exitComplete"))
      return (
        <Show when={leader.mounted()}>
          <section data-part="leader" {...leader}>
            <p data-part="follower" {...follower}>
              f
            </p>
          </section>
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    await until(() => host.querySelector('[data-part="follower"]') !== null, 2000, "the follower on the page")
    setOpen(false)
    flush()
    await until(() => heard.length === 4, 3000, "its two exits, heard both ways")
    expect([...heard].sort(), "each exit by next and by when").toEqual(["next: exitComplete", "next: exitStart", "when: exitComplete", "when: exitStart"])
    expect(heard.indexOf("next: exitStart"), "its start before its end").toBeLessThan(heard.indexOf("next: exitComplete"))
    unmount()
  })
})
