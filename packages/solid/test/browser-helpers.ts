// Shared helpers for the real-browser test tier. The engine animates in REAL time
// (real rAF + real Effect scheduling); tests POLL real frames and assert robust
// INVARIANTS / settle states rather than exact per-frame values at a calibrated
// frame count. Most existing tests move elements via reactive CLASS; a reactive
// `style` prop is now tracked too (see wardic-create.browser.test.tsx), so either
// works for new tests.

import { expect } from "vitest"

/** Resolve after the next real animation frame, with its timestamp (ms). */
export const raf = (): Promise<number> => new Promise((r) => requestAnimationFrame(r))

/** Spin for `ms` of the task: a long task, the rest of a mount's work (#1026). */
export const busy = (ms: number): void => {
  const until = performance.now() + ms
  while (performance.now() < until) {
    // A long task.
  }
}

export const leftOf = (el: Element): number => el.getBoundingClientRect().left
/** Where `el` is drawn, from `host`'s left. */
export const leftIn = (host: Element, el: Element): number => leftOf(el) - leftOf(host)
export const topOf = (el: Element): number => el.getBoundingClientRect().top
export const widthOf = (el: Element): number => el.getBoundingClientRect().width
export const opacityOf = (el: HTMLElement): number => Number(el.style.opacity || "0")

/**
 * Where a browser test's box goes to take no real pointer (#822): 120 px in from the page's corner,
 * and out of hit-testing. The drag files park the page's one mouse at (5, 5) of their iframe, but it
 * isn't always there: the files run in parallel iframes of one page, `realMouse` leaves the mouse where
 * a drag ends, and a box that mounts under it takes a real hover from the browser, which STV1's and
 * GE5's misses reproduced (a hover landed before the test's read; a second element hovered for real).
 * Dispatched events reach the box regardless: `pointer-events` is hit-testing's. Spread it into a
 * box's style; a test of real input makes its own.
 */
export const CLEAR = { "margin-top": "120px", "margin-left": "120px", "pointer-events": "none" } as const

/**
 * Resolve in a task after the next frame has painted — where a click lands — with that frame's
 * timestamp (ms). A test that triggers right after `await raf()` instead runs inside that rAF
 * callback's microtask, mid-frame, so the gate's pass can land in the frame being rendered.
 */
export const afterPaint = async (): Promise<number> => {
  const stamp = await raf()
  await new Promise((resolve) => setTimeout(resolve, 0))
  return stamp
}

/**
 * The boxes `el` paints in the next `n` Refresh frames, each read just after its
 * paint: every rAF posts a `MessageChannel` message, whose handler runs after that
 * frame's rendering update (the layout lab's post-paint method). A read inside a
 * rAF callback instead depends on callback order — queued ahead of the gate's
 * flush, it sees the previous frame's paint. Call it right after the trigger.
 */
export const paintedFrames = (el: Element, n: number): Promise<ReadonlyArray<DOMRect>> => paintedReads(() => el.getBoundingClientRect(), n)

/** {@link paintedFrames}, reading whatever `read` reads after each of the next `n` paints. */
export const paintedReads = <A>(read: () => A, n: number): Promise<ReadonlyArray<A>> =>
  new Promise((resolve) => {
    const reads: Array<A> = []
    const channel = new MessageChannel()
    const post = (): void => channel.port2.postMessage(undefined)
    channel.port1.onmessage = () => {
      reads.push(read())
      if (reads.length < n) {
        requestAnimationFrame(post)
        return
      }
      channel.port1.close()
      resolve(reads)
    }
    requestAnimationFrame(post)
  })

/**
 * {@link paintedFrames}, started from INSIDE a Refresh frame's rendering update (a
 * ResizeObserver callback, a rAF callback, a Clock tick, an effect in the gate's
 * flush): the first message is posted at once, so the first box is read just after
 * the paint of the frame the caller is running in. Called from an ordinary task it
 * would read before the next frame instead, so use it only inside a frame.
 */
export const paintedFramesFromHere = (el: Element, n: number): Promise<ReadonlyArray<DOMRect>> =>
  new Promise((resolve) => {
    const boxes: Array<DOMRect> = []
    const channel = new MessageChannel()
    const post = (): void => channel.port2.postMessage(undefined)
    channel.port1.onmessage = () => {
      boxes.push(el.getBoundingClientRect())
      if (boxes.length < n) {
        requestAnimationFrame(post)
        return
      }
      channel.port1.close()
      resolve(boxes)
    }
    post()
  })

/** One post-paint read: when it ran (`performance.now()`) and the box it saw. */
export interface PaintedSample {
  readonly t: number
  readonly box: DOMRect
}

/** {@link paintedFrames} with each read's time, so a test can find the frames around a mid-flight trigger. */
export const paintedTimedFrames = (el: Element, n: number): Promise<ReadonlyArray<PaintedSample>> =>
  new Promise((resolve) => {
    const samples: Array<PaintedSample> = []
    const channel = new MessageChannel()
    const post = (): void => channel.port2.postMessage(undefined)
    channel.port1.onmessage = () => {
      samples.push({ t: performance.now(), box: el.getBoundingClientRect() })
      if (samples.length < n) {
        requestAnimationFrame(post)
        return
      }
      channel.port1.close()
      resolve(samples)
    }
    requestAnimationFrame(post)
  })

/**
 * Poll every real frame until `done()` returns true; at `timeoutMs`, fail, naming the condition
 * (`what`, else `done`'s source), so a wait that never ends can't pass on what follows it (#460).
 * A test that waits on purpose, up to a time or until something, uses `waitAtMost`.
 */
export const until = async (done: () => boolean, timeoutMs = 4000, what?: string): Promise<void> => {
  const start = performance.now()
  while (!done()) {
    if (performance.now() - start >= timeoutMs) throw new Error(`until: ${what ?? String(done)} still false after ${timeoutMs} ms`)
    await raf()
  }
}

/**
 * Poll every real frame until `done()` returns true or `timeoutMs` elapses, whichever comes first: a
 * deliberate wait, not a check. Without `done`, it waits the whole time. Returns whether `done()` held.
 */
export const waitAtMost = async (timeoutMs: number, done: () => boolean = () => false): Promise<boolean> => {
  const start = performance.now()
  while (!done() && performance.now() - start < timeoutMs) await raf()
  return done()
}

/**
 * Wait for a write to `el`'s style that leaves `done()` true, and go on right after it, in the frame that drew
 * it; at `timeoutMs`, or if `done()` throws, fail as `until` does. It checks `done()` at each write, not before
 * the first: a condition that already holds waits for the next write. A takeover from here reads the speed that
 * frame drew. One from a frame callback, where `until` goes on, reads a draw up to a frame old, older under
 * load, and past 30 ms the key reads at rest (#1187).
 */
export const untilDrawn = (el: Element, done: () => boolean, timeoutMs = 4000, what?: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const stopWatching = (): void => {
      observer.disconnect()
      clearTimeout(timer)
    }
    const observer = new MutationObserver(() => {
      try {
        if (!done()) return
      } catch (error) {
        stopWatching()
        reject(error)
        return
      }
      stopWatching()
      resolve()
    })
    const timer = setTimeout(() => {
      stopWatching()
      reject(new Error(`untilDrawn: ${what ?? String(done)} still false after ${timeoutMs} ms`))
    }, timeoutMs)
    observer.observe(el, { attributes: true, attributeFilter: ["style"] })
  })

/**
 * Lose the next `pointerup` on purpose (#31): a window capture-phase listener that
 * stops it before anything else sees it, then removes itself. Register it BEFORE the
 * press: the DOM Environment adds its own window listener at the down, and a listener
 * registered earlier on the same target runs first, so `stopImmediatePropagation`
 * keeps the release from every Wardic listener, as another page script could. Returns
 * a disposer for a test that ends before the release.
 */
export const loseNextRelease = (): (() => void) => {
  const swallow = (e: Event): void => {
    e.stopImmediatePropagation()
    window.removeEventListener("pointerup", swallow, true)
  }
  window.addEventListener("pointerup", swallow, true)
  return () => window.removeEventListener("pointerup", swallow, true)
}

/**
 * Start a synthetic gesture and retry it until `took()`: the recognizer attaches its
 * listener asynchronously, so the first events can arrive before it listens. Each
 * attempt waits `frames` frames before it is judged, and a retry releases first, so a
 * gesture that did start is never pressed again: a second down from the pointer that
 * holds a drag ends it and starts another (ADR-0019).
 */
export const retryGesture = async (
  press: () => void,
  release: () => void,
  took: () => boolean,
  frames = 3,
  timeoutMs = 4000,
): Promise<void> => {
  const start = performance.now()
  for (let attempt = 0; performance.now() - start < timeoutMs; attempt++) {
    if (attempt > 0) release()
    press()
    for (let f = 0; f < frames; f++) {
      await raf()
      if (took()) return
    }
  }
}

/**
 * The frame a callback runs in, as its timeline time: inside a frame, `document.timeline.currentTime` is
 * that frame's timestamp, and a task after its paint still reads it (#673's probe), so the post-paint
 * read of the same frame carries the same time. The gate writes 6 significant digits, so a tween's last
 * step but one already reads as its target: a value can't tell the landing frame, its callback can (#680).
 */
export const frameNow = (): number => document.timeline.currentTime as number

/** The index of the {@link paintedReads} read, each led by its {@link frameNow}, taken after the paint of frame `at`. */
export const readOf = <A extends readonly [number, ...ReadonlyArray<unknown>]>(reads: ReadonlyArray<A>, at: number | undefined): number => {
  const i = reads.findIndex(([t]) => t === at)
  expect(i, "the callback's frame is among the reads").toBeGreaterThan(0)
  return i
}

/**
 * A start's painted positions, from its first frame: moved by a single step there, off the origin and
 * short of the destination, and the next step larger (from rest; a doubled first step isn't) (#680).
 */
export const expectMovedFirst = (xs: ReadonlyArray<number>, origin: number, destination: number): void => {
  expect(Math.abs(xs[0]! - origin), "the first frame moved").toBeGreaterThan(0.01)
  expect(Math.abs(xs[0]! - destination)).toBeGreaterThan(1)
  expect(Math.abs(xs[1]! - xs[0]!), "a single first step: the second is larger").toBeGreaterThan(Math.abs(xs[0]! - origin))
}

/** `frames` frames of `read`, read after each. */
/** What `el` draws now, as `"x,y,opacity"`: its translate to a tenth of a pixel, its opacity to a hundredth. */
export const xyOpacityOf = (el: Element): string => {
  const m = new DOMMatrix(getComputedStyle(el).transform.replace(/^none$/, "matrix(1, 0, 0, 1, 0, 0)"))
  return `${Math.round(m.m41 * 10) / 10},${Math.round(m.m42 * 10) / 10},${Number(getComputedStyle(el).opacity).toFixed(2)}`
}

export const over = async <A>(frames: number, read: () => A): Promise<ReadonlyArray<A>> => {
  const out: Array<A> = []
  for (let f = 0; f < frames; f++) {
    await raf()
    out.push(read())
  }
  return out
}

/** The errors raised on the page from now on whose message `pattern` matches, every one with none given. */
export const recordErrors = (
  pattern: RegExp = /(?:)/,
): { readonly messages: () => ReadonlyArray<string>; readonly count: () => number; readonly stop: () => void } => {
  const messages: Array<string> = []
  const onError = (event: ErrorEvent): void => {
    if (pattern.test(event.message)) messages.push(event.message)
  }
  window.addEventListener("error", onError)
  return { messages: () => messages, count: () => messages.length, stop: () => window.removeEventListener("error", onError) }
}

/** "ResizeObserver loop" errors raised on the page from now on (#714): none, where a group's own size waits a tick. */
export const recordLoopErrors = (): { readonly count: () => number; readonly stop: () => void } => recordErrors(/ResizeObserver loop/)

/** Whether `els` stand one below the other, `gap` apart, and `group` as tall as them (#714): each mismatch named. */
export const unstacked = (group: HTMLElement, els: ReadonlyArray<HTMLElement>, gap: number): ReadonlyArray<string> => {
  const boxes = els.map((el) => el.getBoundingClientRect())
  const off = boxes.flatMap((b, i) => {
    if (i === 0) return []
    const was = boxes[i - 1]!
    if (Math.abs(b.top - (was.bottom + gap)) > 0.5) return [`${i}: ${b.top} after ${was.bottom}`]
    return []
  })
  const last = boxes.at(-1)!
  const g = group.getBoundingClientRect()
  if (Math.abs(g.bottom - last.bottom) > 0.5) return [...off, `the group ends at ${g.bottom}, its last item at ${last.bottom}`]
  return off
}

/** A batch of writes to an element's style, as its observer is told them: how many, and the style they leave. */
export interface StyleWrites {
  readonly writes: number
  readonly style: string
}

/**
 * Each batch of writes to `el`'s style from now on, as its observer is told them (#1124's PR 4, Q35: a hooks
 * ward's start is its spread's, so nothing writes over it before its first frame).
 */
export const styleWrites = (el: HTMLElement): { readonly batches: ReadonlyArray<StyleWrites>; readonly stop: () => void } => {
  const batches: Array<StyleWrites> = []
  const observer = new MutationObserver((records) => {
    batches.push({ writes: records.length, style: el.getAttribute("style") ?? "" })
  })
  observer.observe(el, { attributes: true, attributeFilter: ["style"] })
  return { batches, stop: () => observer.disconnect() }
}

/** The opacity and x a style attribute draws. */
export const drawnByStyle = (style: string): { readonly opacity: number; readonly x: number } => {
  const probe = document.createElement("div")
  probe.setAttribute("style", style)
  return { opacity: Number(probe.style.opacity), x: new DOMMatrix(probe.style.transform || "none").m41 }
}
