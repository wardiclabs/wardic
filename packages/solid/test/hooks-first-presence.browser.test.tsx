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
// - HP9: a view closed while it's still opening never draws its twin at rest on the way out. HP9r is
//   the same view on components, for what the layout engine itself does of it.
// - HP10: a value that comes back while its view flies its twin home can't turn round, since that
//   twin's ward has ended: it waits for the leave to land, and comes back on a new element.
// - HP11: `createWards({ value })`, a list of the one value: the old and the new are on the page at
//   once, the old one popped out of the flow, where a presence has the new one wait.
// - HP12: a twin a leaving row held, that nothing took, leaves no record behind: a twin of it made
//   later is made at its own place, and doesn't fly in from where the other was.
// - HP13: a row given its value as its Subject (`subject`) moves an element nothing spread it on: the
//   one there at first has no entrance, and the next is at its Starting style the first time it's seen.
// - HP14: wards made by hooks, under a `<Presence>` round what its author doesn't take away. A page's root
//   and a ward inside it both run their exits after the page's owner has ended, with nothing built for it.
// - HP77, HP78 (#1145): a presence's value, and a list's row, that leave before the `layout` Feature arrives leave by
//   their own exits: as it lands, the twin inside starts no flight, and its card stays home.
import { DomLive } from "@wardic/dom"
import { createHover, domAnimation, layout, wardic, WardicProvider } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import { constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import type { JSX } from "@solidjs/web"
import { type Accessor, children, createEffect, createMemo, createSignal, flush, For, Loading, Show, untrack } from "solid-js"
import { describe, expect, it } from "vitest"
import { createRune, createPresence, createPresenceRef, type HookWard, makeWard, type AnyRune, Presence, type PresenceRef, type RowWard } from "../src/hooks/index.ts"
import { leftIn, raf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { heldLayout, readThroughLateLayout, twinFliesOut } from "./held-layout.ts"
import { mount } from "./mount.tsx"

const { createWard, createWards } = makeWard({ env: DomLive, features: [domAnimation, layout] })

const mouse = { pointerId: 1, pointerType: "mouse", isPrimary: true } as const

// It rises in from below and leaves upward: an entrance from where its exit ended would come from above.
const fadeUp = createRune({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { type: "tween", duration: 0.15 },
})

const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)

/**
 * Allows Solid's `WASTED_RECOMPUTE` in a test that changes its values faster than once a second, saying how.
 * A presence's ward's `mounted` re-runs as it leaves one value and again as it's shown on the next, staying
 * true; its variant orchestration re-runs at each variant change, to the one transition its variants share;
 * its `when` gate the same. Each once per change of what it reads, with no equality boundary to put before it:
 * a few changes inside a second make the five runs Solid counts, and a slow runner's 2 ms budget is crossed.
 */
// #1102 (#785's rule: a code a test makes by what it does is allowed, with the reason): found on CI's
// runners, which crossed the budget the box never did; at a 0 ms budget the box counts the same five runs.
const allowQuickChanges = (how: string): void => allowDiagnostic("WASTED_RECOMPUTE", how)
/** How far down `el` is drawn from its place: positive below it. */
const downOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform).f

/** A keyed `<Show>` of tabs over one ward, its presence, and a hover sensor made on that ward. */
const mountTabs = (start: string | undefined, ...more: ReadonlyArray<AnyRune>) => {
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

/** A page as a router makes one: its own component, its root on a ward of its own making, ended as another takes its place. */
const BoundaryPage = (props: { readonly name: string }): JSX.Element => {
  const page = createWard(fadeUp)
  return (
    <p data-page={props.name} {...page}>
      {props.name}
    </p>
  )
}

/** {@link mountTabs}' tabs, with the ward handed out and its exits counted by effects made before its presence is. */
const mountHeard = (start: string | undefined, ...runes: ReadonlyArray<AnyRune>) => {
  const [tab, setTab] = createSignal<string | undefined>(start)
  const heard = { starts: 0, completes: 0 }
  let panel!: HookWard
  const Tabs = (): JSX.Element => {
    panel = createWard(...runes)
    panel.on("exitStart", () => {
      heard.starts += 1
    })
    panel.on("exitComplete", () => {
      heard.completes += 1
    })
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
  const set = (value: string | undefined): void => {
    setTab(value)
    flush()
  }
  return { set, node, unmount, heard, ward: () => panel }
}

describe("createPresence on one ward (probe: hooks-first)", () => {

  it("HP1: the value on the page leaves first, and the next enters on a new element from the ward's initial", async () => {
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
    allowQuickChanges("three values in about a second: the ward's mounted at each leave and each next show")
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

  it("HP24: closed from rest, a frame that only names its states waits for followers that haven't yet moved: a list's rows, and one that waits before it leaves", async () => {
    const [open, setOpen] = createSignal<string | undefined>("a")
    const names: ReadonlyArray<string> = ["x", "y"]
    const list = (): ReadonlyArray<string> => names
    const View = (): JSX.Element => {
      const frame = createWard({ initial: "closed", animate: "open" })
      // It waits before it leaves, so the rows visibly go first.
      const panel = createWard({ follow: frame, variants: { closed: { opacity: 0, transition: { type: "tween", duration: 0.15, delay: 0.15 } }, open: { opacity: 1 } } })
      const shown = createPresence(frame, open)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => {
              const rows = createWards(list, { follow: frame, variants: { closed: { opacity: 0, transition: { type: "tween", duration: 0.15 } }, open: { opacity: 1 } }, exit: "closed" })
              return (
                <div data-view={name} {...frame}>
                  <p data-panel {...panel}>
                    {name}
                  </p>
                  <ul>
                    <For each={rows()}>
                      {(row) => (
                        <li data-row={row.item} {...row}>
                          {row.item}
                        </li>
                      )}
                    </For>
                  </ul>
                </div>
              )
            }}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const one = (selector: string): HTMLElement | null => host.querySelector<HTMLElement>(selector)
    await until(() => one("[data-panel]") !== null && opacityOf(one("[data-panel]")!) >= 0.99 && opacityOf(one("[data-row]")!) >= 0.99, 2000, "the view in")
    // At rest: every follower has landed and said so, long since. HP7 closes as its follower lands.
    await new Promise((resolve) => setTimeout(resolve, 500))
    const view = one("[data-view]")!
    const panel = one("[data-panel]")!
    const row = one("[data-row]")!
    setOpen(undefined)
    flush()
    let rowFaded = false
    let panelFaded = false
    let rowFirst = false
    await until(
      () => {
        if (view.isConnected) {
          if (opacityOf(row) > 0.05 && opacityOf(row) < 0.95) rowFaded = true
          if (opacityOf(panel) > 0.05 && opacityOf(panel) < 0.95) panelFaded = true
          if (opacityOf(row) < 0.5 && opacityOf(panel) > 0.9) rowFirst = true
        }
        return !view.isConnected
      },
      3000,
      "the view gone",
    )
    expect(rowFaded, "a row faded out while the view was still on the page").toBe(true)
    expect(panelFaded, "and the panel after its wait").toBe(true)
    expect(rowFirst, "the rows first").toBe(true)
    unmount()
  })

  it("HP25: a leaving row keeps the custom it left with, and one that changes after doesn't turn it round", async () => {
    const [tab, setTab] = createSignal("a")
    const [way, setWay] = createSignal(1)
    const Slides = (): JSX.Element => {
      const rows = createWards(
        { value: tab },
        {
          variants: {
            enter: (direction: number) => ({ x: direction * 80, opacity: 0 }),
            center: { x: 0, opacity: 1 },
            exit: (direction: number) => ({ x: direction * -80, opacity: 0 }),
          },
          initial: "enter",
          animate: "center",
          exit: "exit",
          custom: way,
          transition: { type: "tween", duration: 0.4, ease: "linear" },
        },
      )
      return (
        <section style={{ position: "relative" }}>
          <For each={rows()}>
            {(row) => (
              <p data-tab={row.item} {...row}>
                {row.item}
              </p>
            )}
          </For>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Slides />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-tab="${name}"]`)
    const acrossOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform).e
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    // Forward: b comes in from the right, and a leaves to the left.
    setTab("b")
    flush()
    await until(() => node("b") !== null, 1000, "b on the page")
    expect(acrossOf(node("b")!), "b from the side it's headed from, its own custom read as it's made").toBeGreaterThan(40)
    await until(() => acrossOf(a) < -15, 2000, "a on its way out to the left")
    // The page's way changes while a is still leaving: a goes on the way it left.
    setWay(-1)
    flush()
    let furthestRight = acrossOf(a)
    await until(
      () => {
        if (a.isConnected) furthestRight = Math.max(furthestRight, acrossOf(a))
        return !a.isConnected
      },
      3000,
      "a gone",
    )
    expect(furthestRight, "never back toward the right").toBeLessThan(-14)
    unmount()
  })

  it("HP8: a twin inside the leaving view is handed to its other, which flies home before the view goes", async () => {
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

  it("HP9: a view closed while it's still opening never draws its twin at rest on the way out", async () => {
    const [open, setOpen] = createSignal<string | undefined>(undefined)
    const View = (): JSX.Element => {
      const frame = createWard({ initial: "closed", animate: "open" })
      const shown = createPresence(frame, open)
      const card = createWard({ layoutId: "piece" })
      const cardPhoto = createWard({ layoutId: "photo" })
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{TWIN_CSS}</style>
          <div class="hp-home" data-card {...card}>
            <div class="hp-photo" {...cardPhoto} />
          </div>
          <Show when={shown()} keyed>
            {(name) => {
              const big = createWard({ layoutId: "piece" })
              const bigPhoto = createWard({ layoutId: "photo" })
              return (
                <div data-view={name} {...frame}>
                  <div class="hp-big" data-big {...big}>
                    <div class="hp-photo" data-big-photo {...bigPhoto} />
                  </div>
                </div>
              )
            }}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const seen = await closedMidFlight(
      host,
      () => setOpen("a"),
      () => setOpen(undefined),
    )
    expect(seen.atRest, `the view's twin, frame by frame from the close: ${seen.trace}`).toBe(false)
    unmount()
  })

  it("HP10: a value that comes back while its view flies its twin home waits, then comes back on a new element", async () => {
    allowQuickChanges("opened, closed and opened again: the frame's and its follower's orchestration at each variant change")
    const [open, setOpen] = createSignal<string | undefined>(undefined)
    const View = (): JSX.Element => {
      const frame = createWard({ initial: "closed", animate: "open" })
      const text = createWard({ follow: frame, variants: { closed: { opacity: 0 }, open: { opacity: 1 } }, transition: { type: "tween", duration: 0.2 } })
      const shown = createPresence(frame, open)
      const card = createWard({ layoutId: "piece" })
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{TWIN_CSS}</style>
          <div class="hp-home" data-card {...card} />
          <Show when={shown()} keyed>
            {(name) => {
              const big = createWard({ layoutId: "piece" })
              return (
                <div data-view={name} {...frame}>
                  <div class="hp-big" data-big {...big} />
                  <p data-text {...text}>
                    {name}
                  </p>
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
    /** Whether the view's twin is on the page at its own place, shown. */
    const open1 = (el: HTMLElement | null): boolean => el !== null && Math.abs(left(el) - REST) < 2 && opacityOf(el) >= 0.99
    setOpen("a")
    flush()
    // From the card's place first: as it's made it sits at its own, before its flight has begun, and a
    // close then is no leave to speak of.
    await until(() => big() !== null && left(big()!) < REST - 100, 2000, "the view's twin setting out from the card's place")
    await until(() => open1(big()), 4000, "the view open")
    const first = big()!
    setOpen(undefined)
    flush()
    // Its twin handed home, and on its way there: the leave can't be turned round now.
    await until(() => left(card) - home > 30 && left(card) - home < REST - home - 30, 3000, "the card's twin on its way home")
    expect(first.isConnected, "the view still on the page as it leaves").toBe(true)
    setOpen("a")
    flush()
    // The frame doesn't turn round to an empty view: the leave runs out, and the value comes back whole.
    let emptyFrame = false
    await until(
      () => {
        const text = host.querySelector<HTMLElement>("[data-text]")
        // The first view's own text shown again while its twin is still handed away: the bug this pins.
        if (first.isConnected && text !== null && opacityOf(text) >= 0.99) emptyFrame = true
        const now = big()
        return now !== first && open1(now)
      },
      6000,
      "the view back on a new element, its twin at its place and shown",
    )
    expect(emptyFrame, "the first view's frame never came back with its twin handed away").toBe(false)
    expect(first.isConnected, "the first view's element gone").toBe(false)
    unmount()
  })

  it("HP11: createWards over one value has the old and the new on the page at once, the old one out of the flow", async () => {
    const [tab, setTab] = createSignal("a")
    const Tabs = (): JSX.Element => {
      const rows = createWards({ value: tab }, fadeUp, { pop: true })
      return (
        <section style={{ position: "relative" }}>
          <For each={rows()}>
            {(row) => (
              <p data-tab={row.item} {...row}>
                {row.item}
              </p>
            )}
          </For>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-tab="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    setTab("b")
    flush()
    let together = false
    let popped = false
    let leftWhileBThere = false
    await until(
      () => {
        const a = node("a")
        const b = node("b")
        if (a !== null && b !== null) {
          together = true
          if (getComputedStyle(a).position === "absolute") popped = true
          if (opacityOf(a) > 0.05 && opacityOf(a) < 0.95) leftWhileBThere = true
        }
        return a === null && b !== null && opacityOf(b) >= 0.99
      },
      4000,
      "b alone, landed",
    )
    expect(together, "the two were on the page at once, where a presence has one wait").toBe(true)
    expect(popped, "the old one out of the flow").toBe(true)
    expect(leftWhileBThere, "and fading as the new one came").toBe(true)
    unmount()
  })

  it("HP12: a twin a leaving row held, that nothing took, leaves no record for a later twin to fly from", async () => {
    const [tab, setTab] = createSignal("a")
    const [card, setCard] = createSignal(false)
    const Card = (): JSX.Element => {
      const home = createWard({ layoutId: "piece-a" })
      return <div class="hp-home" data-card {...home} />
    }
    const View = (): JSX.Element => {
      const rows = createWards({ value: tab }, fadeUp, { pop: true })
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{TWIN_CSS}</style>
          <For each={rows()}>
            {(row) => {
              const twin = createWard({ layoutId: () => `piece-${row.item}` })
              return (
                <div data-row={row.item} {...row}>
                  <div class="hp-big" {...twin} />
                </div>
              )
            }}
          </For>
          <Show when={card()}>
            <Card />
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const row = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    const left = (el: Element): number => el.getBoundingClientRect().left - host.getBoundingClientRect().left
    await until(() => row("a") !== null && opacityOf(row("a")!) >= 0.99, 2000, "a's row landed")
    // Its row leaves with its twin, which has no other on the page to take it.
    setTab("b")
    flush()
    await until(() => row("a") === null && row("b") !== null, 4000, "a's row gone")
    for (let frame = 0; frame < 6; frame++) await raf()
    // Much later, as the projection counts it, a twin of the one that left: it's made at its own place.
    setCard(true)
    flush()
    await until(() => host.querySelector("[data-card]") !== null, 2000, "the card on the page")
    const made = host.querySelector<HTMLElement>("[data-card]")!
    const home = 20
    let farthest = 0
    for (let frame = 0; frame < 14; frame++) {
      farthest = Math.max(farthest, Math.abs(left(made) - home))
      await raf()
    }
    expect(farthest, "never drawn away from its place: nothing was left for it to fly from").toBeLessThan(4)
    unmount()
  })

  it("HP26: an item back in its list while its row leaves with a twin handed on has a row of its own, and the old one goes on out", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const [carted, setCarted] = createSignal<string>()
    const View = (): JSX.Element => {
      const rows = createWards(list, { exit: { opacity: 0, transition: { type: "tween", duration: 0.5 } } }, { pop: true })
      // Where a piece moved out of the list flies to: its photo's twin, a row itself, which leaves by
      // an exit of its own once the piece is back, and so is still on the page as the photo flies home.
      const arrivals = createWards(
        { value: carted },
        (arrival) => ({ layoutId: () => `piece-${arrival.item}`, layoutCrossfade: false }),
        { transition: { layout: { type: "tween", duration: 0.5 } }, exit: { opacity: 0, transition: { type: "tween", duration: 0.25 } } },
      )
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{TWIN_CSS}</style>
          <For each={rows()}>
            {(row) => {
              // Its flight home is a long one: longer than its row's exit.
              const twin = createWard({ layoutId: () => `piece-${row.item}`, layoutCrossfade: false, transition: { layout: { type: "tween", duration: 1.2 } } })
              return (
                <div data-row={row.item} {...row}>
                  <div class="hp-big" data-photo={row.item} {...twin} />
                </div>
              )
            }}
          </For>
          <For each={arrivals()}>{(arrival) => <div class="hp-home" data-cart {...arrival} />}</For>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const rowsOf = (name: string): Array<HTMLElement> => [...host.querySelectorAll<HTMLElement>(`[data-row="${name}"]`)]
    const left = (el: Element): number => el.getBoundingClientRect().left - host.getBoundingClientRect().left
    await until(() => rowsOf("a").length === 1, 2000, "a's row on the page")
    for (let frame = 0; frame < 6; frame++) await raf()
    const old = rowsOf("a")[0]!
    // Moved out: its row leaves, and its photo's twin comes where it flies to.
    const leftAt = performance.now()
    setList(["b"])
    flush()
    setCarted("a")
    flush()
    await until(() => opacityOf(old) < 0.85, 2000, "a's row leaving")
    const whenBack = opacityOf(old)
    // Refused: the piece is back in the list while its row is still on its way out, and its twin goes.
    setList(["a", "b"])
    setCarted(undefined)
    flush()
    let highest = whenBack
    let together = false
    let goneAt = -1
    await until(
      () => {
        if (old.isConnected) highest = Math.max(highest, opacityOf(old))
        if (old.isConnected && rowsOf("a").length === 2) together = true
        if (!old.isConnected && goneAt < 0) goneAt = performance.now()
        return !old.isConnected && rowsOf("a").length === 1
      },
      4000,
      "the old row gone, and one row for a",
    )
    expect(together, "the item's own row came while the old one was still leaving").toBe(true)
    expect(highest, "the old row never turned round").toBeLessThan(whenBack + 0.05)
    // It went as its own exit landed, 500 ms from its leave: it didn't wait, unseen and over the row
    // that took its place, for the photo's 1200 ms flight home to end.
    expect(goneAt - leftAt, "how long the old row stayed").toBeLessThan(900)
    const fresh = rowsOf("a")[0]!
    expect(fresh, "a new element").not.toBe(old)
    for (let frame = 0; frame < 100; frame++) await raf()
    // Its photo's twin is a live one: moved out again, the twin it flies to starts from the photo's place.
    const photoAt = left(fresh.querySelector("[data-photo]")!)
    setList(["b"])
    flush()
    setCarted("a")
    flush()
    await until(() => host.querySelector("[data-cart]") !== null, 2000, "the twin it flies to")
    const cart = host.querySelector<HTMLElement>("[data-cart]")!
    let farthest = 0
    for (let frame = 0; frame < 8; frame++) {
      farthest = Math.max(farthest, left(cart))
      await raf()
    }
    expect(farthest, `from where the photo was (${photoAt}), not made at its own place`).toBeGreaterThan(photoAt - 60)
    unmount()
  })

  it("HP27: a leaving row's twin is hidden while the one that takes it over flies, whenever that one comes, and whether or not the row lays out", async () => {
    // When the twin it flies to comes, after the row has left: before anything else runs, later in
    // the same task (an `onFlush`'s write, a second flush of one click), a task on, or a frame on.
    const waits: ReadonlyArray<readonly [string, () => Promise<void>]> = [
      ["the same block", () => Promise.resolve()],
      ["a microtask on", () => Promise.resolve()],
      ["a task on", () => new Promise<void>((resolve) => setTimeout(resolve, 0))],
      ["a frame on", async () => {
        await raf()
      }],
    ]
    // A row that only leaves, and one that's a layout element too: its own node lives on as it goes.
    const kinds: ReadonlyArray<readonly [boolean, ReadonlyArray<AnyRune>]> = [
      [false, []],
      [true, [{ layout: true }]],
    ]
    for (const [laysOut, laying] of kinds) {
      for (const [when, wait] of waits) {
        const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
        const [carted, setCarted] = createSignal<string>()
        const Cart = (props: { readonly id: string }): JSX.Element => {
          const twin = createWard({ layoutId: () => `piece-${props.id}`, layoutCrossfade: false, transition: { layout: { type: "tween", duration: 0.5 } } })
          return <div class="hp-home" data-cart {...twin} />
        }
        const View = (): JSX.Element => {
          const rows = createWards(list, { exit: { opacity: 0, transition: { type: "tween", duration: 0.2 } } }, { pop: true }, ...laying)
          return (
            <section style={{ position: "relative", width: "600px", height: "400px" }}>
              <style>{`${TWIN_CSS}.hp-row{height:40px}`}</style>
              <For each={rows()}>
                {(row) => {
                  const twin = createWard({ layoutId: () => `piece-${row.item}`, layoutCrossfade: false })
                  return (
                    <div class="hp-row" data-row={row.item} {...row}>
                      <div class="hp-big" data-photo={row.item} {...twin} />
                    </div>
                  )
                }}
              </For>
              <Show when={carted()} keyed>
                {(id) => <Cart id={id} />}
              </Show>
            </section>
          )
        }
        const { host, unmount } = mount(() => <View />)
        await until(() => host.querySelector('[data-row="a"]') !== null, 2000, "a's row on the page")
        for (let frame = 0; frame < 6; frame++) await raf()
        const old = host.querySelector<HTMLElement>('[data-row="a"]')!
        const photo = old.querySelector<HTMLElement>("[data-photo]")!
        const started = performance.now()
        setList(["b"])
        if (when === "the same block") {
          flush()
          setCarted("a")
          flush()
        } else {
          flush()
          await wait()
          setCarted("a")
          flush()
        }
        let shownWithCart = 0
        let hiddenWithCart = 0
        let rowGoneAt = -1
        let cartFirstLeft = -1
        for (let frame = 0; frame < 50; frame++) {
          await raf()
          const cart = host.querySelector<HTMLElement>("[data-cart]")
          if (cart !== null && cartFirstLeft < 0) cartFirstLeft = Math.round(cart.getBoundingClientRect().left - host.getBoundingClientRect().left)
          if (!old.isConnected && rowGoneAt < 0) rowGoneAt = Math.round(performance.now() - started)
          if (cart !== null && old.isConnected && opacityOf(old) > 0.05) {
            const style = getComputedStyle(photo)
            if (style.visibility === "hidden" || Number(style.opacity) < 0.02) hiddenWithCart += 1
            else shownWithCart += 1
          }
        }
        const which = `rows lay out ${laysOut}, the twin ${when}`
        // One photo flies, not two: the row's own is never drawn beside the one that took it over.
        expect(shownWithCart, `${which}: frames the row's photo was drawn with its twin on the page`).toBe(0)
        expect(hiddenWithCart, `${which}: frames it was hidden`).toBeGreaterThan(0)
        // The row stays for the handover, past its own exit's 200 ms.
        expect(rowGoneAt, `${which}: when the row went`).toBeGreaterThan(400)
        // And the twin flew from the photo's place (260), not made at its own (20).
        expect(cartFirstLeft, `${which}: where the twin was first drawn`).toBeGreaterThan(200)
        unmount()
      }
    }
  })

  it("HP13: a row given its value as its Subject moves an element nothing spread it on, from its first frame", async () => {
    const [tab, setTab] = createSignal("a")
    const Tabs = (): JSX.Element => {
      // Elements made elsewhere, as a router makes a layout's pages: the rows only move them.
      const made = createMemo(() => {
        const el = document.createElement("p")
        el.dataset.tab = tab()
        el.textContent = tab()
        return el
      })
      const rows = createWards({ value: made, initial: false }, (row) => ({ subject: row.item }), fadeUp, { pop: true })
      return (
        <section style={{ position: "relative" }}>
          {/* In a fragment: a row's item is read where it's followed, and a flow's callback isn't such a place. */}
          <For each={rows()}>{(row) => <>{row.item}</>}</For>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-tab="${name}"]`)
    const a = node("a")!
    let lowest = 1
    for (let frame = 0; frame < 6; frame++) {
      lowest = Math.min(lowest, opacityOf(a))
      await raf()
    }
    expect(lowest, "the one there at first has no entrance").toBeGreaterThanOrEqual(0.99)
    setTab("b")
    flush()
    let firstSeen = Number.NaN
    let together = false
    let popped = false
    await until(
      () => {
        const b = node("b")
        if (b !== null && Number.isNaN(firstSeen)) firstSeen = opacityOf(b)
        if (a.isConnected && b !== null) {
          together = true
          if (getComputedStyle(a).position === "absolute") popped = true
        }
        return !a.isConnected && b !== null && opacityOf(b) >= 0.99
      },
      4000,
      "b alone, landed",
    )
    expect(firstSeen, "the new one at its Starting style the first time it's seen, with no spread to carry it").toBeLessThan(0.5)
    expect(together, "the two on the page at once").toBe(true)
    expect(popped, "the old one out of the flow, by its own element").toBe(true)
    unmount()
  })

  it("HP14: hooks' wards under a <Presence> leave by their own exits, the root's and one inside it", async () => {
    const [open, setOpen] = createSignal(true)
    // A page as a router would make it: its own component, its wards its own, nothing handed to it.
    const Page = (): JSX.Element => {
      const page = createWard(fadeUp)
      const inner = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: { type: "tween", duration: 0.3 } } })
      return (
        <article data-page {...page}>
          <p data-inner {...inner}>
            inside
          </p>
        </article>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence>
          <Show when={open()}>
            <Page />
          </Show>
        </Presence>
      </section>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    const inner = host.querySelector<HTMLElement>("[data-inner]")!
    await until(() => opacityOf(page) >= 0.99 && opacityOf(inner) >= 0.99, 3000, "the page and what's inside it in")
    // The page's owner ends here, as at a navigation: its wards are gone, and its elements kept.
    setOpen(false)
    flush()
    expect(page.isConnected, "kept on the page as it leaves").toBe(true)
    let pageFaded = false
    let innerFaded = false
    await until(
      () => {
        if (page.isConnected) {
          if (opacityOf(page) > 0.05 && opacityOf(page) < 0.95) pageFaded = true
          if (opacityOf(inner) > 0.05 && opacityOf(inner) < 0.95) innerFaded = true
        }
        return !page.isConnected
      },
      5000,
      "the page gone",
    )
    expect(pageFaded, "the page's root ran its exit").toBe(true)
    expect(innerFaded, "and the ward inside it ran its own, its owner already ended").toBe(true)
    unmount()
  })

  it("HP15: a ward a presence takes hears its own exit, leaving from its start and complete once it has gone", async () => {
    const tabs = mountHeard("a", fadeUp)
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const a = tabs.node("a")!
    expect(tabs.ward().exiting(), "not leaving while it's shown").toBe(false)
    const started = tabs.ward().next("exitStart")
    const completed = tabs.ward().next("exitComplete")
    let done = false
    void completed.then(() => {
      done = true
    })
    tabs.set(undefined)
    await started
    expect(a.isConnected, "on the page as its exit starts").toBe(true)
    expect(tabs.ward().exiting(), "leaving").toBe(true)
    expect(done, "not complete as it starts").toBe(false)
    await completed
    expect(opacityOf(a), "its exit landed first").toBeLessThan(0.05)
    expect(tabs.ward().exiting(), "gone").toBe(false)
    await until(() => !a.isConnected, 1000, "a off the page")
    await until(() => tabs.heard.completes === 1, 1000, "an effect over its exits' ends ran")
    expect(tabs.heard, "one of each, heard by listeners made before the presence was").toEqual({ starts: 1, completes: 1 })
    tabs.unmount()
  })

  it("HP16: an exit the ward turned round from starts and doesn't complete, and the next one does", async () => {
    const tabs = mountHeard("a", fadeUp)
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const a = tabs.node("a")!
    tabs.set(undefined)
    await until(() => opacityOf(a) < 0.8, 2000, "a leaving")
    expect(tabs.ward().exiting(), "leaving").toBe(true)
    tabs.set("a")
    expect(tabs.ward().exiting(), "shown again").toBe(false)
    await until(() => a.isConnected && opacityOf(a) >= 0.99, 3000, "a back")
    expect(tabs.heard, "its start, and no end").toEqual({ starts: 1, completes: 0 })
    tabs.set(undefined)
    await until(() => tabs.node("a") === null, 3000, "a gone")
    await until(() => tabs.heard.completes === 1, 1000, "its end heard")
    expect(tabs.heard, "a second start, and the one end").toEqual({ starts: 2, completes: 1 })
    tabs.unmount()
  })

  it("HP17: one value after another, the first's exit completes as the next takes its place, whose entrance tells nothing", async () => {
    const tabs = mountHeard("a", fadeUp)
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const completed = tabs.ward().next("exitComplete")
    tabs.set("b")
    expect(tabs.ward().exiting(), "leaving, with b waiting").toBe(true)
    await completed
    expect(tabs.ward().exiting(), "b's turn").toBe(false)
    await until(() => tabs.node("a") === null && tabs.node("b") !== null, 1000, "b in a's place")
    await until(() => opacityOf(tabs.node("b")!) >= 0.99, 2000, "b landed")
    expect(tabs.heard, "a's exit alone").toEqual({ starts: 1, completes: 1 })
    tabs.unmount()
  })

  it("HP18: a ward with nowhere to leave to starts and completes its exit at once", async () => {
    const tabs = mountHeard("a", { transition: { type: "tween", duration: 0.1 } })
    await until(() => tabs.node("a") !== null, 2000, "a on the page")
    const completed = tabs.ward().next("exitComplete")
    tabs.set(undefined)
    await completed
    expect(tabs.ward().exiting(), "never leaving").toBe(false)
    await until(() => tabs.node("a") === null, 1000, "a off the page")
    await until(() => tabs.heard.starts === 1 && tabs.heard.completes === 1, 1000, "both heard")
    tabs.unmount()
  })

  it("HP33: a ward with an exit and no animate leaves by its exit: on the page as it fades, gone once it has landed", async () => {
    const tabs = mountHeard("a", { exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
    await until(() => tabs.node("a") !== null, 2000, "a on the page")
    const a = tabs.node("a")!
    tabs.set(undefined)
    expect(a.isConnected, "kept on the page as it leaves").toBe(true)
    expect(tabs.ward().exiting(), "leaving").toBe(true)
    let faded = false
    await until(
      () => {
        if (a.isConnected && a.style.opacity !== "" && opacityOf(a) > 0.05 && opacityOf(a) < 0.95) faded = true
        return !a.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "it faded on its way out").toBe(true)
    await until(() => tabs.heard.completes === 1, 1000, "its end heard")
    expect(tabs.heard, "one start and one end").toEqual({ starts: 1, completes: 1 })
    tabs.unmount()
  })

  it("HP34: the same with its exit in a second rune: it leaves by it", async () => {
    const tabs = mountHeard("a", { transition: { type: "tween", duration: 0.3, ease: "linear" } }, { exit: { opacity: 0 } })
    await until(() => tabs.node("a") !== null, 2000, "a on the page")
    const a = tabs.node("a")!
    tabs.set(undefined)
    expect(a.isConnected, "kept on the page as it leaves").toBe(true)
    let faded = false
    await until(
      () => {
        if (a.isConnected && a.style.opacity !== "" && opacityOf(a) > 0.05 && opacityOf(a) < 0.95) faded = true
        return !a.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "it faded on its way out").toBe(true)
    await until(() => tabs.heard.completes === 1, 1000, "its end heard")
    expect(tabs.heard, "one start and one end").toEqual({ starts: 1, completes: 1 })
    tabs.unmount()
  })

  it("HP37: a ward held as its exit starts stays on the page once its exit has landed, the next value waiting, and goes when it's released", async () => {
    const tabs = mountHeard("a", fadeUp)
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const a = tabs.node("a")!
    const started = tabs.ward().next("exitStart")
    tabs.set("b")
    await started
    const release = tabs.ward().hold()
    await until(() => opacityOf(a) < 0.05, 2000, "a's exit landed")
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(a.isConnected, "held on the page").toBe(true)
    expect(tabs.node("b"), "b waits for it").toBe(null)
    expect(tabs.heard.completes, "its exit isn't complete").toBe(0)
    release()
    await until(() => !a.isConnected && tabs.node("b") !== null, 2000, "a gone, b in its place")
    await until(() => tabs.heard.completes === 1, 1000, "its end heard")
    tabs.unmount()
  })

  it("HP38: a list's row held as its exit starts stays a row of the list once its exit has landed, and goes when it's released", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    let rowsNow!: Accessor<ReadonlyArray<RowWard<string>>>
    const List = (): JSX.Element => {
      const rows = createWards(list, fadeUp)
      rowsNow = rows
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    await until(() => node("b") !== null && opacityOf(node("b")!) >= 0.99, 2000, "b landed")
    const b = rowsNow().find((row) => row.item === "b")!
    const el = node("b")!
    const started = b.next("exitStart")
    setList(["a"])
    flush()
    await started
    const release = b.hold()
    await until(() => opacityOf(el) < 0.05, 2000, "b's exit landed")
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(el.isConnected, "held on the page").toBe(true)
    expect(rowsNow().map((row) => row.item), "still a row of the list").toEqual(["a", "b"])
    release()
    await until(() => node("b") === null, 2000, "b off the page")
    expect(rowsNow().map((row) => row.item), "gone from the list").toEqual(["a"])
    unmount()
  })

  it("HP39: a hold from a leave the ward turned round from holds nothing after, and its release lets no later hold go", async () => {
    const tabs = mountHeard("a", fadeUp)
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const a = tabs.node("a")!
    let started = tabs.ward().next("exitStart")
    tabs.set(undefined)
    await started
    const stale = tabs.ward().hold()
    tabs.set("a")
    expect(tabs.ward().exiting(), "shown again").toBe(false)
    await until(() => a.isConnected && opacityOf(a) >= 0.99, 3000, "a back")
    started = tabs.ward().next("exitStart")
    tabs.set(undefined)
    await started
    const held = tabs.ward().hold()
    await until(() => opacityOf(a) < 0.05, 2000, "the second exit landed")
    stale()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(a.isConnected, "still held by this leave's own hold").toBe(true)
    held()
    await until(() => tabs.node("a") === null, 2000, "a off the page, the first leave's hold not keeping it")
    tabs.unmount()
  })

  it("HP40: a function rune's ward holds the leave of the ward it's part of", async () => {
    let release: (() => void) | undefined
    const holding = createRune((ward) => {
      ward.on("exitStart", () => {
        release = ward.hold()
      })
      return {}
    })
    const tabs = mountHeard("a", fadeUp, holding)
    await until(() => tabs.node("a") !== null && opacityOf(tabs.node("a")!) >= 0.99, 2000, "a landed")
    const a = tabs.node("a")!
    tabs.set(undefined)
    await until(() => Predicate.isNotUndefined(release), 2000, "the rune held it")
    await until(() => opacityOf(a) < 0.05, 2000, "a's exit landed")
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(a.isConnected, "held on the page").toBe(true)
    release!()
    await until(() => tabs.node("a") === null, 2000, "a off the page")
    tabs.unmount()
  })

  it("HP41: a ward inside a leaving row, following nothing, runs its own exit, and the row stays until it has landed", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const Badge = (): JSX.Element => {
      const badge = createWard({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const List = (): JSX.Element => {
      const rows = createWards(list, { exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Badge />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-row="b"] [data-badge]') !== null, 2000, "b's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-row="b"] [data-badge]')!
    setList(["a"])
    flush()
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(badge).opacity)
        if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !badge.isConnected
      },
      3000,
      "b off the page",
    )
    expect(faded, "the badge ran its own exit, its row staying on the page for it").toBe(true)
    expect(host.querySelector('[data-row="a"] [data-badge]'), "the row that stayed, and its badge").not.toBe(null)
    unmount()
  })

  it("HP42: a ward inside a presence's leaving value runs its own exit, and the value stays until it has landed", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Badge = (): JSX.Element => {
      const badge = createWard({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const Tabs = (): JSX.Element => {
      const panel = createWard({ exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(panel, tab)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <p data-tab={name} {...panel}>
                <Badge />
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    await until(() => host.querySelector('[data-tab="a"] [data-badge]') !== null, 2000, "a's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-tab="a"] [data-badge]')!
    setTab(undefined)
    flush()
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(badge).opacity)
        if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !badge.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "the badge ran its own exit, the value staying on the page for it").toBe(true)
    unmount()
  })

  /** A presence's ward that fades, over a value swapped by `swap`, with `Inner` inside each value's element. */
  const mountSwap = (Inner: () => JSX.Element) => {
    const [value, setValue] = createSignal("a")
    const App = (): JSX.Element => {
      const shell = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(shell, value)
      return (
        <Show when={shown()} keyed>
          {(now) => (
            <div data-value={now} {...shell}>
              <Inner />
            </div>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => <App />)
    const swap = async (to: string): Promise<void> => {
      setValue(to)
      flush()
      await until(() => host.querySelector(`[data-value="${to}"]`) !== null && host.querySelectorAll("[data-value]").length === 1, 2000, `${to} alone on the page`)
    }
    return { host, swap, unmount }
  }

  it("HP62: a ward inside a leaving value, with no exit of its own and a ward inside it, lets the value go: each next value comes", async () => {
    allowQuickChanges("three swaps on 0.05 s fades: the shell's mounted at each leave and each next show")
    const Nested = (): JSX.Element => {
      const outer = createWard({ initial: false, animate: { opacity: 1 } })
      const inner = createWard({ initial: false, animate: { opacity: 1 } })
      return (
        <div data-outer {...outer}>
          <span {...inner} />
        </div>
      )
    }
    const { host, swap, unmount } = mountSwap(Nested)
    await until(() => host.querySelector('[data-value="a"] [data-outer]') !== null, 2000, "a on the page")
    await swap("b")
    await swap("a")
    await swap("b")
    unmount()
  })

  it("HP63: a ward inside each leaving value, with an exit of its own, holds only its own value's leave: each next value comes", async () => {
    allowQuickChanges("three swaps on 0.05 s fades: the shell's mounted at each leave and each next show")
    const WithExit = (): JSX.Element => {
      const own = createWard({ initial: false, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.05 } })
      return <i data-own {...own} />
    }
    const { host, swap, unmount } = mountSwap(WithExit)
    await until(() => host.querySelector('[data-value="a"] [data-own]') !== null, 2000, "a on the page")
    await swap("b")
    await swap("a")
    await swap("b")
    unmount()
  })

  it("HP65: a follower inside each value, with an exit of its own, holds only its own value's leave: each next value comes", async () => {
    allowQuickChanges("three swaps on 0.05 s tweens: the frame's mounted and its orchestration at each leave and each next show")
    const [tab, setTab] = createSignal("a")
    let frame!: HookWard
    const Badge = (): JSX.Element => {
      const badge = createWard({ follow: frame, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.05 } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const View = (): JSX.Element => {
      frame = createWard({ initial: "closed", animate: "open", exit: "closed", variants: { open: { x: 0 }, closed: { x: 10 } }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(frame, tab)
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <p data-tab={name} {...frame}>
              <Badge />
            </p>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => <View />)
    const swap = async (to: string): Promise<void> => {
      setTab(to)
      flush()
      await until(() => host.querySelector(`[data-tab="${to}"]`) !== null && host.querySelectorAll("[data-tab]").length === 1, 2000, `${to} alone on the page`)
    }
    await until(() => host.querySelector('[data-tab="a"] [data-badge]') !== null, 2000, "a's badge on the page")
    await swap("b")
    await swap("a")
    await swap("b")
    unmount()
  })

  it("HP66 (guard): a value that comes back mid-leave and leaves again is held by the ward inside it the second time too", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Badge = (): JSX.Element => {
      const badge = createWard({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const Tabs = (): JSX.Element => {
      const panel = createWard({ exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(panel, tab)
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <p data-tab={name} {...panel}>
              <Badge />
            </p>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    await until(() => host.querySelector('[data-tab="a"] [data-badge]') !== null, 2000, "a's badge on the page")
    const value = host.querySelector<HTMLElement>('[data-tab="a"]')!
    const badge = value.querySelector<HTMLElement>("[data-badge]")!
    setTab(undefined)
    flush()
    await until(() => opacityOf(badge) < 0.8, 2000, "the badge part way out")
    setTab("a")
    flush()
    await until(() => opacityOf(badge) > 0.95, 2000, "the badge back")
    expect(host.querySelector('[data-tab="a"]'), "the same element, turned round").toBe(value)
    setTab(undefined)
    flush()
    let faded = false
    await until(
      () => {
        if (value.isConnected && opacityOf(badge) > 0.05 && opacityOf(badge) < 0.95) faded = true
        return !value.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "the badge ran its exit again, the value staying on the page for it").toBe(true)
    unmount()
  })

  it("HP64 (guard): a follower outside the value, with an exit of its own, holds every leave of its leader, the second too", async () => {
    const [tab, setTab] = createSignal("a")
    let frame!: HookWard
    const Badge = (): JSX.Element => {
      const badge = createWard({ follow: frame, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const View = (): JSX.Element => {
      frame = createWard({ initial: "closed", animate: "open", exit: "closed", variants: { open: { x: 0 }, closed: { x: 10 } }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(frame, tab)
      return (
        <section>
          <Badge />
          <Show when={shown()} keyed>
            {(name) => <p data-tab={name} {...frame} />}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    await until(() => host.querySelector('[data-tab="a"]') !== null, 2000, "a on the page")
    const badge = host.querySelector<HTMLElement>("[data-badge]")!
    /** Whether the value leaving stays on the page while the badge fades. */
    const heldFor = async (from: string, to: string): Promise<boolean> => {
      const leaving = host.querySelector<HTMLElement>(`[data-tab="${from}"]`)!
      setTab(to)
      flush()
      let held = false
      await until(
        () => {
          const opacity = Number(getComputedStyle(badge).opacity)
          if (leaving.isConnected && opacity > 0.05 && opacity < 0.95) held = true
          return !leaving.isConnected
        },
        3000,
        `${from} off the page`,
      )
      await until(() => host.querySelector(`[data-tab="${to}"]`) !== null, 2000, `${to} on the page`)
      await until(() => Number(getComputedStyle(badge).opacity) > 0.95, 2000, "the badge back")
      return held
    }
    expect(await heldFor("a", "b"), "the first leave waits for the badge's exit").toBe(true)
    expect(await heldFor("b", "a"), "the second leave waits for it too").toBe(true)
    unmount()
  })

  it("HP43: a list inside a leaving row is a presence of its own: its rows go with the row as they are", async () => {
    const [outer, setOuter] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const Inner = (): JSX.Element => {
      const rows = createWards(() => ["x", "y"], { exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return <For each={rows()}>{(row) => <i data-inner={row.item} {...row} />}</For>
    }
    const List = (): JSX.Element => {
      const rows = createWards(outer, { exit: { x: 10 }, transition: { type: "tween", duration: 0.2, ease: "linear" } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Inner />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-row="b"] [data-inner="x"]') !== null, 2000, "b's inner rows on the page")
    const inner = host.querySelector<HTMLElement>('[data-row="b"] [data-inner="x"]')!
    setOuter(["a"])
    flush()
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(inner).opacity)
        if (inner.isConnected && opacity < 0.95) faded = true
        return !inner.isConnected
      },
      3000,
      "b off the page",
    )
    expect(faded, "the inner list's row ran no exit: it isn't the outer row's to take").toBe(false)
    unmount()
  })

  it("HP45: a presence's ward inside a leaving row is its presence's: it goes with the row as it is", async () => {
    const [outer, setOuter] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const Note = (): JSX.Element => {
      const note = createWard({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      const shown = createPresence(note, () => "on")
      return (
        <Show when={shown()}>
          <em data-note {...note} />
        </Show>
      )
    }
    const List = (): JSX.Element => {
      const rows = createWards(outer, { exit: { x: 10 }, transition: { type: "tween", duration: 0.2, ease: "linear" } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Note />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-row="b"] [data-note]') !== null, 2000, "b's note on the page")
    const note = host.querySelector<HTMLElement>('[data-row="b"] [data-note]')!
    setOuter(["a"])
    flush()
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(note).opacity)
        if (note.isConnected && opacity < 0.95) faded = true
        return !note.isConnected
      },
      3000,
      "b off the page",
    )
    expect(faded, "the note's presence still wants it: the row doesn't take it").toBe(false)
    unmount()
  })

  it("HP44: a row that comes back while it leaves brings back the wards inside it it was taking with it", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const Badge = (): JSX.Element => {
      const badge = createWard({ initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.6, ease: "linear" } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const List = (): JSX.Element => {
      const rows = createWards(list, { initial: { x: 0 }, animate: { x: 0 }, exit: { x: 10 }, transition: { type: "tween", duration: 0.6, ease: "linear" } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Badge />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-row="b"] [data-badge]') !== null, 2000, "b's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-row="b"] [data-badge]')!
    setList(["a"])
    flush()
    await until(() => Number(getComputedStyle(badge).opacity) < 0.8, 2000, "the badge leaving with its row")
    setList(["a", "b"])
    flush()
    // Shown, and at its `animate`: a ward whose exit landed rests hidden at its `initial`, which is opaque too.
    const back = (): boolean => getComputedStyle(badge).display !== "none" && Number(getComputedStyle(badge).opacity) >= 0.99
    await until(back, 3000, "the badge back with its row")
    expect(badge.isConnected, "the same badge, on the same row").toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 800))
    expect(back(), "and it stays, shown").toBe(true)
    unmount()
  })

  it("HP46: a follower with an exit of its own runs it as its leader leaves a presence, and the leader waits for it", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    let frame!: HookWard
    const Badge = (): JSX.Element => {
      const badge = createWard({ follow: frame, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const View = (): JSX.Element => {
      frame = createWard({ initial: "closed", animate: "open", exit: "closed", variants: { open: { x: 0 }, closed: { x: 10 } }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(frame, tab)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <p data-tab={name} {...frame}>
                <Badge />
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    await until(() => host.querySelector('[data-tab="a"] [data-badge]') !== null, 2000, "a's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-tab="a"] [data-badge]')!
    setTab(undefined)
    flush()
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(badge).opacity)
        if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !badge.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "the follower ran its own exit, its leader staying on the page for it").toBe(true)
    unmount()
  })

  /** A list whose rows name their states, each with a follower that has an exit of its own, `exitSeconds` long. */
  const mountFollowedRows = (exitSeconds: number) => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const Badge = (props: { readonly row: HookWard }): JSX.Element => {
      const badge = createWard({ follow: untrack(() => props.row), exit: { opacity: 0 }, transition: { type: "tween", duration: exitSeconds, ease: "linear" } })
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const List = (): JSX.Element => {
      const rows = createWards(list, { initial: "closed", animate: "open", exit: "closed", variants: { open: { x: 0 }, closed: { x: 10 } }, transition: { type: "tween", duration: 0.05 } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Badge row={row} />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const badgeOf = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"] [data-badge]`)
    const set = (items: ReadonlyArray<string>): void => {
      setList(items)
      flush()
    }
    return { badgeOf, set, unmount }
  }

  it("HP47: a list's row as a leader: its follower with an exit of its own runs it, and the row waits for it", async () => {
    const rows = mountFollowedRows(0.4)
    await until(() => rows.badgeOf("b") !== null, 2000, "b's badge on the page")
    const badge = rows.badgeOf("b")!
    rows.set(["a"])
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(badge).opacity)
        if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !badge.isConnected
      },
      3000,
      "b off the page",
    )
    expect(faded, "the follower ran its own exit before its row went").toBe(true)
    rows.unmount()
  })

  it("HP48: a leader that comes back while it leaves brings back its follower", async () => {
    const rows = mountFollowedRows(0.6)
    await until(() => rows.badgeOf("b") !== null, 2000, "b's badge on the page")
    const badge = rows.badgeOf("b")!
    rows.set(["a"])
    await until(() => Number(getComputedStyle(badge).opacity) < 0.8, 2000, "the follower leaving with its leader")
    rows.set(["a", "b"])
    // Shown, and opaque: a ward whose exit landed rests hidden at its `initial`.
    const back = (): boolean => getComputedStyle(badge).display !== "none" && Number(getComputedStyle(badge).opacity) >= 0.99
    await until(back, 3000, "the follower back with its leader")
    await new Promise((resolve) => setTimeout(resolve, 800))
    expect(back(), "and it stays, shown").toBe(true)
    rows.unmount()
  })

  /** A list of `start`, its rows fading in and out staggered by their place, with `wait` or without. */
  const mountSwapped = (wait: boolean | undefined) => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const List = (): JSX.Element => {
      const rows = createWards({ each: list, wait }, (row) => ({
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0, transition: { type: "tween", duration: 0.2, delay: row.index() * 0.1, ease: "linear" } },
        transition: { type: "tween", duration: 0.2, ease: "linear" },
      }))
      return (
        <ul>
          <For each={rows()}>{(row) => <li data-row={row.item} {...row} />}</For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    const set = (items: ReadonlyArray<string>): void => {
      setList(items)
      flush()
    }
    return { node, set, unmount }
  }

  it("HP51: a row's place, read in its row's function as the row is made, as a stagger reads it", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const places: Array<number> = []
    const List = (): JSX.Element => {
      const rows = createWards(list, (row) => {
        places.push(row.index())
        return { exit: { opacity: 0, transition: { type: "tween", duration: 0.1, delay: row.index() * 0.05 } } }
      })
      return (
        <ul>
          <For each={rows()}>{(row) => <li data-row={row.item} {...row} />}</For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    expect(places, "each row's place in the list as it's made").toEqual([0, 1, 2])
    expect(host.querySelectorAll("li").length).toBe(3)
    setList(["a", "b", "c", "d"])
    flush()
    expect(places.at(-1), "a row made later, at the end").toBe(3)
    unmount()
  })

  it("HP52: a list's own exitComplete: one, once the last of the rows leaving together has gone", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const seconds: Readonly<Record<string, number>> = { a: 0.1, b: 0.1, c: 0.5 }
    let rowsNow!: ReturnType<typeof createWards<string, []>>
    let completes = 0
    const List = (): JSX.Element => {
      const rows = createWards(list, (row) => ({ exit: { opacity: 0, transition: { type: "tween", duration: seconds[row.item]!, ease: "linear" } } }))
      rowsNow = rows
      createEffect(rows.when("exitComplete"), () => {
        completes += 1
      })
      return (
        <ul>
          <For each={rows()}>{(row) => <li data-row={row.item} {...row} />}</For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    await until(() => node("c") !== null, 2000, "the rows on the page")
    const all = rowsNow.next("exitComplete")
    setList(["a"])
    flush()
    await until(() => node("b") === null, 2000, "b gone, its exit the shorter")
    expect(node("c"), "c still leaving").not.toBe(null)
    expect(completes, "nothing complete while c leaves").toBe(0)
    await all
    expect(node("c"), "c gone as the list's exits complete").toBe(null)
    await until(() => completes === 1, 1000, "an effect over when('exitComplete') ran")
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(completes, "one, for the two that left together").toBe(1)
    unmount()
  })

  it("HP53: a presence's own exitComplete: once the value that left has gone", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    let view!: ReturnType<typeof createPresence<string | undefined>>
    const Tabs = (): JSX.Element => {
      const panel = createWard(fadeUp)
      view = createPresence(panel, tab)
      return (
        <section>
          <Show when={view()} keyed>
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
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    const gone = view.next("exitComplete")
    setTab("b")
    flush()
    await gone
    await until(() => !a.isConnected, 1000, "a off the page")
    await until(() => node("b") !== null, 1000, "b in its place")
    unmount()
  })

  // A `layout` element below what comes and goes, its layout taking 0.4s: it slides into the space a
  // leaver leaves, and out of the way of one that comes, unless the list or presence says
  // `affectsLayout: false`. What comes and goes is 40px tall.
  const SLIDES = createRune({ layout: true, transition: { layout: { type: "tween", duration: 0.4, ease: "linear" } } })
  const FADES = createRune({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.15 } })
  const SIZED = ".hp-sized{display:block;height:40px;margin:0}"

  /** Whether `el`, on its way `by` pixels down from where it is (up, for a negative `by`), was seen between the two before it got there. */
  const slidBy = async (el: HTMLElement, by: number): Promise<boolean> => {
    const from = el.getBoundingClientRect().top
    const to = from + by
    const low = Math.min(from, to)
    const high = Math.max(from, to)
    let between = false
    await until(
      () => {
        const top = el.getBoundingClientRect().top
        if (top > low + 3 && top < high - 3) between = true
        return Math.abs(top - to) < 0.5
      },
      3000,
      "it reached its new place",
    )
    return between
  }

  /** {@link slidBy}, up: into the space a leaver left. */
  const slidUp = (el: HTMLElement, by: number): Promise<boolean> => slidBy(el, -by)

  /** Rows `a` and `b` that fade out, over a `layout` element below them, the list given `affectsLayout`. */
  const mountRowsAbove = (affectsLayout: boolean | undefined) => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const List = (): JSX.Element => {
      const rows = createWards({ each: list, affectsLayout }, FADES)
      const below = createWard(SLIDES)
      return (
        <section>
          <style>{SIZED}</style>
          <For each={rows()}>{(row) => <p data-row={row.item} class="hp-sized" {...row} />}</For>
          <p data-below class="hp-sized" {...below} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const below = host.querySelector<HTMLElement>("[data-below]")!
    const set = (items: ReadonlyArray<string>): void => {
      setList(items)
      flush()
    }
    return { below, set, unmount }
  }

  /** A presence's value, `a`, that fades out, over a `layout` element below it, the presence given `affectsLayout`. */
  const mountValueAbove = (affectsLayout: boolean | undefined) => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = (): JSX.Element => {
      const panel = createWard(FADES)
      const view = createPresence(panel, { value: tab, affectsLayout })
      const below = createWard(SLIDES)
      return (
        <section>
          <style>{SIZED}</style>
          <Show when={view()} keyed>
            {(name) => <p data-tab={name} class="hp-sized" {...panel} />}
          </Show>
          <p data-below class="hp-sized" {...below} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    const below = host.querySelector<HTMLElement>("[data-below]")!
    const set = (value: string | undefined): void => {
      setTab(value)
      flush()
    }
    return { below, set, unmount }
  }

  it("HP54: a layout element below a list's leaving row slides into the space it leaves", async () => {
    const list = mountRowsAbove(undefined)
    await raf()
    await raf()
    const going = slidUp(list.below, 40)
    list.set(["a"])
    expect(await going, "it slid").toBe(true)
    list.unmount()
  })

  it("HP55: a list's affectsLayout false: the layout element below a leaving row moves into its space at once", async () => {
    const list = mountRowsAbove(false)
    await raf()
    await raf()
    const going = slidUp(list.below, 40)
    list.set(["a"])
    expect(await going, "it moved at once").toBe(false)
    list.unmount()
  })

  it("HP60: a layout element below a row that enters a list slides out of its way", async () => {
    const list = mountRowsAbove(undefined)
    await raf()
    await raf()
    const going = slidBy(list.below, 40)
    list.set(["a", "b", "c"])
    expect(await going, "it slid").toBe(true)
    list.unmount()
  })

  it("HP61: a list's affectsLayout false: the layout element below a row that enters moves out of its way at once", async () => {
    const list = mountRowsAbove(false)
    await raf()
    await raf()
    const going = slidBy(list.below, 40)
    list.set(["a", "b", "c"])
    expect(await going, "it moved at once").toBe(false)
    list.unmount()
  })

  it("HP56: a layout element below a presence's leaving value slides into the space it leaves", async () => {
    const view = mountValueAbove(undefined)
    await raf()
    await raf()
    const going = slidUp(view.below, 40)
    view.set(undefined)
    expect(await going, "it slid").toBe(true)
    view.unmount()
  })

  it("HP57: a presence's affectsLayout false: the layout element below its leaving value moves into its space at once", async () => {
    const view = mountValueAbove(false)
    await raf()
    await raf()
    const going = slidUp(view.below, 40)
    view.set(undefined)
    expect(await going, "it moved at once").toBe(false)
    view.unmount()
  })

  // A leader that names its states, and a follower that fades by those names, with no `initial` of its own.
  const LEADS = createRune({ initial: "closed", animate: "open", variants: { open: { x: 0 }, closed: { x: 10 } }, transition: { type: "tween", duration: 0.3 } })
  const BY_NAME = createRune({ variants: { open: { opacity: 1 }, closed: { opacity: 0 } }, transition: { type: "tween", duration: 0.3 } })

  /** The lowest opacity `el` is drawn at over its first six frames. */
  const lowestOpacity = async (el: Element): Promise<number> => {
    let lowest = 1
    for (let frame = 0; frame < 6; frame++) {
      lowest = Math.min(lowest, opacityOf(el))
      await raf()
    }
    return lowest
  }

  it("HP58: a follower of a leader with enter false has no entrance either, where one of a leader that enters does", async () => {
    const pairOf =
      (name: string, ...leader: ReadonlyArray<AnyRune>) =>
      (): JSX.Element => {
        const frame = createWard(LEADS, ...leader)
        const badge = createWard({ follow: frame }, BY_NAME)
        return (
          <p data-leader={name} {...frame}>
            <span data-follower={name} {...badge}>
              !
            </span>
          </p>
        )
      }
    const Still = pairOf("still", { enter: false })
    const Entering = pairOf("entering")
    const { host, unmount } = mount(() => (
      <section>
        <Still />
        <Entering />
      </section>
    ))
    const follower = (name: string): HTMLElement => host.querySelector<HTMLElement>(`[data-follower="${name}"]`)!
    const [still, entering] = await Promise.all([lowestOpacity(follower("still")), lowestOpacity(follower("entering"))])
    expect(still, "at its leader's animate from the first frame, with no fade").toBeGreaterThanOrEqual(0.99)
    expect(entering, "its leader's initial, then a fade").toBeLessThan(0.5)
    unmount()
  })

  it("HP59: under a presence's enter false, a leader there at first and its follower have no entrance, and a page that comes later enters with its follower", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const LeadingPage = (props: { readonly name: string }): JSX.Element => {
      const page = createWard(LEADS)
      const badge = createWard({ follow: page }, BY_NAME)
      return (
        <p data-page={props.name} {...page}>
          <span data-badge {...badge}>
            !
          </span>
        </p>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence enter={false}>
          <Show when={tab()} keyed>
            {(name) => <LeadingPage name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const badgeOf = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"] [data-badge]`)
    expect(await lowestOpacity(badgeOf("a")!), "a's follower at its leader's animate from the first frame").toBeGreaterThanOrEqual(0.99)
    setTab("b")
    flush()
    await until(() => badgeOf("b") !== null, 3000, "b on the page")
    expect(await lowestOpacity(badgeOf("b")!), "b's follower enters with its page").toBeLessThan(0.5)
    unmount()
  })

  // A ward with an exit of its own, a badge: what a leaver with no exit of its own waits for (the code review's finding).
  const FADING_BADGE = createRune({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })

  /** Whether `badge` was seen part-faded before it left the page: it ran its own exit, what held it staying for it. */
  const fadedBeforeGone = async (badge: HTMLElement, what: string): Promise<boolean> => {
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(badge).opacity)
        if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !badge.isConnected
      },
      3000,
      what,
    )
    return faded
  }

  it("NE1: a row with no exit of its own waits for the exit of a ward inside it, then goes", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const Badge = (): JSX.Element => {
      const badge = createWard(FADING_BADGE)
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const List = (): JSX.Element => {
      // Its rows have no runes: no `exit`, and no `initial` to leave to.
      const rows = createWards(list)
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Badge />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-row="b"] [data-badge]') !== null, 2000, "b's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-row="b"] [data-badge]')!
    setList(["a"])
    flush()
    expect(await fadedBeforeGone(badge, "b off the page"), "the badge ran its own exit, its row staying on the page for it").toBe(true)
    unmount()
  })

  it("NE2: a presence's value with no exit of its own waits for the exit of a ward inside it, and the next value waits for it", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Badge = (): JSX.Element => {
      const badge = createWard(FADING_BADGE)
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const Tabs = (): JSX.Element => {
      // An `animate`, and no `exit` or `initial` to leave to.
      const panel = createWard({ animate: { x: 0 } })
      const shown = createPresence(panel, tab)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <p data-tab={name} {...panel}>
                <Badge />
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    await until(() => host.querySelector('[data-tab="a"] [data-badge]') !== null, 2000, "a's badge on the page")
    const badge = host.querySelector<HTMLElement>('[data-tab="a"] [data-badge]')!
    setTab("b")
    flush()
    let nextWaited = true
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(badge).opacity)
        if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        if (badge.isConnected && host.querySelector('[data-tab="b"]') !== null) nextWaited = false
        return !badge.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "the badge ran its own exit, its value staying on the page for it").toBe(true)
    expect(nextWaited, "b kept off the page while a's badge left").toBe(true)
    await until(() => host.querySelector('[data-tab="b"]') !== null, 1000, "b on the page once a has gone")
    unmount()
  })

  it("NE3: a leader with no exit of its own waits for its follower's own exit, then hides", async () => {
    const [open, setOpen] = createSignal(true)
    const View = (): JSX.Element => {
      // Its states named, its followers' to take, and no `exit` or `initial` of its own to leave to.
      const frame = createWard({ show: open, animate: "open", variants: { open: { x: 0 }, closed: { x: 0 } } })
      const badge = createWard({ follow: frame }, FADING_BADGE)
      return (
        <section>
          <p data-leader {...frame}>
            <span data-follower {...badge}>
              !
            </span>
          </p>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    await until(() => host.querySelector("[data-follower]") !== null, 2000, "the follower on the page")
    const leader = host.querySelector<HTMLElement>("[data-leader]")!
    const follower = host.querySelector<HTMLElement>("[data-follower]")!
    setOpen(false)
    flush()
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(follower).opacity)
        if (getComputedStyle(leader).display !== "none" && opacity > 0.05 && opacity < 0.95) faded = true
        return getComputedStyle(leader).display === "none"
      },
      3000,
      "the leader hidden",
    )
    expect(faded, "the follower ran its own exit, its leader shown until it had").toBe(true)
    unmount()
  })

  it("NE4: a row with no exit of its own and nothing inside it to wait for leaves at once, and the list tells its exit begun and ended", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    let rowsNow!: ReturnType<typeof createWards<string, []>>
    const heard: Array<string> = []
    const List = (): JSX.Element => {
      const rows = createWards(list)
      rowsNow = rows
      createEffect(rows.when("exitStart"), () => void heard.push("start"))
      createEffect(rows.when("exitComplete"), () => void heard.push("complete"))
      return (
        <ul>
          <For each={rows()}>{(row) => <li data-row={row.item} {...row} />}</For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const b = host.querySelector('[data-row="b"]')!
    const complete = rowsNow.next("exitComplete")
    setList(["a"])
    flush()
    expect(b.isConnected, "b off the page in the change that took it out").toBe(false)
    await complete
    await until(() => heard.length === 2, 1000, "the list's two exits heard")
    expect(heard, "begun and ended").toEqual(["start", "complete"])
    unmount()
  })

  it("HP49: a list that waits: a set swapped row by row leaves first, and the next set enters once the last has gone", async () => {
    const rows = mountSwapped(true)
    await until(() => rows.node("b") !== null && opacityOf(rows.node("b")!) >= 0.99, 2000, "a and b landed")
    const b = rows.node("b")!
    rows.set(["c", "d"])
    let heldWhileLeaving = true
    await until(
      () => {
        if (b.isConnected && (rows.node("c") !== null || rows.node("d") !== null)) heldWhileLeaving = false
        return !b.isConnected
      },
      3000,
      "b gone",
    )
    expect(heldWhileLeaving, "c and d kept off the page while a and b left").toBe(true)
    await until(() => rows.node("c") !== null && rows.node("d") !== null, 1000, "c and d on the page once the last has gone")
    await until(() => opacityOf(rows.node("d")!) >= 0.99, 2000, "and they enter")
    rows.unmount()
  })

  it("HP50: a list that doesn't wait: the next set enters at once, beside the rows still leaving", async () => {
    const rows = mountSwapped(undefined)
    await until(() => rows.node("b") !== null && opacityOf(rows.node("b")!) >= 0.99, 2000, "a and b landed")
    const b = rows.node("b")!
    rows.set(["c", "d"])
    expect(b.isConnected, "b still leaving").toBe(true)
    expect(rows.node("c"), "c on the page beside it").not.toBe(null)
    await until(() => !b.isConnected, 3000, "b gone")
    rows.unmount()
  })

  it("HP35: a show ward with an exit and no animate leaves by its exit before it's off the page", async () => {
    const [open, setOpen] = createSignal(true)
    let card!: HookWard
    const Card = (): JSX.Element => {
      card = createWard({ show: open, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      return (
        <section>
          <Show when={card.mounted()}>
            <p data-card {...card}>
              card
            </p>
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Card />)
    const node = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-card]")
    await until(() => node() !== null, 2000, "the card on the page")
    const el = node()!
    setOpen(false)
    flush()
    expect(el.isConnected, "on the page as it leaves").toBe(true)
    let faded = false
    await until(
      () => {
        if (el.isConnected && el.style.opacity !== "" && opacityOf(el) > 0.05 && opacityOf(el) < 0.95) faded = true
        return !el.isConnected
      },
      3000,
      "the card off the page",
    )
    expect(faded, "it faded on its way out").toBe(true)
    unmount()
  })

  it("HP36: a list's row with an exit and no animate leaves by its exit before it's off the page", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const List = (): JSX.Element => {
      const rows = createWards(list, { exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    await until(() => node("b") !== null, 2000, "b on the page")
    const el = node("b")!
    setList(["a"])
    flush()
    expect(el.isConnected, "on the page as it leaves").toBe(true)
    let faded = false
    await until(
      () => {
        if (el.isConnected && el.style.opacity !== "" && opacityOf(el) > 0.05 && opacityOf(el) < 0.95) faded = true
        return !el.isConnected
      },
      3000,
      "b off the page",
    )
    expect(faded, "it faded on its way out").toBe(true)
    expect(node("a"), "the row that stayed").not.toBe(null)
    unmount()
  })

  it("HP19: a show ward hears its own exit the same way", async () => {
    const [open, setOpen] = createSignal(true)
    const heard = { starts: 0, completes: 0 }
    let card!: HookWard
    const Card = (): JSX.Element => {
      card = createWard({ show: open }, fadeUp)
      card.on("exitStart", () => {
        heard.starts += 1
      })
      card.on("exitComplete", () => {
        heard.completes += 1
      })
      return (
        <section>
          <Show when={card.mounted()}>
            <p data-card {...card}>
              card
            </p>
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Card />)
    const node = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-card]")
    await until(() => node() !== null && opacityOf(node()!) >= 0.99, 2000, "the card landed")
    const el = node()!
    const completed = card.next("exitComplete")
    setOpen(false)
    flush()
    expect(card.exiting(), "leaving").toBe(true)
    expect(el.isConnected, "on the page as it leaves").toBe(true)
    await completed
    expect(card.exiting(), "gone").toBe(false)
    await until(() => node() === null, 1000, "the card off the page")
    await until(() => heard.completes === 1, 1000, "its end heard")
    expect(heard, "one of each").toEqual({ starts: 1, completes: 1 })
    unmount()
  })

  it("HP20: a list's row hears its own exit, its end told before the row's ward ends", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    let rowsNow!: Accessor<ReadonlyArray<RowWard<string>>>
    const List = (): JSX.Element => {
      const rows = createWards(list, fadeUp)
      rowsNow = rows
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    await until(() => node("b") !== null && opacityOf(node("b")!) >= 0.99, 2000, "b landed")
    const b = rowsNow().find((row) => row.item === "b")!
    const el = node("b")!
    const started = b.next("exitStart")
    const completed = b.next("exitComplete")
    setList(["a"])
    flush()
    await started
    expect(b.exiting(), "leaving").toBe(true)
    expect(el.isConnected, "on the page as it leaves").toBe(true)
    await completed
    expect(opacityOf(el), "its exit landed first").toBeLessThan(0.05)
    await until(() => node("b") === null, 1000, "b off the page")
    expect(node("a"), "the row that stayed").not.toBe(null)
    unmount()
  })

  /**
   * Seven rows, `a` to `g`, landed, then cut to `a`, `c` and `e`: the other four leave, `slow` more
   * slowly than the rest. With the list each time it's handed out since the cut (its rows' items, in
   * their order), and what's on the page.
   */
  const cutToThree = async (slow: string) => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d", "e", "f", "g"])
    const exitSeconds = (name: string): number => [0.1, 0.4][Number(name === slow)]!
    const changes: Array<string> = []
    const List = (): JSX.Element => {
      const rows = createWards(list, (row) => ({
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0, transition: { type: "tween", duration: exitSeconds(row.item) } },
      }))
      createEffect(
        () => rows().map((row) => row.item).join(""),
        (now) => void changes.push(now),
      )
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const onPage = (): string => [...host.querySelectorAll<HTMLElement>("li")].map((el) => el.dataset.row).join("")
    await until(() => onPage() === "abcdefg" && opacityOf(host.querySelector("li:last-child")!) >= 0.99, 2000, "every row landed")
    setList(["a", "c", "e"])
    flush()
    expect(onPage(), "the leaving rows are kept where they were").toBe("abcdefg")
    const left = changes.length
    return { onPage, since: () => changes.slice(left), unmount }
  }

  it("HP28: rows whose exits land together leave the list in one change, the rows that stay in their order, and a longer exit in a change of its own", async () => {
    const { onPage, since, unmount } = await cutToThree("g")
    await until(() => onPage() === "aceg", 2000, "the three quick rows off the page")
    expect(since(), "b, d and f landed together: one change, the rows that stay in their order").toEqual(["aceg"])
    await until(() => onPage() === "ace", 2000, "the slow row off the page")
    expect(since(), "g landed later: a change of its own").toEqual(["aceg", "ace"])
    unmount()
  })

  it("HP29: a row still leaving keeps its place as the rows around it land", async () => {
    const { onPage, since, unmount } = await cutToThree("d")
    await until(() => onPage().length === 4, 2000, "the three quick rows off the page")
    expect(onPage(), "d is where it was, between c and e").toBe("acde")
    expect(since(), "handed out with it there").toEqual(["acde"])
    await until(() => onPage() === "ace", 2000, "the slow row off the page")
    expect(since(), "d landed later: a change of its own").toEqual(["acde", "ace"])
    unmount()
  })

  it("HP32: a row hidden by a `show` of its own, its item still in the list, stays a row: it's hidden where it is, and shown again", async () => {
    const [hidden, setHidden] = createSignal<string | undefined>(undefined)
    const List = (): JSX.Element => {
      const rows = createWards(
        () => ["a", "b", "c"] as const,
        (row) => ({
          show: () => hidden() !== row.item,
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          exit: { opacity: 0 },
          transition: { type: "tween", duration: 0.1 },
        }),
      )
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const row = (name: string): HTMLElement => host.querySelector<HTMLElement>(`[data-row="${name}"]`)!
    await until(() => host.querySelectorAll("li").length === 3 && opacityOf(row("c")) >= 0.99, 2000, "every row landed")
    const b = row("b")
    setHidden("b")
    flush()
    await until(() => getComputedStyle(b).display === "none", 2000, "b hidden once its exit has landed")
    expect(b.isConnected, "still a row of the list").toBe(true)
    expect(host.querySelectorAll("li").length, "and the list still has its three").toBe(3)
    setHidden(undefined)
    flush()
    await until(() => getComputedStyle(b).display !== "none" && opacityOf(b) >= 0.99, 2000, "b shown again, on the element it had")
    expect(row("b"), "the same element").toBe(b)
    unmount()
  })

  it("HP30: a ward a presence takes keeps its exit for that presence: a boundary above it runs none for it, as for a ward with a `show` of its own", async () => {
    const [open, setOpen] = createSignal(true)
    const quick = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.05 } })
    const Page = (): JSX.Element => {
      // The page's own exit keeps it there for long enough to see what's inside it.
      const page = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
      const shown = createWard(quick, { show: () => true })
      const taken = createWard(quick)
      const there = createPresence(taken, () => "a")
      return (
        <article data-page {...page}>
          <p data-shown {...shown}>
            shown
          </p>
          <Show when={there()} keyed>
            {(name) => (
              <p data-taken={name} {...taken}>
                taken
              </p>
            )}
          </Show>
        </article>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence>
          <Show when={open()}>
            <Page />
          </Show>
        </Presence>
      </section>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    const shown = host.querySelector<HTMLElement>("[data-shown]")!
    const taken = host.querySelector<HTMLElement>("[data-taken]")!
    await until(() => opacityOf(page) >= 0.99 && opacityOf(shown) >= 0.99 && opacityOf(taken) >= 0.99, 3000, "the page and both wards inside it in")
    setOpen(false)
    flush()
    let pageFaded = false
    let shownLeft = false
    let takenLeft = false
    await until(
      () => {
        if (page.isConnected) {
          if (opacityOf(page) < 0.9) pageFaded = true
          if (opacityOf(shown) < 0.9) shownLeft = true
          if (opacityOf(taken) < 0.9) takenLeft = true
        }
        return !page.isConnected
      },
      5000,
      "the page gone",
    )
    expect(pageFaded, "the page's root ran its exit").toBe(true)
    expect(shownLeft, "a ward with a `show` of its own leaves by its `show` alone").toBe(false)
    expect(takenLeft, "and so does one a presence took: its exit is that presence's to run").toBe(false)
    unmount()
  })

  // A hooks ward isn't given to a component's `wardRef` to drive (probe: behaviour-runes, the wardRef
  // gap's B: its refs, props and element's reads never reached the element): it's spread, on a component
  // that forwards its props, its `ref` among them, to its element.
  it("HP31: a ward a presence takes leaves and enters on a component it's spread on, as on an element", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Paragraph = (props: JSX.HTMLAttributes<HTMLParagraphElement>): JSX.Element => <p {...props} />
    const Tabs = (): JSX.Element => {
      const panel = createWard(fadeUp)
      const shown = createPresence(panel, tab)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <Paragraph data-tab={name} {...panel}>
                {name}
              </Paragraph>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => (
      <WardicProvider env={DomLive}>
        <Tabs />
      </WardicProvider>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-tab="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    setTab("b")
    flush()
    let sawMid = false
    await until(
      () => {
        if (a.isConnected && opacityOf(a) > 0.05 && opacityOf(a) < 0.95) sawMid = true
        return !a.isConnected && node("b") !== null
      },
      3000,
      "b on the page, a off it",
    )
    expect(sawMid, "a animated out").toBe(true)
    await until(() => opacityOf(node("b")!) >= 0.99, 2000, "b landed")
    unmount()
  })

  it("HP21: <Presence pop> has the next page in at once, the leaving one out of the flow by the corner it names", async () => {
    const [tab, setTab] = createSignal("a")
    const { host, unmount } = mount(() => (
      <section style={{ position: "relative" }}>
        <Presence pop="bottom-right">
          <Show when={tab()} keyed>
            {(name) => <BoundaryPage name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    // The page's owner ends here, as at a navigation, and the boundary keeps its element.
    setTab("b")
    flush()
    let together = false
    let popped = false
    let faded = false
    await until(
      () => {
        if (a.isConnected && node("b") !== null) {
          together = true
          if (getComputedStyle(a).position === "absolute" && a.style.right !== "" && a.style.bottom !== "" && a.style.left === "" && a.style.top === "") popped = true
          if (opacityOf(a) > 0.05 && opacityOf(a) < 0.95) faded = true
        }
        return !a.isConnected && node("b") !== null && opacityOf(node("b")!) >= 0.99
      },
      4000,
      "b alone, landed",
    )
    expect(together, "the two on the page at once").toBe(true)
    expect(popped, "the leaving one pinned by its bottom right").toBe(true)
    expect(faded, "and running its own ward's exit, its owner ended").toBe(true)
    unmount()
  })

  it("HP22: <Presence wait> keeps the next page off until the leaving one has gone", async () => {
    const [tab, setTab] = createSignal("a")
    const { host, unmount } = mount(() => (
      <section>
        <Presence wait>
          <Show when={tab()} keyed>
            {(name) => <BoundaryPage name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    setTab("b")
    flush()
    let together = false
    let faded = false
    await until(
      () => {
        if (a.isConnected && node("b") !== null) together = true
        if (a.isConnected && opacityOf(a) > 0.05 && opacityOf(a) < 0.95) faded = true
        return !a.isConnected && node("b") !== null && opacityOf(node("b")!) >= 0.99
      },
      4000,
      "b alone, landed",
    )
    expect(faded, "a ran its exit").toBe(true)
    expect(together, "b never on the page beside a").toBe(false)
    unmount()
  })

  it("HP23: <Presence enter={false}> gives what's there at first no entrance, and its ref hears its exits", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    let pages!: PresenceRef
    const Layout = (): JSX.Element => {
      pages = createPresenceRef()
      return (
        <section>
          <Presence ref={pages} enter={false}>
            <Show when={tab()} keyed>
              {(name) => <BoundaryPage name={name} />}
            </Show>
          </Presence>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Layout />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    const a = node("a")!
    expect(opacityOf(a), "at its animate from the first, with no entrance").toBeGreaterThanOrEqual(0.99)
    expect(pages.exiting(), "nothing leaving").toBe(false)
    const completed = pages.next("exitComplete")
    setTab(undefined)
    flush()
    await until(() => pages.exiting(), 1000, "the boundary says a page is leaving")
    expect(a.isConnected, "on the page as it leaves").toBe(true)
    await completed
    expect(a.isConnected, "gone as its exits complete").toBe(false)
    // A page that comes later enters, whatever `enter` said of the first.
    setTab("b")
    flush()
    await until(() => node("b") !== null, 1000, "b on the page")
    expect(opacityOf(node("b")!), "from its initial").toBeLessThan(0.5)
    unmount()
  })

  it("HP9r: the same view on components, for what the layout engine itself does of it", async () => {
    const [open, setOpen] = createSignal(false)
    const { host, unmount } = mount(() => (
      <WardicProvider env={DomLive}>
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{TWIN_CSS}</style>
          <wardic.div class="hp-home" data-card layoutId="piece">
            <wardic.div class="hp-photo" layoutId="photo" />
          </wardic.div>
          <Presence>
            <Show when={open()}>
              <div data-view>
                <wardic.div class="hp-big" data-big layoutId="piece">
                  <wardic.div class="hp-photo" data-big-photo layoutId="photo" />
                </wardic.div>
              </div>
            </Show>
          </Presence>
        </section>
      </WardicProvider>
    ))
    const seen = await closedMidFlight(
      host,
      () => setOpen(true),
      () => setOpen(false),
    )
    expect(seen.atRest, `the view's twin, frame by frame from the close: ${seen.trace}`).toBe(false)
    unmount()
  })

  /** A row that leaves with a fast and a slow ward inside it, taken by it as it leaves. */
  const RowOfTwo = (props: { readonly list: Accessor<ReadonlyArray<string>>; readonly heard: HeardInside }): JSX.Element => {
    const rows = createWards(untrack(() => props.list), { exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
    return (
      <ul>
        <For each={rows()}>
          {(row) => (
            <li data-row={row.item} {...row}>
              <Inside name="fast" duration={0.1} heard={props.heard} reportsEnd />
              <Inside name="slow" duration={0.4} heard={props.heard} />
            </li>
          )}
        </For>
      </ul>
    )
  }

  /** What a leaving row's or value's wards heard, in order: their exits by `next` and their ends by `each`, and the fast one's state at its end. */
  const expectTakenHeard = (heard: HeardInside): void => {
    expect(heard.order, "each told its start as its taker began to leave, then its end as its own exit landed").toEqual([
      "fast: exitStart",
      "slow: exitStart",
      "fast: exitComplete",
      "slow: exitComplete",
    ])
    expect(heard.atItsEnd, "the fast one's end as its own exit landed, its element still inside its taker").toBe("not mounted, on the page")
    expect([...heard.eachEnds].sort(), "each one's end by an each loop too, the last to land's among them").toEqual(["fast", "slow"])
  }

  it("HP67 (#1099): the wards inside a leaving row hear their exits: each its start as the row begins to leave, and its end as its own exit lands", async () => {
    const heard = heardInside()
    const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
    const { host, unmount } = mount(() => <RowOfTwo list={list} heard={heard} />)
    await until(() => host.querySelector('[data-inside="slow"]') !== null, 2000, "the row on the page")
    setList([])
    flush()
    await until(() => heard.order.length === 4, 3000, "both told both exits")
    expectTakenHeard(heard)
    unmount()
  })

  it("HP68 (#1099): the wards inside a presence's leaving value hear their exits, the last to land too", async () => {
    const heard = heardInside()
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = (): JSX.Element => {
      const panel = createWard({ exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(panel, tab)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <p data-tab={name} {...panel}>
                <Inside name="fast" duration={0.1} heard={heard} reportsEnd />
                <Inside name="slow" duration={0.4} heard={heard} />
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    await until(() => host.querySelector('[data-inside="slow"]') !== null, 2000, "the value on the page")
    setTab(undefined)
    flush()
    await until(() => heard.order.length === 4, 3000, "both told both exits")
    expectTakenHeard(heard)
    unmount()
  })

  it("HP70 (#1099): wards with nowhere to leave to, inside a leaving row, hear their start and their end together: one with an animate, one bare", async () => {
    const heard: Array<string> = []
    const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
    const Plain = (props: { readonly name: string; readonly withAnimate: boolean }): JSX.Element => {
      const name = untrack(() => props.name)
      const ward = Bool.match(untrack(() => props.withAnimate), { onTrue: () => createWard({ animate: { opacity: 1 } }), onFalse: () => createWard() })
      ward.next("exitStart").then(
        () => void heard.push(`${name}: exitStart`),
        () => void heard.push(`${name}: exitStart, rejected`),
      )
      ward.next("exitComplete").then(
        () => void heard.push(`${name}: exitComplete`),
        () => void heard.push(`${name}: exitComplete, rejected`),
      )
      return <span data-plain={name} {...ward} />
    }
    const List = (): JSX.Element => {
      const rows = createWards(list, { exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li {...row}>
                <Plain name="animated" withAnimate={true} />
                <Plain name="bare" withAnimate={false} />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-plain="bare"]') !== null, 2000, "the row on the page")
    setList([])
    flush()
    await until(() => heard.length === 4, 2000, "both heard both exits")
    expect([...heard].sort(), "each its start and its end").toEqual(["animated: exitComplete", "animated: exitStart", "bare: exitComplete", "bare: exitStart"])
    unmount()
  })

  it("HP69 (#1099): under a <Presence>, the wards inside a leaving row hear their exits as they do without one", async () => {
    const heard = heardInside()
    const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
    const { host, unmount } = mount(() => (
      <Presence>
        <RowOfTwo list={list} heard={heard} />
      </Presence>
    ))
    await until(() => host.querySelector('[data-inside="slow"]') !== null, 2000, "the row on the page")
    setList([])
    flush()
    await until(() => heard.order.length === 4, 3000, "both told both exits")
    expectTakenHeard(heard)
    unmount()
  })

  // The storefront's /layout/browse (owner, 2026-12-14): a filter's leaving cards faded with nothing in them
  // drawn, their photo, name, price and tagline wards off show (`display: none`) as the card began to leave.
  // What a leaving row or value takes inside it goes with it: it stays drawn, where its own exit left it.

  /** How `el` is drawn now: its `display`, and its transform. */
  const drawnOf = (el: Element): string => {
    const style = getComputedStyle(el)
    return `display ${style.display}, transform ${style.transform}`
  }

  /** A ward with no exit of its own: a `layout` one, as the storefront's card's pieces are, or a bare one. */
  const NoExit = (props: { readonly name: string; readonly layout: boolean }): JSX.Element => {
    const ward = Bool.match(untrack(() => props.layout), { onTrue: () => createWard({ layout: "position" }), onFalse: () => createWard() })
    return (
      <span data-no-exit={untrack(() => props.name)} {...ward}>
        !
      </span>
    )
  }

  /** A row's or value's exit: a linear fade over 0.4 s, long enough to look inside it as it goes. */
  const FADE_SLOWLY = { exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } } as const

  /** Each `[data-no-exit]` element inside `host`, drawn as it is now. */
  const noExitDrawn = (host: HTMLElement): Array<string> =>
    [...host.querySelectorAll("[data-no-exit]")].map((el) => `${el.getAttribute("data-no-exit")}: ${getComputedStyle(el).display}`)

  it("HP71: the wards with no exit inside a leaving row stay drawn while it fades, a `layout` one and a bare one", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
    const List = (): JSX.Element => {
      const rows = createWards(list, FADE_SLOWLY)
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <NoExit name="layout" layout={true} />
                <NoExit name="bare" layout={false} />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-no-exit="bare"]') !== null, 2000, "the row on the page")
    const row = host.querySelector<HTMLElement>('[data-row="b"]')!
    setList([])
    flush()
    await until(() => Number(getComputedStyle(row).opacity) < 0.8, 2000, "the row fading")
    expect(row.isConnected, "the row still leaving").toBe(true)
    expect(noExitDrawn(host), "each drawn inside it as it fades").toEqual(["layout: inline", "bare: inline"])
    unmount()
  })

  it("HP72: a ward inside a leaving row whose own exit lands first stays where its exit left it until the row has gone", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
    let landed = false
    const Shrinks = (): JSX.Element => {
      const ward = createWard({ exit: { scale: 0.5 }, transition: { type: "tween", duration: 0.05 } })
      ward.next("exitComplete").then(() => void (landed = true), constVoid)
      return (
        <div data-shrinks {...ward}>
          !
        </div>
      )
    }
    const List = (): JSX.Element => {
      const rows = createWards(list, FADE_SLOWLY)
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Shrinks />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector("[data-shrinks]") !== null, 2000, "the row on the page")
    const row = host.querySelector<HTMLElement>('[data-row="b"]')!
    const shrinks = host.querySelector<HTMLElement>("[data-shrinks]")!
    setList([])
    flush()
    await until(() => landed, 2000, "its own exit landed")
    await raf()
    expect(row.isConnected, "the row still leaving").toBe(true)
    expect(drawnOf(shrinks), "drawn where its exit left it").toBe("display block, transform matrix(0.5, 0, 0, 0.5, 0, 0)")
    unmount()
  })

  it("HP73: the wards with no exit inside a presence's leaving value stay drawn while it fades", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = (): JSX.Element => {
      const panel = createWard(FADE_SLOWLY)
      const shown = createPresence(panel, tab)
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <p data-tab={name} {...panel}>
                <NoExit name="layout" layout={true} />
                <NoExit name="bare" layout={false} />
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    await until(() => host.querySelector('[data-no-exit="bare"]') !== null, 2000, "the value on the page")
    const value = host.querySelector<HTMLElement>('[data-tab="a"]')!
    setTab(undefined)
    flush()
    await until(() => Number(getComputedStyle(value).opacity) < 0.8, 2000, "the value fading")
    expect(value.isConnected, "the value still leaving").toBe(true)
    expect(noExitDrawn(host), "each drawn inside it as it fades").toEqual(["layout: inline", "bare: inline"])
    unmount()
  })

  it("HP74: a leaving row that comes back has what it took inside it drawn throughout: as it leaves, and back", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
    const List = (): JSX.Element => {
      const rows = createWards(list, FADE_SLOWLY)
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <NoExit name="layout" layout={true} />
                <NoExit name="bare" layout={false} />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector('[data-no-exit="bare"]') !== null, 2000, "the row on the page")
    const row = host.querySelector<HTMLElement>('[data-row="b"]')!
    const inside = [...host.querySelectorAll("[data-no-exit]")]
    setList([])
    flush()
    await until(() => Number(getComputedStyle(row).opacity) < 0.8, 2000, "the row fading")
    expect(noExitDrawn(host), "each drawn as it leaves").toEqual(["layout: inline", "bare: inline"])
    setList(["b"])
    flush()
    await until(() => Number(getComputedStyle(row).opacity) > 0.95, 2000, "the row back")
    expect(inside.every((el) => el.isConnected), "the same elements, back").toBe(true)
    expect(noExitDrawn(host), "each drawn, back").toEqual(["layout: inline", "bare: inline"])
    unmount()
  })

  it("HP75: a leaving row that comes back leaves the `display` its rune's `style` gives what it took inside it", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
    const Flex = (): JSX.Element => {
      const ward = createWard({ style: { display: "flex" } })
      return (
        <div data-flex {...ward}>
          !
        </div>
      )
    }
    const List = (): JSX.Element => {
      const rows = createWards(list, FADE_SLOWLY)
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Flex />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    await until(() => host.querySelector("[data-flex]") !== null, 2000, "the row on the page")
    const row = host.querySelector<HTMLElement>('[data-row="b"]')!
    const flex = host.querySelector<HTMLElement>("[data-flex]")!
    expect(getComputedStyle(flex).display, "its rune's display").toBe("flex")
    setList([])
    flush()
    await until(() => Number(getComputedStyle(row).opacity) < 0.8, 2000, "the row fading")
    setList(["b"])
    flush()
    await until(() => Number(getComputedStyle(row).opacity) > 0.95, 2000, "the row back")
    expect(getComputedStyle(flex).display, "its rune's display, back").toBe("flex")
    unmount()
  })

  // The storefront's /transitions/waiting with "Keep the catalogue" (owner, 2026-12-15): the piece's page
  // reads its details with no `Loading` of its own, so the navigation waits for them. The catalogue faded out
  // as the wait began, and was gone before the piece came: its photo had no card to fly from.
  it("HP76: an update held by what its next value waits for takes createWards' row out only as it lands: the old value stays shown until then, and its twin flies to the new one's", async () => {
    const [page, setPage] = createSignal<"list" | "piece">("list")
    let resolve: ((details: string) => void) | undefined
    const fade = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.25 } })
    const Photo = (props: { readonly at: string; readonly size: number }): JSX.Element => {
      const size = untrack(() => props.size)
      const twin = createWard({ layoutId: "photo", style: { display: "block", width: `${size}px`, height: `${size}px` } })
      return <div data-at={props.at} {...twin} />
    }
    const List = (): JSX.Element => (
      <section data-page="list">
        <Photo at="card" size={80} />
      </section>
    )
    const Piece = (): JSX.Element => {
      const details = createMemo(() => new Promise<string>((done) => (resolve = done)))
      return (
        <section data-page="piece">
          <Photo at="hero" size={240} />
          <p>{details()}</p>
        </section>
      )
    }
    const Pages = (props: { readonly children?: JSX.Element }): JSX.Element => {
      const value = children(() => props.children)
      const pages = createWards({ value, initial: false }, (row) => ({ subject: row.item as HTMLElement }), fade, createRune({ pop: true }))
      return <For each={pages()}>{(row) => <>{row.item}</>}</For>
    }
    const { host, unmount } = mount(() => (
      <Loading>
        <Pages>
          <Show when={page() === "piece"} fallback={<List />}>
            <Piece />
          </Show>
        </Pages>
      </Loading>
    ))
    const at = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-at="${name}"]`)
    await until(() => at("card") !== null, 2000, "the list on the page")
    for (let i = 0; i < 5; i++) await raf()
    const list = host.querySelector<HTMLElement>('[data-page="list"]')!
    setPage("piece")
    // Longer than the list's 0.25 s fade: it would have gone by now had it begun to leave.
    await new Promise((done) => setTimeout(done, 300))
    expect(at("hero"), "the piece waits for its details").toBeNull()
    expect(list.isConnected, "the list stays on the page meanwhile").toBe(true)
    expect(opacityOf(list), "shown, not leaving").toBeCloseTo(1, 3)
    resolve!("details")
    await until(() => at("hero") !== null, 2000, "the piece on the page")
    await raf()
    const hero = at("hero")!
    expect(hero.getBoundingClientRect().width, "the hero starts at the card's size, not its own 240").toBeLessThan(120)
    await until(() => opacityOf(list) < 0.9, 2000, "the list leaving now")
    await until(() => Math.abs(hero.getBoundingClientRect().width - 240) < 0.5, 2000, "the hero landed")
    await until(() => !list.isConnected, 2000, "the list gone")
    unmount()
  })
})

/**
 * What the wards inside a leaving row or value heard (#1099): their exits by `next`, in order; their ends by an
 * `each` loop; and where the one that reports its end was then.
 */
interface HeardInside {
  readonly order: Array<string>
  readonly eachEnds: Array<string>
  atItsEnd: string
}

const heardInside = (): HeardInside => ({ order: [], eachEnds: [], atItsEnd: "" })

/**
 * A ward inside something that leaves and takes it as it does (Q20): it fades out over `duration`, and tells
 * `heard` its exits by `next`, a rejection as one, and its ends by an `each` loop; where `reportsEnd`, also
 * whether it's mounted and its element on the page as its end is heard.
 */
const Inside = (props: { readonly name: string; readonly duration: number; readonly heard: HeardInside; readonly reportsEnd?: boolean }): JSX.Element => {
  const name = untrack(() => props.name)
  const heard = untrack(() => props.heard)
  const reportsEnd = untrack(() => props.reportsEnd) === true
  const ward = createWard({ exit: { opacity: 0 }, transition: { type: "tween", duration: untrack(() => props.duration), ease: "linear" } })
  const onPage = (): string => {
    const el = document.querySelector(`[data-inside="${name}"]`)
    if (Predicate.isNull(el) || !el.isConnected) return "gone"
    return "on the page"
  }
  ward.next("exitStart").then(
    () => void heard.order.push(`${name}: exitStart`),
    () => void heard.order.push(`${name}: exitStart, rejected`),
  )
  ward.next("exitComplete").then(
    () => {
      heard.order.push(`${name}: exitComplete`)
      if (!reportsEnd) return
      const mounted = Bool.match(ward.mounted(), { onTrue: () => "mounted", onFalse: () => "not mounted" })
      heard.atItsEnd = `${mounted}, ${onPage()}`
    },
    () => void heard.order.push(`${name}: exitComplete, rejected`),
  )
  void (async () => {
    for await (const _ of ward.each("exitComplete")) heard.eachEnds.push(name)
  })()
  return (
    <span data-inside={name} {...ward}>
      !
    </span>
  )
}

const TWIN_CSS =
  // The two differ in their look as well as their box, as a card and its view do: the projection
  // blends a twin's radius and shadow across the flight, and that blend has an end of its own.
  ".hp-home{position:absolute;left:20px;top:300px;width:60px;height:60px;border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.2)}" +
  ".hp-big{position:absolute;left:260px;top:20px;width:240px;height:240px;border-radius:28px;box-shadow:0 24px 60px rgba(0,0,0,.2)}" +
  ".hp-photo{width:50%;height:50%;border-radius:14px}"
/** Where the view's twin rests, from its section's left: `.hp-big`'s. */
const REST = 260

/**
 * A view opened and then closed once its twin is well on its way from the card: each frame from the
 * close until the view has gone, where the view's twin is drawn. `atRest` is whether it was ever drawn
 * at its own resting place, which a twin that's leaving never should be: it follows its other home.
 */
const closedMidFlight = async (host: HTMLElement, open: () => void, close: () => void): Promise<{ readonly atRest: boolean; readonly trace: string }> => {
  const left = (el: Element): number => el.getBoundingClientRect().left - host.getBoundingClientRect().left
  const card = host.querySelector<HTMLElement>("[data-card]")!
  const home = left(card)
  open()
  flush()
  await until(() => host.querySelector("[data-big]") !== null, 2000, "the view on the page")
  const big = host.querySelector<HTMLElement>("[data-big]")!
  // Most of the way there: its own flight then has its end still to come while the view leaves.
  await until(() => left(big) - home > 150, 3000, "the twin most of the way to its place")
  const at = Math.round(left(big))
  close()
  flush()
  const photo = big.querySelector<HTMLElement>("[data-big-photo]")!
  const trace: Array<string> = []
  let atRest = false
  await until(
    () => {
      if (!big.isConnected) return true
      const now = left(big)
      const inner = left(photo)
      trace.push(`${Math.round(now)}/${Math.round(inner)}`)
      // The twin inside it rests at the same left, the view's own.
      if (Math.abs(now - REST) < 4 || Math.abs(inner - REST) < 4) atRest = true
      return false
    },
    6000,
    "the view gone",
  )
  return { atRest, trace: `closed at ${at}, then (the view's twin / the twin inside it) ${trace.join(" ")}` }
}

/** What leaves fades over 0.3 s: long enough for the Feature to land while it's still on the page. */
const FADES = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3 } } as const

/**
 * A twin in `host` leaving by `leave` before the held `layout` arrives, let in by `arrive` ({@link readThroughLateLayout}):
 * how far its card went from home at most, and whether a twin shown again by `open` then flies out from it, the
 * Feature on the page by then (#1145).
 */
const lateLanding = async (host: HTMLElement, leave: () => void, arrive: () => void, open: () => void): Promise<{ readonly cardOut: number; readonly flew: boolean }> => {
  const card = host.querySelector<HTMLElement>("[data-card]")!
  const big = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-big]")
  const home = leftIn(host, card)
  await until(() => big() !== null, 2000, "the twin on the page")
  const leaving = big()!
  await raf()
  await raf()
  let cardOut = 0
  await readThroughLateLayout(
    leave,
    arrive,
    () => !leaving.isConnected,
    () => {
      cardOut = Math.max(cardOut, Math.abs(leftIn(host, card) - home))
    },
  )
  const flew = await twinFliesOut(
    open,
    () => {
      const again = big()
      if (again === null) return undefined
      return leftIn(host, again)
    },
    REST,
  )
  return { cardOut, flew }
}

describe("a leave started before the layout Feature arrives (#1145)", () => {
  it("HP77: a presence's value closed before the layout Feature arrives leaves by its own exit: as it lands, the card stays home", async () => {
    const { load, arrive } = heldLayout()
    const late = makeWard({ env: DomLive, features: [domAnimation, load] })
    const [open, setOpen] = createSignal<string | undefined>(undefined)
    const View = (): JSX.Element => {
      const frame = late.createWard(FADES)
      const shown = createPresence(frame, open)
      const card = late.createWard({ layoutId: "late" })
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{TWIN_CSS}</style>
          <div class="hp-home" data-card {...card} />
          <Show when={shown()} keyed>
            {(name) => {
              const big = late.createWard({ layoutId: "late" })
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
    setOpen("a")
    flush()
    const { cardOut, flew } = await lateLanding(host, () => setOpen(undefined), arrive, () => setOpen("b"))
    expect(cardOut, "the card at home on every frame, as the Feature landed and after the view went").toBeLessThan(1)
    expect(flew, "the layout on the page by then: the next value's twin flies out from the card").toBe(true)
    unmount()
  })

  it("HP78: a list's row taken out before the layout Feature arrives leaves by its own exit: as it lands, the card stays home", async () => {
    const { load, arrive } = heldLayout()
    const late = makeWard({ env: DomLive, features: [domAnimation, load] })
    const [items, setItems] = createSignal<ReadonlyArray<string>>([])
    const View = (): JSX.Element => {
      const rows = late.createWards(items, FADES)
      const card = late.createWard({ layoutId: "late" })
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{TWIN_CSS}</style>
          <div class="hp-home" data-card {...card} />
          <For each={rows()}>
            {(row) => {
              const big = late.createWard({ layoutId: "late" })
              return (
                <div data-row={row.item} {...row}>
                  <div class="hp-big" data-big {...big} />
                </div>
              )
            }}
          </For>
        </section>
      )
    }
    const { host, unmount } = mount(() => <View />)
    setItems(["a"])
    flush()
    const { cardOut, flew } = await lateLanding(host, () => setItems([]), arrive, () => setItems(["b"]))
    expect(cardOut, "the card at home on every frame, as the Feature landed and after the row went").toBeLessThan(1)
    expect(flew, "the layout on the page by then: the next row's twin flies out from the card").toBe(true)
    unmount()
  })
})
