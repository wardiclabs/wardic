// A rune's `ref` (probe: hooks-first), in a real browser: what a rune does to its ward's Subject
// beside moving it. Handed the Subject once it's on show, and undone once it isn't.
//
// - HR1: every rune's `ref` is handed its ward's Subject once it's on the page, in the order the runes
//   were given, and once.
// - HR2: as its ward ends, each is undone by what it returned, in the reverse order.
// - HR3: a `show` ward hidden where it is: undone once its exit has landed and not as it starts to
//   leave, and run again, on the same element, when it's shown again.
// - HR4: a leave it turns round from undoes nothing and runs nothing again.
// - HR5: a `show` ward a `<Show>` takes away: undone as its exit lands, and run on the new element the
//   next time it's shown.
// - HR6: a presence's ward: run on each value's element, the last one's undone as its element goes.
// - HR7: a list's rows: each row's own Subject, a function of the row's among them, and a row taken
//   out undone once its exit has landed. The row's `item` is read in the row's function, not as its
//   `ref` runs.
// - HR8: a `ref` written on the element itself still runs, after the ward's spread and through
//   `ward.with({ ref })`, and before any rune's: it has the element before it's in the page.
// - HR9: a function rune: its body once for its ward, its `ref` once for each Subject, with a signal
//   the body made.
// - HR10: a ward given its Subject, an element another renders: its runes' `ref`s are handed that.
//
// Three behaviours written as runes, each one function a ward takes beside its motion:
//
// - HR12: closes on Escape, listening on its Subject. Its listener hears a key before any handler
//   in the markup does, a child's and the Subject's own, which see that it took the key
//   (`defaultPrevented`): the order a rune's author is told of.
// - HR13: takes the focus as it arrives, each time it's shown: it's in the page by then.
// - HR14: closes on a press outside it, and not on one inside; hidden, it listens no more.
//
// Where its ward's life isn't a `show`'s, and what it's told then:
//
// - HR15: a ward of one rune, a `ref` and nothing else; and a reorder's rows, each its own row's element.
// - HR16: a ward with no `show`, under a `<Show>` of the app's own: taken away, it isn't told, the
//   limit a `ref`'s comment states; rendered again, it's undone and run on the new element.
// - HR17: a ward given its Subject and then taken by a presence: undone once its value has gone.
// - HR18: a ward made inside what a `<Presence>` takes away ends as its exit starts, and its `ref` is
//   undone then, its element still on the page. The boundary's wards are a framework's to end.
// - HR19: under `<Presence wait>` the page that's next is built while the last one leaves, and its
//   `ref` runs once the boundary has put it on the page: its binding holds its mount till then, and
//   runs its refs with it (the cheap `ref`, probe: behaviour-runes). It ran as the page was built,
//   before, its Subject not yet on the page.
// - HR20: a `layoutId` twin ended by the leaving view that holds it: its `ref` is undone as its ward
//   ends, though its element is still there.
//
// - HR21: a signal read as a `ref` runs is read once and never followed, and Solid reports it
//   (STRICT_READ_UNTRACKED), as it reports one read in a `ref` of its own. The hooks don't say
//   `untrack` for a rune's author.
// - HR22: a ward with no `show` inside a list's row, taken by the row as it leaves (the gap grill's
//   Q20): undone as its own exit lands, its row still leaving, and run again on the same element as
//   the row comes back. Taken after it's on the page, as no presence had it then.
import type { JSX } from "@solidjs/web"
import { createSignal, flush, For, Show, untrack } from "solid-js"
import { describe, expect, it } from "vitest"
import { DomLive } from "@wardic/dom"
import { domAnimation, layout } from "@wardic/solid"
import { createRune, createPresence, createReorder, createWard, createWards, type HookWard, makeWard, type AnyRune, Presence } from "../src/hooks/index.ts"
import { opacityOf, raf, until } from "./browser-helpers.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

/** Hooks with `layout` there from the start, for the one test whose wards are `layoutId` twins (HR20). */
const laidOut = makeWard({ env: DomLive, features: [domAnimation, layout] })

/** A fade slow enough to be caught part way: 300 ms each way. */
const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } })

/** A rune whose `ref` writes to `log` as it's run and as it's undone, with the Subject it was handed. */
const logging = (log: Array<string>, subjects: Array<HTMLElement> = []) => (rune: string) =>
  createRune({
    ref: (subject) => {
      log.push(`on ${rune}`)
      subjects.push(subject)
      return () => void log.push(`off ${rune}`)
    },
  })

/**
 * Tabs on one ward a presence takes, made of `runes`: the value on show on an element of its own, a
 * new one for each value. `setTab` changes the value and has Solid apply it.
 */
const mountTabs = (...runes: ReadonlyArray<AnyRune>): { readonly node: (name: string) => HTMLElement | null; readonly setTab: (name: string | undefined) => void } => {
  const [tab, setTab] = createSignal<string | undefined>("a")
  const Tabs = (): JSX.Element => {
    const panel = createWard(...runes)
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
  const { host } = mount(() => <Tabs />)
  return {
    node: (name) => host.querySelector<HTMLElement>(`[data-tab="${name}"]`),
    setTab: (name) => {
      setTab(name)
      flush()
    },
  }
}

/** What a `ref` was handed, and whether it was on the page then. */
interface Handed {
  readonly rune: string
  readonly subject: HTMLElement
  readonly connected: boolean
}

/** A few real frames: long enough for anything still to come to have come. */
const aFewFrames = async (): Promise<void> => {
  await raf()
  await raf()
  await raf()
}

describe("a rune's ref (probe: hooks-first)", () => {
  it("HR1: every rune's ref is handed its Subject once it's on the page, in the order the runes were given", async () => {
    const handed: Array<Handed> = []
    const tells = (rune: string) => createRune({ ref: (subject) => void handed.push({ rune, subject, connected: subject.isConnected }) })
    const Piece = (): JSX.Element => {
      const piece = createWard(tells("first"), { animate: { opacity: 1 } }, tells("second"), {
        ref: (subject) => void handed.push({ rune: "written there", subject, connected: subject.isConnected }),
      })
      return <div data-piece {...piece} />
    }
    const { host } = mount(() => <Piece />)
    await until(() => handed.length >= 3, 2000, "each rune's ref called")
    const piece = host.querySelector<HTMLElement>("[data-piece]")
    expect(handed.map((each) => each.rune), "in the order the runes were given").toEqual(["first", "second", "written there"])
    expect(handed.map((each) => each.subject), "each its ward's Subject").toEqual([piece, piece, piece])
    expect(handed.map((each) => each.connected), "on the page by then").toEqual([true, true, true])
    await aFewFrames()
    expect(handed.length, "once each").toBe(3)
  })

  it("HR2: as its ward ends, each is undone by what it returned, in the reverse order", async () => {
    const log: Array<string> = []
    const tells = logging(log)
    const Piece = (): JSX.Element => {
      const piece = createWard(tells("first"), tells("second"), { ref: () => void log.push("on one with nothing to undo") })
      return <div {...piece} />
    }
    const { unmount } = mount(() => <Piece />)
    await until(() => log.length >= 3, 2000, "each rune's ref called")
    unmount()
    expect(log).toEqual(["on first", "on second", "on one with nothing to undo", "off second", "off first"])
  })

  it("HR3: hidden where it is, it's undone once its exit has landed, and run again on the same element when it's shown again", async () => {
    const log: Array<string> = []
    const subjects: Array<HTMLElement> = []
    const [open, setOpen] = createSignal(true)
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ show: open }, fades, logging(log, subjects)("the rune"))
      return <div data-piece {...ward} />
    }
    const { host } = mount(() => <Piece />)
    const piece = (): HTMLElement => host.querySelector<HTMLElement>("[data-piece]") as HTMLElement
    await until(() => opacityOf(piece()) >= 0.99, 2000, "it landed")
    expect(log, "run as it came").toEqual(["on the rune"])
    setOpen(false)
    flush()
    await until(() => opacityOf(piece()) < 0.9, 1000, "it's leaving")
    expect(ward.mounted(), "still there as it leaves").toBe(true)
    expect(log, "not undone as it starts to leave").toEqual(["on the rune"])
    await until(() => !ward.mounted(), 2000, "its exit landed")
    await aFewFrames()
    expect(log, "undone once it has gone").toEqual(["on the rune", "off the rune"])
    expect(host.contains(piece()), "hidden, still in the page").toBe(true)
    expect(piece().style.display).toBe("none")
    setOpen(true)
    flush()
    await until(() => log.length >= 3, 2000, "run again as it's shown again")
    expect(log).toEqual(["on the rune", "off the rune", "on the rune"])
    expect(subjects[1], "on the same element").toBe(subjects[0])
  })

  it("HR4: a leave it turns round from undoes nothing and runs nothing again", async () => {
    const log: Array<string> = []
    const [open, setOpen] = createSignal(true)
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ show: open }, fades, logging(log)("the rune"))
      return <div data-piece {...ward} />
    }
    const { host } = mount(() => <Piece />)
    const piece = (): HTMLElement => host.querySelector<HTMLElement>("[data-piece]") as HTMLElement
    await until(() => opacityOf(piece()) >= 0.99, 2000, "it landed")
    setOpen(false)
    flush()
    await until(() => opacityOf(piece()) < 0.8, 1000, "it's part way out")
    setOpen(true)
    flush()
    await until(() => opacityOf(piece()) >= 0.99, 2000, "it came back")
    await aFewFrames()
    expect(ward.mounted()).toBe(true)
    expect(log, "one run, nothing undone").toEqual(["on the rune"])
  })

  it("HR5: taken away by a <Show>, it's undone as its exit lands, and run on the new element the next time it's shown", async () => {
    const log: Array<string> = []
    const subjects: Array<HTMLElement> = []
    const [open, setOpen] = createSignal(true)
    let ward!: HookWard
    const Piece = (): JSX.Element => {
      ward = createWard({ show: open }, fades, logging(log, subjects)("the rune"))
      return (
        <section>
          <Show when={ward.mounted()}>
            <div data-piece {...ward} />
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    const piece = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-piece]")
    await until(() => piece() !== null && opacityOf(piece() as HTMLElement) >= 0.99, 2000, "it landed")
    const first = piece()
    setOpen(false)
    flush()
    await until(() => piece() === null, 2000, "taken off the page")
    await aFewFrames()
    expect(log, "undone as it went").toEqual(["on the rune", "off the rune"])
    setOpen(true)
    flush()
    await until(() => log.length >= 3, 2000, "run again as it's shown again")
    expect(subjects[0]).toBe(first)
    expect(subjects[1], "on the new element").toBe(piece())
    expect(subjects[1]).not.toBe(first)
    expect((subjects[1] as HTMLElement).isConnected, "which is on the page").toBe(true)
  })

  it("HR6: a presence's ward: run on each value's element, the last one's undone as its element goes", async () => {
    const log: Array<string> = []
    const subjects: Array<HTMLElement> = []
    const { node, setTab } = mountTabs(fades, logging(log, subjects)("the rune"))
    await until(() => node("a") !== null && opacityOf(node("a") as HTMLElement) >= 0.99, 2000, "a landed")
    expect(log).toEqual(["on the rune"])
    expect(subjects[0]).toBe(node("a"))
    setTab("b")
    await until(() => node("b") !== null && opacityOf(node("b") as HTMLElement) >= 0.99, 3000, "b landed")
    expect(log, "a's undone, then run on b's").toEqual(["on the rune", "off the rune", "on the rune"])
    expect(subjects[1]).toBe(node("b"))
    setTab(undefined)
    await until(() => node("b") === null, 3000, "b off the page")
    await aFewFrames()
    expect(log, "undone with nothing on the page").toEqual(["on the rune", "off the rune", "on the rune", "off the rune"])
  })

  it("HR7: a list's rows: each row's own Subject, and a row taken out undone once its exit has landed", async () => {
    const log: Array<string> = []
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const marked: Array<string> = []
    const List = (): JSX.Element => {
      const rows = createWards(list, fades, (row) => {
        // Read here, in the row's own function, which a list calls untracked: read as its `ref`
        // runs, Solid would report it (HR21).
        const item = row.item
        return {
          ref: (subject) => {
            log.push(`on ${item}`)
            marked.push(`${item}:${subject.getAttribute("data-row")}`)
            return () => void log.push(`off ${item}`)
          },
        }
      })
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
    const { host } = mount(() => <List />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-row="${name}"]`)
    await until(() => log.length >= 3, 2000, "each row's ref called")
    expect([...log].sort()).toEqual(["on a", "on b", "on c"])
    expect([...marked].sort(), "each handed its own row's element").toEqual(["a:a", "b:b", "c:c"])
    setList(["a", "c"])
    flush()
    await until(() => opacityOf(node("b") as HTMLElement) < 0.9, 1000, "b is leaving")
    expect(log.includes("off b"), "not undone as it starts to leave").toBe(false)
    await until(() => node("b") === null, 3000, "b off the page")
    await aFewFrames()
    expect(log.filter((line) => line.startsWith("off")), "b's alone undone").toEqual(["off b"])
  })

  it("HR8: a ref written on the element itself still runs, and before any rune's", async () => {
    const log: Array<string> = []
    const connected: Record<string, boolean> = {}
    const tells = (name: string) => (subject: HTMLElement): void => {
      log.push(name)
      connected[name] = subject.isConnected
    }
    const Pieces = (): JSX.Element => {
      const spread = createWard({ animate: { opacity: 1 } }, { ref: tells("a rune's, on the spread one") })
      const withed = createWard({ animate: { opacity: 1 } }, { ref: tells("a rune's, on the with one") })
      return (
        <section>
          <div data-spread {...spread} ref={tells("written after the spread")} />
          <div data-withed {...withed.with({ ref: tells("given to with") })} />
        </section>
      )
    }
    mount(() => <Pieces />)
    await until(() => log.length >= 4, 2000, "all four called")
    expect(log.indexOf("written after the spread"), "the element's own first").toBeLessThan(log.indexOf("a rune's, on the spread one"))
    expect(log.indexOf("given to with")).toBeLessThan(log.indexOf("a rune's, on the with one"))
    expect(connected, "the element's own before it's in the page, a rune's once it is").toEqual({
      "written after the spread": false,
      "given to with": false,
      "a rune's, on the spread one": true,
      "a rune's, on the with one": true,
    })
  })

  it("HR9: a function rune: its body once for its ward, its ref once for each Subject, with a signal the body made", async () => {
    const log: Array<string> = []
    // What a behaviour written once looks like: the body is its setup, the `ref` its half for each
    // Subject. The signal is written from a listener, as a behaviour's is: written as the `ref` runs,
    // it costs the ward's own effect a second run, and Solid says so (EFFECT_RELAY_TEAR).
    const nudges = createRune(() => {
      log.push("body")
      const [nudged, setNudged] = createSignal(0)
      return {
        animate: () => ({ opacity: 1, x: nudged() * 10 }),
        ref: (subject) => {
          const name = subject.getAttribute("data-tab")
          log.push(`on ${name}`)
          const nudge = (): void => void setNudged((count) => count + 1)
          subject.addEventListener("click", nudge)
          return () => {
            log.push(`off ${name}`)
            subject.removeEventListener("click", nudge)
          }
        },
      }
    })
    const { node, setTab } = mountTabs(fades, nudges)
    const xOf = (el: HTMLElement): number => new DOMMatrix(getComputedStyle(el).transform).e
    await until(() => node("a") !== null && opacityOf(node("a") as HTMLElement) >= 0.99, 3000, "a landed")
    const a = node("a") as HTMLElement
    a.click()
    await until(() => xOf(a) >= 9.9, 3000, "a moved by what its ref's listener wrote")
    setTab("b")
    await until(() => node("b") !== null && opacityOf(node("b") as HTMLElement) >= 0.99, 4000, "b landed")
    const b = node("b") as HTMLElement
    // The one signal, the body's: b starts where a's click left it, and its own click adds to it.
    b.click()
    await until(() => xOf(b) >= 19.9, 3000, "b moved by the second write")
    a.click()
    await aFewFrames()
    expect(xOf(b), "a's listener came off with it").toBeLessThan(20.1)
    expect(log, "one body, a ref for each Subject").toEqual(["body", "on a", "off a", "on b"])
  })

  it("HR10: a ward given its Subject, an element another renders: its runes' refs are handed that", async () => {
    const handed: Array<Handed> = []
    let page!: HTMLElement
    const Layout = (): JSX.Element => {
      // The page is made first, as a router's outlet has it, and the ward is never spread on it.
      page = (<article data-page>a page</article>) as HTMLElement
      createWard({ subject: page }, { animate: { opacity: 1 } }, { ref: (subject) => void handed.push({ rune: "the rune", subject, connected: subject.isConnected }) })
      return <section>{page}</section>
    }
    mount(() => <Layout />)
    await until(() => handed.length >= 1, 2000, "its rune's ref called")
    expect(handed, "the element it was given, once, in the page by then").toEqual([{ rune: "the rune", subject: page, connected: true }])
  })

  it("HR12: closes on Escape: its listener hears the key before the markup's handlers, which see that it took it", async () => {
    const heard: Array<string> = []
    const [open, setOpen] = createSignal(true)
    const closesOnEscape = (close: () => void) =>
      createRune({
        ref: (subject) => {
          const onKey = (event: KeyboardEvent): void => {
            if (event.key !== "Escape") return
            heard.push("the rune")
            event.preventDefault()
            close()
          }
          subject.addEventListener("keydown", onKey)
          return () => subject.removeEventListener("keydown", onKey)
        },
      })
    let ward!: HookWard
    const Panel = (): JSX.Element => {
      ward = createWard({ show: open }, fades, closesOnEscape(() => setOpen(false)))
      return (
        <div data-panel {...ward} onKeyDown={(event) => void heard.push(`the panel's own, taken: ${event.defaultPrevented}`)}>
          <input data-field onKeyDown={(event) => void heard.push(`the field's, taken: ${event.defaultPrevented}`)} />
        </div>
      )
    }
    const { host } = mount(() => <Panel />)
    const panel = host.querySelector<HTMLElement>("[data-panel]") as HTMLElement
    const field = host.querySelector<HTMLElement>("[data-field]") as HTMLElement
    await until(() => opacityOf(panel) >= 0.99, 2000, "it landed")
    field.focus()
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true }))
    expect(heard, "another key isn't its to take").toEqual(["the field's, taken: false", "the panel's own, taken: false"])
    heard.length = 0
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
    flush()
    expect(heard, "the rune first, then the markup's, innermost first").toEqual(["the rune", "the field's, taken: true", "the panel's own, taken: true"])
    expect(untrack(open), "and it closed").toBe(false)
    await until(() => !ward.mounted(), 2000, "its exit landed")
    await aFewFrames()
    heard.length = 0
    panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
    expect(heard, "hidden, it listens no more").toEqual(["the panel's own, taken: false"])
  })

  it("HR13: takes the focus as it arrives, each time it's shown", async () => {
    const takesFocus = createRune({ ref: (subject) => subject.focus() })
    const [open, setOpen] = createSignal(false)
    let ward!: HookWard
    const Sheet = (): JSX.Element => {
      ward = createWard({ show: open }, fades, takesFocus)
      return (
        <section>
          <button data-trigger>open</button>
          <Show when={ward.mounted()}>
            <div data-sheet tabindex="-1" {...ward} />
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <Sheet />)
    const trigger = host.querySelector<HTMLElement>("[data-trigger]") as HTMLElement
    const sheet = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-sheet]")
    trigger.focus()
    await aFewFrames()
    expect(document.activeElement, "not shown, nothing took the focus").toBe(trigger)
    setOpen(true)
    flush()
    await until(() => sheet() !== null && document.activeElement === sheet(), 2000, "the sheet took the focus as it came")
    const first = sheet()
    setOpen(false)
    flush()
    await until(() => sheet() === null, 2000, "it went")
    trigger.focus()
    setOpen(true)
    flush()
    await until(() => sheet() !== null && document.activeElement === sheet(), 2000, "and again the next time")
    expect(sheet(), "on its new element").not.toBe(first)
  })

  it("HR14: closes on a press outside it, not on one inside; hidden, it listens no more", async () => {
    const calls: Array<string> = []
    const [open, setOpen] = createSignal(true)
    const closesOnPressOutside = (close: () => void) =>
      createRune({
        ref: (subject) => {
          const onDown = (event: PointerEvent): void => {
            if (event.target instanceof Node && subject.contains(event.target)) return
            calls.push("close")
            close()
          }
          document.addEventListener("pointerdown", onDown)
          return () => document.removeEventListener("pointerdown", onDown)
        },
      })
    let ward!: HookWard
    const Menu = (): JSX.Element => {
      ward = createWard({ show: open }, fades, closesOnPressOutside(() => setOpen(false)))
      return (
        <section>
          <p data-outside>outside</p>
          <div data-menu {...ward}>
            <button data-inside>inside</button>
          </div>
        </section>
      )
    }
    const { host } = mount(() => <Menu />)
    const menu = host.querySelector<HTMLElement>("[data-menu]") as HTMLElement
    const inside = host.querySelector<HTMLElement>("[data-inside]") as HTMLElement
    const outside = host.querySelector<HTMLElement>("[data-outside]") as HTMLElement
    const press = (at: HTMLElement): void => void at.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true }))
    await until(() => opacityOf(menu) >= 0.99, 2000, "it landed")
    press(inside)
    expect(calls, "a press inside it is its own").toEqual([])
    press(outside)
    flush()
    expect(calls).toEqual(["close"])
    expect(untrack(open)).toBe(false)
    await until(() => !ward.mounted(), 2000, "its exit landed")
    await aFewFrames()
    press(outside)
    expect(calls, "hidden, it listens no more").toEqual(["close"])
  })

  it("HR15: a ward of one rune, a ref and nothing else; and a reorder's rows, each its own row's element", async () => {
    const alone: Array<HTMLElement> = []
    const rows: Array<string> = []
    const Pieces = (): JSX.Element => {
      const piece = createWard({ ref: (subject) => void alone.push(subject) })
      const list = createReorder({ each: () => ["a", "b"], onReorder: () => undefined })
      // Its rows the app's (probe: behaviour-runes, Q10): `createWards` of each item's behaviour.
      const made = createWards(
        () => ["a", "b"],
        (row) => list.item(row.item),
        (row) => {
          const item = row.item
          return { ref: (subject: HTMLElement) => void rows.push(`${item}:${subject.getAttribute("data-row")}`) }
        },
      )
      return (
        <section>
          <div data-piece {...piece} />
          <ul {...list}>
            <For each={made()}>
              {(row) => (
                <li data-row={row.item} {...row}>
                  {row.item}
                </li>
              )}
            </For>
          </ul>
        </section>
      )
    }
    const { host } = mount(() => <Pieces />)
    await until(() => alone.length >= 1 && rows.length >= 2, 3000, "each ref called")
    expect(alone, "the one rune's").toEqual([host.querySelector("[data-piece]")])
    expect([...rows].sort(), "each row's own").toEqual(["a:a", "b:b"])
  })

  it("HR16: with no show, under a <Show> of the app's own: not told as it's taken away, and undone and run again once it's rendered again", async () => {
    const log: Array<string> = []
    const subjects: Array<HTMLElement> = []
    const [there, setThere] = createSignal(true)
    const Piece = (): JSX.Element => {
      const piece = createWard({ animate: { opacity: 1 } }, logging(log, subjects)("the rune"))
      return (
        <section>
          <Show when={there()}>
            <div data-piece {...piece} />
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <Piece />)
    const piece = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-piece]")
    await until(() => log.length >= 1, 2000, "run as it came")
    const first = piece()
    setThere(false)
    flush()
    await aFewFrames()
    expect(piece(), "off the page").toBe(null)
    expect(log, "and not told: Solid tells a ref nothing of a removal").toEqual(["on the rune"])
    setThere(true)
    flush()
    await until(() => log.length >= 3, 2000, "run again on the element it's rendered on")
    expect(log, "the last one's undone first").toEqual(["on the rune", "off the rune", "on the rune"])
    expect(subjects, "the first element, then the new one").toEqual([first, piece()])
  })

  it("HR17: a ward given its Subject and then taken by a presence: undone once its value has gone", async () => {
    const log: Array<string> = []
    const [value, setValue] = createSignal<string | undefined>("a")
    let page!: HTMLElement
    const Layout = (): JSX.Element => {
      page = (<article data-page>a page</article>) as HTMLElement
      const ward = createWard({ subject: page }, fades, logging(log)("the rune"))
      createPresence(ward, value)
      return <section>{page}</section>
    }
    mount(() => <Layout />)
    await until(() => log.length >= 1 && opacityOf(page) >= 0.99, 2000, "run as it came, and landed")
    setValue(undefined)
    flush()
    await until(() => opacityOf(page) <= 0.01, 3000, "it left")
    await aFewFrames()
    expect(log, "undone once it had gone").toEqual(["on the rune", "off the rune"])
  })

  it("HR18: a ward made inside what a <Presence> takes away ends as its exit starts, and its ref is undone then", async () => {
    const log: Array<string> = []
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Page = (props: { readonly name: string }): JSX.Element => {
      // A page's name doesn't change: read once, and said so, where a prop is otherwise read in JSX.
      const name = untrack(() => props.name)
      const page = createWard(fades, logging(log)(name))
      return (
        <p data-page={props.name} {...page}>
          {props.name}
        </p>
      )
    }
    const { host } = mount(() => (
      <section>
        <Presence>
          <Show when={tab()} keyed>
            {(name) => <Page name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a") as HTMLElement) >= 0.99, 2000, "a landed")
    expect(log).toEqual(["on a"])
    const a = node("a") as HTMLElement
    setTab(undefined)
    flush()
    await until(() => opacityOf(a) < 0.9, 2000, "a is leaving")
    expect(a.isConnected, "still on the page").toBe(true)
    expect(log, "and undone already: its ward ended as its exit started").toEqual(["on a", "off a"])
    await until(() => !a.isConnected, 3000, "a off the page")
  })

  // The boundary builds the next page, its effects among it, while the last one is still leaving, and
  // puts it on the page only then. A `ref` ran as it was built, its Subject not yet on the page, till
  // the cheap `ref` (the owner's yes, 2026-11-30): the binding holds its mount for the boundary, and
  // runs the page's refs with it.
  it("HR19: under <Presence wait> the next page's ref runs once the boundary has put it on the page", async () => {
    const handed: Array<Handed> = []
    const [tab, setTab] = createSignal("a")
    const Page = (props: { readonly name: string }): JSX.Element => {
      const name = untrack(() => props.name)
      const page = createWard(fades, { ref: (subject) => void handed.push({ rune: name, subject, connected: subject.isConnected }) })
      return (
        <p data-page={props.name} {...page}>
          {props.name}
        </p>
      )
    }
    const { host } = mount(() => (
      <section>
        <Presence wait>
          <Show when={tab()} keyed>
            {(name) => <Page name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a") as HTMLElement) >= 0.99, 2000, "a landed")
    setTab("b")
    flush()
    await until(() => node("b") !== null && opacityOf(node("b") as HTMLElement) >= 0.99, 4000, "b landed")
    expect(
      handed.map((each) => `${each.rune}: ${each.connected}`),
      "each on the page as its ref ran",
    ).toEqual(["a: true", "b: true"])
    expect(handed[1]?.subject, "though it's the element that came").toBe(node("b"))
  })

  it("HR20: a layoutId twin ended by the leaving view that holds it: its ref is undone as its ward ends", async () => {
    const log: Array<string> = []
    const [open, setOpen] = createSignal<string | undefined>(undefined)
    const View = (): JSX.Element => {
      const frame = laidOut.createWard({ initial: "closed", animate: "open", variants: { closed: { opacity: 0 }, open: { opacity: 1 } }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
      const shown = createPresence(frame, open)
      const card = laidOut.createWard({ layoutId: "piece" })
      return (
        <section style={{ position: "relative", width: "600px", height: "400px" }}>
          <style>{".hr-home{position:absolute;left:20px;top:300px;width:60px;height:60px}.hr-big{position:absolute;left:260px;top:20px;width:240px;height:240px}"}</style>
          <div class="hr-home" data-card {...card} />
          <Show when={shown()} keyed>
            {(name) => {
              const big = laidOut.createWard({ layoutId: "piece" }, logging(log)("the twin"))
              return (
                <div data-view={name} {...frame}>
                  <div class="hr-big" data-big {...big} />
                </div>
              )
            }}
          </Show>
        </section>
      )
    }
    const { host } = mount(() => <View />)
    const big = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-big]")
    setOpen("a")
    flush()
    await until(() => big() !== null && log.length >= 1, 3000, "the view on the page, its twin's ref run")
    await aFewFrames()
    const view = big() as HTMLElement
    setOpen(undefined)
    flush()
    await aFewFrames()
    expect(view.isConnected, "the view still on the page as it leaves").toBe(true)
    expect(log, "and its twin's ref undone: the twin's ward was ended as the view started to leave").toEqual(["on the twin", "off the twin"])
    await until(() => !view.isConnected, 4000, "the view off the page")
  })

  it("HR21: a signal read as a ref runs is read once, and Solid reports it, as it does one read in its own ref", async () => {
    allowDiagnostic("STRICT_READ_UNTRACKED", "the test reads a signal in a rune's ref on purpose, to see it reported")
    const [label, setLabel] = createSignal("first")
    const titles: Array<string> = []
    const Piece = (): JSX.Element => {
      const piece = createWard(
        { animate: { opacity: 1 } },
        {
          ref: (subject) => {
            subject.title = label()
            titles.push(subject.title)
          },
        },
      )
      return <div data-piece {...piece} />
    }
    const { host } = mount(() => <Piece />)
    await until(() => titles.length >= 1, 2000, "its ref called")
    expect(
      seenDiagnostics().map((each) => each.code),
      "told that the read won't update",
    ).toContain("STRICT_READ_UNTRACKED")
    setLabel("second")
    flush()
    await aFewFrames()
    expect(titles, "and it didn't: a ref runs once for its Subject").toEqual(["first"])
    expect(host.querySelector<HTMLElement>("[data-piece]")?.title).toBe("first")
  })

  it("HR22: a ward inside a leaving row: undone as its own exit lands, and run again on the same element as the row comes back", async () => {
    const log: Array<string> = []
    const subjects: Array<HTMLElement> = []
    const [list, setList] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const badges = new Map<string, HookWard>()
    const Badge = (props: { readonly name: string }): JSX.Element => {
      // A row's name doesn't change: read once, and said so, where a prop is otherwise read in JSX.
      const name = untrack(() => props.name)
      const badge = createWard(
        { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.3, ease: "linear" } },
        logging(log, subjects)(name),
      )
      badges.set(name, badge)
      return (
        <span data-badge {...badge}>
          !
        </span>
      )
    }
    const List = (): JSX.Element => {
      // The row's exit far longer than its badge's, so the badge has gone while the row's still leaving.
      const rows = createWards(list, { initial: { x: 0 }, animate: { x: 0 }, exit: { x: 10 }, transition: { type: "tween", duration: 1.5, ease: "linear" } })
      return (
        <ul>
          <For each={rows()}>
            {(row) => (
              <li data-row={row.item} {...row}>
                <Badge name={row.item} />
              </li>
            )}
          </For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const ofB = (): ReadonlyArray<string> => log.filter((line) => line.endsWith(" b"))
    await until(() => ofB().length >= 1, 2000, "b's badge's ref run")
    const badge = host.querySelector<HTMLElement>('[data-row="b"] [data-badge]') as HTMLElement
    const row = host.querySelector<HTMLElement>('[data-row="b"]') as HTMLElement
    setList(["a"])
    flush()
    await until(() => opacityOf(badge) < 0.9, 1000, "the badge is leaving")
    expect(ofB(), "not undone as it starts to leave").toEqual(["on b"])
    await until(() => !(badges.get("b") as HookWard).mounted(), 1000, "the badge's exit landed")
    await aFewFrames()
    expect(row.isConnected, "its row still leaving").toBe(true)
    expect(ofB(), "undone as its own exit landed").toEqual(["on b", "off b"])
    setList(["a", "b"])
    flush()
    await until(() => ofB().length >= 3, 2000, "run again as its row came back")
    await aFewFrames()
    expect(ofB()).toEqual(["on b", "off b", "on b"])
    const own = subjects.filter((subject) => subject === badge)
    expect(own.length, "both times on the same element").toBe(2)
    expect(badge.isConnected, "which is on the page").toBe(true)
    expect(log.filter((line) => line.endsWith(" a")), "the row that stayed, its badge run once").toEqual(["on a"])
    unmount()
  })
})
