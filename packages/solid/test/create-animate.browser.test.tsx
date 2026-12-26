// `createAnimate()` on Solid 2 (#433, Motion's `useAnimate`): the Solid 1 binding's, its scope with
// `settled()` (#433's Q8).
//
// - CV1: `scope.settled()` is `undefined` before a landing and not pending; pending while an animation
//   is in flight; the last to land once none is (in an object: the controls are awaitable, which an
//   async value would wait on); one stopped ends its flight without landing.
// - CV2: a selector inside the scope animates plain elements; on a ward's element the call takes its
//   keys until the ward's own target for them changes.
// - CV3: the scope's owner's cleanup stops its animations where they are.
// - CV4: a sequence (#433's PR 2): its Segments in order, a function Segment's callback told each
//   frame, `scope.settled()` pending until it lands, then holding it.
// - CV5: a plain element runs on its target's own transition, and its Transition end hides it once it
//   lands, already hidden when the controls are told (#896).
// - CV6: on a ward's element a Transition end's key follows the ward until it's set, is then the call's
//   until the ward's own target for it changes, and a cancel puts it back (#896).
// - CV7: a ward's own target taking one of the call's keys back drops the call's Transition end (#896),
//   and the call ends without landing (#951).
// - CV8: a call a later one takes a key from ends without landing once its other keys land: `idle`, never
//   resolved, `scope.settled()` no longer waiting on it, `scope.animations` without it (#951).
// - CV9: a ward's own target changing to the value a call's leg is heading for carries the leg: the call
//   has lost it, and ends without landing (#951).
// - CV10: a seek before that call's end, its carried leg ended, takes that key back, and the call lands,
//   the ward settling too (#951).
// - CV11: `ended` resolves at any end, with whether it landed: at `complete()`, `cancel()` and `stop()`
//   (#955).
// - CV12: a call begun from a ward's element's `ref`, before the ward mounts, runs on under it, and a later
//   call takes its key (#1128).
// - CV13 (#1152, Q14): a call running through a `wardic.div` as its exit starts ends there, without landing, and
//   the exit draws its key from where it is.
// - CV14 (#1152): a ward a child puts on its parent's element, ended with the child, leaves the element where it
//   drew it, and a call on the element starts there, not from 0.
// - CV15 (#1153): a ward a child puts on its parent's element after a call moved it keeps the call's transform
//   keys, its own `initial` drawn beside them.
// - CV16 (#1153): a ward a child puts on its parent's element after another child's ward ended keeps the
//   transform keys that one left.
import { DomLive } from "@wardic/dom"
import * as Bool from "effect/Boolean"
import type { JSX } from "@solidjs/web"
import { createAnimate, ward, wardic, type WardicAnimate, type WardicAnimationScope, type WardicPlaybackControls, WardicProvider } from "@wardic/solid"
import { createSignal, isPending, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { Presence } from "../src/hooks/index.ts"
import { raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const BOX: JSX.CSSProperties = { width: "40px", height: "40px", background: "teal" }

const matrixOf = (el: Element): DOMMatrix => new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, "matrix(1, 0, 0, 1, 0, 0)"))
const xOf = (el: Element): number => matrixOf(el).m41
const yOf = (el: Element): number => matrixOf(el).m42
const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)
const displayOf = (el: Element): string => getComputedStyle(el).display
const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await raf()
}
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement

/** Mount `children` under a scope: its scope and its `animate`. */
const mountScope = (children: () => JSX.Element): { readonly scope: WardicAnimationScope; readonly animate: WardicAnimate } => {
  let scope!: WardicAnimationScope
  let animate!: WardicAnimate
  const Scene = (): JSX.Element => {
    ;[scope, animate] = createAnimate()
    return <div ref={scope}>{children()}</div>
  }
  mount(() => (
    <WardicProvider env={DomLive}>
      <Scene />
    </WardicProvider>
  ))
  return { scope, animate }
}

describe("createAnimate on Solid 2 (#433)", () => {
  it("CV1: scope.settled() is pending while one is in flight, and the last to land after", async () => {
    const { scope, animate } = mountScope(() => (
      <>
        <div id="p" style={BOX} />
        <div id="q" style={BOX} />
      </>
    ))
    await frames(2)
    expect(scope.settled(), "nothing landed").toBeUndefined()
    expect(isPending(() => scope.settled()), "nor pending").toBe(false)
    const first = animate(byId("p"), { x: 60 }, { duration: 0.3 })
    await frames(3)
    expect(isPending(() => scope.settled()), "in flight").toBe(true)
    await first
    await frames(2)
    expect(isPending(() => scope.settled())).toBe(false)
    expect(scope.settled()?.animation, "the last to land").toBe(first)
    const stopped = animate(byId("q"), { x: 60 }, { duration: 2 })
    await frames(3)
    expect(isPending(() => scope.settled())).toBe(true)
    stopped.stop()
    await frames(2)
    expect(isPending(() => scope.settled()), "a stop ends its flight").toBe(false)
    expect(scope.settled()?.animation, "without landing").toBe(first)
  })

  it("CV2: a selector animates the scope's plain elements; a ward's keys are the call's until its own target changes", async () => {
    const [x, setX] = createSignal(0)
    const [opacity, setOpacity] = createSignal(1)
    const Card = (): JSX.Element => {
      const card = ward({ animate: () => ({ x: x(), opacity: opacity() }), transition: { duration: 0.1 }, style: BOX })
      return <div id="w" {...card} ref={card} />
    }
    const { animate } = mountScope(() => (
      <>
        <li class="i" id="a" />
        <li class="i" id="b" />
        <Card />
      </>
    ))
    await frames(4)
    await animate(".i", { opacity: 0.25 }, { duration: 0.1 })
    expect(opacityOf(byId("a"))).toBeCloseTo(0.25, 2)
    expect(opacityOf(byId("b"))).toBeCloseTo(0.25, 2)
    const w = byId("w")
    await animate(w, { x: 100 }, { duration: 0.1 })
    setOpacity(0.5)
    await until(() => opacityOf(w) < 0.51)
    await frames(3)
    expect(opacityOf(w)).toBeLessThan(0.51)
    expect(xOf(w), "x stays where the call left it").toBeCloseTo(100, 0)
    setX(30)
    await until(() => Math.abs(xOf(w) - 30) < 0.5)
    expect(xOf(w), "its own target taken back").toBeCloseTo(30, 0)
  })

  it("CV3: the scope's owner's cleanup stops its animations where they are", async () => {
    const [shown, setShown] = createSignal(true)
    let animate!: WardicAnimate
    let p!: HTMLElement
    const Owner = (): JSX.Element => {
      ;[, animate] = createAnimate()
      return null
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <div ref={(n: HTMLElement) => (p = n)} style={BOX} />
        <Show when={shown()}>
          <Owner />
        </Show>
      </WardicProvider>
    ))
    await frames(2)
    animate(p, { x: 100 }, { duration: 1, ease: "linear" })
    await frames(10)
    setShown(false)
    await raf()
    const at = xOf(p)
    await frames(8)
    expect(xOf(p), "stopped where it was").toBeCloseTo(at, 3)
    expect(at).toBeLessThan(90)
  })

  it("CV4: a sequence runs its Segments in order, and scope.settled() holds it once it lands", async () => {
    const { scope, animate } = mountScope(() => (
      <>
        <div id="p" style={BOX} />
        <div id="q" style={BOX} />
      </>
    ))
    await frames(2)
    // Read before: its first read is never pending (CV1).
    expect(scope.settled()).toBeUndefined()
    const p = byId("p")
    const q = byId("q")
    const heard: Array<number> = []
    const sequence = animate([
      [p, { x: 60 }, { duration: 0.3, ease: "linear" }],
      [q, { x: 60 }, { duration: 0.3, ease: "linear" }],
      [(value: number) => heard.push(value), { duration: 0.2, at: "<" }],
    ])
    await until(() => xOf(p) > 10)
    expect(isPending(() => scope.settled()), "in flight").toBe(true)
    expect(xOf(q), "q waits for p").toBeCloseTo(0, 3)
    await until(() => xOf(q) > 10)
    expect(xOf(p)).toBeCloseTo(60, 0)
    await sequence
    await frames(2)
    expect(xOf(q)).toBeCloseTo(60, 0)
    expect(heard.at(-1), "the callback's end").toBe(1)
    expect(isPending(() => scope.settled())).toBe(false)
    expect(scope.settled()?.animation, "the sequence landed").toBe(sequence)
  })

  it("CV5: a plain element runs on its target's own transition, and its Transition end hides it as it lands", async () => {
    const { animate } = mountScope(() => <div id="p" style={BOX} />)
    await frames(2)
    const p = byId("p")
    const fade = animate(p, { opacity: 0, transition: { duration: 0.4, ease: "linear" }, transitionEnd: { display: "none" } })
    const start = performance.now()
    await until(() => performance.now() - start >= 200)
    // Half way on its own 0.4 s linear tween, where the Default transition's 0.3 s has nearly landed.
    expect(opacityOf(p)).toBeGreaterThan(0.3)
    expect(displayOf(p)).toBe("block")
    await fade
    expect(displayOf(p), "hidden when the controls are told").toBe("none")
    expect(opacityOf(p)).toBe(0)
  })

  it("CV6: a ward's Transition end key is the ward's until it's set, then the call's until the ward's own target for it changes", async () => {
    const [target, setTarget] = createSignal<Record<string, number | string>>({ opacity: 1 })
    const Card = (): JSX.Element => {
      const card = ward({ animate: target, transition: { duration: 0.1 }, style: BOX })
      return <div id="w" {...card} ref={card} />
    }
    const { animate } = mountScope(() => <Card />)
    await frames(4)
    const w = byId("w")
    const hide = { opacity: 0, transition: { duration: 0.4, ease: "linear" }, transitionEnd: { display: "none" } } as const
    const fade = animate(w, hide)
    await frames(3)
    // Not the call's yet: the ward's own target for it is drawn mid-flight.
    setTarget({ opacity: 1, display: "flex" })
    await until(() => displayOf(w) === "flex", 4000, "the ward's display mid-flight")
    expect(opacityOf(w), "the call's opacity runs on").toBeLessThan(1)
    await fade
    expect(displayOf(w)).toBe("none")
    // A cancel puts it back as the ward had it, and the opacity where the call started it.
    fade.cancel()
    await frames(2)
    expect(displayOf(w)).toBe("flex")
    expect(opacityOf(w)).toBeCloseTo(1, 2)
    await animate(w, { ...hide, transition: { duration: 0.1 } })
    expect(displayOf(w)).toBe("none")
    // A change of another key leaves it the call's; a change of the ward's own target for it takes it back.
    // Its colour, as a transform isn't computed for an element with no box.
    setTarget({ opacity: 1, display: "flex", color: "rgb(255, 0, 0)" })
    await until(() => getComputedStyle(w).color === "rgb(255, 0, 0)", 4000, "the colour landed")
    expect(displayOf(w)).toBe("none")
    setTarget({ opacity: 1, display: "grid", color: "rgb(255, 0, 0)" })
    await until(() => displayOf(w) === "grid", 4000, "the ward's display taken back")
  })

  it("CV7: a ward's own target taking one of the call's keys back drops the call's Transition end", async () => {
    const [target, setTarget] = createSignal<Record<string, number | string>>({ opacity: 1 })
    const Card = (): JSX.Element => {
      const card = ward({ animate: target, transition: { duration: 0.1 }, style: BOX })
      return <div id="w" {...card} ref={card} />
    }
    const { animate } = mountScope(() => <Card />)
    await frames(4)
    const w = byId("w")
    const call = animate(w, { opacity: 0, x: 40, transition: { duration: 0.3, ease: "linear" }, transitionEnd: { display: "none" } })
    let resolved = false
    void call.then(() => {
      resolved = true
    })
    await frames(3)
    setTarget({ opacity: 0.5 })
    // Its x lands; its opacity is the ward's again, so its end never comes.
    await until(() => Math.abs(xOf(w) - 40) < 0.5, 4000, "x at 40")
    await frames(4)
    expect(opacityOf(w)).toBeCloseTo(0.5, 2)
    expect(displayOf(w)).toBe("block")
    // A key taken by the ward's own target: the call ends without landing, as by a later call's (#951).
    expect(call.state).toBe("idle")
    expect(resolved).toBe(false)
  })
  it("CV8: a call a later one takes a key from ends without landing: scope.settled() stops waiting, animations drops it", async () => {
    const { scope, animate } = mountScope(() => <div id="p" style={BOX} />)
    await frames(2)
    // Read once, as CV1's: made reactive at its first read.
    expect(scope.settled()).toBeUndefined()
    const p = byId("p")
    const first = animate(p, { x: 60, opacity: 0.5 }, { duration: 0.3, ease: "linear" })
    let resolved = false
    void first.then(() => {
      resolved = true
    })
    await frames(3)
    expect(isPending(() => scope.settled()), "in flight").toBe(true)
    const later = animate(p, { x: 0 }, { duration: 0.1 })
    await later
    await until(() => first.state === "idle", 4000, "the first call ended")
    await frames(2)
    expect(opacityOf(p)).toBeCloseTo(0.5, 2)
    expect(resolved, "never resolved").toBe(false)
    expect(isPending(() => scope.settled()), "no longer waiting on it").toBe(false)
    expect(scope.settled()?.animation, "the last to land").toBe(later)
    expect(scope.animations).not.toContain(first)
  })
  it("CV9: a ward's own target carrying a call's leg ends the call without landing", async () => {
    const [target, setTarget] = createSignal<Record<string, number | string>>({ opacity: 1 })
    const Card = (): JSX.Element => {
      const card = ward({ animate: target, transition: { duration: 0.1 }, style: BOX })
      return <div id="w" {...card} ref={card} />
    }
    const { animate } = mountScope(() => <Card />)
    await frames(4)
    const w = byId("w")
    const call = animate(w, { x: 40, transition: { duration: 0.3, ease: "linear" } })
    let resolved = false
    void call.then(() => {
      resolved = true
    })
    await frames(3)
    // The ward's own target for x, the call's: its leg runs on, the ward's now.
    setTarget({ opacity: 1, x: 40 })
    await until(() => Math.abs(xOf(w) - 40) < 0.5, 4000, "x at 40")
    await until(() => call.state === "idle", 4000, "the call ended")
    expect(resolved).toBe(false)
  })
  it("CV10: a seek before its end takes a carried leg's key back, and the call lands; the ward lands too", async () => {
    const [target, setTarget] = createSignal<Record<string, number | string>>({ opacity: 1 })
    let card!: ReturnType<typeof ward>
    const Card = (): JSX.Element => {
      card = ward({ animate: target, transition: { duration: 0.1 }, style: BOX })
      return <div id="w" {...card} ref={card} />
    }
    const { animate } = mountScope(() => <Card />)
    await frames(4)
    const w = byId("w")
    // x on a short leg of its own, so the ward carries it alone and it ends; opacity runs on in the call's.
    const call = animate(w, { x: 40, opacity: 0.5, transition: { duration: 0.8, ease: "linear", x: { duration: 0.2, ease: "linear" } } })
    await frames(3)
    setTarget({ opacity: 1, x: 40 })
    await until(() => Math.abs(xOf(w) - 40) < 0.5, 4000, "the carried x landed")
    await frames(2)
    expect(call.state, "its opacity still runs").toBe("running")
    call.time = 0.05
    await call
    expect(call.state).toBe("finished")
    expect(xOf(w)).toBeCloseTo(40, 0)
    await until(() => Bool.not(isPending(() => card.settled())), 4000, "the ward settled")
  })

  it("CV11: ended resolves at any end with whether it landed: true at complete(), false at cancel() and stop(), where finished never resolves (#955)", async () => {
    const { animate } = mountScope(() => (
      <>
        <div id="e1" style={BOX} />
        <div id="e2" style={BOX} />
        <div id="e3" style={BOX} />
      </>
    ))
    await frames(2)
    const completed = animate(byId("e1"), { x: 100 }, { duration: 2, ease: "linear" })
    const cancelled = animate(byId("e2"), { x: 100 }, { duration: 2, ease: "linear" })
    const stopped = animate(byId("e3"), { x: 100 }, { duration: 2, ease: "linear" })
    let finishedAny = false
    void cancelled.then(() => (finishedAny = true))
    void stopped.then(() => (finishedAny = true))
    await frames(4)
    completed.complete()
    cancelled.cancel()
    stopped.stop()
    expect(await Promise.all([completed.ended, cancelled.ended, stopped.ended])).toEqual([{ landed: true }, { landed: false }, { landed: false }])
    await frames(2)
    expect(finishedAny, "finished resolves only at a landing").toBe(false)
  })

  // #1128: a call begun before its element's ward had mounted ran on beside the ward's spine, and a later
  // call landed and then gave way to it again.
  it("CV12: a call begun from a ward's element's ref, before the ward mounts, runs on under it, and a later call takes its key", async () => {
    let early!: WardicPlaybackControls
    let later!: WardicAnimate
    const Card = (): JSX.Element => {
      const card = ward({ style: BOX })
      const [, animate] = createAnimate()
      later = animate
      return <div id="w" {...card} ref={[card, (el: HTMLElement) => void (early = animate(el, { x: 100 }, { type: "tween", duration: 1, ease: "linear" }))]} />
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Card />
      </WardicProvider>
    ))
    const w = byId("w")
    await frames(8)
    expect(xOf(w), "it runs").toBeGreaterThan(5)
    await later(w, { x: -50 }, { duration: 0.1, ease: "linear" })
    await new Promise((resolve) => setTimeout(resolve, 1100))
    expect(xOf(w), "the later call's, held").toBeCloseTo(-50, 0)
    expect(early.state).toBe("idle")
  })

  // #1152 (ADR-0061, *Amendment (#1152)*, Q14): a `wardic.div` comes off its element as its exit starts, and what ran
  // through its spine was handed back, onto a plain spine whose gate entry came after the exit's: it held its key
  // against the exit, and the element never left where the call had it.
  it("CV13: a call running through a ward as its element's exit starts ends there, without landing, and the exit draws its key", async () => {
    const [shown, setShown] = createSignal(true)
    let el!: HTMLElement
    const { animate } = mountScope(() => (
      <Presence>
        <Show when={shown()}>
          <wardic.div ref={(n: HTMLElement) => void (el = n)} initial={{ x: 0 }} exit={{ x: 0, transition: { duration: 0.5, ease: "linear" } }} style={BOX} />
        </Show>
      </Presence>
    ))
    await frames(3)
    const flying = animate(el, { x: 300 }, { duration: 2, ease: "linear" })
    await until(() => xOf(el) > 30)
    const at = xOf(el)
    setShown(false)
    await frames(4)
    expect(xOf(el), "the exit's, back toward 0").toBeLessThan(at)
    expect(await flying.ended).toEqual({ landed: false })
  })

  // #1152 (ADR-0061, *Amendment (#1152)*): once a ward a child had put on its parent's element ended with the child, a
  // call on the element started its transform's keys from 0, not where the ward had left them.
  it("CV14: a ward a child puts on its parent's element, ended with the child, leaves it where it drew it, and a call starts there", async () => {
    const [on, setOn] = createSignal(true)
    let card!: HTMLElement
    const Child = (props: { readonly el: HTMLElement }) => {
      // eslint-disable-next-line solid/reactivity -- a component's body: the ward takes its parent's element once, as it's made
      ward(props.el, { animate: { x: 30 }, transition: { duration: 0.3, ease: "linear" } })
      return null
    }
    const { animate } = mountScope(() => (
      <>
        <div ref={(el: HTMLElement) => void (card = el)} style={BOX} />
        <Show when={on()}>
          <Child el={card} />
        </Show>
      </>
    ))
    await until(() => Math.abs(xOf(card) - 30) < 0.5)
    setOn(false)
    await frames(3)
    expect(xOf(card), "where the ward left it").toBeCloseTo(30, 0)
    void animate(card, { x: 50 }, { duration: 1, ease: "linear" })
    await frames(4)
    expect(xOf(card), "on its way from 30").toBeGreaterThan(29)
    expect(xOf(card), "on its way from 30").toBeLessThan(40)
  })

  // #1153 (ADR-0061, *Amendment (#1153)*): a ward a child put on its parent's element, after a call had moved the
  // element, drew the element's transform with its own keys alone: the call's `x` went back to 0.
  it("CV15: a ward a child puts on its parent's element after a call moved it keeps the call's keys", async () => {
    const [on, setOn] = createSignal(false)
    let card!: HTMLElement
    const Child = (props: { readonly el: HTMLElement }) => {
      // eslint-disable-next-line solid/reactivity -- a component's body: the ward takes its parent's element once, as it's made
      ward(props.el, { initial: { y: 5 } })
      return null
    }
    const { animate } = mountScope(() => (
      <>
        <div ref={(el: HTMLElement) => void (card = el)} style={BOX} />
        <Show when={on()}>
          <Child el={card} />
        </Show>
      </>
    ))
    await animate(card, { x: -50, y: 40 }, { duration: 0.1, ease: "linear" })
    setOn(true)
    await frames(3)
    expect(xOf(card), "the call's x").toBeCloseTo(-50, 0)
    expect(yOf(card), "the ward's initial y").toBeCloseTo(5, 0)
  })

  // #1153 (ADR-0061, *Amendment (#1153)*, Q9): a ward a child put on its parent's element, after another child's
  // ward there had ended, drew the element's transform with its own keys alone: the first ward's `x` went back to 0.
  it("CV16: a ward a child puts on its parent's element after another's ended keeps the keys that one left", async () => {
    const [first, setFirst] = createSignal(true)
    const [second, setSecond] = createSignal(false)
    let card!: HTMLElement
    const First = (props: { readonly el: HTMLElement }) => {
      // eslint-disable-next-line solid/reactivity -- a component's body: the ward takes its parent's element once, as it's made
      ward(props.el, { animate: { x: 30 }, transition: { duration: 0.1, ease: "linear" } })
      return null
    }
    const Second = (props: { readonly el: HTMLElement }) => {
      // eslint-disable-next-line solid/reactivity -- a component's body: the ward takes its parent's element once, as it's made
      ward(props.el, { initial: { y: 5 } })
      return null
    }
    mountScope(() => (
      <>
        <div ref={(el: HTMLElement) => void (card = el)} style={BOX} />
        <Show when={first()}>
          <First el={card} />
        </Show>
        <Show when={second()}>
          <Second el={card} />
        </Show>
      </>
    ))
    await until(() => Math.abs(xOf(card) - 30) < 0.5)
    setFirst(false)
    await frames(3)
    setSecond(true)
    await frames(3)
    expect(xOf(card), "where the first ward left it").toBeCloseTo(30, 0)
    expect(yOf(card), "the second ward's initial y").toBeCloseTo(5, 0)
  })
})
