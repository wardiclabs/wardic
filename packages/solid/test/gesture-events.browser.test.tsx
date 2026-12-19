// A ward's gesture events on Solid 2 (#257, ADR-0046): `next(name)` for Motion's hover, tap and
// drag events, each with the pointer's `point` in the viewport, and `wardRef`, which hands a
// component's ward to its user.
//
// - GX1: `next("hoverStart")` on a ward with no `whileHover` starts the hover recognizer, and
//   resolves at the enter with its point; `next("hoverEnd")` at the leave. Every gesture event below
//   carries the element it was on, `element` (#397).
// - GX2: a press: `pressStart` at the down, `tap` at a release on a child of the element.
// - GX3: a release elsewhere on the page is a `tapCancel`, with where it landed.
// - GX4: a press a drag took over is neither a tap nor a cancel; the drag's end comes.
// - GX5: `dragStart` and `dragEnd`: the pointer's point in the viewport, the offset from the down.
// - GX6: a ward that doesn't drag never has a `dragEnd`: it rejects with an `AbortError` at unmount.
// - GX7: with `whileHover` too, one recognizer serves both: the layer applies and the event comes.
// - GX8: `wardRef` hands the component's ward over, on `wardic.div`, `wardic.create(Component)` and
//   `Reorder.Item`, and isn't an attribute of the element.
// - EA1: `each("dragEnd")` hands over each release in order, and a `break` ends it.
// - EA2: a release while the loop's body runs is missed, as a `next` asked later would miss it.
// - EA3: the loop ends, with no error, when the ward is disposed while it waits.
// - EA4: `each("settled")`: each landing.
// - GX9: `drag` (#273): the drag's start and each move, with Motion's info; not its release.
// - GX10: `dragTransitionEnd` (#273): once the release rests, a free drag's and a layout node's.
// - GX11: Solid 1's gesture callbacks aren't Solid 2's: `wardic.div`'s `onDragStart` is the DOM's own,
//   and a ward's config takes no `onDragStart` (its events are `next(name)`'s).
// - GX12 (#273): `panSessionStart` starts the pan recognizer and resolves at the down; `panStart`,
//   `each("pan")` and `panEnd`, with a drag's info; nothing moves.
// - GX13: a pan that started is a drag for its press: `next("tap")` doesn't resolve (ADR-0047).
// - GX14 (#273): with `dragDirectionLock`, `next("directionLock")` resolves with the axis at the lock,
//   before `dragStart`; nothing before it.
// - GX15 (#273): an element `dragConstraints` and `onMeasureDragConstraints` on a ward.
// - GX16 (#273): `whileInView` applies as the element scrolls into view, with `next("viewportEnter")`
//   and `next("viewportLeave")`, each resolving with `undefined`.
// - GX17 (#273): `whileFocus` at a keyboard's focus.
// - GX18 (#273): `next("viewportEnter")` alone starts the in-view recognizer, on a ward with no `whileInView`.
// - GX19 (#397): `next("hover")` alone starts the hover recognizer: it resolves at the enter, with its
//   point, then at each move over the element; after the leave a move tells nothing.
// - GX20 (#397): at the enter, `hoverStart` is told before `hover`.
// - GX21 (#397): touch never hovers: a finger's enter and moves tell no `hover`.
// - GX22 (#1126): a `wardic.button`'s `whileFocus` at a click's focus that a key then shows, as the browser's
//   `:focus-visible` does, not at the click.
import { DomLive } from "@wardic/dom"
import { Reorder, type Ward, ward, type WardConfig, wardic, WardicProvider } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createSignal, For } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { commands } from "vitest/browser"
import "./browser-commands.ts"
import { CLEAR, raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"
import { centreOf, mouse } from "./real-mouse.ts"

const BOX = { ...CLEAR, width: "60px", height: "60px" } as const

/** Dispatch a mouse pointer event of `type` on `at`, at the viewport point (x, y). */
const pointer = (at: EventTarget, type: string, x: number, y: number, buttons = 0): void => {
  at.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y, buttons, button: 0, bubbles: true }))
}

/** Mount `ui` with a ward made from `config` in a component under the provider. */
const mountCard = (config: WardConfig, ui: (card: Ward) => JSX.Element) => {
  let card!: Ward
  const Card = (): JSX.Element => {
    card = ward(config)
    return ui(card)
  }
  const mounted = mount(() => (
    <WardicProvider env={DomLive}>
      <Card />
    </WardicProvider>
  ))
  return { ...mounted, card }
}

/** Whether `promise` has settled, after `frames` frames. */
const settledWithin = async (promise: Promise<unknown>, frames: number): Promise<boolean> => {
  let done = false
  void promise.then(
    () => (done = true),
    () => (done = true),
  )
  for (let i = 0; i < frames; i++) await raf()
  return done
}

/**
 * Wait for `promise`, re-dispatching `again` each frame until it resolves: a recognizer a `next`
 * starts attaches its listener asynchronously, so the first events can arrive before it listens.
 */
const retrying = async <A,>(promise: Promise<A>, again: () => void): Promise<A> => {
  let value: { readonly v: A } | undefined
  void promise.then((v) => (value = { v }))
  await until(() => {
    if (value === undefined) again()
    return value !== undefined
  }, 2000)
  expect(value, "it resolved").toBeDefined()
  return value!.v
}

describe("a ward's gesture events on Solid 2 (#257)", () => {
  it("GX1: hoverStart starts the hover recognizer and resolves at the enter; hoverEnd at the leave", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const entered = await retrying(card.next("hoverStart"), () => pointer(el, "pointerenter", 130, 140))
    expect(entered).toEqual({ point: { x: 130, y: 140 }, element: el })
    const left = card.next("hoverEnd")
    pointer(el, "pointerleave", 300, 310)
    expect(await left).toEqual({ point: { x: 300, y: 310 }, element: el })
  })

  it("GX2: pressStart at the down, tap at a release on a child of the element", async () => {
    let el!: HTMLElement
    let child!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => (
      <div {...card} ref={[card, (n: HTMLElement) => (el = n)]}>
        <span ref={(n: HTMLElement) => (child = n)}>x</span>
      </div>
    ))
    await raf()
    // The recognizer starts with the first press event asked for; release each attempt that doesn't take.
    const started = await retrying(card.next("pressStart"), () => {
      pointer(el, "pointerdown", 130, 140, 1)
    })
    expect(started).toEqual({ point: { x: 130, y: 140 }, input: "pointer", element: el })
    const tapped = card.next("tap")
    pointer(child, "pointerup", 132, 142)
    expect(await tapped).toEqual({ point: { x: 132, y: 142 }, input: "pointer", element: el })
  })

  it("GX3: a release elsewhere on the page is a tapCancel, with where it landed", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    await retrying(card.next("pressStart"), () => pointer(el, "pointerdown", 130, 140, 1))
    const tapped = card.next("tap")
    const cancelled = card.next("tapCancel")
    pointer(document.body, "pointerup", 400, 20)
    expect(await cancelled).toEqual({ point: { x: 400, y: 20 }, input: "pointer", element: el })
    expect(await settledWithin(tapped, 2), "no tap").toBe(false)
  })

  it("GX4: a press a drag took over is neither a tap nor a cancel; the drag's end comes", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ drag: true, style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    await retrying(card.next("pressStart"), () => pointer(el, "pointerdown", 130, 140, 1))
    const tapped = card.next("tap")
    const cancelled = card.next("tapCancel")
    const ended = card.next("dragEnd")
    pointer(el, "pointermove", 150, 140, 1)
    pointer(el, "pointermove", 170, 140, 1)
    pointer(el, "pointerup", 170, 140)
    await ended
    expect(await settledWithin(tapped, 3), "no tap").toBe(false)
    expect(await settledWithin(cancelled, 0), "no cancel").toBe(false)
  })

  it("GX5: dragStart and dragEnd: the pointer's point in the viewport, the offset from the down", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ drag: true, style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const started = card.next("dragStart")
    const ended = card.next("dragEnd")
    pointer(el, "pointerdown", 130, 140, 1)
    pointer(el, "pointermove", 140, 150, 1)
    pointer(el, "pointermove", 160, 165, 1)
    pointer(document.body, "pointerup", 170, 172)
    const start = await started
    expect(start.point).toEqual({ x: 140, y: 150 })
    expect(start.offset).toEqual({ x: 10, y: 10 })
    // At the release, past the last move: the end, not a move.
    const end = await ended
    expect(end.point).toEqual({ x: 170, y: 172 })
    expect(end.offset).toEqual({ x: 40, y: 32 })
    expect(Object.keys(end).sort()).toEqual(["delta", "element", "endedBy", "offset", "point", "velocity"])
    expect(end.endedBy, "let go (#1042)").toBe("release")
    expect(end.element, "the element dragged (#397)").toBe(el)
  })

  it("GX6: a ward that doesn't drag never has a dragEnd: it rejects with an AbortError at unmount", async () => {
    const { card, unmount } = mountCard({ style: BOX }, (card) => <div {...card} />)
    await raf()
    const ended = card.next("dragEnd")
    expect(await settledWithin(ended, 3)).toBe(false)
    unmount()
    const reason = await ended.then(
      () => "resolved",
      (error: unknown) => (error as DOMException).name,
    )
    expect(reason).toBe("AbortError")
  })

  it("GX7: with whileHover too, one recognizer serves both: the layer applies and the event comes", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ initial: { opacity: 0.2 }, animate: { opacity: 0.2 }, whileHover: { opacity: 1 }, transition: { type: "tween", duration: 0.1 }, style: BOX }, (card) => (
      <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />
    ))
    await raf()
    await retrying(card.next("hoverStart"), () => pointer(el, "pointerenter", 130, 140))
    expect((await card.next("settled")).gestures.hover).toBe(true)
    expect(Number(el.style.opacity)).toBe(1)
  })

  it("GX8: wardRef hands the component's ward over, on wardic.div, wardic.create and Reorder.Item", async () => {
    const wards: Record<string, Ward> = {}
    const Plain = (props: { readonly ref?: JSX.Ref<HTMLDivElement>; readonly style?: JSX.CSSProperties | string }): JSX.Element => <div ref={props.ref} style={props.style} />
    const Created = wardic.create(Plain)
    const [values, setValues] = createSignal<ReadonlyArray<string>>(["a"])
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.div data-at="div" wardRef={(w) => (wards.div = w)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ type: "tween", duration: 0.1 }} style={BOX} />
        <Created wardRef={(w) => (wards.created = w)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ type: "tween", duration: 0.1 }} />
        <Reorder.Group values={values()} onReorder={setValues}>
          <For each={values()}>{(value) => <Reorder.Item value={value} data-at="item" wardRef={(w) => (wards.item = w)} />}</For>
        </Reorder.Group>
      </WardicProvider>
    ))
    expect(Object.keys(wards).sort()).toEqual(["created", "div", "item"])
    // Their entrances, landing through the wards handed over.
    const [div, created] = await Promise.all([wards.div!.next("settled"), wards.created!.next("settled")])
    expect(div.target).toEqual({ opacity: 1 })
    expect(created.target).toEqual({ opacity: 1 })
    expect(typeof wards.item!.settled).toBe("function")
    for (const at of ["div", "item"]) expect(host.querySelector(`[data-at="${at}"]`)!.hasAttribute("wardref"), at).toBe(false)
  })
})

/** A drag of `el` from (x, y) by `dx`, released on the page. */
const dragBy = (el: HTMLElement, x: number, y: number, dx: number): void => {
  pointer(el, "pointerdown", x, y, 1)
  pointer(el, "pointermove", x + dx / 2, y, 1)
  pointer(el, "pointermove", x + dx, y, 1)
  pointer(document.body, "pointerup", x + dx, y)
}

describe("a ward's events as an async iterable (#257): card.each(name)", () => {
  it("EA1: each release in order, and a break ends it", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ drag: "x", dragSnapToOrigin: true, style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const seen: Array<number> = []
    const loop = (async () => {
      for await (const release of card.each("dragEnd")) {
        seen.push(release.offset.x)
        if (seen.length === 2) break
      }
    })()
    await raf()
    dragBy(el, 130, 140, 30)
    await raf()
    dragBy(el, 130, 140, -50)
    await loop
    expect(seen).toEqual([30, -50])
    // Broken out of: a later release isn't taken, and nothing waits on.
    dragBy(el, 130, 140, 70)
    await raf()
    expect(seen).toEqual([30, -50])
  })

  it("EA2: a release while the loop's body runs is missed", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ drag: "x", dragSnapToOrigin: true, style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const seen: Array<number> = []
    let release!: () => void
    const busy = new Promise<void>((resolve) => (release = resolve))
    const loop = (async () => {
      for await (const r of card.each("dragEnd")) {
        seen.push(r.offset.x)
        if (seen.length === 1) await busy
        if (seen.length === 2) break
      }
    })()
    await raf()
    dragBy(el, 130, 140, 30)
    await raf()
    // The body is busy: this one is missed.
    dragBy(el, 130, 140, 40)
    await raf()
    release()
    await raf()
    dragBy(el, 130, 140, 50)
    await loop
    expect(seen).toEqual([30, 50])
  })

  it("EA3: the loop ends, with no error, when the ward is disposed while it waits", async () => {
    const { card, unmount } = mountCard({ drag: true, style: BOX }, (card) => <div {...card} />)
    await raf()
    let ended = "no"
    const loop = (async () => {
      for await (const _release of card.each("dragEnd")) ended = "a release"
      ended = "ended"
    })()
    await raf()
    unmount()
    await loop
    expect(ended).toBe("ended")
  })

  it("EA4: each(\"settled\"): each landing", async () => {
    const [to, setTo] = createSignal(0.5)
    const { card } = mountCard({ initial: { opacity: 0 }, animate: () => ({ opacity: to() }), transition: { type: "tween", duration: 0.05 }, style: BOX }, (card) => <div {...card} />)
    const landed: Array<unknown> = []
    const loop = (async () => {
      for await (const landing of card.each("settled")) {
        landed.push(landing.target.opacity)
        if (landed.length === 2) break
        setTo(1)
      }
    })()
    await loop
    expect(landed).toEqual([0.5, 1])
  })
})

describe("a drag's moves and its release's rest on Solid 2 (#273)", () => {
  it("GX9: drag at the drag's start and each move, with Motion's info; not at its release", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ drag: "x", style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const seen: Array<string> = []
    const loop = (async () => {
      for await (const moved of card.each("drag")) {
        seen.push(`${moved.point.x} off ${moved.offset.x}`)
        if (seen.length === 3) break
      }
    })()
    await raf()
    pointer(el, "pointerdown", 130, 140, 1)
    for (const x of [150, 170, 190]) {
      pointer(el, "pointermove", x, 140, 1)
      await raf()
    }
    await loop
    expect(seen).toEqual(["150 off 20", "170 off 40", "190 off 60"])
    const after = card.next("drag")
    pointer(document.body, "pointerup", 190, 140)
    expect(await settledWithin(after, 3), "not at the release").toBe(false)
  })

  it("GX10: dragTransitionEnd once the release rests, a free drag's and a layout node's", async () => {
    for (const layout of [false, true]) {
      let el!: HTMLElement
      const { card, unmount } = mountCard({ layout, drag: "x", dragSnapToOrigin: true, style: BOX }, (card) => (
        <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />
      ))
      for (let i = 0; i < 3; i++) await raf()
      const home = el.getBoundingClientRect().left
      const rested = card.next("dragTransitionEnd")
      dragBy(el, 130, 140, 60)
      expect(await settledWithin(rested, 2), `layout ${layout}: still flying`).toBe(false)
      expect(await rested).toBeUndefined()
      expect(Math.abs(el.getBoundingClientRect().left - home), `layout ${layout}: home when told`).toBeLessThan(0.5)
      unmount()
    }
  })

  it("GX11: wardic.div's onDragStart is the DOM's own; a ward's config takes no onDragStart", async () => {
    const seen: Array<string> = []
    const { host } = mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.div data-at="native" onDragStart={(event: DragEvent) => seen.push(event.type)} style={BOX} />
      </WardicProvider>
    ))
    host.querySelector("[data-at=native]")!.dispatchEvent(new DragEvent("dragstart", { bubbles: true }))
    expect(seen).toEqual(["dragstart"])
    // @ts-expect-error Solid 2 hears a drag's start with `next("dragStart")`, not a callback.
    const config: WardConfig = { drag: true, onDragStart: () => {} }
    expect(config.drag).toBe(true)
  })
})

describe("a ward's pan on Solid 2 (#273)", () => {
  it("GX12: panSessionStart starts the recognizer and resolves at the down; panStart, each(\"pan\") and panEnd", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const session = await retrying(card.next("panSessionStart"), () => {
      pointer(el, "pointerdown", 130, 140, 1)
      pointer(document.body, "pointerup", 130, 140)
    })
    expect(session).toEqual({ point: { x: 130, y: 140 }, element: el })
    const started = card.next("panStart")
    const ended = card.next("panEnd")
    const pans: Array<number> = []
    const loop = (async () => {
      for await (const moved of card.each("pan")) {
        pans.push(moved.offset.x)
        if (pans.length === 2) break
      }
    })()
    await raf()
    const top = el.getBoundingClientRect().top
    pointer(el, "pointerdown", 130, 140, 1)
    pointer(el, "pointermove", 150, 140, 1)
    await raf()
    pointer(el, "pointermove", 170, 140, 1)
    await loop
    pointer(document.body, "pointerup", 175, 140)
    expect((await started).offset).toEqual({ x: 20, y: 0 })
    expect(pans).toEqual([20, 40])
    const end = await ended
    expect(end.point).toEqual({ x: 175, y: 140 })
    expect(end.offset).toEqual({ x: 45, y: 0 })
    expect(el.getBoundingClientRect().top, "a pan moves nothing").toBe(top)
  })

  it("GX13: a pan that started is a drag for its press: next(\"tap\") doesn't resolve", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    await retrying(card.next("panSessionStart"), () => {
      pointer(el, "pointerdown", 130, 140, 1)
      pointer(document.body, "pointerup", 130, 140)
    })
    await retrying(card.next("pressStart"), () => {
      pointer(el, "pointerdown", 130, 140, 1)
      pointer(el, "pointerup", 130, 140)
    })
    const tapped = card.next("tap")
    const cancelled = card.next("tapCancel")
    const ended = card.next("panEnd")
    pointer(el, "pointerdown", 130, 140, 1)
    pointer(el, "pointermove", 150, 140, 1)
    pointer(el, "pointerup", 150, 140)
    await ended
    expect(await settledWithin(tapped, 3), "no tap").toBe(false)
    expect(await settledWithin(cancelled, 0), "no cancel").toBe(false)
    // A press with no pan still taps.
    pointer(el, "pointerdown", 130, 140, 1)
    pointer(el, "pointerup", 130, 140)
    expect(await tapped).toEqual({ point: { x: 130, y: 140 }, input: "pointer", element: el })
  })
})

describe("a ward's direction lock on Solid 2 (#273)", () => {
  it("GX14: next(\"directionLock\") at the lock, before dragStart; nothing before it", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ drag: true, dragDirectionLock: true, style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const order: Array<string> = []
    void card.next("directionLock").then((axis) => order.push(`lock ${axis}`))
    void card.next("dragStart").then((info) => order.push(`start ${info.offset.x},${info.offset.y}`))
    pointer(el, "pointerdown", 130, 140, 1)
    pointer(el, "pointermove", 136, 142, 1)
    await raf()
    expect(order, "6 px: not locked").toEqual([])
    pointer(el, "pointermove", 150, 144, 1)
    await raf()
    pointer(document.body, "pointerup", 150, 144)
    expect(order).toEqual(["lock x", "start 20,0"])
  })
})

describe("a ward's element constraints on Solid 2 (#273)", () => {
  it("GX15: dragConstraints takes the container's accessor, and onMeasureDragConstraints its box", async () => {
    let frame!: HTMLElement
    const measured: Array<unknown> = []
    let el!: HTMLElement
    mountCard(
      {
        drag: "x",
        dragConstraints: () => frame,
        onMeasureDragConstraints: (box) => {
          measured.push(box)
          return { ...box, right: box.right - 20 }
        },
        dragElastic: 0,
        dragMomentum: false,
        style: { width: "60px", height: "60px" },
      },
      (card) => (
        <div ref={(n: HTMLElement) => (frame = n)} style={{ position: "absolute", top: "120px", left: "120px", width: "260px", height: "60px" }}>
          <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />
        </div>
      ),
    )
    await raf()
    pointer(el, "pointerdown", 150, 150, 1)
    pointer(el, "pointermove", 250, 150, 1)
    pointer(el, "pointermove", 450, 150, 1)
    pointer(document.body, "pointerup", 450, 150)
    for (let i = 0; i < 3; i++) await raf()
    expect(measured[0]).toEqual({ left: 0, right: 200, top: 0, bottom: 0 })
    expect(Math.round(el.getBoundingClientRect().right), "20 px short of the frame's right").toBe(Math.round(frame.getBoundingClientRect().right) - 20)
  })
})

describe("a ward's in-view and focus layers on Solid 2 (#273)", () => {
  afterEach(() => window.scrollTo(0, 0))

  it("GX16: whileInView as it scrolls into view, with next(\"viewportEnter\") and next(\"viewportLeave\")", async () => {
    let el!: HTMLElement
    const { card } = mountCard(
      { initial: { opacity: 0.2 }, animate: { opacity: 0.2 }, whileInView: { opacity: 1 }, transition: { type: "tween", duration: 0.05 }, style: { width: "100px", height: "100px", position: "absolute", top: "2000px" } },
      (card) => (
        <div style={{ position: "relative", height: "4000px" }}>
          <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />
        </div>
      ),
    )
    for (let i = 0; i < 5; i++) await raf()
    expect(Number(el.style.opacity), "out of view").toBe(0.2)
    const entered = card.next("viewportEnter")
    window.scrollTo(0, 1900)
    expect(await entered).toBeUndefined()
    await until(() => Number(el.style.opacity) === 1, 2000)
    expect(Number(el.style.opacity), "in view").toBe(1)
    const left = card.next("viewportLeave")
    window.scrollTo(0, 0)
    expect(await left).toBeUndefined()
  })

  it("GX17: whileFocus at a keyboard's focus", async () => {
    let el!: HTMLElement
    mountCard(
      { initial: { opacity: 0.2 }, animate: { opacity: 0.2 }, whileFocus: { opacity: 1 }, transition: { type: "tween", duration: 0.05 }, style: BOX },
      (card) => <button {...card} ref={[card, (n: HTMLElement) => (el = n)]} />,
    )
    for (let i = 0; i < 3; i++) await raf()
    for (let i = 0; i < 5; i++) {
      if (document.activeElement === el) break
      await commands.realKey("press", "Tab")
    }
    expect(document.activeElement, "focused by the keyboard").toBe(el)
    await until(() => Number(el.style.opacity) === 1, 2000)
    expect(Number(el.style.opacity)).toBe(1)
  })

  it("GX18: next(\"viewportEnter\") alone starts the in-view recognizer", async () => {
    const { card } = mountCard({ style: { width: "100px", height: "100px", position: "absolute", top: "2000px" } }, (card) => (
      <div style={{ position: "relative", height: "4000px" }}>
        <div {...card} />
      </div>
    ))
    for (let i = 0; i < 3; i++) await raf()
    const entered = card.next("viewportEnter")
    for (let i = 0; i < 3; i++) await raf()
    window.scrollTo(0, 1900)
    expect(await settledWithin(entered, 30), "entered").toBe(true)
  })

  it("GX19: next(\"hover\") alone starts the recognizer, and resolves at the enter, then at each move; none after the leave", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    const entered = await retrying(card.next("hover"), () => pointer(el, "pointerenter", 130, 140))
    expect(entered, "its start, at the enter's point").toEqual({ point: { x: 130, y: 140 }, element: el })
    const moved = card.next("hover")
    pointer(el, "pointermove", 150, 145)
    expect(await moved, "a move over it").toEqual({ point: { x: 150, y: 145 }, element: el })
    pointer(el, "pointerleave", 300, 310)
    const after = card.next("hover")
    // It moves on elsewhere: a move on the card itself would mean the pointer is back over it.
    pointer(document.body, "pointermove", 300, 320)
    expect(await settledWithin(after, 10), "nothing once it left").toBe(false)
  })

  it("GX20: at the enter, hoverStart is told before hover", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    // Both recognizer wants first, so one enter is heard by both waits.
    await retrying(card.next("hoverStart"), () => pointer(el, "pointerenter", 130, 140))
    pointer(el, "pointerleave", 300, 310)
    const order: Array<string> = []
    const start = card.next("hoverStart").then(() => order.push("hoverStart"))
    const hover = card.next("hover").then(() => order.push("hover"))
    pointer(el, "pointerenter", 131, 141)
    await Promise.all([start, hover])
    expect(order).toEqual(["hoverStart", "hover"])
  })

  it("GX21: touch never hovers: a finger's enter and moves tell no hover", async () => {
    let el!: HTMLElement
    const { card } = mountCard({ style: BOX }, (card) => <div {...card} ref={[card, (n: HTMLElement) => (el = n)]} />)
    await raf()
    // The recognizer started, by a mouse's hover come and gone.
    await retrying(card.next("hoverStart"), () => pointer(el, "pointerenter", 130, 140))
    pointer(el, "pointerleave", 300, 310)
    const touched = card.next("hover")
    const finger = (type: string, x: number, y: number): void => {
      el.dispatchEvent(new PointerEvent(type, { pointerId: 2, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, buttons: 1, bubbles: true }))
    }
    finger("pointerenter", 130, 140)
    finger("pointermove", 140, 145)
    expect(await settledWithin(touched, 10), "a finger hovers nothing").toBe(false)
  })

  it("GX22: a wardic.button's whileFocus at a click's focus that a key then shows", async () => {
    let el!: HTMLElement
    const { unmount } = mount(() => (
      <WardicProvider env={DomLive}>
        <wardic.button
          ref={(n: HTMLButtonElement) => (el = n)}
          initial={{ opacity: 0.2 }}
          animate={{ opacity: 0.2 }}
          whileFocus={{ opacity: 1 }}
          transition={{ type: "tween", duration: 0.05 }}
          // Hit by the real mouse: not `CLEAR`'s.
          style={{ width: "60px", height: "60px" }}
        />
      </WardicProvider>
    ))
    for (let i = 0; i < 3; i++) await raf()
    await mouse.down(centreOf(el))
    await mouse.up(centreOf(el))
    expect(document.activeElement, "focused by the click").toBe(el)
    for (let i = 0; i < 6; i++) await raf()
    expect(Number(el.style.opacity), "a click's focus doesn't show").toBe(0.2)
    await commands.realKey("press", "a")
    expect(el.matches(":focus-visible"), "the browser shows it after a key").toBe(true)
    await until(() => Number(el.style.opacity) === 1, 2000, "whileFocus at the key")
    unmount()
  })
})
