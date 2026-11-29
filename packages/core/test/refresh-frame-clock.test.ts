import * as Clock from "@wardic/core/Clock"
import type * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import { describe, expect, it } from "@effect/vitest"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { MaxOpsBeforeYield, MixedScheduler } from "effect/Scheduler"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as UndefinedOr from "effect/UndefinedOr"

// The Clock's Cold start contract (ADR-0017, and ADR-0033: no Priming tick), checked against a hand-driven
// Refresh frame source. Every fiber runs on Effect's browser fallback scheduler
// (`setTimeout(0)`, since browsers have no `setImmediate`) with its dispatches
// counted, so these tests see real-browser timing: nothing in the Clock's timing
// may depend on the scheduler (decision 3).

/**
 * A Refresh frame source the test fires by hand. `events` logs requests, cancels and
 * deliveries in order. `setNow` sets what the source's `now()` reports (ms).
 */
const makeFrames = () => {
  const pending = new Map<number, (t: number) => void>()
  const events: Array<string> = []
  let nextHandle = 1
  let requests = 0
  let cancels = 0
  let now = 0
  const source: RefreshFrameSource.Shape<number> = {
    now: () => now,
    requestFrame: (callback) => {
      const handle = nextHandle++
      pending.set(handle, callback)
      requests++
      events.push("request")
      return handle
    },
    cancelFrame: (handle) => {
      pending.delete(handle)
      cancels++
      events.push("cancel")
    },
  }
  /** Fire the one outstanding Refresh frame at timestamp `t` (ms). */
  const fire = (t: number): void => {
    const entries = [...pending.entries()]
    expect(entries.length).toBe(1) // the loop keeps exactly one request outstanding
    const [handle, callback] = entries[0]!
    pending.delete(handle)
    callback(t)
  }
  const setNow = (ms: number): void => {
    now = ms
  }
  return { source, pending, events, fire, setNow, requests: () => requests, cancels: () => cancels }
}

type ClockShape = Context.Service.Shape<typeof Clock.Clock>

/**
 * Build a Clock over a fresh frame source, with every fiber on a counting `setTimeout(0)` scheduler.
 * `lateFrames`: how it times a frame that ran late (`Clock.LateFrames`), its default unless given.
 */
const makeHarness = async (options?: { readonly lateFrames?: Clock.LateFrameTiming }) => {
  const frames = makeFrames()
  const source = frames.source
  let dispatches = 0
  const scheduler = new MixedScheduler("async", (task) => {
    dispatches++
    const timer = setTimeout(task, 0)
    return () => clearTimeout(timer)
  })
  const scope = Scope.makeUnsafe()
  const clock: ClockShape = await Effect.runPromise(
    Clock.fromRefreshFrames(source, options?.lateFrames).pipe(
      Scope.provide(scope),
    ),
    { scheduler },
  )
  /** Subscribe in a fresh fiber. A small `maxOpsBeforeYield` makes it yield to the scheduler every few steps. */
  const subscribe = (options?: { readonly maxOpsBeforeYield?: number }) => {
    const received: Array<number> = []
    const consume = Stream.runForEach(clock.ticks, (dt) =>
      Effect.sync(() => {
        frames.events.push("deliver")
        received.push(dt)
      }),
    )
    const fiber = Effect.runFork(
      UndefinedOr.match(options?.maxOpsBeforeYield, {
        onUndefined: () => consume,
        onDefined: (ops) => consume.pipe(Effect.provideService(MaxOpsBeforeYield, ops)),
      }),
      { scheduler },
    )
    return { received, fiber, close: () => Effect.runPromise(Fiber.interrupt(fiber), { scheduler }) }
  }
  return {
    clock,
    frames,
    subscribe,
    dispatches: () => dispatches,
    closeScope: () => Effect.runPromise(Scope.close(scope, Exit.void), { scheduler }),
  }
}

/** The end of the current task: one microtask checkpoint later. */
const endOfTask = (): Promise<void> => Promise.resolve()
/** A later task: every `setTimeout(0)` queued before it has run. */
const nextTimeout = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** Fire a Refresh frame, then let anything the scheduler queued run. */
const fireAndSettle = async (frames: ReturnType<typeof makeFrames>, t: number): Promise<void> => {
  frames.fire(t)
  await nextTimeout()
}

describe("Clock.fromRefreshFrames", () => {
  it("requests no Refresh frame until something subscribes", async () => {
    const h = await makeHarness()
    await nextTimeout()
    expect(h.frames.requests()).toBe(0)
  })

  it("a Cold start ticks first at the first Refresh frame, with the nominal dt: nothing before it (no Priming tick)", async () => {
    const h = await makeHarness()
    const sub = h.subscribe()
    expect(h.frames.requests()).toBe(0) // not synchronously inside subscribe
    await endOfTask()
    expect(h.frames.requests()).toBe(1) // the loop asks for its first Refresh frame at the end of the task
    await nextTimeout()
    expect(sub.received).toEqual([]) // and delivers nothing before it
    await fireAndSettle(h.frames, 1000)
    expect(sub.received).toEqual([Clock.NOMINAL_DT])
    await sub.close()
  })

  it("a subscriber that yields to the scheduler while subscribing still gets the first Refresh frame's tick", async () => {
    const h = await makeHarness()
    const sub = h.subscribe({ maxOpsBeforeYield: 5 }) // below ~5 the fiber livelocks: it yields before every op
    for (let i = 0; i < 100 && h.frames.pending.size === 0; i++) await nextTimeout()
    expect(sub.received).toEqual([])
    h.frames.fire(1000)
    for (let i = 0; i < 100 && sub.received.length === 0; i++) await nextTimeout()
    expect(sub.received).toEqual([Clock.NOMINAL_DT]) // the tick reached it: it had joined the PubSub first
    await sub.close()
  })

  it("dt stays nominal until two Refresh frame timestamps exist, then measures the interval", async () => {
    const h = await makeHarness()
    const sub = h.subscribe()
    await endOfTask()
    await fireAndSettle(h.frames, 1000) // first Refresh frame: no earlier one to measure against
    await fireAndSettle(h.frames, 1016)
    await fireAndSettle(h.frames, 1048)
    expect(sub.received).toHaveLength(3)
    expect(sub.received[0]).toBeCloseTo(Clock.NOMINAL_DT, 9) // first Refresh frame
    expect(sub.received[1]).toBeCloseTo(0.016, 9)
    expect(sub.received[2]).toBeCloseTo(0.032, 9)
    await sub.close()
  })

  it("a Cold start after an idle gap starts over: no dt spans the gap", async () => {
    const h = await makeHarness()
    const a = h.subscribe()
    await endOfTask()
    await fireAndSettle(h.frames, 0)
    await fireAndSettle(h.frames, 1000)
    await a.close()
    await fireAndSettle(h.frames, 1016) // finds nobody: the loop ends, and the Clock is idle

    // Without the start-time reset the next dt would be (10000 - 1016) / 1000 ≈ 9 s.
    const b = h.subscribe()
    await endOfTask()
    await fireAndSettle(h.frames, 10000)
    await fireAndSettle(h.frames, 10016)
    expect(b.received).toHaveLength(2)
    expect(b.received[0]).toBeCloseTo(Clock.NOMINAL_DT, 9)
    expect(b.received[1]).toBeCloseTo(0.016, 9)
    await b.close()
  })

  it("a warm start gets the next Refresh frame's tick, with a measured dt, and nobody gets an extra tick", async () => {
    const h = await makeHarness()
    const a = h.subscribe()
    await endOfTask()
    await fireAndSettle(h.frames, 1000)
    expect(a.received).toHaveLength(1) // the first Refresh frame

    const b = h.subscribe() // joins the running loop
    await endOfTask()
    await nextTimeout()
    expect(b.received).toEqual([])
    expect(a.received).toHaveLength(1)

    await fireAndSettle(h.frames, 1016)
    expect(a.received).toHaveLength(2)
    expect(a.received[1]).toBeCloseTo(0.016, 9)
    expect(b.received).toHaveLength(1)
    expect(b.received[0]).toBeCloseTo(0.016, 9)
    await a.close()
    await b.close()
  })

  it("never goes through the Effect scheduler: each Refresh frame is re-requested inside its callback, after delivery", async () => {
    const h = await makeHarness()
    const before = h.dispatches()
    const sub = h.subscribe()
    await endOfTask()
    for (const t of [1000, 1016, 1033]) {
      h.frames.events.length = 0
      h.frames.fire(t)
      // Synchronously, still inside the Refresh frame callback's call stack:
      expect(h.frames.events).toEqual(["deliver", "request"])
      expect(h.frames.pending.size).toBe(1)
    }
    await nextTimeout()
    expect(h.dispatches() - before).toBe(0)
    expect(sub.received).toHaveLength(3)
    await sub.close()
  })

  it("the loop ends at the first Refresh frame that finds no subscriber, without requesting another", async () => {
    const h = await makeHarness()
    const a = h.subscribe()
    const b = h.subscribe()
    await endOfTask()
    await fireAndSettle(h.frames, 1000)
    expect(h.frames.requests()).toBe(2) // ONE shared loop: first Refresh frame + its re-request

    await a.close()
    await b.close()
    // Leaving doesn't stop the loop: its request stays pending until that frame.
    expect(h.frames.pending.size).toBe(1)
    expect(h.frames.cancels()).toBe(0)

    const delivered = a.received.length + b.received.length
    h.frames.fire(1016) // finds nobody: no tick, no new request
    await nextTimeout()
    expect(a.received.length + b.received.length).toBe(delivered)
    expect(h.frames.pending.size).toBe(0)
    expect(h.frames.requests()).toBe(2)
    expect(h.frames.cancels()).toBe(0)
  })

  it("a subscriber that arrives before that frame joins warm: a measured dt (a retarget)", async () => {
    const h = await makeHarness()
    const a = h.subscribe()
    await endOfTask()
    await fireAndSettle(h.frames, 1000)
    await fireAndSettle(h.frames, 1016)

    // A retarget: the old animation's subscription ends and the new one's starts,
    // in the same task, with nothing else subscribed.
    await a.close()
    const b = h.subscribe()
    await endOfTask()
    await nextTimeout()
    expect(b.received).toEqual([]) // nothing before the next Refresh frame
    await fireAndSettle(h.frames, 1033)
    expect(b.received).toHaveLength(1)
    expect(b.received[0]).toBeCloseTo(0.017, 9) // the loop kept its last timestamp
    expect(h.frames.requests()).toBe(4) // the same loop, never restarted
    await b.close()
  })

  it("the Clock's Scope closing interrupts the loop and cancels its pending Refresh frame", async () => {
    const h = await makeHarness()
    const sub = h.subscribe()
    await endOfTask()
    await fireAndSettle(h.frames, 1000)
    expect(h.frames.pending.size).toBe(1)
    await h.closeScope()
    expect(h.frames.cancels()).toBe(1)
    expect(h.frames.pending.size).toBe(0)
    await sub.close()
  })

  it("unsubscribing in the subscribing task delivers nothing and leaves no Refresh frame pending", async () => {
    const h = await makeHarness()
    const sub = h.subscribe()
    sub.fiber.interruptUnsafe() // same synchronous block: the loop's end-of-task microtask hasn't run
    await endOfTask()
    await nextTimeout()
    expect(sub.received).toEqual([])
    expect(h.frames.pending.size).toBe(0)
    expect(h.frames.requests()).toBe(0) // the loop was stopped while it waited for the end of the task
    expect(h.frames.cancels()).toBe(0)
  })

  it("a Refresh frame that repeats the previous timestamp advances by the elapsed now(), and the next frame gets the rest", async () => {
    // Firefox runs a second Refresh frame right after an input and passes it the
    // previous frame's timestamp (issue #18, measured in the layout lab); timed by its
    // timestamp alone it would advance nothing.
    const h = await makeHarness()
    const sub = h.subscribe()
    await endOfTask()
    h.frames.setNow(1001)
    await fireAndSettle(h.frames, 1000)
    h.frames.setNow(1017.67)
    await fireAndSettle(h.frames, 1016.67)
    h.frames.setNow(1026.67) // 9 ms after the previous Refresh frame's callback
    await fireAndSettle(h.frames, 1016.67) // the repeat
    h.frames.setNow(1034.34)
    await fireAndSettle(h.frames, 1033.34)
    h.frames.setNow(1055) // a late callback, which a frame timed by its timestamp ignores
    await fireAndSettle(h.frames, 1050.01)
    expect(sub.received).toHaveLength(5)
    expect(sub.received[1]).toBeCloseTo(0.01667, 9)
    expect(sub.received[2]).toBeCloseTo(0.009, 9) // the repeated frame: the elapsed now()
    expect(sub.received[3]).toBeCloseTo(0.00767, 9) // the rest of the interval
    expect(sub.received[4]).toBeCloseTo(0.01667, 9) // back on the timestamps: 1050.01 - 1033.34
    await sub.close()
  })

  it("frames with distinct timestamps keep their timestamp dt whatever now() says, and a remainder below 0 clamps to 0", async () => {
    const h = await makeHarness()
    const sub = h.subscribe()
    await endOfTask()
    h.frames.setNow(1003)
    await fireAndSettle(h.frames, 1000)
    h.frames.setNow(1025) // jittered: the callback ran 8 ms late
    await fireAndSettle(h.frames, 1016.67)
    h.frames.setNow(1044) // a repeat whose callback ran 19 ms later: past the next timestamp
    await fireAndSettle(h.frames, 1016.67)
    h.frames.setNow(1034.34)
    await fireAndSettle(h.frames, 1033.34)
    expect(sub.received).toHaveLength(4)
    expect(sub.received[1]).toBeCloseTo(0.01667, 9) // the timestamp dt, not now()'s 0.022
    expect(sub.received[2]).toBeCloseTo(0.019, 9)
    expect(sub.received[3]).toBe(0) // (1033.34 - (1016.67 + 19)) < 0: clamped, never negative
    await sub.close()
  })

  it("ticks the nominal dt for the first Refresh frame, then the measured interval", async () => {
    const h = await makeHarness()
    const sub = h.subscribe()
    await endOfTask()
    expect(sub.received).toEqual([])

    await fireAndSettle(h.frames, 1000) // nothing to measure against
    await fireAndSettle(h.frames, 1100)
    expect(sub.received).toHaveLength(2)
    expect(sub.received[0]).toBe(Clock.NOMINAL_DT)
    expect(sub.received[1]).toBeCloseTo(0.1, 9)
    await sub.close()
  })

  // CL1 (probe: hooks-first): a long task delays a Cold start's first Refresh frame. Its timestamp is the
  // time the frame was due, from before the task; the animation that started the loop was made in that
  // task, and charging it the task's time on its next frame made it jump there (a list's rows faded in
  // from a third opaque, in a frame 5 ms after their first).
  it("CL1: timed from when they ran past 40 ms, a Cold start's first Refresh frame run 60 ms after its timestamp: the next dt is measured from when it ran", async () => {
    const h = await makeHarness({ lateFrames: { ranAfter: 40 } })
    const sub = h.subscribe()
    await endOfTask()
    h.frames.setNow(1060) // its callback ran 60 ms after its timestamp: a long task held it
    await fireAndSettle(h.frames, 1000)
    h.frames.setNow(1066)
    await fireAndSettle(h.frames, 1066)
    expect(sub.received).toHaveLength(2)
    expect(sub.received[0]).toBe(Clock.NOMINAL_DT)
    expect(sub.received[1]).toBeCloseTo(0.006, 9) // from 1060, not the timestamp's 0.066
    await sub.close()
  })

  // CL2 (probe: hooks-first): the same on a warm loop. The task's time goes into the late frame's own dt,
  // what was running catching up on it there, and the next frame measures from when the late one ran.
  it("CL2: timed from when they ran past 40 ms, a warm Refresh frame run 67 ms after its timestamp takes the delay in its own dt, and the next measures from when it ran", async () => {
    const h = await makeHarness({ lateFrames: { ranAfter: 40 } })
    const sub = h.subscribe()
    await endOfTask()
    h.frames.setNow(1000)
    await fireAndSettle(h.frames, 1000)
    h.frames.setNow(1016.67)
    await fireAndSettle(h.frames, 1016.67)
    h.frames.setNow(1100) // due at 1033.33, run at 1100
    await fireAndSettle(h.frames, 1033.33)
    h.frames.setNow(1116.67)
    await fireAndSettle(h.frames, 1116.67)
    expect(sub.received).toHaveLength(4)
    expect(sub.received[2]).toBeCloseTo(0.08333, 9) // from 1016.67 to when it ran
    expect(sub.received[3]).toBeCloseTo(0.01667, 9) // from when it ran
    await sub.close()
  })

  // CL3 (probe: hooks-first): timing a late frame from when it ran is the Environment's to say
  // (`Clock.LateFrames`): its `now()` must be on its frames' timebase, and a source's `now()` alone doesn't
  // say so (`@wardic/object`'s pumped frames give `performance.now()` beside its host's own frame times).
  // By default a Clock keeps timestamp timing, however late its frames run.
  it("CL3: by default a Clock keeps timestamp timing, however late its frames run, its source's now() given or not", async () => {
    const h = await makeHarness()
    const sub = h.subscribe()
    await endOfTask()
    h.frames.setNow(1060)
    await fireAndSettle(h.frames, 1000)
    h.frames.setNow(1066)
    await fireAndSettle(h.frames, 1066)
    h.frames.setNow(1150)
    await fireAndSettle(h.frames, 1082.67)
    expect(sub.received).toHaveLength(3)
    expect(sub.received[0]).toBe(Clock.NOMINAL_DT)
    expect(sub.received[1]).toBeCloseTo(0.066, 9)
    expect(sub.received[2]).toBeCloseTo(0.01667, 9)
    await sub.close()
  })
})
