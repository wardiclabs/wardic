// The hooks' `show` wards with each key a rune may give one, in a real browser (#1124's PR 4, stage B): a ward
// with a `show` of its own, read the same whichever engine runs it.
//
// - SO1: a `show` ward that follows takes its leader's names as they change, a leader with a `show` of its own
//   and one with none; and a ward with no `show` follows a `show` leader the same.
// - SO2: a `show` ward that pops leaves out of the flow, pinned where it was by the corner it names (its top
//   left where it names none), what comes after it in its place at once; and it's gone once its exit lands.
import type { JSX } from "@solidjs/web"
import { createSignal, flush, Show, untrack } from "solid-js"
import { describe, expect, it } from "vitest"
import { createWard, type HookWard } from "../src/hooks/index.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const STATE = { true: "open", false: "closed" } as const

/** The name a leader gives for `on`. */
const nameOf = (on: boolean): "open" | "closed" => STATE[String(on) as "true" | "false"]

const at = (host: HTMLElement, name: string): HTMLElement => host.querySelector(`[data-part="${name}"]`) as HTMLElement

/** Whether `el`'s drawn opacity is `to`, near enough. */
const near = (el: HTMLElement, to: number): boolean => Math.abs(opacityOf(el) - to) < 0.01

describe("a ward with a show of its own, and the keys its runes give it", () => {
  it("SO1: a show ward that follows takes its leader's names as they change, a show leader's and a plain one's; a plain ward follows a show leader the same", async () => {
    const [open, setOpen] = createSignal(false)
    // Shown throughout.
    const shown = (): boolean => true
    const Parts = (): JSX.Element => {
      const panel = createWard({ show: shown, initial: false, animate: () => nameOf(open()) })
      const chevron = createWard({ follow: panel, show: shown }, { variants: { open: { opacity: 1 }, closed: { opacity: 0.2 } } })
      const arrow = createWard({ follow: panel }, { variants: { open: { opacity: 1 }, closed: { opacity: 0.4 } } })
      const card = createWard({ initial: false, animate: () => nameOf(open()) })
      const badge = createWard({ follow: card, show: shown }, { variants: { open: { opacity: 1 }, closed: { opacity: 0.3 } } })
      return (
        <section>
          <div data-part="panel" {...panel} />
          <div data-part="chevron" {...chevron} />
          <div data-part="arrow" {...arrow} />
          <div data-part="card" {...card} />
          <div data-part="badge" {...badge} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Parts />)
    await until(() => near(at(host, "chevron"), 0.2) && near(at(host, "arrow"), 0.4) && near(at(host, "badge"), 0.3), 1000, "each follower at its leader's first name, closed")
    setOpen(true)
    flush()
    await until(() => opacityOf(at(host, "chevron")) > 0.99 && opacityOf(at(host, "arrow")) > 0.99 && opacityOf(at(host, "badge")) > 0.99, 2000, "each following its leader open")
    setOpen(false)
    flush()
    await until(() => opacityOf(at(host, "chevron")) < 0.21 && opacityOf(at(host, "arrow")) < 0.41 && opacityOf(at(host, "badge")) < 0.31, 2000, "and closed again")
    unmount()
  })

  it("SO2: a show ward that pops leaves out of the flow, pinned by the corner it names, what's after it in its place at once, and goes once its exit lands", async () => {
    const [open, setOpen] = createSignal(true)
    const wards: Record<string, HookWard> = {}
    /** A column: a card that pops by `pop` as it leaves, and what comes after it. */
    const Column = (props: { readonly name: string; readonly pop: true | "bottom-right" }): JSX.Element => {
      const card = createWard({ show: open, pop: untrack(() => props.pop), exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      wards[untrack(() => props.name)] = card
      return (
        <section style={{ position: "relative", width: "100px" }}>
          <Show when={card.mounted()}>
            <div data-part={props.name} {...card}>
              <div style={{ height: "40px" }} />
            </div>
          </Show>
          <div data-part={`${props.name}-after`} style={{ height: "20px" }} />
        </section>
      )
    }
    const { host, unmount } = mount(() => (
      <>
        <Column name="plain" pop={true} />
        <Column name="corner" pop="bottom-right" />
      </>
    ))
    await until(() => at(host, "plain") !== null && at(host, "corner") !== null, 2000, "both cards on the page")
    const plain = at(host, "plain")
    const corner = at(host, "corner")
    expect(at(host, "plain-after").offsetTop, "what's after the card below it").toBe(40)
    setOpen(false)
    flush()
    let pinned = false
    let cornered = false
    let inItsPlace = false
    await until(
      () => {
        if (plain.isConnected && corner.isConnected && opacityOf(plain) > 0.05 && opacityOf(plain) < 0.95) {
          const plainStyle = getComputedStyle(plain)
          if (plainStyle.position === "absolute" && plain.style.top !== "" && plain.style.left !== "" && plain.style.bottom === "" && plain.style.right === "") pinned = true
          if (getComputedStyle(corner).position === "absolute" && corner.style.right !== "" && corner.style.bottom !== "" && corner.style.left === "" && corner.style.top === "") cornered = true
          if (at(host, "plain-after").offsetTop === 0 && at(host, "corner-after").offsetTop === 0) inItsPlace = true
        }
        return Boolean(!plain.isConnected && !corner.isConnected)
      },
      3000,
      "both cards off the page",
    )
    expect(pinned, "the plain one pinned by its top left as it fades").toBe(true)
    expect(cornered, "the other by its bottom right").toBe(true)
    expect(inItsPlace, "what's after each in its place while it fades").toBe(true)
    expect(wards.plain!.mounted(), "gone once its exit has landed").toBe(false)
    unmount()
  })
})
