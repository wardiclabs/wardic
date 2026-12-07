// `ward.on(name, fn)`, in a real browser: a ward's events heard by a callback Wardic calls as each is told,
// wherever the ward is, its component ended or not. Each call runs with no owner, as an event handler does,
// so it writes the app's state (#1115); a function it returns is its cleanup, run as the next call begins
// and as the listener ends.
//
// - ON1: under a `<Presence>`, a page's ward hears its exits by `on`, added in its component, after that
//   component has ended.
// - OW1–OW3: a listener's write lands, from a ward's exits and gestures, a list's, a presence value's and a
//   `<Presence ref>`'s; OW5: a call's returned cleanup. A Stage ward's: three's stage-members (OW4).
import { DomLive } from "@wardic/dom"
import { domAnimation, layout } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createSignal, flush, For, onCleanup, Show, untrack } from "solid-js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createPresence, createPresenceRef, createRune, createWard as createAutoWard, type HookWard, makeWard, Presence } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"
import { again, centreOf, hover, mouse, OFF, resetScene } from "./reorder-scene.tsx"

const { createWard, createWards } = makeWard({ env: DomLive, features: [domAnimation, layout] })

afterEach(resetScene)

const fade = createRune({
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { type: "tween", duration: 0.15, ease: "linear" },
})

describe("ward.on", () => {
  it("ON1: under a <Presence>, a page's ward hears its exits by on, added in its component, after the component has ended", async () => {
    const heard: Array<string> = []
    const [tab, setTab] = createSignal("a")
    const Page = (props: { readonly name: string }): JSX.Element => {
      const name = untrack(() => props.name)
      const ended = { now: false }
      onCleanup(() => void (ended.now = true))
      const page = createWard(fade)
      if (name === "a") {
        page.on("exitStart", () => void heard.push(`exitStart, component ended: ${ended.now}`))
        page.on("exitComplete", () => void heard.push(`exitComplete, component ended: ${ended.now}`))
      }
      return (
        <p data-page={name} {...page}>
          {name}
        </p>
      )
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={tab()} keyed>
          {(name) => <Page name={name} />}
        </Show>
      </Presence>
    ))
    const a = (): HTMLElement | null => host.querySelector<HTMLElement>('[data-page="a"]')
    await until(() => a() !== null && opacityOf(a()!) >= 0.99, 2000, "a landed")
    const el = a()!
    setTab("b")
    flush()
    await until(() => !el.isConnected, 2000, "a gone")
    await until(() => heard.length === 2, 1000, "both exits heard")
    expect(heard, "each exit once, the component ended by then").toEqual(["exitStart, component ended: true", "exitComplete, component ended: true"])
    unmount()
  })

  it("ON2: a ward createPresence takes inside a <Presence> hears every one of its values' leaves by on, each exit once", async () => {
    const heard: Array<string> = []
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = (): JSX.Element => {
      const panel = createWard(fade)
      const shown = createPresence(panel, tab)
      panel.on("exitStart", () => void heard.push("exitStart"))
      panel.on("exitComplete", () => void heard.push("exitComplete"))
      // Its values the boundary's own children.
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <p data-tab={name} {...panel}>
              {name}
            </p>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Tabs />
      </Presence>
    ))
    const node = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-tab]")
    for (const next of ["b", "c"]) {
      await until(() => node() !== null && opacityOf(node()!) >= 0.99, 2000, `the value before ${next} landed`)
      const el = node()!
      setTab(undefined)
      flush()
      await until(() => !el.isConnected, 2000, `the value before ${next} gone`)
      await new Promise((resolve) => setTimeout(resolve, 50))
      setTab(next)
      flush()
    }
    const all = [...heard]
    unmount()
    expect(all, "both leaves, each exit once").toEqual(["exitStart", "exitComplete", "exitStart", "exitComplete"])
  })

  it("ON3: a function rune's on, taken in its body and called from its ref, hears its page's exits under a <Presence>", async () => {
    const heard: Array<string> = []
    const [tab, setTab] = createSignal("a")
    const names = ["a", "b"]
    const listens = createRune(({ on }) => {
      const name = names.shift()
      // In the body, before the page's ward is made.
      on("exitStart", () => void heard.push(`${name} body: exitStart`))
      return {
        ref: () => {
          on("exitComplete", () => void heard.push(`${name} ref: exitComplete`))
        },
      }
    })
    const Page = (props: { readonly name: string }): JSX.Element => {
      const page = createWard(fade, listens)
      return (
        <p data-page={untrack(() => props.name)} {...page}>
          {props.name}
        </p>
      )
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Show when={tab()} keyed>
          {(name) => <Page name={name} />}
        </Show>
      </Presence>
    ))
    const a = (): HTMLElement | null => host.querySelector<HTMLElement>('[data-page="a"]')
    await until(() => a() !== null && opacityOf(a()!) >= 0.99, 2000, "a landed")
    const el = a()!
    setTab("b")
    flush()
    await until(() => !el.isConnected, 2000, "a gone")
    await until(() => heard.length === 2, 1000, "both heard")
    expect(heard, "the body's and the ref's, a's alone").toEqual(["a body: exitStart", "a ref: exitComplete"])
    unmount()
  })

  /** A fast and a slow ward inside something that leaves and takes them, each telling `heard` its exits by `on`. */
  const Inside = (props: { readonly name: string; readonly duration: number; readonly heard: Array<string> }): JSX.Element => {
    const name = untrack(() => props.name)
    const heard = untrack(() => props.heard)
    const ward = createWard({ exit: { opacity: 0 }, transition: { type: "tween", duration: untrack(() => props.duration), ease: "linear" } })
    ward.on("exitStart", () => void heard.push(`${name}: exitStart`))
    ward.on("exitComplete", () => void heard.push(`${name}: exitComplete`))
    return (
      <span data-inside={name} {...ward}>
        !
      </span>
    )
  }

  const BOTH = ["fast: exitStart", "slow: exitStart", "fast: exitComplete", "slow: exitComplete"]

  it("ON4: the wards inside a leaving row and a leaving value hear their exits by on, the last to land too", async () => {
    const heard: Array<string> = []
    const [list, setList] = createSignal<ReadonlyArray<string>>(["r"])
    const [tab, setTab] = createSignal<string | undefined>("v")
    const Both = (): JSX.Element => {
      const rows = createWards(list, { exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
      const panel = createWard({ exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
      const shown = createPresence(panel, tab)
      return (
        <section>
          <ul>
            <For each={rows()}>
              {(row) => (
                <li {...row}>
                  <Inside name="fast" duration={0.1} heard={heard} />
                  <Inside name="slow" duration={0.3} heard={heard} />
                </li>
              )}
            </For>
          </ul>
          <Show when={shown()} keyed>
            {(value) => (
              <p data-value={value} {...panel}>
                <Inside name="fast" duration={0.1} heard={heard} />
                <Inside name="slow" duration={0.3} heard={heard} />
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Both />)
    await until(() => host.querySelectorAll('[data-inside="slow"]').length === 2, 2000, "both takers on the page")
    setList([])
    flush()
    await until(() => heard.length === 4, 2000, "the row's two heard both exits")
    expect([...heard], "the row's").toEqual(BOTH)
    heard.length = 0
    setTab(undefined)
    flush()
    await until(() => heard.length === 4, 2000, "the value's two heard both exits")
    expect([...heard], "the value's").toEqual(BOTH)
    unmount()
  })

  it("OW5: what a call returns is its cleanup: run as the next call begins, on stop(), and, for one never stopped, as its ward ends", async () => {
    const log: Array<string> = []
    const [open, setOpen] = createSignal(true)
    let stop: () => void = () => {}
    let calls = 0
    const Panel = (): JSX.Element => {
      const panel = createWard({ show: open }, fade)
      stop = panel.on("exitStart", () => {
        calls += 1
        const n = calls
        log.push(`call ${n}`)
        return () => void log.push(`call ${n} ended`)
      })
      // Stopped by its own cleanup as the next call begins: that call never comes.
      const quits: () => void = panel.on("exitStart", () => {
        log.push("quitter")
        return () => quits()
      })
      // Never stopped: its last call's cleanup runs as the ward ends.
      panel.on("exitComplete", () => {
        return () => void log.push("an exitComplete call ended")
      })
      return (
        <Show when={panel.mounted()}>
          <p data-panel {...panel}>
            p
          </p>
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    const leave = async (): Promise<void> => {
      await until(() => host.querySelector("[data-panel]") !== null && opacityOf(host.querySelector<HTMLElement>("[data-panel]")!) >= 0.99, 2000, "shown")
      setOpen(false)
      flush()
      await until(() => host.querySelector("[data-panel]") === null, 2000, "gone")
      setOpen(true)
      flush()
    }
    await leave()
    await leave()
    stop()
    expect(log, "the first call's cleanup as the second began, the second's as it was stopped; the quitter called once").toEqual([
      "call 1",
      "quitter",
      "call 1 ended",
      "call 2",
      "an exitComplete call ended",
      "call 2 ended",
    ])
    unmount()
    expect(log.at(-1), "the listener never stopped ended with the ward, its last call's cleanup run").toBe("an exitComplete call ended")
    expect(log.length, "once more").toBe(7)
  })

  it("ON6: a listener stopped before its event is never called; on('hoverStart') on a ward with nothing set up loads its Feature and hears the hover", async () => {
    const heard: Array<string> = []
    const Piece = (): JSX.Element => {
      const ward = createAutoWard(fade)
      const stop = ward.on("hoverStart", () => void heard.push("stopped one"))
      stop()
      ward.on("hoverStart", () => void heard.push("hoverStart"))
      return (
        <section>
          <style>{".on-piece{width:120px;height:120px;margin:40px}"}</style>
          <div class="on-piece" data-piece {...ward} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Piece />)
    await until(() => host.querySelector("[data-piece]") !== null, 2000, "the piece on the page")
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    await again(hover(centreOf(piece)), () => heard.includes("hoverStart"), "hoverStart heard, once hover has arrived")
    await mouse.move(OFF)
    expect(heard.includes("stopped one"), "the stopped listener never called").toBe(false)
    unmount()
  })

  it("ON8: a call ends cleanly whatever it does: stopped from inside, it ends once it returns; a cleanup that throws as its ward ends is reported, the rest ending all the same; a listener added in a call hears from the next event", async () => {
    const log: Array<string> = []
    // Its report, logged as an app's function that threw is: on Effect's logger, where no runtime of the app's hears it.
    const logged: Array<string> = []
    const spies = (["log", "info", "error", "warn"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...args: Array<unknown>) => void logged.push(args.map(String).join(" "))),
    )
    const [open, setOpen] = createSignal(true)
    let calls = 0
    let ward!: HookWard
    const Panel = (): JSX.Element => {
      const panel = createWard({ show: open }, fade)
      // A once: stopped from inside its own call, what it made after the stop still ends, as the call returns.
      const once = panel.on("exitStart", () => {
        once()
        return () => void log.push("once's cleanup")
      })
      panel.on("exitStart", () => {
        calls += 1
        const n = calls
        log.push(`thrower ${n}`)
        if (n === 1) panel.on("exitStart", () => void log.push("added in call 1"))
        // The last call's cleanup throws, as the ward ends: reported, the rest ending all the same.
        if (n === 2)
          return () => {
            throw new Error("a cleanup that throws")
          }
        return undefined
      })
      panel.on("exitStart", () => {
        log.push("after the thrower")
        return () => void log.push("a later listener's cleanup")
      })
      ward = panel
      return (
        <Show when={panel.mounted()}>
          <p data-panel {...panel}>
            p
          </p>
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Panel />)
    for (const _ of [1, 2]) {
      await until(() => host.querySelector("[data-panel]") !== null && opacityOf(host.querySelector<HTMLElement>("[data-panel]")!) >= 0.99, 2000, "shown")
      setOpen(false)
      flush()
      await until(() => host.querySelector("[data-panel]") === null, 2000, "gone")
      setOpen(true)
      flush()
    }
    // Asked while shown, never told: rejected as the ward ends, after its listeners end.
    ward.next("exitComplete").then(
      () => void log.push("the wait resolved"),
      () => void log.push("the wait rejected"),
    )
    unmount()
    await new Promise((resolve) => setTimeout(resolve, 50))
    for (const spy of spies) spy.mockRestore()
    expect(log, "the once's cleanup as it returned; every listener at both leaves, each call's cleanups as its next begins, the added one from the second; then, as the ward ended, a later listener's cleanup and the wait").toEqual([
      "once's cleanup",
      "thrower 1",
      "after the thrower",
      "thrower 2",
      "a later listener's cleanup",
      "after the thrower",
      "added in call 1",
      "a later listener's cleanup",
      "the wait rejected",
    ])
    const reported = logged.filter((line) => line.includes("WARDIC_CALLBACK_THREW") && line.includes("a cleanup that throws"))
    expect(reported.length, "the cleanup that threw as the ward ended, reported").toBe(1)
  })

  // #1115: a listener writes the app's state, as an event handler does; Solid 2's development build
  // refuses a write under an owner (REACTIVE_WRITE_IN_OWNED_SCOPE), which the gate fails on.
  it("OW1: a ward's exitComplete listener writes a signal the page shows", async () => {
    const [open, setOpen] = createSignal(true)
    const [raised, setRaised] = createSignal(true)
    const Menu = (): JSX.Element => {
      const panel = createWard({ show: open }, fade)
      panel.on("exitComplete", () => setRaised(false))
      return (
        <section>
          <output data-raised>{String(raised())}</output>
          <Show when={panel.mounted()}>
            <p data-panel {...panel}>
              p
            </p>
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Menu />)
    await until(() => host.querySelector("[data-panel]") !== null && opacityOf(host.querySelector<HTMLElement>("[data-panel]")!) >= 0.99, 2000, "shown")
    setOpen(false)
    flush()
    await until(() => host.querySelector("[data-panel]") === null, 2000, "gone")
    await until(() => host.querySelector("[data-raised]")?.textContent === "false", 1000, "the listener's write shown")
    unmount()
  })

  it("OW2: an exitStart listener, told as Solid runs its effects, and a hoverStart listener, told from the pointer's event, write signals the page shows", async () => {
    const [open, setOpen] = createSignal(true)
    const [hovered, setHovered] = createSignal(false)
    const [leaving, setLeaving] = createSignal(false)
    const Piece = (): JSX.Element => {
      const ward = createAutoWard({ show: open }, fade)
      ward.on("hoverStart", () => setHovered(true))
      ward.on("exitStart", () => setLeaving(true))
      return (
        <section>
          <style>{".ow-piece{width:120px;height:120px;margin:40px}"}</style>
          <output data-told>{`${String(hovered())} ${String(leaving())}`}</output>
          <Show when={ward.mounted()}>
            <div class="ow-piece" data-piece {...ward} />
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Piece />)
    const told = (): string | null | undefined => host.querySelector("[data-told]")?.textContent
    await until(() => host.querySelector("[data-piece]") !== null, 2000, "the piece on the page")
    const piece = host.querySelector<HTMLElement>("[data-piece]")!
    await again(hover(centreOf(piece)), () => told() === "true false", "the hoverStart listener's write shown, once hover has arrived")
    await mouse.move(OFF)
    setOpen(false)
    flush()
    await until(() => told() === "true true", 1000, "the exitStart listener's write shown")
    unmount()
  })

  it("OW3: a list's on, a createPresence value's on and a <Presence ref>'s on each write a signal the page shows", async () => {
    const [list, setList] = createSignal<ReadonlyArray<string>>(["r"])
    const [tab, setTab] = createSignal<string | undefined>("v")
    const [page, setPage] = createSignal<string | undefined>("p")
    const [told, setTold] = createSignal<ReadonlyArray<string>>([])
    const tell = (what: string) => (): void => {
      setTold((all) => [...all, what])
    }
    const Lists = (): JSX.Element => {
      const rows = createWards(list, fade)
      const panel = createWard(fade)
      const shown = createPresence(panel, tab)
      const presence = createPresenceRef()
      rows.on("exitComplete", tell("row"))
      shown.on("exitComplete", tell("value"))
      presence.on("exitComplete", tell("presence"))
      return (
        <section>
          <output data-told>{told().join(" ")}</output>
          <ul>
            <For each={rows()}>{(row) => <li data-row {...row} />}</For>
          </ul>
          <Show when={shown()} keyed>
            {(value) => <p data-value={value} {...panel} />}
          </Show>
          <Presence ref={presence}>
            <Show when={page()} keyed>
              {(name) => <Page name={name} />}
            </Show>
          </Presence>
        </section>
      )
    }
    const Page = (props: { readonly name: string }): JSX.Element => {
      const ward = createWard(fade)
      return <p data-page={untrack(() => props.name)} {...ward} />
    }
    const { host, unmount } = mount(() => <Lists />)
    const shownOf = (selector: string): boolean => {
      const node = host.querySelector<HTMLElement>(selector)
      return node !== null && opacityOf(node) >= 0.99
    }
    const shownTold = (): string | null | undefined => host.querySelector("[data-told]")?.textContent
    await until(() => shownOf("[data-row]") && shownOf("[data-value]") && shownOf("[data-page]"), 2000, "all three landed")
    setList([])
    flush()
    await until(() => shownTold() === "row", 2000, "the list's listener's write shown")
    setTab(undefined)
    flush()
    await until(() => shownTold() === "row value", 2000, "the value's listener's write shown")
    setPage(undefined)
    flush()
    await until(() => shownTold() === "row value presence", 2000, "the presence's listener's write shown")
    unmount()
  })

  it("ON7: a ward's when takes no exits: asked for one, it throws WARDIC_EXIT_WHEN, naming on, and so does a function rune's ward's", () => {
    allowDiagnostic("WARDIC_EXIT_WHEN", "ON7 asks for one on purpose")
    const thrown: Array<string> = []
    const whenOf = (ward: object): ((name: string) => unknown) => (ward as { readonly when: (name: string) => unknown }).when
    const listens = createRune((ward) => {
      try {
        whenOf(ward)("exitComplete")
      } catch (error) {
        thrown.push(`rune: ${(error as Error).message}`)
      }
      return {}
    })
    const Panel = (): JSX.Element => {
      const panel = createWard(fade, listens)
      try {
        whenOf(panel)("exitStart")
      } catch (error) {
        thrown.push(`panel: ${(error as Error).message}`)
      }
      return <p {...panel}>p</p>
    }
    const { unmount } = mount(() => <Panel />)
    expect(thrown.map((message) => message.split(":")[0]), "both threw").toEqual(["rune", "panel"])
    for (const message of thrown) {
      expect(message, "its code").toMatch(/WARDIC_EXIT_WHEN/)
      expect(message, "naming on").toMatch(/\.on\("exit/)
    }
    unmount()
  })
})
