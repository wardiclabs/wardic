// A leave under reduced motion (#1108, ADR-0029 *Amendment (#1108)*), in a real browser: its Positional
// keys hold where they are while the rest of its exit plays, and land as the rest lands, so one `exit`
// works with or without reduced motion. They landed at its first frame, as every run's do (Motion's
// rule), so an exit to `{ opacity: 0, y: 16 }` jumped 16px, then faded where it landed. Each ward is
// under `createConfigScope({ reducedMotion: "always" })`, and each case reads painted frames.
//
// - RX1: a ward under `<Presence>`, its child gone: `y` stays at 0 while it fades, then it goes.
// - RX2: the same leave from a `show` ward, a `createWards` row and a `createPresence` value.
// - RX3: a box key: a row leaving by `{ height: 0, opacity: 0 }` keeps its height while it fades.
// - RX4: a leave whose keys are all positional lands at once and goes, as it did.
// - RX5: a leave that turns round mid-way: `y` never moved, and it settles back, shown.
// - RX6: the exit's `respectReducedMotion: false`: `y` animates.
// - RX7: a change that isn't a leave lands its positional keys at once, as it did.
// - RX8: a `show` ward whose element stays on the page ends where its exit says: `y` lands with the fade.
// - RX9: a leave whose exit has a Transition end lands and goes: the end waits for the held keys.
// - RX10: a follower of a leaving `show` ward, taking its names, holds its `y` too.
// - RX11: a leave by a list of names under `<Presence>`, one name's keys all positional, holds them with the rest.
// - RX12: a leave begun while its entrance's snap still waits out its delay lands and goes: the held keys
//   wait for the keys that entrance still draws, not for themselves.
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createSignal, flush, For, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createConfigScope, createPresence, createRune, createWards, makeWard, Presence } from "../src/hooks/index.ts"
import { opacityOf, paintedReads, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

const TWEEN = { type: "tween", duration: 0.4, ease: "linear" } as const

// Enters from 16px down, and leaves the way it came: the exit names `y`.
const toast = createRune({
  variants: { hidden: { opacity: 0, y: 16 }, shown: { opacity: 1, y: 0 } },
  initial: "hidden",
  animate: "shown",
  exit: "hidden",
  transition: TWEEN,
})

/** What `el` draws now: its translate's `y`, its height, its opacity, and whether it's on the page. */
interface Drawn {
  readonly on: boolean
  readonly y: number
  readonly height: number
  readonly opacity: number
}

const drawnOf = (el: HTMLElement) => (): Drawn => ({
  on: el.isConnected,
  y: new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, "matrix(1, 0, 0, 1, 0, 0)")).m42,
  height: el.getBoundingClientRect().height,
  opacity: opacityOf(el),
})

/** The frames `el` paints from `leave` on: its entrance landed first. */
const leaving = async (el: () => HTMLElement | null, leave: () => void, frames = 45): Promise<ReadonlyArray<Drawn>> => {
  await until(() => el() !== null && opacityOf(el()!) >= 0.99, 3000, "the entrance landed")
  const target = el()!
  leave()
  flush()
  return paintedReads(drawnOf(target), frames)
}

/** The frames it was seen in: on the page, and not faded out. */
const seen = (frames: ReadonlyArray<Drawn>): ReadonlyArray<Drawn> => frames.filter((frame) => frame.on && frame.opacity > 0.01)

/** The furthest `y` was drawn from 0 in `frames`. */
const furthest = (frames: ReadonlyArray<Drawn>): number => Math.max(0, ...frames.map((frame) => Math.abs(frame.y)))

/** That the leave's fade played, `y` held at 0 throughout, and the element went. */
const heldAndGone = (frames: ReadonlyArray<Drawn>): void => {
  const visible = seen(frames)
  expect(visible.some((frame) => frame.opacity > 0.2 && frame.opacity < 0.8), "the fade played").toBe(true)
  expect(furthest(visible), "y held where it stood").toBeLessThan(0.5)
  expect(frames.at(-1)?.on, "gone once it faded").toBe(false)
}

describe("under reduced motion, a leave holds its positional keys", () => {
  it("RX1: a ward under <Presence>, its child gone, fades where it stands, then goes", async () => {
    const [open, setOpen] = createSignal(true)
    const Toast = () => {
      const ward = createWard(toast, createConfigScope({ reducedMotion: "always" }))
      return <div data-toast {...ward} />
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={open()}>
          <Toast />
        </Show>
      </Presence>
    ))
    heldAndGone(await leaving(() => host.querySelector<HTMLElement>("[data-toast]"), () => setOpen(false)))
    unmount()
  })

  it("RX2a: a show ward, hidden, fades where it stands", async () => {
    const [open, setOpen] = createSignal(true)
    const Panel = () => {
      const panel = createWard({ show: open }, toast, createConfigScope({ reducedMotion: "always" }))
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    heldAndGone(await leaving(() => host.querySelector<HTMLElement>("[data-panel]"), () => setOpen(false)))
    unmount()
  })

  it("RX2b: a createWards row, its item gone, fades where it stands", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a"])
    const List = () => {
      const rows = createWards(items, toast, createConfigScope({ reducedMotion: "always" }))
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    heldAndGone(await leaving(() => host.querySelector<HTMLElement>("[data-row]"), () => setItems([])))
    unmount()
  })

  it("RX2c: a createPresence value, gone, fades where it stands", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = () => {
      const panel = createWard(toast, createConfigScope({ reducedMotion: "always" }))
      const shown = createPresence(panel, tab)
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <div data-panel {...panel}>
              {name}
            </div>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    heldAndGone(await leaving(() => host.querySelector<HTMLElement>("[data-panel]"), () => setTab(undefined)))
    unmount()
  })

  it("RX3: a row leaving by { height: 0, opacity: 0 } keeps its height while it fades", async () => {
    const [open, setOpen] = createSignal(true)
    const collapses = createRune({
      initial: { opacity: 0, height: "40px" },
      animate: { opacity: 1, height: "40px" },
      exit: { opacity: 0, height: "0px" },
      transition: TWEEN,
    })
    const Row = () => {
      const row = createWard({ show: open }, collapses, createConfigScope({ reducedMotion: "always" }))
      return (
        <Show when={row.mounted()}>
          <div data-row {...row} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Row />)
    const frames = await leaving(() => host.querySelector<HTMLElement>("[data-row]"), () => setOpen(false))
    const visible = seen(frames)
    expect(visible.some((frame) => frame.opacity > 0.2 && frame.opacity < 0.8), "the fade played").toBe(true)
    expect(Math.min(...visible.map((frame) => frame.height)), "its height held").toBeGreaterThan(39.5)
    expect(frames.at(-1)?.on, "gone once it faded").toBe(false)
    unmount()
  })

  it("RX4: a leave whose keys are all positional lands at once and goes", async () => {
    const [open, setOpen] = createSignal(true)
    const slides = createRune({ initial: { x: 0 }, animate: { x: 0 }, exit: { x: 200 }, transition: TWEEN })
    const Slide = () => {
      const ward = createWard(slides, createConfigScope({ reducedMotion: "always" }))
      return <div data-slide {...ward} />
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={open()}>
          <Slide />
        </Show>
      </Presence>
    ))
    await until(() => host.querySelector("[data-slide]") !== null, 2000, "on the page")
    await paintedReads(() => undefined, 2)
    const el = host.querySelector<HTMLElement>("[data-slide]")!
    setOpen(false)
    flush()
    const frames = await paintedReads(() => el.isConnected, 6)
    expect(frames.at(-1), "gone within a few frames, not after the 0.4 s its tween would take").toBe(false)
    unmount()
  })

  it("RX5: a leave that turns round mid-way never moved y, and settles back, shown", async () => {
    const [open, setOpen] = createSignal(true)
    const Panel = () => {
      const panel = createWard({ show: open }, toast, createConfigScope({ reducedMotion: "always" }))
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    const find = () => host.querySelector<HTMLElement>("[data-panel]")
    await until(() => find() !== null && opacityOf(find()!) >= 0.99, 3000, "the entrance landed")
    const el = find()!
    setOpen(false)
    flush()
    const out = await paintedReads(drawnOf(el), 8)
    setOpen(true)
    flush()
    const back = await paintedReads(drawnOf(el), 40)
    expect(furthest([...out, ...back]), "y never moved").toBeLessThan(0.5)
    expect(back.at(-1)?.opacity, "shown again").toBeGreaterThan(0.99)
    unmount()
  })

  it("RX6: the exit's respectReducedMotion: false animates its y", async () => {
    const [open, setOpen] = createSignal(true)
    const optsOut = createRune({
      variants: { hidden: { opacity: 0, y: 16, transition: { ...TWEEN, respectReducedMotion: false } }, shown: { opacity: 1, y: 0 } },
      initial: "hidden",
      animate: "shown",
      exit: "hidden",
      transition: TWEEN,
    })
    const Toast = () => {
      const ward = createWard(optsOut, createConfigScope({ reducedMotion: "always" }))
      return <div data-toast {...ward} />
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={open()}>
          <Toast />
        </Show>
      </Presence>
    ))
    const frames = await leaving(() => host.querySelector<HTMLElement>("[data-toast]"), () => setOpen(false))
    expect(seen(frames).some((frame) => frame.y > 3 && frame.y < 13), "y on its way").toBe(true)
    unmount()
  })

  it("RX7: a change that isn't a leave lands its positional keys at once", async () => {
    const [state, setState] = createSignal<"shown" | "dimmed">("shown")
    const dims = createRune({
      variants: { shown: { opacity: 1, y: 0 }, dimmed: { opacity: 0.4, y: 16 } },
      initial: false,
      animate: state,
      transition: TWEEN,
    })
    const Card = () => {
      const card = createWard(dims, createConfigScope({ reducedMotion: "always" }))
      return <div data-card {...card} />
    }
    const { host, unmount } = mount(() => <Card />)
    await until(() => host.querySelector("[data-card]") !== null, 2000, "on the page")
    const el = host.querySelector<HTMLElement>("[data-card]")!
    await paintedReads(() => undefined, 2)
    setState("dimmed")
    flush()
    const frames = await paintedReads(drawnOf(el), 6)
    expect(frames.some((frame) => frame.opacity > 0.5 && frame.y > 15.5), "y landed while it still fades").toBe(true)
    unmount()
  })

  it("RX8: a show ward whose element stays on the page lands y as its fade lands", async () => {
    const [open, setOpen] = createSignal(true)
    const Panel = () => {
      const panel = createWard({ show: open }, toast, createConfigScope({ reducedMotion: "always" }))
      return <div data-panel {...panel} />
    }
    const { host, unmount } = mount(() => <Panel />)
    const frames = await leaving(() => host.querySelector<HTMLElement>("[data-panel]"), () => setOpen(false))
    expect(furthest(seen(frames)), "y held while it faded").toBeLessThan(0.5)
    const el = host.querySelector<HTMLElement>("[data-panel]")!
    // Hidden, it computes no transform: its own style says where it is.
    expect(el.style.display, "hidden").toBe("none")
    expect(new DOMMatrix(el.style.transform || "none").m42, "where its exit says, once it's gone").toBeCloseTo(16, 1)
    unmount()
  })

  it("RX9: a leave whose exit has a Transition end lands and goes", async () => {
    const [open, setOpen] = createSignal(true)
    const ends = createRune({
      variants: { hidden: { opacity: 0, y: 16, transitionEnd: { visibility: "hidden" } }, shown: { opacity: 1, y: 0, visibility: "visible" } },
      initial: "hidden",
      animate: "shown",
      exit: "hidden",
      transition: TWEEN,
    })
    const Panel = () => {
      const panel = createWard({ show: open }, ends, createConfigScope({ reducedMotion: "always" }))
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    heldAndGone(await leaving(() => host.querySelector<HTMLElement>("[data-panel]"), () => setOpen(false)))
    unmount()
  })

  it("RX10: a follower of a leaving show ward holds its y too", async () => {
    const [open, setOpen] = createSignal(true)
    const Card = () => {
      const reduced = createConfigScope({ reducedMotion: "always" })
      const frame = createWard({ show: open }, { variants: { open: { opacity: 1 }, closed: { opacity: 0 } }, initial: "closed", animate: "open", exit: "closed", transition: TWEEN }, reduced)
      const text = createWard({ follow: frame }, { variants: { open: { opacity: 1, y: 0 }, closed: { opacity: 0, y: 16 } }, transition: TWEEN }, reduced)
      return (
        <Show when={frame.mounted()}>
          <section {...frame}>
            <p data-text {...text}>
              text
            </p>
          </section>
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Card />)
    const frames = await leaving(() => host.querySelector<HTMLElement>("[data-text]"), () => setOpen(false))
    expect(seen(frames).some((frame) => frame.opacity > 0.2 && frame.opacity < 0.8), "the fade played").toBe(true)
    expect(furthest(seen(frames)), "the follower's y held").toBeLessThan(0.5)
    unmount()
  })

  it("RX11: a leave by a list of names under <Presence> holds a name's positional keys with the rest", async () => {
    const [open, setOpen] = createSignal(true)
    const listed = createRune({
      variants: { slide: { y: 16 }, fade: { opacity: 0 }, shown: { opacity: 1, y: 0 } },
      initial: ["slide", "fade"],
      animate: "shown",
      exit: ["slide", "fade"],
      transition: TWEEN,
    })
    const Toast = () => {
      const ward = createWard(listed, createConfigScope({ reducedMotion: "always" }))
      return <div data-toast {...ward} />
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={open()}>
          <Toast />
        </Show>
      </Presence>
    ))
    heldAndGone(await leaving(() => host.querySelector<HTMLElement>("[data-toast]"), () => setOpen(false)))
    unmount()
  })

  it("RX12: a leave begun while its entrance's snap waits out its delay lands and goes", async () => {
    const [open, setOpen] = createSignal(true)
    const late = createRune({
      variants: { hidden: { opacity: 0, x: 0, y: 16, transition: TWEEN }, shown: { opacity: 1, x: 0, y: 0 } },
      initial: { opacity: 0, x: 8, y: 16 },
      animate: "shown",
      exit: "hidden",
      transition: { ...TWEEN, delay: 0.3 },
    })
    const Panel = () => {
      const panel = createWard({ show: open }, late, createConfigScope({ reducedMotion: "always" }))
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    await until(() => host.querySelector("[data-panel]") !== null, 2000, "on the page")
    const el = host.querySelector<HTMLElement>("[data-panel]")!
    await paintedReads(() => undefined, 3)
    // Its `x` and `y` snap still waits out the entrance's 0.3 s: the leave carries `x`, its target the same.
    setOpen(false)
    flush()
    await until(() => !el.isConnected, 2500, "gone once its exit lands")
    unmount()
  })
})
