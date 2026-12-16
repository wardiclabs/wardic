// A keyed Batch's exits under `<Presence>` (`<AnimatePresence>`, until its export was deleted from Solid 2:
// probe, behaviour-runes, after the scopes round) on Solid 2 (#665, PR 3b, Q46–Q48): Solid 1's
// (`../create-batch-exits.browser.test.tsx`), each member held to a `w.div` with the same exit under its
// own presence, frame for frame, and the presence handle heard.
//
// - CVE1: two items leave in one change: each member's exit, staggered by its rank among the leavers,
//   draws what its `w.div` draws, frame for frame, each element going as its own exit lands; the
//   presence handle's `exiting()` holds through them, and `next("exitComplete")` resolves once both are gone.
// - CVE2: a key back mid-exit: its old element goes at once, and its new one takes the member over, as a
//   keyed `w.div` takes over (#286).
// - CVE2b (#1101): CVE2's key back in a task that runs on for 60 ms, the frame after it late: its member, and
//   c's turned back to its place, move as their wards, frame for frame. A member turned owes its first
//   steps, as a ward's new leg does.
// - CVE3: `initial={false}` starts the first render's members at their targets; `mode="wait"` holds an
//   entering member, unmoved, until the leaver's exit lands; `popLayout` pops the leaver out of the flow;
//   `exit` as a function hears the presence's `custom`.
// - CVE4: members on SVG `<rect>`s (#702, ADR-0048 *Amendment (#702)*): two leave, each staying for its
//   exit, staggered by its rank, and going as it lands; `mode="wait"` holds an entering one off the page,
//   unmoved, until the leaver's exit lands.
// - CVE5 (#979 group I, row 29; ADR-0074 decision 3): an exit function throwing for each leaver of a change:
//   each goes at once, and it's reported once for the change's leavers, again for the next change's.
import { DomLive } from "@wardic/dom"
import * as Bool from "effect/Boolean"
import * as Predicate from "effect/Predicate"
import type { JSX } from "@solidjs/web"
import { createBatch, createPresence, type Presence as PresenceHandle, type PresenceMode, stagger, w, WardicProvider } from "@wardic/solid"
import { createSignal, flush, For, untrack } from "solid-js"
import { describe, expect, it } from "vitest"
import { Presence } from "../src/hooks/index.ts"
import { busy, raf } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { modeProps } from "./presence-modes.ts"
import { envWith, errorsNamed, type Logged } from "./report-env.ts"

const BOX: JSX.CSSProperties = { width: "40px", height: "40px", background: "teal" }
const TWEEN = { type: "tween", duration: 0.3 } as const

const xOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, "matrix(1, 0, 0, 1, 0, 0)")).m41
const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)

/** Whether an element is made and on the page. */
const isOnPage = (el: Element | undefined): boolean => Predicate.isNotUndefined(el) && el.isConnected

/**
 * A keyed Batch of `start`'s items under one `<Presence>`, its handle `presence`, and a `w.div` for
 * each under another, each entering from `opacity: 0` to `x: i * 40, opacity: 1`, leaving to
 * `opacity: 0` on a 0.2 s tween, a member staggered by its rank among the leavers, a ward by `rankOf(id)`.
 */
/** How `mountBoth` mounts its presences: their mode and `initial`. */
interface Mounting {
  readonly mode?: PresenceMode
  readonly initial?: boolean
}

const mountBoth = (start: ReadonlyArray<string>, rankOf: (id: string) => number, mounting: Mounting = {}) => {
  const [items, setItems] = createSignal<ReadonlyArray<string>>(start)
  const members = new Map<string, HTMLDivElement>()
  const wards = new Map<string, HTMLDivElement>()
  let presence!: PresenceHandle
  const Scene = (): JSX.Element => {
    presence = createPresence()
    const list = createBatch({
      each: items,
      key: (id) => id,
      initial: { opacity: 0 },
      animate: (_, i) => ({ x: i * 40, opacity: 1 }),
      exit: { opacity: 0, transition: { type: "tween", duration: 0.2, delay: stagger(0.1) } },
      transition: TWEEN,
    })
    // Its mode and `initial`, as `<Presence>`'s `wait`, `pop` and `enter`.
    const shown = { ...modeProps(mounting.mode), ...Bool.match(mounting.initial === false, { onTrue: () => ({ enter: false as const }), onFalse: () => ({}) }) }
    return (
      <>
        <Presence ref={presence} {...shown}>
          <For each={items()}>{(id) => <div style={BOX} {...list.member(id, { ref: (el) => members.set(id, el as HTMLDivElement) })} />}</For>
        </Presence>
        <Presence {...shown}>
          <For each={items()}>
            {(id, i) => (
              <w.div
                ref={(el: HTMLDivElement) => wards.set(id, el)}
                style={BOX}
                initial={{ opacity: 0 }}
                animate={{ x: i() * 40, opacity: 1 }}
                exit={{ opacity: 0, transition: { type: "tween", duration: 0.2, delay: rankOf(id) * 0.1 } }}
                transition={TWEEN}
                key={id}
              />
            )}
          </For>
        </Presence>
      </>
    )
  }
  mount(() => (
    <WardicProvider env={DomLive}>
      <Scene />
    </WardicProvider>
  ))
  // The list as the test last set it, read outside any tracking.
  return { listed: () => untrack(items), setItems, members, wards, presence: () => presence }
}

/** One frame's reads of each id's member and ward: `x`, `opacity`, and whether it's on the page. */
type Reads = ReadonlyArray<readonly [member: readonly [number, number, boolean], ward: readonly [number, number, boolean]]>

/** `frames` frames of `ids`' members and wards, read after each frame. */
const readsOver = async (frames: number, ids: ReadonlyArray<string>, both: ReturnType<typeof mountBoth>): Promise<ReadonlyArray<Reads>> => {
  const read = (el: Element): readonly [number, number, boolean] => [xOf(el), opacityOf(el), el.isConnected]
  const out: Array<Reads> = []
  for (let f = 0; f < frames; f++) {
    await raf()
    out.push(ids.map((id) => [read(both.members.get(id) as Element), read(both.wards.get(id) as Element)] as const))
  }
  return out
}

/** Each frame's member as its ward: `x` and `opacity` within 1e-6, on the page together. */
const expectSame = (frames: ReadonlyArray<Reads>): void =>
  frames.forEach((reads, f) =>
    reads.forEach(([member, ward], n) => {
      expect(member[2], `frame ${f}, item ${n}: on the page`).toBe(ward[2])
      expect(member[0], `frame ${f}, item ${n}: x`).toBeCloseTo(ward[0], 6)
      expect(member[1], `frame ${f}, item ${n}: opacity`).toBeCloseTo(ward[1], 6)
    }))

describe("a keyed Batch's exits under <Presence> on Solid 2 (#665)", () => {
  it("CVE1: two leave: each exits as its w.div does and goes as its exit lands; the presence handle hears them", async () => {
    const both = mountBoth(["a", "b", "c", "d"], (id) => Number(id === "c"))
    await readsOver(30, ["a", "b", "c", "d"], both)
    const complete = both.presence().next("exitComplete")
    both.setItems(["a", "d"])
    await raf()
    expect(both.presence().exiting()).toBe(true)
    const frames = await readsOver(30, ["a", "b", "c", "d"], both)
    expectSame(frames)
    await expect(complete).resolves.toBeUndefined()
    expect(both.presence().exiting()).toBe(false)
    const goneAt = (n: number): number => frames.findIndex((reads) => !reads[n][0][2])
    expect(goneAt(2)).toBeGreaterThan(goneAt(1))
  })

  it("CVE2: a key back mid-exit: its old element goes at once; its new one takes the member over", async () => {
    const both = mountBoth(["a", "b", "c"], () => 0)
    await readsOver(30, ["a", "b", "c"], both)
    const leaving = { member: both.members.get("b") as Element, ward: both.wards.get("b") as Element }
    both.setItems(["a", "c"])
    await readsOver(6, ["a", "c"], both)
    both.setItems(["a", "b", "c"])
    await raf()
    expect([leaving.member.isConnected, leaving.ward.isConnected]).toEqual([false, false])
    const frames = await readsOver(30, ["a", "b", "c"], both)
    expectSame(frames)
    expect(frames[frames.length - 1].map(([member]) => member[1])).toEqual([1, 1, 1])
  })

  it("CVE2b: a key back mid-exit in a long task: its member, and the one turned beside it, move as their wards, frame for frame (#1101)", async () => {
    const both = mountBoth(["a", "b", "c"], () => 0)
    await readsOver(30, ["a", "b", "c"], both)
    both.setItems(["a", "c"])
    await readsOver(6, ["a", "c"], both)
    // b back and c turned back to its place, in a task that runs on for 60 ms: the frame after it is late.
    both.setItems(["a", "b", "c"])
    flush()
    busy(60)
    expectSame(await readsOver(30, ["a", "b", "c"], both))
  })

  it("CVE3: initial={false}, mode=wait (held, unmoved), popLayout, and an exit function hearing custom", async () => {
    // initial={false}: the first render's members at their targets, as their wards.
    const quiet = mountBoth(["a", "b"], () => 0, { initial: false })
    const first = await readsOver(2, ["a", "b"], quiet)
    expectSame(first)
    expect(first[0].map(([member]) => member[1])).toEqual([1, 1])
    // mode="wait": c held off the page, unmoved, until b's exit lands, then on with its ward.
    const waits = mountBoth(["a", "b"], () => 0, { mode: "wait" })
    await readsOver(30, ["a", "b"], waits)
    waits.setItems(["a", "c"])
    const inlineX = (el: Element | undefined): number => new DOMMatrix((el as HTMLElement).style.transform || "none").m41
    const onPage = (el: Element | undefined): boolean => Bool.and(Predicate.isNotUndefined(el), (el as Element).isConnected)
    const held: Array<readonly [boolean, boolean, number]> = []
    for (let f = 0; f < 24; f++) {
      await raf()
      held.push([onPage(waits.members.get("c")), onPage(waits.wards.get("c")), inlineX(waits.members.get("c"))])
    }
    held.forEach(([member, ward], f) => expect(member, `frame ${f}`).toBe(ward))
    expect([held[0][0], held[held.length - 1][0]]).toEqual([false, true])
    held.filter(([member]) => !member).forEach(([, , x], f) => expect(x, `held frame ${f}`).toBe(0))
    // popLayout: the leaver out of the flow while it exits, as its ward.
    const pops = mountBoth(["a", "b", "c"], () => 0, { mode: "popLayout" })
    await readsOver(30, ["a", "b", "c"], pops)
    pops.setItems(["a", "c"])
    await raf()
    const position = (el: Element | undefined): string => getComputedStyle(el as Element).position
    expect([position(pops.members.get("b")), position(pops.wards.get("b"))]).toEqual(["absolute", "absolute"])
    // An exit function hears the presence's custom.
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b"])
    const heard: Array<readonly [string, number, unknown]> = []
    const members = new Map<string, HTMLDivElement>()
    const Scene = (): JSX.Element => {
      const list = createBatch({
        each: items,
        key: (id) => id,
        animate: (_, i) => ({ x: i * 40 }),
        exit: (id, i, custom) => {
          heard.push([id, i, custom])
          return { x: custom as number }
        },
        transition: { type: "tween", duration: 0.1 },
      })
      return (
        <Presence custom={-50}>
          <For each={items()}>{(id) => <div style={BOX} {...list.member(id, { ref: (el) => members.set(id, el as HTMLDivElement) })} />}</For>
        </Presence>
      )
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    for (let f = 0; f < 20; f++) await raf()
    const b = members.get("b") as Element
    setItems(["a"])
    for (let f = 0; f < 3; f++) await raf()
    expect(xOf(b)).toBeLessThan(40)
    expect(heard).toEqual([["b", 1, -50]])
  })
  it("CVE4: SVG members: two rects leave, staggered, each going as it lands; mode=wait holds an entering one, unmoved", async () => {
    const mountRects = (start: ReadonlyArray<string>, mode: PresenceMode = "sync") => {
      const [items, setItems] = createSignal<ReadonlyArray<string>>(start)
      const rects = new Map<string, SVGRectElement>()
      const Scene = (): JSX.Element => {
        const list = createBatch({
          each: items,
          key: (id) => id,
          initial: { opacity: 0 },
          animate: () => ({ opacity: 1 }),
          exit: { opacity: 0, transition: { type: "tween", duration: 0.3, delay: stagger(0.1) } },
          transition: TWEEN,
        })
        return (
          <svg width="200" height="50">
            <Presence {...modeProps(mode)}>
              <For each={items()}>
                {(id, i) => <rect width="40" height="40" x={i() * 50} {...list.member<SVGRectElement>(id, { ref: (el) => rects.set(id, el) })} />}
              </For>
            </Presence>
          </svg>
        )
      }
      const { unmount } = mount(() => (
        <WardicProvider env={DomLive}>
          <Scene />
        </WardicProvider>
      ))
      return { setItems, rects, unmount }
    }
    const settle = async (n: number): Promise<void> => {
      for (let f = 0; f < n; f++) await raf()
    }

    const leaving = mountRects(["a", "b", "c"])
    await settle(30)
    const b = leaving.rects.get("b") as SVGRectElement
    const c = leaving.rects.get("c") as SVGRectElement
    expect(b).toBeInstanceOf(SVGRectElement)
    leaving.setItems(["a"])
    await raf()
    expect([b.isConnected, c.isConnected], "both stay for their exits").toEqual([true, true])
    let staggered = false
    let bWentFirst = false
    for (let f = 0; f < 60; f++) {
      await raf()
      if (Bool.and(b.isConnected, opacityOf(c) - opacityOf(b) > 0.1)) staggered = true
      if (Bool.and(Bool.not(b.isConnected), c.isConnected)) bWentFirst = true
    }
    expect(staggered, "c's exit starts a rank after b's").toBe(true)
    expect(bWentFirst, "b goes as its own exit lands, before c").toBe(true)
    expect([b.isConnected, c.isConnected]).toEqual([false, false])
    leaving.unmount()

    const waiting = mountRects(["a"], "wait")
    await settle(30)
    const a = waiting.rects.get("a") as SVGRectElement
    waiting.setItems(["b"])
    await settle(3)
    expect(a.isConnected, "a exits").toBe(true)
    expect(isOnPage(waiting.rects.get("b")), "b waits off the page").toBe(false)
    for (let f = 0; f < 60; f++) {
      await raf()
      if (isOnPage(waiting.rects.get("b"))) break
    }
    const held = waiting.rects.get("b") as SVGRectElement
    expect(held.isConnected, "b goes on once a has gone").toBe(true)
    expect(a.isConnected).toBe(false)
    expect(opacityOf(held), "b starts its entrance on the page, not while held").toBeLessThan(0.5)
  })

  it("CVE5 (#979 group I, row 29): an exit function throwing for each leaver of a change: each goes at once, reported once a change", async () => {
    const logs: Array<Logged> = []
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["a", "b", "c", "d", "e"])
    const members = new Map<string, HTMLDivElement>()
    const Scene = (): JSX.Element => {
      const list = createBatch({
        each: items,
        key: (id) => id,
        animate: (_, i) => ({ x: i * 40 }),
        exit: (id) => {
          throw new Error(`${id}'s exit broke`)
        },
        transition: { type: "tween", duration: 0.1 },
      })
      return (
        <Presence>
          <For each={items()}>{(id) => <div style={BOX} {...list.member(id, { ref: (el) => members.set(id, el as HTMLDivElement) })} />}</For>
        </Presence>
      )
    }
    mount(() => (
      <WardicProvider env={envWith({ logs, reports: [] })}>
        <Scene />
      </WardicProvider>
    ))
    const failed = (): number => errorsNamed(logs, "createBatch: a member's exit failed").length
    for (let f = 0; f < 5; f++) await raf()
    // b and c leave in one change.
    setItems(["a", "d", "e"])
    await raf()
    await raf()
    expect(["b", "c"].map((id) => isOnPage(members.get(id))), "gone at once").toEqual([false, false])
    expect(failed(), "once for the change's leavers").toBe(1)
    // d and e leave in the next: its own.
    setItems(["a"])
    await raf()
    await raf()
    expect(["d", "e"].map((id) => isOnPage(members.get(id)))).toEqual([false, false])
    expect(isOnPage(members.get("a")), "the stayer stays").toBe(true)
    expect(failed()).toBe(2)
  })
})
