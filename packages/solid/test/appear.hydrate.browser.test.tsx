// Appear animations on Solid 2, server render to hydration (#209 PR 4a, ADR-0044, ADR-0045): the
// Solid 1 binding's AH cases (`../appear.hydrate.browser.test.tsx`) on `@solidjs/web`. Every frame
// an element draws, from first paint through the Handoff to rest, is Wardic's own machine at that
// frame's time. The head's tags come from the render's `onHead`; a late chunk's Appear `<style>` from
// its head patch, which Solid's `$df` appends to the head when the chunk lands.
//
// - AH1: a spring plays from first paint; the Handoff mid-flight draws the machine before, at and
//   after it; the CSS animation is gone, the element rests at its target, and hydration claimed the
//   server's node (the provider's server-only head registration took no id).
// - AH2: a tween handed off mid-flight, the same.
// - AH3: hydrated after the CSS ended: the element stays at its target; nothing restarts.
// - AH4: never hydrated (JS off): it plays to its end and holds it.
// - AH5: a stagger: each item from its own delay, through the Handoff.
// - AH6: when: "beforeChildren": the child waits for its parent before and after the Handoff.
// - AH7: a loop for ever, handed off in its second cycle.
// - AH8: reduced motion (`"user"`, emulated): the positional key at its target from the first frame,
//   opacity animating.
// - AH9: reduced motion and a stagger: each item's positional key holds its start through its delay,
//   then snaps.
// - AH10 (#245): SVG attributes played as CSS, handed off mid-flight to the engine's attributes.
// - AH11 (#245): a layout card drawn as a layout node from first paint, handed off, its next layout
//   change from its true box.
// - AH12 (#245): a list's items streamed in a late chunk that lands before the JS: each plays its CSS
//   from the chunk's landing, staggered among the late ones, handed off with no step; the chunk's
//   `<style>` is in the head (a head patch), none among the items; a later list update leaves the
//   items in order.
// - AH13 (#257 item 13): a region `<Reveal>` holds (its data first, its chunk landing before the
//   region ahead of it) isn't on the page until its reveal, and its Appear animation plays from then,
//   not from its chunk's arrival: Solid holds the chunk in its inert `<template>`.
// - AH14 (#468): under `skipAnimations`, a ward's card and a staggered list are drawn landed from
//   first paint, before and after hydration, with no frame between.
// - AH15 (#724): a list hydrating reads its page's animations once, one `getAnimations()` on the
//   document, and no element reads its own; each item is taken over from that read.
// - AH16 (#724): elements the server gave no Appear animation (`appear={false}`) read nothing as they
//   hydrate.
// - AH17 (#724): each hydration pass reads its page once: the shell's, and a late chunk's that lands
//   after it, in its own task.
// - AH18 (#724): hydrated in a shadow root that holds its rules, the card is taken over from one read of
//   that root, which a document's read doesn't reach.
// - AH19 (#1004): a card whose x is already at its target, beside a rotate that moves, holds its x through
//   its Appear animation, the Handoff and after; the client's check finds the server's animation its own.
// - AH20 (#1018): a card whose x is at its target, kicked by its spring's velocity, moves from first paint, as
//   the client kicks it; taken over mid-kick, it lands at its target, and the client's check matches.
// - AH21 (#1019): a card on a Path, its x still, starts from its own x, bent off it along the path, and lands
//   there, through the Handoff; the client's check matches.
// - AH22 (#1022): a card whose x and opacity only `initial` sets keeps them where it put them in every frame,
//   before, at and after the Handoff, its y moving; the client's check matches.
// - AH23 (#1026): AH2's tween, handed off by a hydration that runs 80 ms long, so the frame after it runs past
//   the DOM's late line, stays on its Appear animation's time: the Handoff's legs keep the frame timeline's.
import * as Easing from "@wardic/core/Easing"
import * as Frame from "@wardic/core/Frame"
import * as Machine from "@wardic/core/Machine"
import type * as Values from "@wardic/core/Values"
import * as Appear from "@wardic/dom/Appear"
import * as DomDefaultTransition from "@wardic/dom/DomDefaultTransition"
import * as Bool from "effect/Boolean"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as Option from "effect/Option"
import * as References from "effect/References"
import { DomLive } from "@wardic/dom"
import { hydrate, type JSX } from "@solidjs/web"
import { commands } from "vitest/browser"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { countReads, uncounted } from "./appear-reads.ts"
import { A1, A2, A3, A4, A5, A6, A7, A8, A9, A10, A11, A12, A13, A14, R1, R2, setAppearEnv } from "./hydrate-fixtures.tsx"
import "./browser-commands.ts"
import { cleanups, type Drawn, drawnOf, followsMachine, freshHydration, holdFor, machineAt, type Recorded, type Run, runServerRendered, tween } from "./appear-hydrate-harness.ts"

const FILE = "./test/hydrate-fixtures.tsx"

/** Server-render this file's fixture `name`, and hydrate and record it (the shared harness's `run`). */
const run = (name: string, code: () => JSX.Element, options: Parameters<typeof runServerRendered>[3]): Promise<Run> => runServerRendered(FILE, name, code, options)

/** The client's debug logs from here on, for its Handoff's check: the fixtures hydrate under an Environment that keeps them, reset after the test. */
const debugLogs = (): Array<string> => {
  const logs: Array<string> = []
  setAppearEnv(Layer.mergeAll(DomLive, Logger.layer([Logger.map(Logger.formatStructured, (s) => void logs.push(String(s.message)))]), Layer.succeed(References.MinimumLogLevel, "Debug")))
  cleanups.push(() => setAppearEnv(DomLive))
  return logs
}

/** The Handoff checks that found the server's Appear animation sampled from another mount animation than the client's. */
const mismatches = (logs: ReadonlyArray<string>): ReadonlyArray<string> => logs.filter((m) => m.includes("another mount animation"))

/** How many streamed runs this file has made: each one's render id is its own. */
let runs = 0

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  await commands.emulateReducedMotion(false)
})

// The first server render compiles the fixtures' module graph for the server: over 13 s on a cold CI
// runner (#524), past a test's 15 s. Done once here, on the hook's own time.
beforeAll(async () => {
  await commands.serverRender2(FILE, "A1", "warm")
}, 60_000)

/** Run each `<script>` under `root` as the parser would: an `innerHTML` one doesn't. */
const runScripts = (root: ParentNode): void => {
  for (const old of [...root.querySelectorAll("script")]) {
    const script = document.createElement("script")
    script.textContent = old.textContent
    old.replaceWith(script)
  }
}

/**
 * Land a write's `nodes` at the end of the body and run their own scripts, each once, as the parser would:
 * none of the page's others, which a chunk landing after hydration would run again (#724). Returns what
 * it put on the page.
 */
const landNodes = (nodes: ReadonlyArray<Element>): ReadonlyArray<Element> => {
  const placed: Array<Element> = []
  for (const node of nodes) {
    document.body.append(node)
    if (node.tagName !== "SCRIPT") {
      runScripts(node)
      placed.push(node)
      continue
    }
    const script = document.createElement("script")
    script.textContent = node.textContent
    node.replaceWith(script)
    placed.push(script)
  }
  return placed
}

/**
 * Stream `name` (#245): its head and shell on the page, its later writes (a late chunk's
 * `<template>` and the script that places it) landing `chunkAfter` ms later as the stream would,
 * or each at its own time when `chunkAfter` lists them (#257 item 13), and hydration `hydrateAfter`
 * ms after the shell. Each frame finds the `data-k` elements afresh: a chunk's come later.
 */
const runStreamed = async (
  name: string,
  code: () => JSX.Element,
  options: { readonly chunkAfter: number | ReadonlyArray<number>; readonly hydrateAfter: number; readonly forMs: number },
): Promise<Run> => {
  const renderId = `${name}-streamed-${runs++}`
  const { writes, head, script, error } = await commands.serverStream2(FILE, name, renderId)
  if (error !== "") throw new Error(`stream of ${name} failed: ${error}`)
  if ((globalThis as { _$HY?: unknown })._$HY === undefined) {
    const tag = document.createElement("script")
    tag.textContent = /<script[^>]*>([\s\S]*?)<\/script>/.exec(script)?.[1] ?? ""
    document.head.append(tag)
  }
  // A page before its JS has no client fragment handler (`_$HY.f`), so a chunk's `$df` places it and
  // applies its head patch itself. An earlier test's hydration installed one on this shared page;
  // it's put back for this run's own hydration.
  const hy = (globalThis as { _$HY?: Record<string, unknown> })._$HY!
  const clientFragments = hy.f
  delete hy.f
  const restoreFragments = (): void => {
    if (clientFragments !== undefined && hy.f === undefined) hy.f = clientFragments
  }
  cleanups.push(restoreFragments)
  const [shell = "", ...later] = writes
  const holder = document.createElement("div")
  holder.innerHTML = head
  const styles = [...holder.children]
  document.head.append(...styles)
  const host = document.createElement("div")
  host.innerHTML = shell
  document.body.append(host)
  runScripts(host)
  const landed: Array<Element> = []
  let hydrated = false
  let dispose = (): void => {}
  cleanups.push(() => {
    dispose()
    host.remove()
    for (const node of [...styles, ...landed]) node.remove()
    for (const style of document.head.querySelectorAll("style[data-wardic-appear]")) style.remove()
  })
  const landedAt: Array<number> = []
  /** Land `writes`, in order, as the stream would. */
  const land = (writes: ReadonlyArray<string>): void => {
    for (const write of writes) {
      // Stamped with the time of the last frame before it lands (`document.timeline.currentTime`): what it
      // reveals starts in a later frame, at that frame's time, so never before this, however late that frame
      // comes. Not `performance.now()`: a slow runner's frame can carry a time from before the landing, a
      // frame and more (#524, #1181).
      landedAt.push(document.timeline.currentTime as number)
      const box = document.createElement("div")
      box.innerHTML = write
      landed.push(...landNodes([...box.children]))
    }
  }
  // One time for every late write, or one each.
  const times = Bool.match(typeof options.chunkAfter === "number", {
    onTrue: () => later.map(() => options.chunkAfter as number),
    onFalse: () => options.chunkAfter as ReadonlyArray<number>,
  })
  const timers = Bool.match(typeof options.chunkAfter === "number", {
    onTrue: () => [setTimeout(() => land(later), options.chunkAfter as number)],
    onFalse: () => later.map((write, i) => setTimeout(() => land([write]), times[i])),
  })
  cleanups.push(() => timers.forEach(clearTimeout))
  const hydration = setTimeout(() => {
    restoreFragments()
    freshHydration()
    dispose = hydrate(code, host, { renderId })
    hydrated = true
  }, options.hydrateAfter)
  cleanups.push(() => clearTimeout(hydration))
  const startOf: Record<string, number> = {}
  const frames: Array<Recorded> = []
  const begun = performance.now()
  await new Promise<void>((resolve) => {
    const frame = (now: number): void => {
      setTimeout(() => {
        const drawn: Record<string, Drawn> = {}
        // The harness's own reads, uncounted (#724).
        uncounted(() => {
          for (const el of host.querySelectorAll("[data-k]")) {
            const k = (el as HTMLElement).dataset.k!
            Option.map(Appear.find(el), (animation) => {
              if (startOf[k] === undefined && typeof animation.startTime === "number") startOf[k] = animation.startTime
            })
            drawn[k] = drawnOf(el)
          }
        })
        frames.push({ at: now, hydrated, drawn })
      }, 0)
      if (performance.now() - begun < options.forMs) requestAnimationFrame(frame)
      else setTimeout(resolve, 20)
    }
    requestAnimationFrame(frame)
  })
  return { frames, startOf, host, hydratedStyle: {}, claimed: {}, landedAt }
}

/** When a machine settles, stepped as the sampler steps it: 0, then 1/60 s at a time. */
const settledAt = (machine: Machine.Machine<Frame.Frame<Values.Values>>): number => {
  const step = machine.start()
  let frame = step(0)
  let steps = 0
  while (!frame.done) {
    frame = step(Machine.CATCH_UP_DT)
    steps++
  }
  return steps * Machine.CATCH_UP_DT
}

describe("Appear animations on Solid 2, server render to hydration (#48, ADR-0044)", () => {
  // A1's card gives no transition: each key on the DOM's Default transition (ADR-0051), y on Motion's
  // 500 / 25 spring and opacity on its 0.3 s ease, which the server samples as the client runs them.
  const lift = Machine.springValues({ y: 0 }, DomDefaultTransition.transitionFor("y", 0) as Machine.SpringOptions, { from: { y: 40 } })
  const fade = tween({ opacity: 0 }, { opacity: 1 }, DomDefaultTransition.transitionFor("opacity", 1) as Machine.AnimateOptions)
  const card = (s: number) => ({ opacity: machineAt(fade, s).opacity as number, y: machineAt(lift, s).y as number })

  it("AH1: a spring plays from first paint, and the Handoff mid-flight draws the machine before, at and after it", async () => {
    const r = await run("A1", A1, { hydrateAfter: 180, forMs: 1600 })
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.card!.css)
    expect(before.some((f) => f.drawn.card!.opacity > 0.1 && f.drawn.card!.opacity < 0.95), "it moved before hydration").toBe(true)
    expect(followsMachine(r, "card", card), "frames after hydration").toBeGreaterThan(30)
    const last = r.frames.at(-1)!.drawn.card!
    expect(last.css, "the CSS animation is gone").toBe(false)
    expect(r.host.querySelector<HTMLElement>("[data-k=card]")!.style.getPropertyValue("animation")).toBe("")
    expect(last.opacity).toBeCloseTo(1, 2)
    expect(last.y).toBeCloseTo(0, 1)
    expect(r.claimed.card, "hydration claimed the server's node").toBe(true)
  })

  it("AH2: a tween handed off mid-flight", async () => {
    const machine = tween({ opacity: 0, x: 0 }, { opacity: 1, x: 200 }, { ease: Easing.easeOut, duration: 1.2 })
    const r = await run("A3", A3, { hydrateAfter: 400, forMs: 1600 })
    expect(followsMachine(r, "slow", (s) => {
      const v = machineAt(machine, s)
      return { opacity: v.opacity as number, x: v.x as number }
    })).toBeGreaterThan(30)
    expect(r.frames.at(-1)!.drawn.slow!.x).toBeCloseTo(200, 1)
  })

  it("AH3: hydrated after the CSS ended, the element stays at its target", async () => {
    const r = await run("A1", A1, { hydrateAfter: 1300, forMs: 1800 })
    const settled = r.frames.filter((f) => f.at - r.startOf.card! > 1100)
    expect(settled.length).toBeGreaterThan(20)
    for (const f of settled) {
      expect(f.drawn.card!.opacity).toBeCloseTo(1, 2)
      expect(Math.abs(f.drawn.card!.y)).toBeLessThanOrEqual(0.1)
    }
    expect(settled.some((f) => f.hydrated)).toBe(true)
  })

  it("AH4: never hydrated (JS off), it plays to its end and holds it", async () => {
    const r = await run("A1", A1, { forMs: 1400 })
    followsMachine(r, "card", card)
    const last = r.frames.at(-1)!.drawn.card!
    expect(last.opacity).toBeCloseTo(1, 2)
    expect(last.y).toBeCloseTo(0, 1)
  })

  it("AH5: a stagger: each item from its own delay, through the Handoff", async () => {
    const r = await run("A2", A2, { hydrateAfter: 260, forMs: 1300 })
    ;["i0", "i1", "i2"].forEach((k, i) => {
      const machine = tween({ opacity: 0, x: -30 }, { opacity: 1, x: 0 }, { ease: Easing.easeOut, duration: 0.5, delay: 0.12 * i })
      expect(followsMachine(r, k, (s) => {
        const v = machineAt(machine, s)
        return { opacity: v.opacity as number, x: v.x as number }
      }), k).toBeGreaterThan(20)
    })
  })

  it("AH6: when: beforeChildren: the child waits for its parent, before and after the Handoff", async () => {
    const parent = tween({ opacity: 0 }, { opacity: 1 }, { ease: Easing.easeOut, duration: 0.3 })
    // The child starts when the parent's tween settles, stepped in 60 Hz frames as the server samples
    // it: the frame its steps' sum reaches 0.3 s (18 × 1/60 rounds just over; 30 × 1/60 for 0.5 s just under).
    const child = tween({ opacity: 0, y: 20 }, { opacity: 1, y: 0 }, { ease: Easing.easeOut, duration: 0.4, delay: settledAt(parent) })
    const r = await run("A4", A4, { hydrateAfter: 150, forMs: 1200 })
    followsMachine(r, "parent", (s) => ({ opacity: machineAt(parent, s).opacity as number }))
    expect(followsMachine(r, "child", (s) => {
      const v = machineAt(child, s)
      return { opacity: v.opacity as number, y: v.y as number }
    })).toBeGreaterThan(20)
  })

  it("AH7: a loop for ever, handed off in its second cycle", async () => {
    const r = await run("A5", A5, { hydrateAfter: 1000, forMs: 1800 })
    expect(followsMachine(r, "spin", (s) => ({ rotate: ((s % 0.8) / 0.8) * 360 }))).toBeGreaterThan(20)
    expect(r.frames.at(-1)!.drawn.spin!.css, "the engine runs it now").toBe(false)
  })

  it("AH9: reduced motion and a stagger: each item's positional key holds its start through its delay, then snaps", async () => {
    await commands.emulateReducedMotion(true)
    const r = await run("A2", A2, { hydrateAfter: 200, forMs: 1300 })
    ;["i0", "i1", "i2"].forEach((k, i) => {
      const delay = 0.12 * i
      const opacity = tween({ opacity: 0 }, { opacity: 1 }, { ease: Easing.easeOut, duration: 0.5, delay })
      // A display frame near the snap can land on either side of it: those frames don't count.
      const nearSnap = (s: number) => Math.abs(s - delay) < 0.02
      const want = (s: number) => {
        const values: { opacity: number; x?: number } = { opacity: machineAt(opacity, s).opacity as number }
        if (!nearSnap(s)) values.x = [0, -30][Number(s < delay)]!
        return values
      }
      expect(followsMachine(r, k, want), k).toBeGreaterThan(20)
    })
  })

  it("AH8: reduced motion: the positional key at its target from the first frame, opacity animating", async () => {
    await commands.emulateReducedMotion(true)
    const opacity = fade
    const r = await run("A1", A1, { hydrateAfter: 180, forMs: 1400 })
    expect(followsMachine(r, "card", (s) => ({ opacity: machineAt(opacity, s).opacity as number, y: 0 }))).toBeGreaterThan(20)
  })

  it("AH10: SVG attributes played as CSS, handed off mid-flight to the engine's attributes (#245)", async () => {
    const dot = tween({ cx: 10, r: 4, opacity: 0 }, { cx: 90, r: 16, opacity: 1 }, { ease: Easing.easeOut, duration: 1.2 })
    const line = tween({ pathLength: 0 }, { pathLength: 1 }, { ease: Easing.easeOut, duration: 1.2 })
    const r = await run("A6", A6, { hydrateAfter: 450, forMs: 1700 })
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.dot!.css)
    expect(before.some((f) => f.drawn.dot!.cx > 15 && f.drawn.dot!.cx < 85), "it moved before hydration").toBe(true)
    expect(followsMachine(r, "dot", (s) => {
      const v = machineAt(dot, s)
      return { cx: v.cx as number, r: v.r as number, opacity: v.opacity as number }
    })).toBeGreaterThan(30)
    expect(followsMachine(r, "line", (s) => ({ dash: machineAt(line, s).pathLength as number }))).toBeGreaterThan(30)
    const last = r.frames.at(-1)!.drawn
    expect(last.dot!.css, "the CSS animation is gone").toBe(false)
    expect(last.dot!.cx).toBeCloseTo(90, 1)
    const circle = r.host.querySelector("circle")!
    expect(circle.getAttribute("cx"), "the engine writes the attribute").toBe("90")
    expect(r.host.querySelector("path")!.getAttribute("stroke-dasharray")).toBe("1 1")
  })

  it("AH11: a layout card drawn as a layout node from first paint, handed off, its next layout change from its true box (#245)", async () => {
    const card = tween({ opacity: 0, scale: 0.5, y: 30 }, { opacity: 1, scale: 1, y: 0 }, { ease: Easing.easeOut, duration: 1.2 })
    // The layout change, once the entrance has ended: the spacer above grows by 60 px.
    const grow = { afterMs: 1900, act: () => (globalThis as { __a7grow?: () => void }).__a7grow?.() }
    // The client's debug logs, for its Handoff's check.
    const logs = debugLogs()
    const r = await run("A7", A7, { hydrateAfter: 350, forMs: 2700, then: grow })
    // The client starts it from the server's Starting style, its own y on its projection at rest (#363),
    // and its spec is the server's.
    expect(r.hydratedStyle.card, "the Starting style hydration keeps").toBe("translate3d(0px, 30px, 0px) scale(0.5, 0.5)")
    expect(mismatches(logs), "the Handoff matched").toEqual([])
    // Its own y is drawn, on its projection's translate, before and after the Handoff (#363).
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.card!.css)
    expect(before.some((f) => f.drawn.card!.scale > 0.55 && f.drawn.card!.scale < 0.95), "it moved before hydration").toBe(true)
    const start = r.startOf.card!
    const entrance = { ...r, frames: r.frames.filter((f) => f.at - start < 1700) }
    expect(followsMachine(entrance, "card", (s) => {
      const v = machineAt(card, s)
      return { opacity: v.opacity as number, y: v.y as number }
    })).toBeGreaterThan(30)
    // Its scale, through the Handoff to rest.
    for (const f of r.frames.filter((frame) => frame.at >= start && frame.at - start < 1500)) {
      const want = machineAt(card, (f.at - start) / 1000).scale as number
      expect(Math.abs(f.drawn.card!.scale - want), `scale at ${((f.at - start) / 1000).toFixed(3)} s`).toBeLessThanOrEqual(0.006)
    }
    // The layout change: the first frame it draws is where the card was, its true size, then it moves down 60 px.
    const atRest = r.frames.filter((f) => f.at - start > 1400 && f.at - start < 1700)
    expect(atRest.length).toBeGreaterThan(5)
    const rest = atRest.at(-1)!.drawn.card!
    expect(rest.width).toBeCloseTo(40, 0)
    const changed = r.frames.findIndex((f) => f.at - start > 1700 && Math.abs(f.drawn.card!.top - rest.top) > 0.5)
    expect(changed, "it moved").toBeGreaterThan(0)
    const first = r.frames[changed]!.drawn.card!
    expect(first.width, "its true size: no jump to the box the CSS drew at mount").toBeCloseTo(40, 0)
    expect(first.top - rest.top, "from where it was, not jumped").toBeLessThan(15)
    expect(r.frames.at(-1)!.drawn.card!.top - rest.top, "landing 60 px down").toBeGreaterThan(30)
  })

  it("AH12: a list's items streamed in a chunk that lands before the JS: played from the landing, handed off, the chunk's style in the head (#245)", async () => {
    const r = await runStreamed("A8", A8, { chunkAfter: 120, hydrateAfter: 650, forMs: 1500 })
    const items = ["s0", "s1", "s2"]
    for (const k of items) expect(r.startOf[k], `${k} played its CSS`).toBeDefined()
    // Each from its chunk's landing, staggered among the late ones (a fresh mount, decision 5).
    expect(Math.abs(r.startOf.s0! - r.startOf.s2!), "one chunk, one landing").toBeLessThan(20)
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.s0 !== undefined && f.drawn.s0.css)
    expect(before.some((f) => f.drawn.s0!.opacity > 0.1 && f.drawn.s0!.opacity < 0.95), "it moved before hydration").toBe(true)
    items.forEach((k, i) => {
      const machine = tween({ opacity: 0, x: -30 }, { opacity: 1, x: 0 }, { ease: Easing.easeOut, duration: 0.5, delay: 0.12 * i })
      expect(followsMachine(r, k, (s) => {
        const v = machineAt(machine, s)
        return { opacity: v.opacity as number, x: v.x as number }
      }), k).toBeGreaterThan(20)
    })
    // The chunk's style: never among the items, its rules in the head (its head patch).
    const list = r.host.querySelector("[data-k=list]")!
    expect(list.querySelector("style"), "no style among the items").toBeNull()
    expect([...document.head.querySelectorAll("style[data-wardic-appear]")].some((s) => s.textContent!.includes(":root{")), "its rules in the head").toBe(true)
    // A later list update: the items in order, nothing between them.
    ;(globalThis as { __a8add?: () => void }).__a8add!()
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect([...list.children].map((el) => (el as HTMLElement).dataset.k)).toEqual(["s0", "s1", "s2", "s3"])
  })

  it("AH14: under skipAnimations, everything is drawn landed from first paint, and hydration moves nothing (#468)", async () => {
    const r = await run("A10", A10, { hydrateAfter: 200, forMs: 600 })
    expect(r.frames.length).toBeGreaterThan(20)
    for (const f of r.frames) {
      expect(f.drawn.card!.opacity, `card at ${Math.round(f.at)}`).toBeCloseTo(1, 3)
      expect(Math.abs(f.drawn.card!.y)).toBeLessThanOrEqual(0.01)
      for (const key of ["i0", "i1"]) {
        expect(f.drawn[key]!.opacity, `${key} at ${Math.round(f.at)}`).toBeCloseTo(1, 3)
        expect(Math.abs(f.drawn[key]!.x)).toBeLessThanOrEqual(0.01)
      }
    }
    expect(r.frames.some((f) => f.hydrated), "hydrated in the run").toBe(true)
  })

  it("AH13: a region <Reveal> holds plays its Appear animation from its reveal, not its chunk's arrival (#257 item 13)", async () => {
    // The second region's data comes first; its chunk lands at 50 ms and the first region's at 350.
    const r = await runStreamed("A9", A9, { chunkAfter: [50, 350], hydrateAfter: 700, forMs: 1300 })
    const [held = 0, revealed = 0] = r.landedAt ?? []
    expect(r.landedAt, "two late writes, each its region's").toHaveLength(2)
    // Held in the chunk's inert template: not on the page until the first region lands.
    const early = r.frames.filter((f) => f.at > held + 20 && f.at < revealed - 20)
    expect(early.length, "frames between the two landings").toBeGreaterThan(5)
    expect(early.every((f) => f.drawn["fast"] === undefined), "the held element isn't on the page").toBe(true)
    // Its CSS animation starts at the reveal, and plays from 0 to 1, through the Handoff. Its start is the
    // time of the frame that first draws it, after the reveal's landing, so past the last frame before it,
    // which `land` stamps (#1181). Tells the reveal from the chunk's arrival, 300 ms before.
    expect(r.startOf["fast"], "it played its CSS").toBeDefined()
    expect(r.startOf["fast"]!, "from the reveal, not the chunk's arrival").toBeGreaterThan(revealed)
    const shown = r.frames.filter((f) => f.drawn["fast"] !== undefined)
    expect(shown[0]!.drawn["fast"]!.opacity, "its first frame on the page: near its start").toBeLessThan(0.2)
    expect(shown.some((f) => f.drawn["fast"]!.opacity > 0.3 && f.drawn["fast"]!.opacity < 0.8), "it moved on the page").toBe(true)
    expect(shown.at(-1)!.drawn["fast"]!.opacity, "at rest after the Handoff").toBe(1)
    expect(shown.some((f) => f.hydrated), "hydrated while watched").toBe(true)
  })

  it("AH15: a list hydrating reads its page's animations once, and no element its own (#724)", async () => {
    const counting = countReads()
    const r = await run("A2", A2, { hydrateAfter: 200, forMs: 1100 }).finally(counting.stop)
    expect(counting.reads, "one read of the page, at the Handoff").toEqual({ element: 0, document: 1, shadowRoot: 0 })
    // Each taken over from that one read: on its machine through the Handoff, its CSS animation gone.
    ;["i0", "i1", "i2"].forEach((k, i) => {
      const machine = tween({ opacity: 0, x: -30 }, { opacity: 1, x: 0 }, { ease: Easing.easeOut, duration: 0.5, delay: 0.12 * i })
      expect(followsMachine(r, k, (s) => {
        const v = machineAt(machine, s)
        return { opacity: v.opacity as number, x: v.x as number }
      }), k).toBeGreaterThan(20)
      expect(r.frames.at(-1)!.drawn[k]!.css, `${k}'s CSS animation is gone`).toBe(false)
    })
  })

  it("AH16: elements the server gave no Appear animation read nothing as they hydrate (#724)", async () => {
    const counting = countReads()
    // Recorded well past i1's landing, 0.62 s after hydration (its 0.12 s stagger, then 0.5 s): a window
    // ending 0.58 s after it caught i1 a hair short of 1 on a slow runner.
    const r = await run("R1", R1, { hydrateAfter: 120, forMs: 1300, played: false }).finally(counting.stop)
    expect(counting.reads, "no read").toEqual({ element: 0, document: 0, shadowRoot: 0 })
    // Each animated from hydration, as `appear={false}` has it, and landed.
    const last = r.frames.at(-1)!.drawn
    for (const k of ["card", "i0", "i1"]) expect(last[k]!.opacity, k).toBeCloseTo(1, 2)
  })

  it("AH17: each hydration pass reads its page once: the shell's, then a late chunk's (#724)", async () => {
    const counting = countReads()
    const r = await runStreamed("R2", R2, { chunkAfter: 450, hydrateAfter: 120, forMs: 1300 }).finally(counting.stop)
    expect(counting.reads, "the shell's read, and the chunk's").toEqual({ element: 0, document: 2, shadowRoot: 0 })
    // Each taken over from its pass's read: its CSS animation gone.
    const last = r.frames.at(-1)!.drawn
    for (const k of ["card", "s0", "s1", "s2"]) expect(last[k]!.css, `${k}'s CSS animation is gone`).toBe(false)
  })

  it("AH18: hydrated in a shadow root, the card is taken over from its root's read (#724)", async () => {
    const counting = countReads()
    const r = await run("A1", A1, { hydrateAfter: 180, forMs: 1600, shadow: true }).finally(counting.stop)
    expect(counting.reads, "one read, of its shadow root").toEqual({ element: 0, document: 0, shadowRoot: 1 })
    expect(followsMachine(r, "card", card), "frames after hydration").toBeGreaterThan(30)
    expect(r.frames.at(-1)!.drawn.card!.css, "the CSS animation is gone").toBe(false)
  })

  it("AH19: a card's x already at its target, beside a rotate, held through its Appear animation and the Handoff (#1004)", async () => {
    // The client's debug logs, for its Handoff's check.
    const logs = debugLogs()
    const r = await run("A11", A11, { hydrateAfter: 350, forMs: 1800 })
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.card!.css)
    expect(before.some((f) => f.drawn.card!.rotate > 5 && f.drawn.card!.rotate < 40), "it turned before hydration").toBe(true)
    const off = r.frames.filter((f) => Math.abs(f.drawn.card!.x - 10) > 0.01)
    expect(off.map((f) => `${Bool.match(f.hydrated, { onTrue: () => "after", onFalse: () => "before" })} x ${f.drawn.card!.x}`), "x 10 in every frame, before, at and after the Handoff").toEqual([])
    expect(mismatches(logs), "the Handoff matched").toEqual([])
    const last = r.frames.at(-1)!.drawn.card!
    expect(last.css, "the CSS animation is gone").toBe(false)
    expect(last.rotate).toBeCloseTo(45, 1)
  })

  it("AH20: a card's x at its target, kicked by its spring's velocity, moves from first paint and lands, handed off mid-kick (#1018)", async () => {
    // The client's debug logs, for its Handoff's check.
    const logs = debugLogs()
    const r = await run("A12", A12, { hydrateAfter: 250, forMs: 2000 })
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.card!.css)
    expect(before.some((f) => Math.abs(f.drawn.card!.x) > 5), `kicked before hydration: ${before.map((f) => f.drawn.card!.x.toFixed(1)).join(" ")}`).toBe(true)
    expect(mismatches(logs), "the Handoff matched").toEqual([])
    const last = r.frames.at(-1)!.drawn.card!
    expect(last.css, "the CSS animation is gone").toBe(false)
    expect(last.x, "back at its target").toBeCloseTo(0, 0)
    expect(last.opacity).toBeCloseTo(1, 2)
  })

  it("AH21: a card on a Path, its x still at 10, starts from it, bends along the path and lands there, through the Handoff (#1019)", async () => {
    // The client's debug logs, for its Handoff's check.
    const logs = debugLogs()
    const r = await run("A13", A13, { hydrateAfter: 400, forMs: 1800 })
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.card!.css)
    expect(before.length, "it played before hydration").toBeGreaterThan(3)
    expect(before[0]!.drawn.card!.x, "its first painted frame at its own x").toBeCloseTo(10, 0)
    expect(before.some((f) => Math.abs(f.drawn.card!.x - 10) > 1), `bent off it along the path: ${before.map((f) => f.drawn.card!.x.toFixed(1)).join(" ")}`).toBe(true)
    expect(mismatches(logs), "the Handoff matched").toEqual([])
    const last = r.frames.at(-1)!.drawn.card!
    expect(last.css, "the CSS animation is gone").toBe(false)
    expect([last.x, last.y].map((v) => Math.round(v * 10) / 10), "landed where its target is").toEqual([10, 50])
  })

  it("AH22: a card's x and opacity only initial sets stay where it put them, before, at and after the Handoff (#1022)", async () => {
    const logs = debugLogs()
    const r = await run("A14", A14, { hydrateAfter: 400, forMs: 1800 })
    const before = r.frames.filter((f) => !f.hydrated && f.drawn.card!.css)
    expect(before.some((f) => f.drawn.card!.y > 5 && f.drawn.card!.y < 45), "y moved before hydration").toBe(true)
    const off = r.frames.filter((f) => Bool.or(Math.abs(f.drawn.card!.x - 10) > 0.01, Math.abs(f.drawn.card!.opacity - 0.2) > 0.005))
    expect(off.map((f) => `${Bool.match(f.hydrated, { onTrue: () => "after", onFalse: () => "before" })} x ${f.drawn.card!.x} opacity ${f.drawn.card!.opacity}`), "x 10 and opacity 0.2 in every frame").toEqual([])
    expect(mismatches(logs), "the Handoff matched").toEqual([])
    const last = r.frames.at(-1)!.drawn.card!
    expect(last.css, "the CSS animation is gone").toBe(false)
    expect(Math.round(last.y * 10) / 10).toBe(50)
  })

  it("AH23: AH2's tween, handed off by a hydration that runs 80 ms long, stays on its Appear animation's time (#1026)", async () => {
    const machine = tween({ opacity: 0, x: 0 }, { opacity: 1, x: 200 }, { ease: Easing.easeOut, duration: 1.2 })
    const r = await run("A3", A3, { hydrateAfter: 400, forMs: 1600, beforeHydrate: holdFor(80) })
    expect(followsMachine(r, "slow", (s) => {
      const v = machineAt(machine, s)
      return { opacity: v.opacity as number, x: v.x as number }
    })).toBeGreaterThan(30)
    expect(r.frames.at(-1)!.drawn.slow!.x).toBeCloseTo(200, 1)
  })
})
