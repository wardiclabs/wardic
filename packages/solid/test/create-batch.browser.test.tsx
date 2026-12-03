// `createBatch` on Solid 2 (#665, ADR-0070 decisions 10–15 and *Amendment (#665)*): Solid 1's, its
// landings an async value. Its shared work is Solid 1's tests' (`../create-batch.browser.test.tsx`).
//
// - CV1: a batched element draws what a `w.div` with the same props draws, frame by frame, through a
//   change of `animate`.
// - CV2: `settled()` is `undefined` and not pending before anything moves, pending while members move,
//   then the landing, with how many set off; `next("settled")` resolves with it; an unmount stops it.
// - CV3: `when("settled")` tells an effect every landing.
// - CV4: `createAnimate`'s `animate(grid, …)` moves its members on Solid 2 too, each as the same call on a
//   plain element under the same provider moves it, frame for frame: its controls are awaited, and
//   `scope.settled()` is pending while it plays.
// - CV5: `animate(memberEl, …)` moves its Batch keys as `animate(grid.at(i), …)` does, the rest as a
//   plain element's call, paused and sought as one; the Batch holds what it moved, so its next change
//   goes on from there (Q14).
//   The element's own `style`, given before the handle's spread, stays: the handle gives none.
// - CV6: a list of members goes as one Batch call, its stagger counting the members that move, not one
//   already there (Q35).
// - CV6b (#1028): the same moves started in a task that runs on for 60 ms, its frame read late: the Batch's
//   change, which a Playhead drives, leaves the task's time out of its first ticks, as each plain element's
//   animation of its own does, so they still move frame for frame alike.
// - CV7: through an element, a transform the Batch doesn't draw (or `transform` itself), and three stops
//   for its key, are errors naming the key (Q33, Q34).
// - CV8: a sequence of Batch Segments, a value's stops and a function of each member's index, staggered,
//   placed with `at` and repeated, moves each member as the same sequence moves plain elements, frame for
//   frame, paused, sought and played on as one (Q36–Q39).
// - CV9: a Segment of members' elements moves their Batch key in the Batch and the rest as a plain
//   element's; a member named through the Batch and its element is one subject (Q40).
// - CV10: a key the Batch doesn't have and a string, in a Segment of it, and a transform it doesn't draw
//   through a member's element, are errors naming the key.
// - CV11: under a `WardicConfig` whose `transition` comes from a signal, a member draws what a `w.div`
//   draws through each change, the config's change applying to the next: read at each change, in the
//   Batch's effect apply, untracked, where Solid reported the read (STRICT_READ_UNTRACKED).
// - CV12 (#977): an element with no inline style (a foreign namespace's) is refused as a member, naming it,
//   before it's entered, so the Batch's runs go on: its other member still animates.
// - CV13 (#979): a call through members' elements and plain ones whose `delay(i, n)` throws, a later plain
//   one's or a member's, takes nothing, as does a Batch call's: an earlier call on the first plain one runs on
//   and lands, and the scope is left waiting on none of them.
//
// Its misuse errors are the shared work's, and Solid 1's CB7 holds them: one thrown in a Solid 2 render
// halts that root's reactive system for the file's later tests.
import { DomLive } from "@wardic/dom"
import type { JSX } from "@solidjs/web"
import { createAnimate, createBatch, stagger, w, type WardicAnimate, type WardicAnimationScope, WardicConfig, WardicProvider, type WardicTransition } from "@wardic/solid"
import { createEffect, createSignal, For, isPending } from "solid-js"
import { describe, expect, it } from "vitest"
import { busy, raf } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const BOX: JSX.CSSProperties = { width: "40px", height: "40px", background: "teal" }
const SPRING = { type: "spring", stiffness: 210, damping: 20 } as const
const TWEEN = { duration: 0.4 } as const

const xOf = (el: Element): number => new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, "matrix(1, 0, 0, 1, 0, 0)")).m41

/** `frames` frames of each element's `x`, read after each frame: one array per element. */
const xsOver = async (frames: number, elements: ReadonlyArray<Element>): Promise<ReadonlyArray<ReadonlyArray<number>>> => {
  const out = elements.map((): Array<number> => [])
  for (let f = 0; f < frames; f++) {
    await raf()
    elements.forEach((el, n) => out[n].push(xOf(el)))
  }
  return out
}

/** Each frame of `a` within 1e-6 of `b`'s. */
const expectSame = (a: ReadonlyArray<number>, b: ReadonlyArray<number>): void => {
  expect(a.length).toBe(b.length)
  a.forEach((x, f) => expect(x, `frame ${f}`).toBeCloseTo(b[f], 6))
}

describe("createBatch on Solid 2 (#665)", () => {
  it("CV1: a batched element draws what a w.div with the same props draws, frame by frame", async () => {
    const [target, setTarget] = createSignal(100)
    let ward!: HTMLDivElement
    let member!: HTMLDivElement
    const Scene = (): JSX.Element => {
      const grid = createBatch({ count: 1, initial: { x: 0 }, animate: () => ({ x: target() }), transition: SPRING })
      return (
        <>
          <w.div ref={(el: HTMLDivElement) => (ward = el)} style={BOX} initial={{ x: 0 }} animate={{ x: target() }} transition={SPRING} />
          <div style={BOX} {...grid.at(0, { ref: (el) => (member = el as HTMLDivElement) })} />
        </>
      )
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    const there = await xsOver(60, [ward, member])
    expect(there[0].some((x) => x > 1 && x < 99)).toBe(true)
    expectSame(there[1], there[0])
    expect(there[1].at(-1)).toBe(100)
    setTarget(30)
    const back = await xsOver(60, [ward, member])
    expectSame(back[1], back[0])
    expect(back[1].at(-1)).toBe(30)
  })

  it("CV2: settled() is pending while members move, then their landing; next(\"settled\") resolves; unmount stops it", async () => {
    const [target, setTarget] = createSignal(0)
    const members: Array<HTMLDivElement> = []
    let grid!: ReturnType<typeof createBatch>
    const Scene = (): JSX.Element => {
      grid = createBatch({ count: 2, initial: false, animate: (i) => ({ x: target() + i * 10 }), transition: SPRING })
      return <For each={[0, 1]}>{(i) => <div style={BOX} {...grid.at(i, { ref: (el) => (members[i] = el as HTMLDivElement) })} />}</For>
    }
    const { unmount } = mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    await raf()
    await raf()
    expect(grid.settled(), "nothing landed").toBeUndefined()
    expect(isPending(() => grid.settled()), "nor pending").toBe(false)
    const landing = grid.next("settled")
    setTarget(100)
    await raf()
    await raf()
    expect(isPending(() => grid.settled()), "moving").toBe(true)
    await expect(landing).resolves.toEqual({ moved: 2 })
    await raf()
    expect(isPending(() => grid.settled()), "landed").toBe(false)
    expect(grid.settled()).toEqual({ moved: 2 })
    expect(members.map(xOf)).toEqual([100, 110])
    setTarget(0)
    await raf()
    await raf()
    const at = members[0].style.transform
    unmount()
    await raf()
    await raf()
    expect(members[0].style.transform).toBe(at)
  })

  it("CV3: when(\"settled\") tells an effect every landing", async () => {
    const [target, setTarget] = createSignal(0)
    const heard: Array<number> = []
    const Scene = (): JSX.Element => {
      const grid = createBatch({ count: 2, initial: false, animate: (i) => ({ x: target() + i }), transition: SPRING })
      createEffect(grid.when("settled"), (landing) => {
        heard.push(landing.moved)
      })
      return <For each={[0, 1]}>{(i) => <div style={BOX} {...grid.at(i)} />}</For>
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    await raf()
    setTarget(40)
    for (let f = 0; f < 70; f++) await raf()
    setTarget(0)
    for (let f = 0; f < 70; f++) await raf()
    expect(heard).toEqual([2, 2])
  })

  it("CV4: animate(grid, …) moves each member as the same call on a plain element: awaited, scope.settled() pending meanwhile", async () => {
    const members: Array<HTMLDivElement> = []
    const plain: Array<HTMLDivElement> = []
    let grid!: ReturnType<typeof createBatch>
    let scope!: WardicAnimationScope
    let animate!: WardicAnimate
    const Scene = (): JSX.Element => {
      grid = createBatch({ count: 2, initial: false, animate: () => ({ x: 0 }) })
      ;[scope, animate] = createAnimate()
      return (
        <div ref={scope}>
          <For each={[0, 1]}>{(i) => <div style={BOX} {...grid.at(i, { ref: (el) => (members[i] = el as HTMLDivElement) })} />}</For>
          <For each={[0, 1]}>{(i) => <div style={BOX} ref={(el: HTMLDivElement) => (plain[i] = el)} />}</For>
        </div>
      )
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    await raf()
    // Its first read is never pending (a ward's settled() isn't either): read before the call, as CV1 of createAnimate's does.
    expect(scope.settled()).toBeUndefined()
    const controls = animate(grid, { x: (i) => 50 + i * 10 }, SPRING)
    plain.forEach((el, i) => animate(el, { x: 50 + i * 10 }, SPRING))
    const frames = await xsOver(2, [...members, ...plain])
    expect(isPending(() => scope.settled()), "playing").toBe(true)
    const rest = await xsOver(60, [...members, ...plain])
    ;[0, 1].forEach((i) => expectSame([...frames[i], ...rest[i]], [...frames[i + 2], ...rest[i + 2]]))
    await controls
    expect(members.map(xOf)).toEqual([50, 60])
    await raf()
    expect(isPending(() => scope.settled()), "landed").toBe(false)
  })

  /** `count` batched members at `x()` and `count` plain elements under one provider and one scope; the Batch, `animate`, and the elements. */
  const mountBoth = (count: number, x: () => number = () => 0) => {
    const members: Array<HTMLDivElement> = []
    const plain: Array<HTMLDivElement> = []
    let grid!: ReturnType<typeof createBatch>
    let animate!: WardicAnimate
    let scoped!: WardicAnimationScope
    const indices = Array.from({ length: count }, (_, i) => i)
    const Scene = (): JSX.Element => {
      grid = createBatch({ count, initial: false, animate: () => ({ x: x() }) })
      const [scope, made] = createAnimate()
      animate = made
      scoped = scope
      return (
        <div ref={scope}>
          <For each={indices}>{(i) => <div style={BOX} {...grid.at(i, { ref: (el) => (members[i] = el as HTMLDivElement) })} />}</For>
          <For each={indices}>{(i) => <div style={BOX} ref={(el: HTMLDivElement) => (plain[i] = el)} />}</For>
        </div>
      )
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    return { grid: () => grid, animate: () => animate, scope: () => scoped, members, plain }
  }

  it("CV5: animate(memberEl) moves its Batch keys as animate(grid.at(i)), the rest as a plain element's call; the Batch goes on from there", async () => {
    const [target, setTarget] = createSignal(0)
    // eslint-disable-next-line solid/reactivity -- read in createBatch's animate, which tracks it
    const both = mountBoth(2, target)
    await raf()
    const animate = both.animate()
    const tomato = "rgb(255, 99, 71)"
    const split = animate(both.members[0], { x: 60, "background-color": tomato }, TWEEN)
    const batched = animate(both.grid().at(1), { x: 60 }, TWEEN)
    const own = animate(both.plain[0], { "background-color": tomato }, TWEEN)
    const xs = await xsOver(6, [both.members[0], both.members[1]])
    expectSame(xs[0], xs[1])
    expect(getComputedStyle(both.members[0]).backgroundColor).toBe(getComputedStyle(both.plain[0]).backgroundColor)
    // Paused and sought as one.
    ;[split, batched, own].forEach((controls) => {
      controls.pause()
      controls.time = 0.2
    })
    await raf()
    expect(xOf(both.members[0])).toBeCloseTo(xOf(both.members[1]), 6)
    expect(getComputedStyle(both.members[0]).backgroundColor).toBe(getComputedStyle(both.plain[0]).backgroundColor)
    ;[split, batched, own].forEach((controls) => controls.play())
    await split
    setTarget(100)
    const on = await xsOver(50, [both.members[0], both.members[1]])
    expectSame(on[0], on[1])
    expect(on[0][0]).toBeGreaterThan(59)
  })

  it("CV6: a list of members goes as one Batch call, its stagger counting the movers; a plain element keeps its index's", async () => {
    const both = mountBoth(3)
    await raf()
    const animate = both.animate()
    await animate(both.grid().at(2), { x: 80 }, { duration: 0 })
    const delay = stagger(0.05)
    // Members 0 and 1 move, ranks 0 and 1 of 2: member 2 is at 80 already.
    void animate([both.members[0], both.members[2], both.plain[0], both.members[1]], { x: 80 }, { ...SPRING, delay })
    ;[1, 2].forEach((p, rank) => animate(both.plain[p], { x: 80 }, { ...SPRING, delay: delay(rank, 2) }))
    const frames = await xsOver(40, [both.members[0], both.members[1], both.plain[1], both.plain[2]])
    expectSame(frames[0], frames[2])
    expectSame(frames[1], frames[3])
  })

  it("CV6b: the same moves started in a long task: the Batch's and the plain elements' move frame for frame alike (#1028)", async () => {
    const both = mountBoth(3)
    await raf()
    const animate = both.animate()
    await animate(both.grid().at(2), { x: 80 }, { duration: 0 })
    const delay = stagger(0.05)
    void animate([both.members[0], both.members[2], both.plain[0], both.members[1]], { x: 80 }, { ...SPRING, delay })
    ;[1, 2].forEach((p, rank) => animate(both.plain[p], { x: 80 }, { ...SPRING, delay: delay(rank, 2) }))
    busy(60)
    const frames = await xsOver(40, [both.members[0], both.members[1], both.plain[1], both.plain[2]])
    expectSame(frames[0], frames[2])
    expectSame(frames[1], frames[3])
  })

  it("CV7: through an element, a transform the Batch doesn't draw, and three stops for its key, are errors naming the key", async () => {
    const both = mountBoth(1)
    await raf()
    const animate = both.animate()
    expect(() => animate(both.members[0], { rotate: 10 })).toThrow(/"rotate"/)
    expect(() => animate(both.members[0], { transform: "rotate(10deg)" })).toThrow(/"transform"/)
    expect(() => animate(both.members[0], { x: [0, 10, 20] })).toThrow(/"x"/)
  })

  const opacityOf = (el: Element): number => Number(getComputedStyle(el).opacity)

  /** `frames` frames of each of `reads`: one array per read. */
  const readsOver = async (frames: number, reads: ReadonlyArray<() => number>): Promise<ReadonlyArray<ReadonlyArray<number>>> => {
    const out = reads.map((): Array<number> => [])
    for (let f = 0; f < frames; f++) {
      await raf()
      reads.forEach((read, n) => out[n].push(read()))
    }
    return out
  }

  it("CV8: Batch Segments of stops and a function move each member as the same sequence moves plain elements, paused and sought as one", async () => {
    const both = mountBoth(3)
    await raf()
    const animate = both.animate()
    const delay = stagger(0.05)
    const fanned = (i: number): number => 20 + i * 30
    const options = { repeat: 1, repeatType: "mirror" } as const
    let landed = false
    const batched = animate([
      [both.grid(), { x: [0, 100] }, { duration: 0.3 }],
      [both.grid(), { x: (i) => fanned(i) }, { delay, at: "-0.1", ease: "easeInOut" }],
    ], options)
    void batched.then(() => {
      landed = true
    })
    const own = animate([
      [both.plain, { x: [0, 100] }, { duration: 0.3 }],
      ...both.plain.map((el, i) => [el, { x: fanned(i) }, { delay: delay(i, 3), at: 0.2, ease: "easeInOut" }] as const),
    ], options)
    expect(batched.duration).toBeCloseTo(own.duration, 9)
    const frames = await xsOver(20, [...both.members, ...both.plain])
    Array.from({ length: 3 }).forEach((_, i) => expectSame(frames[i], frames[i + 3]))
    batched.pause()
    own.pause()
    batched.time = 0.9
    own.time = 0.9
    batched.play()
    own.play()
    const rest = await xsOver(30, [...both.members, ...both.plain])
    Array.from({ length: 3 }).forEach((_, i) => expectSame(rest[i], rest[i + 3]))
    expect(rest[0].at(-1)).toBeCloseTo(0, 6)
    expect(landed).toBe(true)
  })

  it("CV9: members' elements move their Batch key in the Batch and the rest as a plain element's; one member, one subject", async () => {
    const both = mountBoth(2)
    await raf()
    const animate = both.animate()
    void animate([
      [both.members, { x: 50, opacity: 0.4 }, { duration: 0.3 }],
      [both.grid(), { x: 100 }, { duration: 0.3 }],
      [both.members[0], { x: -20 }, { at: "<", duration: 0.2 }],
    ])
    animate([
      [both.plain, { x: 50, opacity: 0.4 }, { duration: 0.3 }],
      [both.plain, { x: 100 }, { duration: 0.3 }],
      [both.plain[0], { x: -20 }, { at: "<", duration: 0.2 }],
    ])
    const frames = await readsOver(45, [...[...both.members, ...both.plain].map((el) => () => xOf(el)), ...[...both.members, ...both.plain].map((el) => () => opacityOf(el))])
    expectSame(frames[0], frames[2])
    expectSame(frames[1], frames[3])
    expectSame(frames[4], frames[6])
    expectSame(frames[5], frames[7])
    expect([frames[0].at(-1), frames[4].at(-1)]).toEqual([100, 0.4])
  })

  it("CV10: a key the Batch doesn't have, a string, and an undrawn transform through a member's element are errors naming the key", async () => {
    const both = mountBoth(1)
    await raf()
    const animate = both.animate()
    expect(() => animate([[both.grid(), { opacity: 1 }]])).toThrow(/"opacity", which isn't one of its keys \(x\)/)
    expect(() => animate([[both.grid(), { x: "2rem" as never }]])).toThrow(/"x" as "2rem"/)
    expect(() => animate([[both.members[0], { rotate: 10 }]])).toThrow(/"rotate"/)
  })

  it("CV11: under a WardicConfig's transition from a signal, a member draws what a w.div draws through each change", async () => {
    const [target, setTarget] = createSignal(100)
    const [transition, setTransition] = createSignal<WardicTransition>(SPRING)
    let ward!: HTMLDivElement
    let member!: HTMLDivElement
    const Scene = (): JSX.Element => {
      const grid = createBatch({ count: 1, initial: { x: 0 }, animate: () => ({ x: target() }) })
      return (
        <>
          <w.div ref={(el: HTMLDivElement) => (ward = el)} style={BOX} initial={{ x: 0 }} animate={{ x: target() }} />
          <div style={BOX} {...grid.at(0, { ref: (el) => (member = el as HTMLDivElement) })} />
        </>
      )
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <WardicConfig transition={transition()}>
          <Scene />
        </WardicConfig>
      </WardicProvider>
    ))
    const sprung = await xsOver(60, [ward, member])
    expectSame(sprung[1], sprung[0])
    expect(sprung[1].at(-1)).toBe(100)
    setTransition(TWEEN)
    setTarget(30)
    const tweened = await xsOver(40, [ward, member])
    expectSame(tweened[1], tweened[0])
    expect(tweened[1].at(-1)).toBe(30)
  })

  it("CV12: an element with no inline style is refused as a member, naming it, before it's entered: the other member still animates (#977)", async () => {
    const [target, setTarget] = createSignal(0)
    let grid!: ReturnType<typeof createBatch>
    let member!: HTMLDivElement
    const Scene = (): JSX.Element => {
      grid = createBatch({ count: 2, initial: false, animate: () => ({ x: target() }), transition: SPRING })
      return <div style={BOX} {...grid.at(1, { ref: (el) => (member = el as HTMLDivElement) })} />
    }
    mount(() => (
      <WardicProvider env={DomLive}>
        <Scene />
      </WardicProvider>
    ))
    await raf()
    // A foreign namespace's element has no `style`. Given outside a render, as create-batch-drivers' CVD4.
    const foreign = document.createElementNS("https://example.com/wardic", "marker")
    // Typed as one, as a ref given at runtime may be: what the Batch checks is the element itself.
    expect(() => grid.at(0).ref(foreign as unknown as HTMLElement)).toThrow(/a member's element \(marker\) has no inline style/)
    setTarget(30)
    // Before #977, it was entered, and its write ended each of the Batch's runs: the other never moved.
    const xs = await xsOver(60, [member])
    expect(xs[0].at(-1)).toBe(30)
  })

  it("CV13: a call through members' and plain elements whose delay(i, n) throws takes nothing, a plain one's or a member's: an earlier call runs on, and the scope isn't left waiting (#979)", async () => {
    const both = mountBoth(2)
    await raf()
    const animate = both.animate()
    // Its first read is never pending: read before any call, as CV4's.
    expect(both.scope().settled()).toBeUndefined()
    const throwing = (when: (i: number, n: number) => boolean) => (i: number, n: number): number => {
      if (when(i, n)) throw new Error("its delay threw")
      return 0
    }
    const refusals = [
      // The plain elements at indices 0 and 2, a member's between: the later plain one's delay throws.
      { shape: "a later plain element's", target: 60, refuse: () => animate([both.plain[0], both.members[0], both.plain[1]], { x: 10 }, { ...TWEEN, delay: throwing((i) => i === 2) }) },
      // The Batch calls the delay with its movers' count, one: the member's throws, at its first play.
      { shape: "a member's", target: 0, refuse: () => animate([both.plain[0], both.members[0], both.plain[1]], { x: 10 }, { ...TWEEN, delay: throwing((_, n) => n === 1) }) },
      // A call of the Batch alone, the same.
      { shape: "a Batch call's", target: 60, refuse: () => animate(both.grid(), { x: 10 }, { ...TWEEN, delay: throwing((_, n) => n > 0) }) },
    ]
    for (const { shape, target, refuse } of refusals) {
      const earlier = animate(both.plain[0], { x: target }, TWEEN)
      await raf()
      await raf()
      // Before #979, the first plain element's track took x from the earlier call before a delay threw.
      expect(refuse, shape).toThrow(/its delay threw/)
      const xs = await xsOver(40, [both.plain[0]])
      expect.soft(xs[0].at(-1), shape).toBe(target)
      expect.soft(earlier.state, shape).toBe("finished")
    }
    await raf()
    // A refused call ended, as its scope heard: nothing left playing.
    expect(isPending(() => both.scope().settled())).toBe(false)
  })
})
