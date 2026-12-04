// A hook-shown ward's exit and the keys it doesn't name (solid-next, from a porting session's report), in a
// real browser. A ward leaves by its `exit`, and a key its exit leaves out stays where it is, as under
// `<Presence>`, 2.x's `<AnimatePresence>` and Motion: a "faded" label naming opacity alone fades the element
// where it stands. The hooks that show a ward played its exit as a change of `animate`, where a key the new
// target leaves out goes back to its `initial`, so the faded element slid 16px down as it faded, and under
// reduced motion jumped there first.
//
// - EK1: a `show` ward, hidden, leaving by an exit that names opacity alone, keeps its `y` and fades.
// - EK2: `createPresence`'s ward, its value gone, the same.
// - EK3: a `createWards` row, its item gone, the same.
// - EK4: a ward under `<Presence>`, its child gone, the same (as it was already).
// - EK5: an exit as an object, `{ opacity: 0 }`, leaving a `scale` the shown target set: kept, not shrunk.
// - EK6: under reduced motion, the `show` ward's `y` doesn't jump as it starts to leave.
// - EK7: a plain ward whose `animate` changes to a target naming opacity alone still takes `y` back to its
//   `initial`: `animate`'s own rule, which a leave no longer borrows, is unchanged.
// - EK8: a toast, a `createWards` row whose exit `{ opacity: 0, scale: 0.9 }` leaves out `y`, shrinks and
//   fades where it stands (the storefront's toasts slid 24px down as they went).
// - EK9: a follower of a leader with no `exit`, which leaves by its `initial` name: the follower's own
//   variant for that name, naming opacity alone, keeps its `y` (the storefront's product detail).
// - EK10: a ward whose `exit` is a values map under an `animate` that's a name can't have the one laid over
//   the other: WARDIC_EXIT_FORM_MIXED, once as it leaves. Names over names, maps over maps, and a ward
//   leaving by its `initial`, aren't reported.
// - EK11: a leave by names runs each key on the transition of the name that sets it: a shown variant's
//   slow arrival doesn't carry into the exit's keys (the code review asked).
// - EK12: nor do the followers' timings the shown variant sets: under an exit that sets none, they leave
//   together (red with a stagger on the exit variant itself, so it can tell).
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createSignal, type DiagnosticEvent, flush, For, OBSERVE, Show } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createConfigScope, createPresence, createRune, createWards, makeWard, Presence } from "../src/hooks/index.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

// Enters from 16px down, and leaves by "faded", which names opacity alone.
const fadesOut = createRune({
  variants: { hidden: { opacity: 0, y: 16 }, shown: { opacity: 1, y: 0 }, faded: { opacity: 0 } },
  initial: "hidden",
  animate: "shown",
  exit: "faded",
  transition: { type: "tween", duration: 0.4, ease: "linear" },
})

/** The element's translate and scale, and its opacity, as drawn now. */
const drawn = (el: HTMLElement): { readonly y: number; readonly scale: number; readonly opacity: number } => {
  const matrix = new DOMMatrix(getComputedStyle(el).transform)
  return { y: matrix.m42, scale: matrix.m11, opacity: opacityOf(el) }
}

/** `el` once its entrance has landed, then `ms` into the leave `leave` starts. */
const midLeave = async (el: () => HTMLElement | null, leave: () => void, ms = 200) => {
  await until(() => el() !== null && opacityOf(el()!) >= 0.99, 2000, "the entrance landed")
  const target = el()!
  leave()
  flush()
  await new Promise((resolve) => setTimeout(resolve, ms))
  return drawn(target)
}

describe("a hook-shown ward's exit keeps the keys it doesn't name", () => {
  it("EK1: a show ward leaving by an exit naming opacity alone keeps its y, and fades", async () => {
    const [open, setOpen] = createSignal(true)
    const Panel = () => {
      const panel = createWard({ show: open }, fadesOut)
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-panel]"), () => setOpen(false))
    expect(Math.abs(at.y), "y kept where it stood").toBeLessThan(0.5)
    expect(at.opacity, "fading").toBeGreaterThan(0.2)
    expect(at.opacity, "fading").toBeLessThan(0.8)
    unmount()
  })

  it("EK2: createPresence's ward, its value gone, keeps its y", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = () => {
      const panel = createWard(fadesOut)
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
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-panel]"), () => setTab(undefined))
    expect(Math.abs(at.y), "y kept where it stood").toBeLessThan(0.5)
    expect(at.opacity, "fading").toBeLessThan(0.8)
    unmount()
  })

  it("EK3: a createWards row, its item gone, keeps its y", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a"])
    const List = () => {
      const rows = createWards(items, fadesOut)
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
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-row]"), () => setItems([]))
    expect(Math.abs(at.y), "y kept where it stood").toBeLessThan(0.5)
    expect(at.opacity, "fading").toBeLessThan(0.8)
    unmount()
  })

  it("EK4: a ward under <Presence>, its child gone, keeps its y", async () => {
    const [open, setOpen] = createSignal(true)
    const Page = () => {
      const page = createWard(fadesOut)
      return <div data-page {...page} />
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={open()}>
          <Page />
        </Show>
      </Presence>
    ))
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-page]"), () => setOpen(false))
    expect(Math.abs(at.y), "y kept where it stood").toBeLessThan(0.5)
    expect(at.opacity, "fading").toBeLessThan(0.8)
    unmount()
  })

  it("EK5: an exit given as an object keeps the scale the shown target set", async () => {
    const [open, setOpen] = createSignal(true)
    const growsIn = createRune({
      initial: { opacity: 0, scale: 0.9 },
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0 },
      transition: { type: "tween", duration: 0.4, ease: "linear" },
    })
    const Card = () => {
      const card = createWard({ show: open }, growsIn)
      return (
        <Show when={card.mounted()}>
          <div data-card {...card} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Card />)
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-card]"), () => setOpen(false))
    expect(at.scale, "not shrunk").toBeGreaterThan(0.995)
    expect(at.opacity, "fading").toBeLessThan(0.8)
    unmount()
  })

  it("EK6: under reduced motion, a show ward's y doesn't jump as it starts to leave", async () => {
    const [open, setOpen] = createSignal(true)
    const Banner = () => {
      const reduced = createConfigScope({ reducedMotion: "always" })
      const banner = createWard({ show: open }, fadesOut, reduced)
      return (
        <Show when={banner.mounted()}>
          <div data-banner {...banner} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Banner />)
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-banner]"), () => setOpen(false), 60)
    expect(Math.abs(at.y), "no jump").toBeLessThan(0.5)
    expect(at.opacity, "still fading").toBeGreaterThan(0.5)
    unmount()
  })

  it("EK7: a plain ward whose animate changes to a target naming opacity alone still takes y back to its initial", async () => {
    const [state, setState] = createSignal<"shown" | "faded">("shown")
    const Fading = () => {
      const fading = createWard(fadesOut, { animate: state })
      return <div data-fading {...fading} />
    }
    const { host, unmount } = mount(() => <Fading />)
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-fading]"), () => setState("faded"))
    expect(at.y, "y heads back to its initial's 16").toBeGreaterThan(4)
    unmount()
  })

  it("EK8: a toast whose exit leaves out y shrinks and fades where it stands", async () => {
    const [toasts, setToasts] = createSignal<ReadonlyArray<string>>(["saved"])
    const popsUp = createRune({
      initial: { opacity: 0, y: 24, scale: 0.96 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, scale: 0.9 },
      transition: { type: "tween", duration: 0.4, ease: "linear" },
    })
    const Toasts = () => {
      const rows = createWards(toasts, popsUp)
      return (
        <ol>
          <For each={rows()}>
            {(row) => (
              <li data-toast {...row}>
                {row.item}
              </li>
            )}
          </For>
        </ol>
      )
    }
    const { host, unmount } = mount(() => <Toasts />)
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-toast]"), () => setToasts([]))
    expect(Math.abs(at.y), "y kept where it stood").toBeLessThan(0.5)
    expect(at.scale, "shrinking toward 0.9").toBeLessThan(0.99)
    expect(at.scale, "shrinking toward 0.9").toBeGreaterThan(0.9)
    unmount()
  })

  it("EK9: a follower of a leader leaving by its initial name keeps its y", async () => {
    const [product, setProduct] = createSignal<string | undefined>("jug")
    const risesIn = createRune({
      initial: { opacity: 0, y: 16 },
      variants: { open: { opacity: 1, y: 0 }, closed: { opacity: 0 } },
      transition: { type: "tween", duration: 0.4, ease: "linear" },
    })
    const Detail = () => {
      const frame = createWard({ initial: "closed", animate: "open", transition: { type: "tween", duration: 0.4, ease: "linear" } })
      const shown = createPresence(frame, product)
      const text = createWard({ follow: frame }, risesIn)
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <section {...frame}>
              <p data-text {...text}>
                {name}
              </p>
            </section>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Detail />)
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-text]"), () => setProduct(undefined))
    expect(Math.abs(at.y), "the follower's y kept where it stood").toBeLessThan(0.5)
    expect(at.opacity, "fading").toBeLessThan(0.8)
    unmount()
  })

  it("EK10: an exit as a values map under an animate that's a name is WARDIC_EXIT_FORM_MIXED, once as it leaves; laid forms and a leave by initial aren't", async () => {
    const code = "WARDIC_EXIT_FORM_MIXED"
    allowDiagnostic(code, "EK10 makes it on purpose")
    const mixed = createRune({ variants: { away: { opacity: 0 }, here: { opacity: 1 } }, initial: "away", animate: "here", exit: { opacity: 0 } })
    const byInitial = createRune({ variants: { here: { opacity: 1 } }, initial: { opacity: 0 }, animate: "here" })
    const reported = await codesDuring(code, async () => {
      const [open, setOpen] = createSignal(true)
      const Wards = () => {
        const a = createWard({ show: open }, mixed)
        const b = createWard({ show: open }, fadesOut)
        const c = createWard({ show: open }, byInitial)
        return (
          <>
            <Show when={a.mounted()}>
              <i {...a} />
            </Show>
            <Show when={b.mounted()}>
              <i {...b} />
            </Show>
            <Show when={c.mounted()}>
              <i {...c} />
            </Show>
          </>
        )
      }
      const { unmount } = mount(() => <Wards />)
      await new Promise((resolve) => setTimeout(resolve, 300))
      setOpen(false)
      flush()
      await new Promise((resolve) => setTimeout(resolve, 300))
      unmount()
    })
    expect(reported).toBe(1)
  })
})

describe("a hook-shown ward's leave by name runs on the exit's transition", () => {
  it("EK11: a shown variant's own transition doesn't carry into a leave by a variant that sets none", async () => {
    const [open, setOpen] = createSignal(true)
    // Its arrival is slow, and set on "shown" itself; "faded" sets none, so the ward's own 0.4s tween runs it.
    const slowIn = createRune({
      variants: { hidden: { opacity: 0 }, shown: { opacity: 1, transition: { duration: 2, ease: "linear" } }, faded: { opacity: 0 } },
      initial: "shown",
      animate: "shown",
      exit: "faded",
      transition: { type: "tween", duration: 0.4, ease: "linear" },
    })
    const Panel = () => {
      const panel = createWard({ show: open }, slowIn)
      return (
        <Show when={panel.mounted()}>
          <div data-panel {...panel} />
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    const at = await midLeave(() => host.querySelector<HTMLElement>("[data-panel]"), () => setOpen(false))
    expect(at.opacity, "halfway through a 0.4s fade, not a tenth through a 2s one").toBeLessThan(0.7)
    unmount()
  })

  it("EK12: the followers' timing a shown variant sets doesn't carry into a leave by a variant that sets none", async () => {
    const [open, setOpen] = createSignal(true)
    // In one after another; "hidden" sets no timing, so they leave together.
    const staggersIn = createRune({ variants: { hidden: { opacity: 0 }, shown: { opacity: 1, followers: { stagger: 0.2 } } }, initial: "hidden", animate: "shown", exit: "hidden" })
    const fades = createRune({ variants: { hidden: { opacity: 0 }, shown: { opacity: 1 } }, transition: { type: "tween", duration: 0.3, ease: "linear" } })
    const List = () => {
      const list = createWard({ show: open }, staggersIn)
      const items = [createWard({ follow: list }, fades), createWard({ follow: list }, fades), createWard({ follow: list }, fades)]
      return (
        <Show when={list.mounted()}>
          <ul {...list}>
            <li data-item {...items[0]} />
            <li data-item {...items[1]} />
            <li data-item {...items[2]} />
          </ul>
        </Show>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const items = () => [...host.querySelectorAll<HTMLElement>("[data-item]")]
    await until(() => items().length === 3 && opacityOf(items()[2]!) >= 0.99, 3000, "the last item in")
    const [first, , last] = items()
    setOpen(false)
    flush()
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(Math.abs(opacityOf(first!) - opacityOf(last!)), "leaving together, not one after another").toBeLessThan(0.15)
    unmount()
  })
})

/** How many times Solid's channel carried `code` while `run` ran. Its prints kept off the console. */
const codesDuring = async (code: string, run: () => Promise<void>): Promise<number> => {
  const capture = OBSERVE!.diagnostics.capture()
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  let events: ReadonlyArray<DiagnosticEvent> = []
  try {
    await run()
  } finally {
    events = capture.stop()
    warn.mockRestore()
  }
  return events.filter((event) => (event.code as string) === code).length
}
