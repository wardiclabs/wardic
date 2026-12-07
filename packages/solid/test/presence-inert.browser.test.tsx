// A leaving copy inert while its exit runs (#1109), on Solid 2, in a real browser: `<Presence inert>` makes
// each leaving child inert as its leave starts, so it takes no clicks, which pass to what's beneath it, no
// focus, and isn't read out; the hooks' rows and values the same, given back as their leave turns round.
//
// - PI1: `<Presence inert>`: the leaver is inert through its exit; a click at it lands on what's beneath, its
//   button takes no focus, and the keyboard's Tab passes it by; it goes once its exit lands.
// - PI2: a child with two root elements: both inert.
// - PI3: `createPresenceScope({ inert })`, through `<Presence scope>`.
// - PI4: a `createWards` row with `inert`: inert as it leaves; its item back mid-exit, it's interactive again; an
//   app's own `inert` on another row is kept through the turn.
// - PI5: a `createPresence` value with `inert`: inert as it leaves; back mid-exit, given back.
// - PI6 (guard): with no `inert`, a leaver takes clicks as it did.
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createSignal, flush, For, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { createPresence, createPresenceScope, createRune, createWards, makeWard, Presence } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

// Fades in, and out over 0.4 s: long enough to look at it while it leaves.
const fades = createRune({
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { type: "tween", duration: 0.4, ease: "linear" },
})

const BOX = { position: "absolute", left: "0px", top: "0px", width: "120px", height: "60px" } as const

/** The middle of `el`, in the viewport. */
const middle = (el: Element): readonly [number, number] => {
  const r = el.getBoundingClientRect()
  return [r.left + r.width / 2, r.top + r.height / 2]
}

/** What a click at `el`'s middle would land on now. */
const hitAt = (el: Element): Element | null => document.elementFromPoint(...middle(el))

/** A leaving panel over a button beneath it, under `presence` with its options. */
const Panel = () => {
  const panel = createWard(fades)
  return (
    <div data-panel {...panel.with({ style: BOX })}>
      <button data-inside>inside</button>
    </div>
  )
}

describe("<Presence inert> (#1109)", () => {
  it("PI1: the leaver is inert through its exit: a click lands beneath it, and its button takes no focus", async () => {
    const [open, setOpen] = createSignal(true)
    const { host, unmount } = mount(() => (
      <>
        <div style={{ position: "relative", height: "100px" }}>
          <button data-beneath style={BOX}>
            beneath
          </button>
          <Presence inert>
            <Show when={open()}>
              <Panel />
            </Show>
          </Presence>
        </div>
        <button data-after>after</button>
      </>
    ))
    const panel = () => host.querySelector<HTMLElement>("[data-panel]")
    await until(() => panel() !== null && opacityOf(panel()!) >= 0.99, 2000, "shown")
    const leaving = panel()!
    expect(leaving.contains(hitAt(leaving)), "shown: the click is the panel's").toBe(true)
    setOpen(false)
    flush()
    expect(leaving.isConnected, "retained as it leaves").toBe(true)
    expect(leaving.inert, "inert as its leave starts").toBe(true)
    expect(hitAt(leaving), "the click passes to what's beneath").toBe(host.querySelector("[data-beneath]"))
    const inside = leaving.querySelector<HTMLButtonElement>("[data-inside]")!
    inside.focus()
    expect(document.activeElement, "its button takes no focus").not.toBe(inside)
    host.querySelector<HTMLElement>("[data-beneath]")!.focus()
    await commands.realKey("press", "Tab")
    expect(document.activeElement, "the Tab passes it by").toBe(host.querySelector("[data-after]"))
    await until(() => !leaving.isConnected, 2000, "gone once its exit lands")
    unmount()
  })

  it("PI2: a child with two root elements: both inert", async () => {
    const [open, setOpen] = createSignal(true)
    const Two = () => {
      const a = createWard(fades)
      const b = createWard(fades)
      return (
        <>
          <div data-a {...a} />
          <div data-b {...b} />
        </>
      )
    }
    const { host, unmount } = mount(() => (
      <Presence inert>
        <Show when={open()}>
          <Two />
        </Show>
      </Presence>
    ))
    await until(() => host.querySelector<HTMLElement>("[data-b]") !== null && opacityOf(host.querySelector<HTMLElement>("[data-b]")!) >= 0.99, 2000, "shown")
    const a = host.querySelector<HTMLElement>("[data-a]")!
    const b = host.querySelector<HTMLElement>("[data-b]")!
    setOpen(false)
    flush()
    expect([a.inert, b.inert], "both roots").toEqual([true, true])
    unmount()
  })

  it("PI3: createPresenceScope({ inert }) through <Presence scope>", async () => {
    const [open, setOpen] = createSignal(true)
    const Scoped = () => {
      const scope = createPresenceScope({ inert: true })
      return (
        <Presence scope={scope}>
          <Show when={open()}>
            <Panel />
          </Show>
        </Presence>
      )
    }
    const { host, unmount } = mount(() => <Scoped />)
    const panel = () => host.querySelector<HTMLElement>("[data-panel]")
    await until(() => panel() !== null && opacityOf(panel()!) >= 0.99, 2000, "shown")
    const leaving = panel()!
    setOpen(false)
    flush()
    expect(leaving.inert, "inert as it leaves").toBe(true)
    unmount()
  })

  it("PI4: a createWards row with inert: inert as it leaves, given back as its item returns; an app's own kept", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const List = () => {
      const rows = createWards({ each: items, key: (item) => item, inert: true }, fades)
      return (
        <ul>
          <For each={rows()}>{(row) => <li data-row={row.item} inert={row.item === "b"} {...row} />}</For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => <List />)
    const row = (key: string) => host.querySelector<HTMLElement>(`[data-row="${key}"]`)
    await until(() => row("a") !== null && opacityOf(row("a")!) >= 0.99, 2000, "shown")
    const a = row("a")!
    const b = row("b")!
    expect([a.inert, b.inert], "b inert by the app").toEqual([false, true])
    setItems([])
    flush()
    await until(() => a.inert && opacityOf(a) < 0.95, 2000, "a inert as it leaves")
    expect(b.inert, "b too").toBe(true)
    setItems(["a", "b"])
    flush()
    await until(() => opacityOf(a) >= 0.99, 2000, "back")
    expect(a.isConnected, "the same row, turned round").toBe(true)
    expect([a.inert, b.inert], "a given back; b the app's still").toEqual([false, true])
    unmount()
  })

  it("PI5: a createPresence value with inert: inert as it leaves", async () => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = () => {
      const panel = createWard(fades)
      const shown = createPresence(panel, { value: tab, inert: true })
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <section data-tab {...panel}>
              {name}
            </section>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => <Tabs />)
    const panel = () => host.querySelector<HTMLElement>("[data-tab]")
    await until(() => panel() !== null && opacityOf(panel()!) >= 0.99, 2000, "shown")
    const leaving = panel()!
    setTab(undefined)
    flush()
    await until(() => leaving.inert && opacityOf(leaving) < 0.95, 2000, "inert as it leaves")
    setTab("a")
    flush()
    await until(() => opacityOf(leaving) >= 0.99, 2000, "back")
    expect(leaving.isConnected, "the same element, turned round").toBe(true)
    expect(leaving.inert, "given back").toBe(false)
    unmount()
  })

  it("PI6 (guard): with no inert, a leaver takes clicks as it did", async () => {
    const [open, setOpen] = createSignal(true)
    const { host, unmount } = mount(() => (
      <div style={{ position: "relative", height: "100px" }}>
        <Presence>
          <Show when={open()}>
            <Panel />
          </Show>
        </Presence>
      </div>
    ))
    const panel = () => host.querySelector<HTMLElement>("[data-panel]")
    await until(() => panel() !== null && opacityOf(panel()!) >= 0.99, 2000, "shown")
    const leaving = panel()!
    setOpen(false)
    flush()
    expect(leaving.inert, "not inert").toBe(false)
    expect(leaving.contains(hitAt(leaving)), "the click is still the panel's").toBe(true)
    unmount()
  })
})
