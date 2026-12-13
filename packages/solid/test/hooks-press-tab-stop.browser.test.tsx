// A hooks ward's press tab stop follows its press look (the review of #1124's PR 4, Q75). Since Q63 (B) a ward asks for
// its press by the key its runes give, `whilePress` or `whileTap`, whatever its value, which fetches the press's code
// and watches it; the Keyboard press then gave an element that takes no focus of itself `tabindex="0"`, so a card
// whose look is none (`whilePress: () => (interactive ? look : undefined)`, `interactive` false) was an empty tab stop a
// screen reader announces. solid-next and PR 4 before B gave it none: they asked by the value. Now the key still asks,
// and the tab stop is given only while `whilePress` or `whileTap` gives a look, and taken off when it goes, its value
// read where the ward's watch tracks it. In a real browser; the Solid 2 gate fails a test on a diagnostic.
//
// - PT1 (`whilePress`, `whileTap`): a card whose look is none has no tab stop; one beside it whose look is on has one.
// - PT2: a card whose look turns on gets its tab stop, and loses it as the look turns off, and gets it again.
// - PT3: a rune two cards share, its `whileTap` reading a signal that holds none: neither has a tab stop until it holds
//   a look, then both have one.
// - PT4: a `<button>`, which takes focus of itself, is given no `tabindex`, its look on.
// - PT5: an app's own `tabindex` wins: kept as the look comes and goes.
//
// Each case waits for a card whose look is on to have its tab stop first: the press's code has landed by then, and
// every card's press is watched.
import type { JSX } from "@solidjs/web"
import * as Bool from "effect/Boolean"
import { createSignal } from "solid-js"
import { describe, expect, it } from "vitest"
import { createRune, createWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { settle } from "./reorder-scene.tsx"

const LOOK = { scale: 0.97 } as const

/** A look while `on`, else none. */
const lookWhile = (on: boolean): typeof LOOK | undefined => Bool.match(on, { onTrue: () => LOOK, onFalse: () => undefined })

/** A card's ward, its press look given by `key` as `look` reads it. */
const pressCard = (key: "whilePress" | "whileTap", look: () => object | undefined) => createWard({ [key]: look } as Parameters<typeof createWard>[0])

/** The element named `name` in `host`. */
const named = (host: HTMLElement, name: string): HTMLElement => {
  const el = host.querySelector<HTMLElement>(`[data-card="${name}"]`)
  if (el === null) throw new Error(`no ${name}`)
  return el
}

/** Waits for `name`'s tab stop, `tabindex="0"`: the press's code landed, and each press is watched. */
const tabStopOn = (host: HTMLElement, name: string): Promise<void> => until(() => named(host, name).getAttribute("tabindex") === "0", 2000, `${name}'s tab stop`)

describe("a hooks ward's press tab stop follows its look (#1124's PR 4, Q75)", () => {
  it.each(["whilePress", "whileTap"] as const)("PT1 (%s): a card whose look is none has no tab stop; one whose look is on has one", async (key) => {
    const Card = (props: { readonly interactive: boolean; readonly name: string }): JSX.Element => {
      const card = pressCard(key, () => lookWhile(props.interactive))
      return <div data-card={props.name} {...card} />
    }
    const { host } = mount(() => (
      <section>
        <Card interactive={false} name="static" />
        <Card interactive name="interactive" />
      </section>
    ))
    await tabStopOn(host, "interactive")
    await settle()
    expect(named(host, "static").hasAttribute("tabindex"), "no tab stop where its look is none").toBe(false)
  })

  it("PT2: its look turning on gives its tab stop, and turning off takes it off", async () => {
    const [interactive, setInteractive] = createSignal(false)
    const Page = (): JSX.Element => {
      const card = pressCard("whilePress", () => lookWhile(interactive()))
      const control = pressCard("whilePress", () => LOOK)
      return (
        <section>
          <div data-card="card" {...card} />
          <div data-card="control" {...control} />
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    await tabStopOn(host, "control")
    await settle()
    expect(named(host, "card").hasAttribute("tabindex"), "none while its look is none").toBe(false)
    setInteractive(true)
    await tabStopOn(host, "card")
    setInteractive(false)
    await until(() => !named(host, "card").hasAttribute("tabindex"), 2000, "taken off as its look goes")
    setInteractive(true)
    await tabStopOn(host, "card")
  })

  it("PT3: a rune two cards share, its look none until its signal holds one: neither has a tab stop, then both have", async () => {
    const [look, setLook] = createSignal<object | undefined>(undefined)
    const pressable = createRune({ whileTap: () => look() })
    const Page = (): JSX.Element => {
      const one = createWard(pressable)
      const two = createWard(pressable)
      const control = pressCard("whileTap", () => LOOK)
      return (
        <section>
          <div data-card="one" {...one} />
          <div data-card="two" {...two} />
          <div data-card="control" {...control} />
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    await tabStopOn(host, "control")
    await settle()
    expect(named(host, "one").hasAttribute("tabindex"), "one: none").toBe(false)
    expect(named(host, "two").hasAttribute("tabindex"), "two: none").toBe(false)
    setLook(LOOK)
    await tabStopOn(host, "one")
    await tabStopOn(host, "two")
  })

  it("PT4: a `<button>` takes focus of itself: no `tabindex` given, its look on", async () => {
    const Page = (): JSX.Element => {
      const button = pressCard("whileTap", () => LOOK)
      const control = pressCard("whileTap", () => LOOK)
      return (
        <section>
          <button type="button" data-card="button" {...button}>
            go
          </button>
          <div data-card="control" {...control} />
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    await tabStopOn(host, "control")
    await settle()
    expect(named(host, "button").hasAttribute("tabindex"), "a button's own focus").toBe(false)
  })

  it("PT5: an app's own `tabindex` wins, kept as the look comes and goes", async () => {
    const [on, setOn] = createSignal(true)
    const Page = (): JSX.Element => {
      const card = pressCard("whilePress", () => lookWhile(on()))
      const control = pressCard("whilePress", () => LOOK)
      return (
        <section>
          <div tabindex="-1" data-card="card" {...card} />
          <div data-card="control" {...control} />
        </section>
      )
    }
    const { host } = mount(() => <Page />)
    await tabStopOn(host, "control")
    await settle()
    expect(named(host, "card").getAttribute("tabindex"), "its own, its look on").toBe("-1")
    setOn(false)
    await settle()
    expect(named(host, "card").getAttribute("tabindex"), "its own, its look gone").toBe("-1")
    setOn(true)
    await settle()
    expect(named(host, "card").getAttribute("tabindex"), "its own, its look back").toBe("-1")
  })
})
