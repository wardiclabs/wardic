// `createPresence(ward, value)` on the one ward it's given (probe: hooks-first), in a real browser. The
// first prototype stood a ward of its own in the given one's place for each value; here the ward
// `createWard` made is the ward on the page for every value, on a new element each time.
//
// - HP1: a switch: the value on the page leaves first; the next takes its place on a new element,
//   which enters from the ward's `initial`, and not from where its exit ended.
// - HP2: a sensor made on the ward hears the second value's element: one ward throughout.
// - HP3: `enter: false` on the ward: the value there at first has no entrance, and the next one enters.
// - HP4: `enter: false`, and nothing there at first: the first value to come enters.
// - HP5: a value that comes back before its exit has landed turns the ward round, on the same element.
// - HP6: three values one after another: each leaves by the ward's own landing, which its presence
//   hears on whichever element the ward is on.
// - HP7: a view whose frame only names its states, with a follower that fades by them: the frame has
//   nothing of its own to animate, and the view still stays until its follower has left.
// - HP8: a `layoutId` twin inside the leaving view is handed to its other as the view starts to leave:
//   that one flies home while the view is still on the page, and the view goes once it has landed.
import { DomLive } from "@wardic/dom"
import { createHover, domAnimation, layout } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { type Accessor, createSignal, flush, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createPart, makeWard, type Part } from "../src/hooks/index.ts"
import { raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

const { createWard, createPresence } = makeWard({ env: DomLive, features: [domAnimation, layout] })

const mouse = { pointerId: 1, pointerType: "mouse", isPrimary: true } as const

// It rises in from below and leaves upward: an entrance from where its exit ended would come from above.
const fadeUp = createPart({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { type: "tween", duration: 0.15 },
})

/**
 * A value's element that comes after the first enters afresh (#414): its ref sets it, then its restart
 * re-runs the spread's style once, a relay the style can't derive, as `late-elements`' LE11 allows of
 * a kept ward's returning element. A real presence would begin afresh before the element is made.
 */
const allowFreshEntry = (): void => allowDiagnostic("EFFECT_WRITES_OWN_SOURCE", "a later value's element enters afresh, and its restart re-runs the spread's style")

const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)
/** How far down `el` is drawn from its place: positive below it. */
const downOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform).f

/** A keyed `<Show>` of tabs over one ward, its presence, and a hover sensor made on that ward. */
const mountTabs = (start: string | undefined, ...more: ReadonlyArray<Part>) => {
  const [tab, setTab] = createSignal<string | undefined>(start)
  let hovered!: Accessor<boolean>
  const Tabs = (): JSX.Element => {
    const panel = createWard(fadeUp, ...more)
    hovered = createHover(panel)
    const shown = createPresence(panel, tab)
    return (
      <section>
        <Show when={shown()} keyed>
          {(name) => (
            <p data-tab={name} {...panel}>
              {name}
            </p>
          )}
        </Show>
      </section>
    )
  }
  const { host, unmount } = mount(() => <Tabs />)
  const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-tab="${name}"]`)
  const shownTabs = (): Array<string> => Array.from(host.querySelectorAll<HTMLElement>("[data-tab]")).map((each) => each.dataset.tab!)
  const set = (value: string | undefined): void => {
    setTab(value)
    flush()
  }
  return { set, node, shownTabs, unmount, hovered: () => hovered() }
}

describe("createPresence on one ward (probe: hooks-first)", () => {
  it("HP1: the value on the page leaves first, and the next enters on a new element from the ward's initial", async () => {
    allowFreshEntry()
    const tabs = mountTabs("a")
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const a = tabs.node("a")!
    tabs.set("b")
    expect(tabs.shownTabs(), "only the leaver").toEqual(["a"])
    let sawMid = false
    let together = false
    await until(
      () => {
        if (a.isConnected && opacityOf(a) > 0.05 && opacityOf(a) < 0.95) sawMid = true
        if (a.isConnected && tabs.node("b") !== null) together = true
        return !a.isConnected && tabs.node("b") !== null
      },
      3000,
      "b on the page, a off it",
    )
    expect(sawMid, "a animated out").toBe(true)
    expect(together, "b never on the page beside a").toBe(false)
    const b = tabs.node("b")!
    expect(b, "a new element").not.toBe(a)
    expect(opacityOf(b), "from its initial's opacity").toBeLessThan(0.5)
    expect(downOf(b), "and from below, its initial, not from above, where the exit ended").toBeGreaterThan(0)
    await until(() => opacityOf(b) >= 0.99, 2000, "b landed")
    expect(Math.abs(downOf(b)), "at its place").toBeLessThan(0.5)
    tabs.unmount()
  })

  it("HP2: a sensor made on the ward hears the second value's element", async () => {
    allowFreshEntry()
    const tabs = mountTabs("a")
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    tabs.set("b")
    await until(() => tabs.node("b") !== null && opacityOf(tabs.node("b")!) >= 0.99, 3000, "b landed")
    const b = tabs.node("b")!
    expect(tabs.hovered(), "not hovered yet").toBe(false)
    await until(
      () => {
        b.dispatchEvent(new PointerEvent("pointerenter", mouse))
        flush()
        return tabs.hovered()
      },
      2000,
      "the hover of b",
    )
    expect(tabs.hovered(), "the ward's sensor reads the element b is on").toBe(true)
    b.dispatchEvent(new PointerEvent("pointerleave", mouse))
    flush()
    await until(() => !tabs.hovered(), 2000, "the hover's end")
    tabs.unmount()
  })

  it("HP3: with enter false, the value there at first has no entrance, and the next one enters", async () => {
    allowFreshEntry()
    const tabs = mountTabs("a", { enter: false })
    const a = tabs.node("a")!
    let lowest = 1
    for (let frame = 0; frame < 6; frame++) {
      lowest = Math.min(lowest, opacityOf(a))
      await raf()
    }
    expect(lowest, "a is there from the first frame, with no fade").toBeGreaterThanOrEqual(0.99)
    tabs.set("b")
    await until(() => tabs.node("b") !== null, 3000, "b on the page")
    const b = tabs.node("b")!
    expect(opacityOf(b), "b enters from its initial").toBeLessThan(0.5)
    expect(downOf(b), "from below").toBeGreaterThan(0)
    await until(() => opacityOf(b) >= 0.99, 2000, "b landed")
    tabs.unmount()
  })

  it("HP4: with enter false and nothing there at first, the first value to come enters", async () => {
    allowFreshEntry()
    const tabs = mountTabs(undefined, { enter: false })
    expect(tabs.shownTabs(), "nothing on the page").toEqual([])
    tabs.set("a")
    await until(() => tabs.node("a") !== null, 2000, "a on the page")
    const a = tabs.node("a")!
    expect(opacityOf(a), "a enters from its initial").toBeLessThan(0.5)
    expect(downOf(a), "from below").toBeGreaterThan(0)
    await until(() => opacityOf(a) >= 0.99, 2000, "a landed")
    tabs.unmount()
  })

  it("HP5: a value that comes back before its exit has landed turns the ward round on the same element", async () => {
    const tabs = mountTabs("a")
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const a = tabs.node("a")!
    tabs.set(undefined)
    await until(() => opacityOf(a) < 0.8, 2000, "a leaving")
    expect(a.isConnected, "still on the page as it leaves").toBe(true)
    tabs.set("a")
    let removed = false
    await until(
      () => {
        if (!a.isConnected) removed = true
        return a.isConnected && opacityOf(a) >= 0.99
      },
      3000,
      "a back",
    )
    expect(removed, "never taken off the page").toBe(false)
    expect(tabs.node("a"), "the same element").toBe(a)
    tabs.unmount()
  })

  it("HP6: one value after another, each leaves by the ward's landing on the element it's on then", async () => {
    allowFreshEntry()
    const tabs = mountTabs("a")
    const turns = [
      ["a", "b"],
      ["b", "c"],
      ["c", "a"],
    ] as const
    for (const [from, to] of turns) {
      await until(() => tabs.node(from) !== null && opacityOf(tabs.node(from)!) >= 0.99, 3000, `${from} landed`)
      tabs.set(to)
      await until(() => tabs.node(from) === null && tabs.node(to) !== null, 3000, `${to} in ${from}'s place`)
    }
    await until(() => opacityOf(tabs.node("a")!) >= 0.99, 3000, "a landed again")
    expect(tabs.shownTabs(), "one value on the page").toEqual(["a"])
    tabs.unmount()
  })

  it("HP7: a frame that only names its states stays until the follower that fades by them has left", async () => {
    const [open, setOpen] = createSignal<string | undefined>("a")
    const View = (): JSX.Element => {
      const frame = createWard({ initial: "closed", animate: "open" })
      const text = createWard({ follow: frame, variants: { closed: { opacity: 0 }, open: { opacity: 1 } }, transition: { type: "tween", duration: 0.2 } })
      const shown = createPresence(frame, open)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <div data-view={name} {...frame}>
                <p data-text {...text}>
                  {name}
                </p>
              </div>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const text = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-text]")
    await until(() => text() !== null && opacityOf(text()!) >= 0.99, 2000, "the text in")
    const there = text()!
    setOpen(undefined)
    flush()
    let sawMid = false
    await until(
      () => {
        if (there.isConnected && opacityOf(there) > 0.05 && opacityOf(there) < 0.95) sawMid = true
        return !there.isConnected
      },
      3000,
      "the view gone",
    )
    expect(sawMid, "its follower faded out while the view was still on the page").toBe(true)
    unmount()
  })

  it("HP8: a twin inside the leaving view is handed to its other, which flies home before the view goes", async () => {
    allowFreshEntry()
    const [open, setOpen] = createSignal<string | undefined>(undefined)
    const View = (): JSX.Element => {
      const frame = createWard({ initial: "closed", animate: "open" })
      const shown = createPresence(frame, open)
      const card = createWard({ layoutId: "piece" })
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{".hp-home{position:absolute;left:20px;top:300px;width:60px;height:60px}.hp-big{position:absolute;left:260px;top:20px;width:240px;height:240px}"}</style>
          <div class="hp-home" data-card {...card} />
          <Show when={shown()} keyed>
            {(name) => {
              const big = createWard({ layoutId: "piece" })
              return (
                <div data-view={name} {...frame}>
                  <div class="hp-big" data-big {...big} />
                </div>
              )
            }}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const card = host.querySelector<HTMLElement>("[data-card]")!
    const big = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-big]")
    const left = (el: Element): number => el.getBoundingClientRect().left - host.getBoundingClientRect().left
    const home = left(card)
    setOpen("a")
    flush()
    // The view's twin flies out from the card's place to its own, and settles there.
    await until(() => big() !== null, 2000, "the view on the page")
    const away = (): number => left(big()!) - home
    let settledAt = Number.NaN
    await until(
      () => {
        const now = away()
        const still = Math.abs(now - settledAt) < 0.5 && now > 200
        settledAt = now
        return still
      },
      4000,
      "the twin at its own place",
    )
    const view = big()!
    setOpen(undefined)
    flush()
    let flewWhileThere = false
    await until(
      () => {
        const from = left(card) - home
        if (view.isConnected && from > 20 && from < settledAt - 20) flewWhileThere = true
        return !view.isConnected
      },
      5000,
      "the view gone",
    )
    expect(flewWhileThere, "the card's twin was on its way home while the view was still on the page").toBe(true)
    expect(Math.abs(left(card) - home), "and home, or all but, as the view went").toBeLessThan(4)
    unmount()
  })
})
