// A ward as a subject (the 3.0 bar's Q4, Q5 and Q8, the owner's), in a real browser: wherever Wardic takes
// an element to animate, `createAnimate`'s `animate`, a sequence's step and `createScroll`'s `target`, it
// takes a hook ward too, and finds the ward's Subject as the run starts. The ward gains no member and the
// rune no key.
//
// - WS1: `animate(ward, target)` moves the ward's Subject, and awaiting it resolves as it lands.
// - WS2: a key a run moves stays where the run leaves it until the ward's own target for it changes (Q5),
//   and a hover that starts during the run plays over it.
// - WS3: a sequence's step takes a ward, and a `createWards` row, though a ward is a function, which a
//   step's first part otherwise makes a function Segment.
// - WS4: `createScroll`'s `target` takes a ward, its progress the ward's Subject's way through, and follows
//   the ward to another element.
// - WS5: a run on a ward with no Subject yet, its `show` false, starts nothing and resolves at once (Q8), and
//   development reports WARDIC_RUN_WITHOUT_SUBJECT, once for the ward.
// - WS6: a run on a ward that's leaving starts nothing and resolves at once (Q5), unreported, and its exit
//   plays on as before.
// - WS7: a hover on the key a run moves takes the key from the run (Q5's "gestures run over it"), the run
//   ending without landing, and the hover's end goes to the ward's own target, as Motion's does, not back
//   to where the run left it.
// - WS8: a run on a ward that's gone, its element taken off the page by the app, starts nothing and
//   resolves at once (Q5), its old element unmoved, and is WARDIC_RUN_WITHOUT_SUBJECT, as a ward not
//   rendered yet is (Q8).
// - WS9: `createScroll`'s ward target taken off the page holds the progress where it was, however the
//   container scrolls, until its Subject is back (#1081, main's fix merged in); it then follows it.
// - WS10 (the Stage round's Q21): a run on a scene's Subject (an object with an `is…` flag) or a Stage's
//   ward starts nothing and resolves at once, and development reports WARDIC_STAGE_SUBJECT_ON_THE_PAGE,
//   once for each, pointing at the Stage's `animate`.
// - WS11 (#1128): a run begun from the element's `ref`, before its ward mounts, runs on under it, and a later
//   run through the ward takes its key.
// - WS12 (#1152): a ward a child puts on its parent's element, ended with the child, leaves the element where
//   it drew it, and a run on the element starts there, not from 0.
// - WS13 (#1153): a ward a child puts on an element a run has moved keeps what the run landed, its own `initial`
//   over the rest.
import * as InputSource from "@wardic/core/InputSource"
import * as WardicObject from "@wardic/object/WardicObject"
import { createAnimate, createScroll, type Stage, stageWard, type WardicPlaybackControls } from "@wardic/solid"
import { TestInput } from "@wardic/test"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import { type Accessor, createSignal, type DiagnosticEvent, flush, For, OBSERVE, Show } from "solid-js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { commands } from "vitest/browser"
import { createRune, createWard, createWards } from "../src/hooks/index.ts"
import { attachWard, createSceneWard } from "../src/hooks/scene.ts"
import "./browser-commands.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

/** How many times `code` was reported on Solid's channel while `run` ran. */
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

/** The element's translate along x and its scale, as drawn now. */
const matrixOf = (el: Element): DOMMatrix => new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, "matrix(1, 0, 0, 1, 0, 0)"))
const xOf = (el: Element): number => matrixOf(el).m41
const scaleOf = (el: Element): number => matrixOf(el).m11

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const LINEAR = { type: "tween", duration: 0.3, ease: "linear" } as const

afterEach(async () => {
  await commands.realMouse("move", 1, 1)
})

describe("a ward as a subject (the 3.0 bar's Q4)", () => {
  it("WS1: animate(ward, target) moves the ward's Subject, and awaiting it resolves as it lands", async () => {
    let run!: () => PromiseLike<unknown>
    const { host } = mount(() => {
      const card = createWard()
      const [, animate] = createAnimate()
      run = () => animate(card, { x: 100 }, LINEAR)
      return <div {...card}>card</div>
    })
    const card = host.querySelector("div")!
    const started = performance.now()
    const playing = run()
    await new Promise((resolve) => setTimeout(resolve, 150))
    const midway = xOf(card)
    await playing
    expect(midway, "midway").toBeGreaterThan(10)
    expect(midway, "midway").toBeLessThan(90)
    expect(xOf(card), "landed").toBeCloseTo(100, 0)
    expect(performance.now() - started, "resolved as it landed").toBeGreaterThanOrEqual(250)
  })

  it("WS2: a key a run moves stays until the ward's own target for it changes, and a hover during the run plays over it", async () => {
    const [to, setTo] = createSignal(0)
    let run!: () => PromiseLike<unknown>
    await commands.realMouse("move", 1, 1)
    const { host } = mount(() => {
      const card = createWard({ animate: () => ({ x: to() }), whileHover: { scale: 1.2 }, transition: LINEAR })
      const [, animate] = createAnimate()
      run = () => animate(card, { x: 100 }, LINEAR)
      // Wide enough that the pointer stays over it as the run moves it 100px along; sized by its parent,
      // since a `style` beside the spread is the ward's to write.
      return (
        <div style={{ width: "300px", padding: "40px" }}>
          <p {...card}>card</p>
        </div>
      )
    })
    const card = host.querySelector("p")!
    const box = card.getBoundingClientRect()
    const playing = run()
    await wait(100)
    await commands.realMouse("move", box.left + 200, box.top + box.height / 2)
    await playing
    expect(xOf(card), "the run landed").toBeCloseTo(100, 0)
    await wait(400)
    expect(scaleOf(card), "the hover played over the run").toBeCloseTo(1.2, 2)
    expect(xOf(card), "held where the run left it").toBeCloseTo(100, 0)
    setTo(50)
    flush()
    await wait(450)
    expect(xOf(card), "the ward's own target, once it changes").toBeCloseTo(50, 0)
  })

  it("WS3: a sequence's step takes a ward, and a createWards row, one step after the other", async () => {
    let play!: () => PromiseLike<unknown>
    const { host } = mount(() => {
      const title = createWard()
      const rows = createWards(() => ["a", "b"])
      const [, animate] = createAnimate()
      play = () => animate([[title, { x: 50 }, LINEAR], [rows()[1]!, { x: 80 }, LINEAR]])
      return (
        <div>
          <h2 {...title}>Title</h2>
          <ul>
            <For each={rows()}>{(row) => <li {...row}>{row.item}</li>}</For>
          </ul>
        </div>
      )
    })
    const title = host.querySelector("h2")!
    const [a, b] = Array.from(host.querySelectorAll("li"))
    const playing = play()
    await wait(150)
    const titleMidway = xOf(title)
    const bMidway = xOf(b!)
    await playing
    expect(titleMidway, "the title's step, first").toBeGreaterThan(10)
    expect(bMidway, "the row's step waits for it").toBe(0)
    expect(xOf(title), "the title landed").toBeCloseTo(50, 0)
    expect(xOf(b!), "the row landed").toBeCloseTo(80, 0)
    expect(xOf(a!), "the other row, unmoved").toBe(0)
  })

  it("WS4: createScroll's target takes a ward, and follows it to another element", async () => {
    const [first, setFirst] = createSignal(true)
    let progress!: Accessor<number>
    let box!: HTMLDivElement
    mount(() => {
      const card = createWard()
      const { scrollYProgress } = createScroll({ container: () => box, target: card, offset: ["start end", "end start"] })
      progress = scrollYProgress
      return (
        <div ref={box} style={{ height: "200px", overflow: "auto" }}>
          <div style={{ height: "300px" }} />
          <Show when={first()}>
            <p {...card}>first</p>
          </Show>
          <div style={{ height: "600px" }} />
          <Show when={!first()}>
            <p {...card}>second</p>
          </Show>
          <div style={{ height: "300px" }} />
        </div>
      )
    })
    // Scrolls `el`'s middle to the container's: halfway between entering at its foot and leaving at its head.
    const centre = async (el: Element) => {
      const at = el.getBoundingClientRect()
      const frame = box.getBoundingClientRect()
      box.scrollTop += at.top + at.height / 2 - (frame.top + frame.height / 2)
      await wait(150)
    }
    await wait(100)
    await centre(box.querySelector("p")!)
    expect(progress(), "the first element, halfway through").toBeCloseTo(0.5, 1)
    setFirst(false)
    flush()
    await wait(150)
    expect(progress(), "the second, still below the container").toBe(0)
    await centre(box.querySelector("p")!)
    expect(progress(), "the second, halfway through").toBeCloseTo(0.5, 1)
  })

  it("WS5: a run on a ward with no Subject yet starts nothing, resolves at once, and is WARDIC_RUN_WITHOUT_SUBJECT, once for the ward", async () => {
    const code = "WARDIC_RUN_WITHOUT_SUBJECT"
    allowDiagnostic(code, "WS5 makes it on purpose")
    let run!: () => PromiseLike<unknown>
    let took = Number.POSITIVE_INFINITY
    const reported = await codesDuring(code, async () => {
      mount(() => {
        const card = createWard({ show: () => false })
        const [, animate] = createAnimate()
        run = () => animate(card, { x: 100 }, LINEAR)
        return (
          <Show when={card.mounted()}>
            <p {...card}>card</p>
          </Show>
        )
      })
      const started = performance.now()
      await run()
      took = performance.now() - started
      await run()
    })
    expect(took, "resolved at once").toBeLessThan(50)
    expect(reported, "once for the ward").toBe(1)
  })

  it("WS6: a run on a leaving ward starts nothing and resolves at once, unreported, and its exit plays on", async () => {
    const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.4, ease: "linear" } })
    const [open, setOpen] = createSignal(true)
    let run!: () => PromiseLike<unknown>
    let card!: HTMLElement
    let took = Number.POSITIVE_INFINITY
    const reported = await codesDuring("WARDIC_RUN_WITHOUT_SUBJECT", async () => {
      const { host } = mount(() => {
        const ward = createWard({ show: open }, fades)
        const [, animate] = createAnimate()
        run = () => animate(ward, { x: 100 }, LINEAR)
        return (
          <Show when={ward.mounted()}>
            <p {...ward}>card</p>
          </Show>
        )
      })
      card = host.querySelector("p")!
      await until(() => opacityOf(card) >= 0.99, 2000, "the entrance landed")
      setOpen(false)
      flush()
      await wait(100)
      const started = performance.now()
      await run()
      took = performance.now() - started
      await wait(100)
    })
    expect(took, "resolved at once").toBeLessThan(50)
    expect(xOf(card), "nothing moved").toBe(0)
    expect(opacityOf(card), "the exit plays on").toBeGreaterThan(0.2)
    expect(opacityOf(card), "the exit plays on").toBeLessThan(0.8)
    expect(reported, "a leaving ward isn't reported").toBe(0)
  })

  it("WS7: a hover on the run's own key takes it from the run, and its end goes to the ward's own target", async () => {
    let run!: () => WardicPlaybackControls
    await commands.realMouse("move", 1, 1)
    const { host } = mount(() => {
      const card = createWard({ whileHover: { scale: 1.2 }, transition: { type: "tween", duration: 0.2, ease: "linear" } })
      const [, animate] = createAnimate()
      run = () => animate(card, { scale: 1.5 }, { type: "tween", duration: 1, ease: "linear" })
      return (
        <div style={{ width: "300px", padding: "40px" }}>
          <p {...card}>card</p>
        </div>
      )
    })
    const card = host.querySelector("p")!
    const box = card.getBoundingClientRect()
    const playing = run()
    await wait(100)
    await commands.realMouse("move", box.left + box.width / 2, box.top + box.height / 2)
    await wait(350)
    // The run alone would be at about 1.225 by now, and rising.
    expect(scaleOf(card), "the hover's, during the run").toBeCloseTo(1.2, 2)
    expect(await playing.ended, "the hover took the run's key: it ends without landing").toEqual({ landed: false })
    await commands.realMouse("move", 1, 1)
    await wait(350)
    expect(scaleOf(card), "the hover's end goes to the ward's own target, as Motion's").toBeCloseTo(1, 2)
  })

  it("WS8: a run on a gone ward starts nothing, resolves at once, and is WARDIC_RUN_WITHOUT_SUBJECT", async () => {
    const code = "WARDIC_RUN_WITHOUT_SUBJECT"
    allowDiagnostic(code, "WS8 makes it on purpose")
    const [on, setOn] = createSignal(true)
    let run!: () => PromiseLike<unknown>
    let card!: HTMLElement
    let took = Number.POSITIVE_INFINITY
    const reported = await codesDuring(code, async () => {
      const { host } = mount(() => {
        const ward = createWard()
        const [, animate] = createAnimate()
        run = () => animate(ward, { x: 100 }, LINEAR)
        return (
          <Show when={on()}>
            <p {...ward}>card</p>
          </Show>
        )
      })
      card = host.querySelector("p")!
      setOn(false)
      flush()
      const started = performance.now()
      await run()
      took = performance.now() - started
      await wait(100)
    })
    expect(card.isConnected, "the app took it off the page").toBe(false)
    expect(took, "resolved at once").toBeLessThan(50)
    expect(card.style.transform, "its old element unmoved").toBe("")
    expect(reported, "reported, as a ward not rendered yet is").toBe(1)
  })

  it("WS9: createScroll's ward target taken off the page holds the progress, however the container scrolls, until it's back", async () => {
    const [on, setOn] = createSignal(true)
    let progress!: Accessor<number>
    let box!: HTMLDivElement
    mount(() => {
      const card = createWard()
      const { scrollYProgress } = createScroll({ container: () => box, target: card, offset: ["start end", "end start"] })
      progress = scrollYProgress
      return (
        <div ref={box} style={{ height: "200px", overflow: "auto" }}>
          <div style={{ height: "300px" }} />
          <Show when={on()}>
            <p {...card.with({ style: { height: "80px", margin: "0" } })}>card</p>
          </Show>
          <div style={{ height: "900px" }} />
        </div>
      )
    })
    // The card's top at 300px and its foot at 380px: it enters at a scroll of 100, and leaves at 380.
    const scrollTo = async (top: number) => {
      box.scrollTop = top
      await wait(150)
    }
    await wait(100)
    await scrollTo(240)
    expect(progress(), "halfway through").toBeCloseTo(0.5, 1)
    setOn(false)
    flush()
    await wait(150)
    expect(progress(), "held as it leaves").toBeCloseTo(0.5, 1)
    await scrollTo(0)
    expect(progress(), "held, scrolled up").toBeCloseTo(0.5, 1)
    await scrollTo(600)
    expect(progress(), "held, scrolled down").toBeCloseTo(0.5, 1)
    await scrollTo(170)
    setOn(true)
    flush()
    await wait(150)
    expect(progress(), "its Subject back, followed: a quarter through").toBeCloseTo(0.25, 1)
  })

  it("WS10 (the Stage round's Q21): a run on a scene's Subject or a Stage's ward starts nothing and resolves at once, reported once for each", async () => {
    const code = "WARDIC_STAGE_SUBJECT_ON_THE_PAGE"
    allowDiagnostic(code, "WS10 makes it on purpose")
    const box = { isBox: true, x: 0 }
    let runs!: () => ReadonlyArray<WardicPlaybackControls>
    const reported = await codesDuring(code, async () => {
      mount(() => {
        // A scene's ward, attached on its Stage as an Environment's `attach` does it.
        const ward = createSceneWard()
        attachWard(objectStage(), ward, { isBox: true, x: 0 })
        const [, animate] = createAnimate()
        runs = () => [animate(box as never, { x: 100 }, LINEAR), animate(box as never, { x: 50 }, LINEAR), animate([[ward as never, { x: 100 }, LINEAR]])]
        return <div>scene</div>
      })
      const started = performance.now()
      await Promise.all(runs())
      expect(performance.now() - started, "resolved at once").toBeLessThan(150)
    })
    expect(box.x, "nothing moved").toBe(0)
    expect(reported, "once for the box, once for the ward").toBe(2)
  })

  // #1128: begun before the ward mounted its element, a run went on on a spine of its own, which a later run
  // through the ward's never took a key from.
  it("WS11: a run begun from the element's `ref`, before its ward mounts, runs on under it, and a later run takes its key", async () => {
    let early!: WardicPlaybackControls
    let run!: () => PromiseLike<unknown>
    const { host } = mount(() => {
      const card = createWard()
      const [, animate] = createAnimate()
      run = () => animate(card, { x: -50 }, LINEAR)
      return <div {...card} ref={[card, (el: HTMLElement) => void (early = animate(el, { x: 100 }, { type: "tween", duration: 1, ease: "linear" }))]} />
    })
    const card = host.querySelector("div")!
    await wait(150)
    expect(xOf(card), "it runs").toBeGreaterThan(5)
    await run()
    await wait(1100)
    expect(xOf(card), "the later run's, held").toBeCloseTo(-50, 0)
    expect(early.state).toBe("idle")
  })

  // #1152: once a ward a child had put on its parent's element ended with the child, a run on the element started
  // its transform's keys from 0, not where the ward had left them.
  it("WS12: a ward a child puts on its parent's element, ended with the child, leaves it where it drew it, and a run starts there", async () => {
    const [on, setOn] = createSignal(true)
    let card!: HTMLElement
    let animate!: ReturnType<typeof createAnimate>[1]
    const Child = (props: { readonly el: HTMLElement }) => {
      createWard({ subject: () => props.el, animate: { x: 30 }, transition: LINEAR })
      return null
    }
    mount(() => {
      const [, run] = createAnimate()
      animate = run
      return (
        <>
          <div ref={(el: HTMLElement) => void (card = el)} />
          <Show when={on()}>
            <Child el={card} />
          </Show>
        </>
      )
    })
    await wait(450)
    expect(xOf(card), "the ward's").toBeCloseTo(30, 0)
    setOn(false)
    flush()
    await wait(50)
    expect(xOf(card), "where the ward left it").toBeCloseTo(30, 0)
    void animate(card, { x: 50 }, { type: "tween", duration: 1, ease: "linear" })
    await wait(60)
    expect(xOf(card), "on its way from 30").toBeGreaterThan(29)
    expect(xOf(card), "on its way from 30").toBeLessThan(40)
  })

  // #1153: a ward put on an element a run had moved knew nothing of it, and its first transform write dropped the run's
  // `x`.
  it("WS13: a ward a child puts on an element a run has moved keeps what the run landed, its own initial over the rest", async () => {
    const [on, setOn] = createSignal(false)
    let card!: HTMLElement
    let animate!: ReturnType<typeof createAnimate>[1]
    const Child = (props: { readonly el: HTMLElement }) => {
      createWard({ subject: () => props.el, initial: { y: 5 } })
      return null
    }
    mount(() => {
      const [, run] = createAnimate()
      animate = run
      return (
        <>
          <div ref={(el: HTMLElement) => void (card = el)} />
          <Show when={on()}>
            <Child el={card} />
          </Show>
        </>
      )
    })
    await animate(card, { x: -50, y: 40 }, LINEAR)
    expect(xOf(card), "the run's").toBeCloseTo(-50, 0)
    setOn(true)
    flush()
    await wait(100)
    expect(xOf(card), "the run's, kept").toBeCloseTo(-50, 0)
    expect(matrixOf(card).m42, "the ward's initial").toBeCloseTo(5, 0)
  })
})

/** A Stage over `@wardic/object`, as `scene-hooks.stage.test.tsx` makes one: its wards a Stage's, to hand the page. */
const objectStage = (): Stage => {
  const wardic = WardicObject.make()
  const pushed = Effect.runSync(TestInput.pushable())
  const input = Effect.runSync(Effect.scoped(Layer.build(pushed.layer))).pipe(Context.get(InputSource.InputSource))
  const environment = wardic.stageEnvironment
  return {
    isSubject: (value) => Predicate.hasProperty(value, "isBox"),
    ward: stageWard({ ...environment, input }),
    animate: wardic.animate as Stage["animate"],
    frameEffects: environment.frameEffects,
    input,
  }
}
