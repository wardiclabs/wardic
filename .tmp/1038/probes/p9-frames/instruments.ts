// PROTOTYPE, throwaway (#1038 slice 0, P9): the page's frame instruments, imported first, so they're in
// place before Effect UI or Wardic reads `requestAnimationFrame` (dom's source reads it when its Layer
// builds, internal/clock.ts:25-37; BrowserHost's framesOf at each call, documentServices.ts:93-108).
//
// - The **sentinel**: a rAF loop on the native rAF, started first and re-requested at the start of its
//   callback, so it's the first callback of every frame. It numbers the frames (`state.index`), stamps
//   when its callback ran, reads the watched element's inline transform (what the frame before drew),
//   and posts a MessageChannel message whose handler runs after the frame's rendering: `painted`.
// - The **early** loop: the second callback of every frame (native rAF, re-requested at its start too),
//   which runs `early.fn` once when one is set: "a rAF callback earlier in the frame than the source's".
// - The **wrapper** on window.requestAnimationFrame / cancelAnimationFrame: counts requests and cancels,
//   and times every callback it runs (the callback, then the microtasks it queued) into its frame's `js`.
//   The sentinel and the early loop use the native ones, so they're neither counted nor timed.
export const nativeRaf: (cb: FrameRequestCallback) => number = window.requestAnimationFrame.bind(window)
export const nativeCaf: (id: number) => void = window.cancelAnimationFrame.bind(window)

export interface FrameRecord {
  readonly i: number
  readonly t: number
  readonly ranAt: number
  js: number
  painted: number
  readonly requests: number
  readonly cancels: number
  readonly watched: string
  /** `document.timeline.currentTime` read at the start of the sentinel's callback. */
  readonly tl: number | null
  /** This frame's timestamp repeats the previous sentinel frame's. */
  readonly repeat: boolean
}

/**
 * Per-frame facts over the page's life: frames whose timeline differs from their timestamp, and frames whose
 * timestamp repeats the previous one (Firefox's extra frame after an input, ADR-0017 *Amendment (#2)*).
 */
export const facts = {
  frames: 0,
  tlMismatch: 0,
  repeats: 0,
  mismatchSamples: [] as Array<{ i: number; t: number; tl: number | null }>,
  repeatSamples: [] as Array<{ i: number; t: number; sinceLastRanMs: number }>,
}

/** Whether the sentinel and the early loop run. Off, the page asks for no frame of its own (an idle page). */
export const loops = { on: true, running: true }

export const state = { index: 0, watched: undefined as HTMLElement | undefined }
export const counts = { requests: 0, cancels: 0 }
export const frames: Array<FrameRecord> = []
const byStamp = new Map<number, FrameRecord>()
export const early: { fn: (() => void) | undefined } = { fn: undefined }

const paints: Array<FrameRecord> = []
const channel = new MessageChannel()
channel.port1.onmessage = () => {
  const rec = paints.shift()
  if (rec !== undefined) rec.painted = performance.now()
}

const sentinel = (t: number): void => {
  if (!loops.on) {
    loops.running = false
    return
  }
  nativeRaf(sentinel)
  const tl = document.timeline.currentTime as number | null
  const prev = frames[frames.length - 1]
  const repeat = prev !== undefined && prev.i === state.index && prev.t === t
  const ranAt = performance.now()
  facts.frames++
  if (tl !== t) {
    facts.tlMismatch++
    if (facts.mismatchSamples.length < 20) facts.mismatchSamples.push({ i: state.index + 1, t, tl })
  }
  if (repeat) {
    facts.repeats++
    if (facts.repeatSamples.length < 50) facts.repeatSamples.push({ i: state.index + 1, t, sinceLastRanMs: ranAt - prev.ranAt })
  }
  state.index++
  const rec: FrameRecord = {
    tl,
    repeat,
    i: state.index,
    t,
    ranAt,
    js: 0,
    painted: 0,
    requests: counts.requests,
    cancels: counts.cancels,
    watched: state.watched === undefined ? "" : state.watched.style.transform,
  }
  frames.push(rec)
  byStamp.set(t, rec)
  if (byStamp.size > 2000) byStamp.delete(frames[frames.length - 2000]!.t)
  paints.push(rec)
  channel.port2.postMessage(0)
  if (waiters.length > 0) {
    const due = waiters.filter((w) => w.at <= state.index)
    if (due.length > 0) {
      waiters = waiters.filter((w) => w.at > state.index)
      for (const w of due) w.resolve()
    }
  }
}
let waiters: Array<{ readonly at: number; readonly resolve: () => void }> = []
nativeRaf(sentinel)

const earlyLoop = (): void => {
  if (!loops.on) return
  nativeRaf(earlyLoop)
  const fn = early.fn
  if (fn === undefined) return
  early.fn = undefined
  fn()
}
nativeRaf(earlyLoop)

/** Stop the page's own loops: from the next frame it asks for none. */
export const stopLoops = (): void => {
  loops.on = false
}

/** Start them again (each first in its next frame: the sentinel, then the early loop). */
export const startLoops = (): void => {
  loops.on = true
  if (loops.running) return
  loops.running = true
  nativeRaf(sentinel)
  nativeRaf(earlyLoop)
}

/** The frame whose callbacks run now, or ran last. */
export const currentFrame = (): FrameRecord | undefined => frames[frames.length - 1]

window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
  counts.requests++
  return nativeRaf((t) => {
    const t0 = performance.now()
    try {
      cb(t)
    } finally {
      const t1 = performance.now()
      const rec = byStamp.get(t) ?? currentFrame()
      if (rec !== undefined) {
        rec.js += t1 - t0
        queueMicrotask(() => {
          rec.js += performance.now() - t1
        })
      }
    }
  })
}
window.cancelAnimationFrame = (id: number): void => {
  counts.cancels++
  nativeCaf(id)
}

/**
 * Resolves at the start of the `k`th frame from now: in the microtasks after the sentinel's callback,
 * before the frame's other callbacks. No rAF callback of its own.
 */
export const framesPass = (k: number): Promise<void> =>
  new Promise((resolve) => {
    waiters.push({ at: state.index + k, resolve })
  })
