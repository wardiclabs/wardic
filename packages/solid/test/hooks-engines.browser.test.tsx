// The hooks' two engines side by side (#1124's PR 4, Q50), in a real browser: core's ward, which `createWard` hands
// out, and `wardWith`, which a `w.<tag>` element's ward runs (Q10 (b)). A ward of either leaves with a leaving row,
// value or leader of the other's: what each side gives the hooks as its maker is made, so an app that makes wards of
// one alone ships nothing of the other's.
//
// - EN1: a `w.<tag>` element inside a leaving row, with an exit of its own, runs it, and the row stays until it has landed.
// - EN2: a row with no exit of its own waits for a `w.<tag>` element's exit inside it, then goes.
// - EN3: a `w.<tag>` element following a presence's ward, with an exit of its own, runs it as its leader leaves, and
//   the leader waits for it.
// - EN4: a `createWard` with an exit of its own inside a `w.<tag>` element a leaving value takes runs it, and both stay
//   until it has landed.
// - EN5: a `w.<tag>` element with no exit of its own, taken by a leaving value, waits for a `createWard`'s exit inside it.
// - EN6: a `createWard` following a `w.<tag>` element's `show`, with an exit of its own, runs it as its leader hides,
//   and the leader waits for it.
// - EN7: a `w.<tag>` element's ward reads whether it's mounted, shown and leaving, and hears its own exits: the members its
//   engine's wards share, given with their maker.
import { DomLive } from "@wardic/dom"
import { domAnimation, layout } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createSignal, flush, For, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createPresence, createRune, elements, type HookWard, makeWard } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const { createWard, createWards, w } = makeWard({ env: DomLive, features: [domAnimation, layout], elements })

/** An element of `w`'s, its props untyped: what a test hands it is read as a ward's runes. */
const W = (tag: "span" | "div") => w[tag] as unknown as (props: Readonly<Record<string, unknown>>) => JSX.Element

const FADING = createRune({ exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })

const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)

/** Whether `badge` was seen part-faded before it left the page: it ran its own exit, what held it staying for it. */
const fadedBeforeGone = async (badge: HTMLElement, what: string): Promise<boolean> => {
  let faded = false
  await until(
    () => {
      const opacity = opacityOf(badge)
      if (badge.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
      return !badge.isConnected
    },
    3000,
    what,
  )
  return faded
}

/** A list of rows made of `runes`, each with `Inner` inside its element. */
const mountRows = (Inner: () => JSX.Element, ...runes: ReadonlyArray<object>) => {
  const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
  const List = (): JSX.Element => {
    const rows = createWards(list, ...(runes as ReadonlyArray<never>))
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
  return { host, setList, unmount }
}

/** A presence's ward over `tab`, made of `runes`, with `Inner` inside each value's element, handed that ward. */
const mountTabs = (Inner: (props: { readonly frame: HookWard }) => JSX.Element, ...runes: ReadonlyArray<object>) => {
  const [tab, setTab] = createSignal<string | undefined>("a")
  const Tabs = (): JSX.Element => {
    const frame = createWard(...(runes as ReadonlyArray<never>))
    const shown = createPresence(frame, tab)
    return (
      <section>
        <Show when={shown()} keyed>
          {(name) => (
            <p data-tab={name} {...frame}>
              <Inner frame={frame} />
            </p>
          )}
        </Show>
      </section>
    )
  }
  const { host, unmount } = mount(() => <Tabs />)
  return { host, setTab, unmount }
}

describe("a `w.<tag>` element in a leaving row, value or leader core's ward runs (#1124's PR 4, Q50)", () => {
  it("EN1: a `w.<tag>` element inside a leaving row, with an exit of its own, runs it, and the row stays until it has landed", async () => {
    const Badge = W("span")
    const rows = mountRows(() => <Badge data-badge exit={{ opacity: 0 }} transition={{ type: "tween", duration: 0.4, ease: "linear" }} />, {
      exit: { x: 10 },
      transition: { type: "tween", duration: 0.05 },
    })
    await until(() => rows.host.querySelector('[data-row="b"] [data-badge]') !== null, 2000, "b's badge on the page")
    const badge = rows.host.querySelector<HTMLElement>('[data-row="b"] [data-badge]')!
    rows.setList(["a"])
    flush()
    expect(await fadedBeforeGone(badge, "b off the page"), "the badge ran its own exit, its row staying on the page for it").toBe(true)
    expect(rows.host.querySelector('[data-row="a"] [data-badge]'), "the row that stayed, and its badge").not.toBe(null)
    rows.unmount()
  })

  it("EN2: a row with no exit of its own waits for a `w.<tag>` element's exit inside it, then goes", async () => {
    const Badge = W("span")
    // Its rows have no runes: no `exit`, and no `initial` to leave to.
    const rows = mountRows(() => <Badge data-badge exit={{ opacity: 0 }} transition={{ type: "tween", duration: 0.4, ease: "linear" }} />)
    await until(() => rows.host.querySelector('[data-row="b"] [data-badge]') !== null, 2000, "b's badge on the page")
    const badge = rows.host.querySelector<HTMLElement>('[data-row="b"] [data-badge]')!
    rows.setList(["a"])
    flush()
    expect(await fadedBeforeGone(badge, "b off the page"), "the badge ran its own exit, its row staying on the page for it").toBe(true)
    rows.unmount()
  })

  it("EN3: a `w.<tag>` element following a presence's ward, with an exit of its own, runs it as its leader leaves, and the leader waits for it", async () => {
    const Badge = W("span")
    const tabs = mountTabs((props) => <Badge data-badge runes={[{ follow: props.frame }, FADING]} />, {
      initial: "closed",
      animate: "open",
      exit: "closed",
      variants: { open: { x: 0 }, closed: { x: 10 } },
      transition: { type: "tween", duration: 0.05 },
    })
    await until(() => tabs.host.querySelector('[data-tab="a"] [data-badge]') !== null, 2000, "a's badge on the page")
    const badge = tabs.host.querySelector<HTMLElement>('[data-tab="a"] [data-badge]')!
    tabs.setTab(undefined)
    flush()
    expect(await fadedBeforeGone(badge, "a off the page"), "the follower ran its own exit, its leader staying on the page for it").toBe(true)
    tabs.unmount()
  })

  it("EN7: a `w.<tag>` element's ward reads whether it's mounted, shown and leaving, and hears its own exits", async () => {
    const [open, setOpen] = createSignal(true)
    const Card = W("div")
    let card: HookWard | undefined
    const heard: Array<string> = []
    const { host, unmount } = mount(() => (
      <Card
        data-card
        runes={[{ show: open }]}
        exit={{ opacity: 0 }}
        transition={{ type: "tween", duration: 0.15, ease: "linear" }}
        wardRef={(ward: HookWard) => (card = ward)}
      />
    ))
    await until(() => host.querySelector("[data-card]") !== null, 2000, "the card on the page")
    const ward = card!
    ward.on("exitStart", () => heard.push("start"))
    ward.on("exitComplete", () => heard.push("complete"))
    expect([ward.mounted(), ward.shown(), ward.exiting()], "on show").toEqual([true, true, false])
    setOpen(false)
    flush()
    await until(() => heard.length > 0, 2000, "its exit started")
    expect([ward.mounted(), ward.shown(), ward.exiting()], "leaving").toEqual([true, false, true])
    await until(() => heard.includes("complete"), 2000, "its exit landed")
    expect([ward.mounted(), ward.shown(), ward.exiting()], "gone").toEqual([false, false, false])
    expect(heard).toEqual(["start", "complete"])
    unmount()
  })
})

describe("a `createWard` in a leaving `w.<tag>` element, or following one (#1124's PR 4, Q50)", () => {
  /** A ward of core's with an exit of its own: a badge. */
  const Badge = (): JSX.Element => {
    const badge = createWard(FADING)
    return (
      <span data-badge {...badge}>
        !
      </span>
    )
  }

  it("EN4: a `createWard` with an exit of its own inside a `w.<tag>` element a leaving value takes runs it, and both stay until it has landed", async () => {
    const Box = W("div")
    const tabs = mountTabs(
      () => (
        <Box data-box exit={{ x: 10 }} transition={{ type: "tween", duration: 0.05 }}>
          <Badge />
        </Box>
      ),
      { exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } },
    )
    await until(() => tabs.host.querySelector('[data-tab="a"] [data-box] [data-badge]') !== null, 2000, "a's badge on the page")
    const badge = tabs.host.querySelector<HTMLElement>('[data-tab="a"] [data-badge]')!
    tabs.setTab(undefined)
    flush()
    expect(await fadedBeforeGone(badge, "a off the page"), "the badge ran its own exit, the element and the value staying for it").toBe(true)
    tabs.unmount()
  })

  it("EN5: a `w.<tag>` element with no exit of its own, taken by a leaving value, waits for a `createWard`'s exit inside it", async () => {
    const Box = W("div")
    // An `animate`, so a leaving value takes it, and no `exit` or `initial` to leave to.
    const tabs = mountTabs(
      () => (
        <Box data-box animate={{ opacity: 1 }}>
          <Badge />
        </Box>
      ),
      { exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } },
    )
    await until(() => tabs.host.querySelector('[data-tab="a"] [data-box] [data-badge]') !== null, 2000, "a's badge on the page")
    const badge = tabs.host.querySelector<HTMLElement>('[data-tab="a"] [data-badge]')!
    tabs.setTab(undefined)
    flush()
    expect(await fadedBeforeGone(badge, "a off the page"), "the badge ran its own exit, the element and the value staying for it").toBe(true)
    tabs.unmount()
  })

  it("EN6: a `createWard` following a `w.<tag>` element's `show`, with an exit of its own, runs it as its leader hides, and the leader waits for it", async () => {
    const [open, setOpen] = createSignal(true)
    const Frame = W("div")
    let leader: HookWard | undefined
    const Follower = (): JSX.Element => {
      const badge = createWard({ follow: leader }, FADING)
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <Frame
          data-frame
          runes={[{ show: open }]}
          initial="closed"
          animate="open"
          exit="closed"
          variants={{ open: { x: 0 }, closed: { x: 10 } }}
          transition={{ type: "tween", duration: 0.05 }}
          wardRef={(ward: HookWard) => (leader = ward)}
        >
          <Follower />
        </Frame>
      </section>
    ))
    await until(() => host.querySelector("[data-frame] [data-badge]") !== null, 2000, "the badge on the page")
    const frame = host.querySelector<HTMLElement>("[data-frame]")!
    const badge = host.querySelector<HTMLElement>("[data-badge]")!
    setOpen(false)
    flush()
    let faded = false
    let shownWhileFading = true
    await until(
      () => {
        const opacity = opacityOf(badge)
        const midway = opacity > 0.05 && opacity < 0.95
        if (midway) faded = true
        if (midway && getComputedStyle(frame).display === "none") shownWhileFading = false
        return getComputedStyle(frame).display === "none"
      },
      3000,
      "the frame hidden",
    )
    expect(faded, "the follower ran its own exit").toBe(true)
    expect(shownWhileFading, "its leader on the page while it did").toBe(true)
    unmount()
  })
})
