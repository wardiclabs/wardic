// `<Presence>` on Solid 2 (#209, ADR-0007), as the Solid 1 binding's presence tests pin it, in
// real frames: the leaving child's node is retained and its exit driven before it's removed.
//
// - P1–P3: the Solid 1 binding's (a)–(c): an exit on the retained node, no exit removes at once, a
//   re-entry mounts a fresh node at `initial`.
// - P4: a kept ward's spread under presence exits too, its `exit` from its config.
// - P5: an `exit` changed while the child is alive is the one it runs (the record kept current).
// - P6: `<Presence enter={false}>` holds the child present at its first render; one that
//   enters later animates in (#134, the Solid 1 binding's IF9).
// - P7: a leaving child hands back the twin inside it: the twin crossfades back onto its other twin,
//   and the child stays until the handover ends (#181, the Solid 1 binding's PH1).
// - P8: the presence unmounted mid-close: the child and its twin go at once (PH5).
// - P9: a child re-entering while the last one's exit runs: the old node finishes its exit beside the
//   new one (#277; it was ended at once).
// - P10 (#277): a `<For>`'s items: one removed from the middle exits in its place, a second removed
//   while it exits too, each then gone, in order.
// - P11 (#979): two children leaving, the first's exit variant a resolver that throws: it leaves without
//   its exit, reported, the other's exit runs, and the presence goes on (before, Solid 2's reactivity halted).
// - P12 (#1109): `<Presence inert>`: a leaver handing its twin back stays inert while the crossfade runs.
// - P13 (#1109): so does a leaver that's itself a `layoutId` twin, crossfading onto the one that stays.
import { DomLive } from "@wardic/dom"
import { ward, wardic, WardicProvider } from "@wardic/solid"
import * as Bool from "effect/Boolean"
import { createSignal, flush, For, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { Presence } from "../src/hooks/index.ts"
import { raf, until } from "./browser-helpers.ts"
import { breakableVariants, envWith, errorsNamed, type Logged } from "./report-env.ts"
import { mount } from "./mount.tsx"

const opacityOf = (el: Element | null | undefined): number => Number((el as HTMLElement).style.opacity)
const tracked = (host: HTMLElement): HTMLElement | null => host.querySelector("[data-presence]")

/** `set(value)`, applied now. */
const flushed = <A,>(set: (value: A) => unknown) => (value: A): void => {
  set(value)
  flush()
}

describe("Presence on Solid 2: a single child, a parent-driven exit", () => {
  it("P1: animates the child in, then drives its exit on the retained node before removing it", async () => {
    const [visible, setVisible] = createSignal(true)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Presence>
          <Show when={visible()}>
            <wardic.div data-presence initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              x
            </wardic.div>
          </Show>
        </Presence>
      </WardicProvider>
    ))
    expect(opacityOf(tracked(host))).toBe(0)
    await until(() => opacityOf(tracked(host)) >= 0.99)
    const leaving = tracked(host)!
    flushed(setVisible)(false)
    expect(leaving.isConnected, "retained in the flush that removed it").toBe(true)
    let sawMid = false
    await until(() => {
      if (leaving.isConnected && opacityOf(leaving) > 0.02 && opacityOf(leaving) < 0.95) sawMid = true
      return !leaving.isConnected
    })
    expect(sawMid).toBe(true)
    expect(leaving.isConnected).toBe(false)
    expect(tracked(host)).toBeNull()
  })

  it("P2: with no exit, the child is removed at once", async () => {
    const [visible, setVisible] = createSignal(true)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Presence>
          <Show when={visible()}>
            <wardic.div data-presence initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              x
            </wardic.div>
          </Show>
        </Presence>
      </WardicProvider>
    ))
    const leaving = tracked(host)!
    await until(() => opacityOf(leaving) >= 0.99)
    flushed(setVisible)(false)
    await until(() => !leaving.isConnected)
    expect(leaving.isConnected).toBe(false)
  })

  it("P3: a re-entry mounts a fresh node at initial", async () => {
    const [visible, setVisible] = createSignal(true)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Presence>
          <Show when={visible()}>
            <wardic.div data-presence initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              x
            </wardic.div>
          </Show>
        </Presence>
      </WardicProvider>
    ))
    const first = tracked(host)!
    await until(() => opacityOf(first) >= 0.99)
    flushed(setVisible)(false)
    await until(() => !first.isConnected)
    expect(first.isConnected).toBe(false)
    flushed(setVisible)(true)
    await raf()
    const second = tracked(host)
    expect(second).not.toBe(first)
    expect(opacityOf(second)).toBeLessThan(0.3)
    await until(() => opacityOf(tracked(host)) >= 0.99)
    expect(opacityOf(tracked(host))).toBeCloseTo(1, 1)
  })

  it("P4: a kept ward's spread exits too, its exit from its config", async () => {
    const [visible, setVisible] = createSignal(true)
    const Card = () => {
      const card = ward({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
      return <div data-presence {...card} />
    }
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Presence>
          <Show when={visible()}>
            <Card />
          </Show>
        </Presence>
      </WardicProvider>
    ))
    const leaving = tracked(host)!
    await until(() => opacityOf(leaving) >= 0.99)
    flushed(setVisible)(false)
    let sawMid = false
    await until(() => {
      if (leaving.isConnected && opacityOf(leaving) > 0.02 && opacityOf(leaving) < 0.95) sawMid = true
      return !leaving.isConnected
    })
    expect(sawMid).toBe(true)
    expect(leaving.isConnected).toBe(false)
  })

  it("P5: an exit changed while the child is alive is the one it runs", async () => {
    const [visible, setVisible] = createSignal(true)
    const [far, setFar] = createSignal(false)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Presence>
          <Show when={visible()}>
            <wardic.div data-presence animate={{ x: 0 }} exit={{ x: Bool.match(far(), { onTrue: () => 200, onFalse: () => 20 }) }} transition={{ type: "tween", duration: 0.3 }} />
          </Show>
        </Presence>
      </WardicProvider>
    ))
    const leaving = tracked(host)!
    await raf()
    flushed(setFar)(true)
    flushed(setVisible)(false)
    let furthest = 0
    await until(() => {
      const x = new DOMMatrix(getComputedStyle(leaving).transform).e
      furthest = Math.max(furthest, x)
      return !leaving.isConnected
    })
    expect(furthest, "it ran the exit set after mount").toBeGreaterThan(150)
  })

  it("P6: enter={false} holds the child present at its first render; one that enters later animates in", async () => {
    const [visible, setVisible] = createSignal(true)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Presence enter={false}>
          <Show when={visible()}>
            <wardic.div data-presence initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          </Show>
        </Presence>
      </WardicProvider>
    ))
    expect(opacityOf(tracked(host)), "the first render's child starts at its animate").toBe(1)
    const first = tracked(host)!
    flushed(setVisible)(false)
    await until(() => !first.isConnected)
    flushed(setVisible)(true)
    expect(opacityOf(tracked(host)), "a later one starts at its initial").toBe(0)
    await until(() => opacityOf(tracked(host)) >= 0.99)
    expect(opacityOf(tracked(host))).toBeCloseTo(1, 1)
  })
})

describe("Presence on Solid 2: a re-entry", () => {
  it("P9: a child re-entering while the last one's exit runs: the old node finishes its exit beside the new one (#277)", async () => {
    const [visible, setVisible] = createSignal(true)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <Presence>
          <Show when={visible()}>
            <wardic.div data-presence initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          </Show>
        </Presence>
      </WardicProvider>
    ))
    const first = tracked(host)!
    await until(() => opacityOf(first) >= 0.99)
    flushed(setVisible)(false)
    for (let i = 0; i < 3; i++) await raf()
    expect(first.isConnected, "exiting").toBe(true)
    flushed(setVisible)(true)
    const second = Array.from(host.querySelectorAll("[data-presence]")).find((node) => node !== first)
    expect(second, "the new one enters").toBeDefined()
    expect(first.isConnected, "the old one exits on beside it").toBe(true)
    await until(() => !first.isConnected, 3000)
    expect(first.isConnected).toBe(false)
    expect(second!.isConnected, "the new one stays").toBe(true)
  })
})

describe("Presence on Solid 2: many children (#277)", () => {
  it("P10: a For's items each exit in their place, overlapping, then go in order", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b", "c"])
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <ul>
          <Presence>
            <For each={items()}>
              {(item) => (
                <wardic.li data-item={item} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "tween", duration: 0.15 }}>
                  {item}
                </wardic.li>
              )}
            </For>
          </Presence>
        </ul>
      </WardicProvider>
    ))
    const order = (): Array<string> => Array.from(host.querySelectorAll<HTMLElement>("[data-item]")).map((n) => n.dataset.item!)
    await until(() => Array.from(host.querySelectorAll<HTMLElement>("[data-item]")).every((n) => opacityOf(n) >= 0.99), 2000)
    flushed(setItems)(["a", "c"])
    expect(order(), "b in its place").toEqual(["a", "b", "c"])
    for (let i = 0; i < 3; i++) await raf()
    flushed(setItems)(["c"])
    expect(order(), "a and b both exiting, in order").toEqual(["a", "b", "c"])
    await until(() => order().length === 1, 3000)
    expect(order()).toEqual(["c"])
  })
})

const SPRING = { type: "spring", stiffness: 170, damping: 26 } as const
type Rect = { readonly l: number; readonly t: number; readonly r: number; readonly b: number }
const rectOf = (e: Element): Rect => {
  const r = e.getBoundingClientRect()
  return { l: r.left, t: r.top, r: r.right, b: r.bottom }
}
const apart = (a: Rect, b: Rect): number => Math.max(Math.abs(a.l - b.l), Math.abs(a.t - b.t), Math.abs(a.r - b.r), Math.abs(a.b - b.b))
const settle = async (): Promise<void> => {
  for (let i = 0; i < 90; i++) await raf()
}

/** A thumbnail twin, and under presence a wrapper holding the other, with no exit. */
const twins = (inert = false) => {
  const [open, setOpen] = createSignal(false)
  const [present, setPresent] = createSignal(true)
  const { host } = mount(() => (
    <WardicProvider env={DomLive}>
      <div style={{ position: "relative", height: "520px" }}>
        <wardic.div data-thumb layoutId="t" transition={SPRING} style={{ position: "absolute", left: "20px", top: "300px", width: "60px", height: "40px", background: "teal" }} />
        <Show when={present()}>
          <Presence inert={inert}>
            <Show when={open()}>
              <wardic.div data-wrap transition={SPRING} style={{ position: "absolute", left: "300px", top: "100px", width: "300px", height: "240px", background: "#eee" }}>
                <wardic.div data-big layoutId="t" transition={SPRING} style={{ position: "absolute", left: "50px", top: "40px", width: "200px", height: "150px", background: "orange" }} />
              </wardic.div>
            </Show>
          </Presence>
        </Show>
      </div>
    </WardicProvider>
  ))
  const q = (s: string): Element | null => host.querySelector(s)
  return { open: flushed(setOpen), present: flushed(setPresent), q, thumb: q("[data-thumb]")! }
}

describe("Presence on Solid 2: twins handed back (#181)", () => {
  it("P7: the leaving wrapper's twin crossfades back onto the thumbnail, and the wrapper stays until it has", async () => {
    const m = twins()
    await raf()
    m.open(true)
    await settle()
    const wrap = m.q("[data-wrap]")!
    const big = m.q("[data-big]")!
    m.open(false)
    const seen: Array<{ present: boolean; apart: number; follower: number }> = []
    for (let i = 0; i < 100; i++) {
      await raf()
      seen.push({ present: wrap.isConnected, apart: apart(rectOf(big), rectOf(m.thumb)), follower: Number(getComputedStyle(big).opacity) })
    }
    const showing = seen.filter((s) => s.present && s.follower > 0.01)
    expect(showing.length, "frames the Follower shows").toBeGreaterThan(10)
    expect(Math.max(...showing.map((s) => s.apart)), "the Follower off the thumbnail, px").toBeLessThan(1)
    expect(seen.at(-1)!.present, "the wrapper goes after").toBe(false)
  })

  it("P12: with inert, the wrapper handing its twin back is inert while it stays (#1109)", async () => {
    const m = twins(true)
    await raf()
    m.open(true)
    await settle()
    const wrap = m.q("[data-wrap]")! as HTMLElement
    m.open(false)
    const seen: Array<boolean> = []
    for (let i = 0; i < 30; i++) {
      await raf()
      if (wrap.isConnected) seen.push(wrap.inert)
    }
    expect(seen.length, "it stays a while, the crossfade running").toBeGreaterThan(5)
    expect(seen.every((inert) => inert), "inert all the while").toBe(true)
  })

  it("P13: with inert, a leaver that's itself a twin is inert while it crossfades onto the other (#1109)", async () => {
    const [open, setOpen] = createSignal(false)
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <div style={{ position: "relative", height: "520px" }}>
          <wardic.div data-thumb layoutId="t2" transition={SPRING} style={{ position: "absolute", left: "20px", top: "300px", width: "60px", height: "40px", background: "teal" }} />
          <Presence inert>
            <Show when={open()}>
              <wardic.div data-big layoutId="t2" transition={SPRING} style={{ position: "absolute", left: "300px", top: "100px", width: "200px", height: "150px", background: "orange" }} />
            </Show>
          </Presence>
        </div>
      </WardicProvider>
    ))
    await raf()
    flushed(setOpen)(true)
    await settle()
    const big = host.querySelector("[data-big]")! as HTMLElement
    flushed(setOpen)(false)
    const seen: Array<boolean> = []
    for (let i = 0; i < 30; i++) {
      await raf()
      if (big.isConnected) seen.push(big.inert)
    }
    expect(seen.length, "it stays a while, crossfading").toBeGreaterThan(2)
    expect(seen.every((inert) => inert), "inert all the while").toBe(true)
  })

  it("P8: the presence unmounted mid-close: the wrapper goes at once, and the thumbnail lands", async () => {
    const m = twins()
    await raf()
    m.open(true)
    await settle()
    const wrap = m.q("[data-wrap]")!
    m.open(false)
    for (let i = 0; i < 10; i++) await raf()
    expect(wrap.isConnected, "closing").toBe(true)
    m.present(false)
    expect(wrap.isConnected, "gone with the presence").toBe(false)
    await settle()
    expect(apart(rectOf(m.thumb), { l: 20, t: 300, r: 80, b: 340 }), "the thumbnail landed, px").toBeLessThan(0.5)
  })

  it("P11: the first of two leavers whose exit variant throws leaves without it, reported; the other exits, and the presence goes on (#979)", async () => {
    const logs: Array<Logged> = []
    const reports: Array<string> = []
    const breakable = breakableVariants("gone")
    const [visible, setVisible] = createSignal(true)
    const [next, setNext] = createSignal(false)
    const { host } = mount(() => (
      <WardicProvider env={envWith({ logs, reports })}>
        <Presence>
          <Show when={visible()}>
            <wardic.div data-k="a" variants={breakable.variants} exit="gone" />
            <wardic.div data-k="b" exit={{ opacity: 0 }} transition={{ type: "tween", duration: 0.3 }} />
          </Show>
          <Show when={next()}>
            <wardic.div data-k="c" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ type: "tween", duration: 0.1 }} />
          </Show>
        </Presence>
      </WardicProvider>
    ))
    await raf()
    const b = host.querySelector<HTMLElement>('[data-k="b"]')!
    breakable.break()
    // Before #979, the throw came out of this flush as REACTIVITY_HALTED: a stayed, b went with no exit.
    flushed(setVisible)(false)
    await raf()
    expect(host.querySelector('[data-k="a"]'), "a left at once").toBeNull()
    expect(b.isConnected, "b exiting").toBe(true)
    await until(() => !b.isConnected, 2000)
    // The presence goes on: a child after them enters.
    flushed(setNext)(true)
    await until(() => opacityOf(host.querySelector('[data-k="c"]')) >= 0.99, 2000)
    const failed = errorsNamed(logs, "[WARDIC_CALLBACK_THREW] wardic.presence: an exit variant failed")
    expect(failed).toHaveLength(1)
    expect(failed[0]!.cause).toContain("its variant broke")
    expect(reports).toEqual(["its variant broke"])
  })
})
