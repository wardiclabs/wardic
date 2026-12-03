// PROTOTYPE, throwaway (#1038 slice 0, P9): core's RefreshFrameSource over Effect UI's AnimationFrames.
//
// `AnimationFrames.listen` is a stream of frames (BrowserHost's starts a rAF chain per listen, and
// requests the next frame before it calls the listener: documentServices.ts:93-108). The source is
// one-shot asks with handles. So the adapter keeps ONE listen open while any ask is waiting:
// - the first ask while idle opens it (one rAF request, two closures framesOf makes);
// - each frame takes the asks made before it (double-buffered arrays, no allocation per frame), runs them
//   in the order asked, and an ask made while they run goes to the next frame;
// - the first frame that leaves no ask closes it: framesOf has already requested the next frame, so
//   going idle costs one rAF request and one cancel, once per burst;
// - a cancel withdraws the ask, in the frame's own list too (rAF's rule for a callback of the frame
//   being run), and closes the listen at once when it was the last ask between frames.
// Handles are numbers, as rAF's are.
//
// `frameTime` (optional): the time of the frame being drawn, on the frames' timebase, read at each ask.
// An ask made while the frame `time` is being drawn, in a callback that ran before the adapter's (another
// rAF chain), reads `time` and waits for the next frame, as rAF's rule 3 has it. Without it, such an ask
// runs in that frame. BrowserHost's: `() => document.timeline.currentTime`, which a browser sets to the
// frame's rAF timestamp before the frame's callbacks run.
//
// `sinceLast` (P9 follow-up, the `eui-tl2` cell): carry an ask only when its stamp is also newer than the
// adapter's own reference, the time of its previous frame in this listen, or the stamp of the ask that
// opened the listen. Without it (`eui-tl`), Chromium's input on an idle page, dispatched inside the frame
// after the timeline has moved to the frame's time, is carried a frame late; and so would every ask in a
// frame that repeats the previous timestamp (Firefox's extra frame after an input).
//
// `against: "stamp"` (the `eui-tl3` cell): compare the asks' stamps with `frameTime()` read at the start of
// the adapter's own callback, not with the frame's `time`. WebKit rounds rAF timestamps to whole ms while
// its timeline has 20 µs steps, so a stamp and `time` differ by up to 0.5 ms either way.
import type { HtmlSubscription } from "@effect/ui/html"
import type * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"

type Callback = (timestampMs: number) => void

export interface Options {
  readonly frameTime?: () => number
  readonly sinceLast?: boolean
  readonly against?: "time" | "stamp"
  /**
   * (`eui-ev`) Whether an event is being dispatched now (BrowserHost's: `window.event !== undefined`): an ask
   * made then is never carried. Input inside a frame (Firefox's rAF-aligned pointermove) reads the frame's
   * timeline, as an earlier rAF chain does, so the timeline can't tell them apart; `window.event` can.
   */
  readonly inEvent?: () => boolean
}

export const fromAnimationFrames = (frames: HtmlSubscription.AnimationFrames, options: Options = {}): RefreshFrameSource.Shape => {
  const frameTime = options.frameTime
  const sinceLast = options.sinceLast === true
  const againstStamp = options.against === "stamp"
  // The adapter's reference stamp: its previous frame's time in this listen, or the opening ask's stamp.
  let since = Number.NEGATIVE_INFINITY
  let asked: Array<Callback | undefined> = [] // for the next frame
  let askedIds: Array<number> = []
  let askedAt: Array<number> = []
  let due: Array<Callback | undefined> = [] // the frame's, while it runs
  let dueIds: Array<number> = []
  let dueAt: Array<number> = []
  let live = 0 // asks in `asked` not withdrawn
  let lastId = 0
  let off: (() => void) | undefined
  let running = false
  let opening = false

  const close = (): void => {
    const stop = off
    off = undefined
    if (stop !== undefined) stop()
  }

  const onFrame = (time: number): void => {
    // Rule 1 for a source that calls back inside `listen` (frames.ts:22 allows it; BrowserHost's never does).
    if (opening) return
    const callbacks = asked
    const ids = askedIds
    const ats = askedAt
    asked = due
    askedIds = dueIds
    askedAt = dueAt
    due = callbacks
    dueIds = ids
    dueAt = ats
    live = 0
    // Asks made while this frame is drawn, before this callback, wait for the next frame, in their order.
    let reference = time
    if (frameTime !== undefined) {
      if (againstStamp) reference = frameTime()
      for (let i = 0; i < callbacks.length; i++) {
        const callback = callbacks[i]
        if (callback === undefined || ats[i]! < reference) continue
        if (sinceLast && ats[i]! <= since) continue
        callbacks[i] = undefined
        asked.push(callback)
        askedIds.push(ids[i]!)
        askedAt.push(ats[i]!)
        live++
      }
    }
    since = reference
    running = true
    for (let i = 0; i < callbacks.length; i++) {
      const callback = callbacks[i]
      if (callback === undefined) continue
      callbacks[i] = undefined
      try {
        callback(time)
      } catch (error) {
        // As rAF does: reported, and the frame's other callbacks still run.
        reportError(error)
      }
    }
    callbacks.length = 0
    ids.length = 0
    ats.length = 0
    running = false
    if (live === 0) close()
  }

  const withdraw = (callbacks: Array<Callback | undefined>, ids: Array<number>, id: number): boolean => {
    const at = ids.indexOf(id)
    if (at < 0 || callbacks[at] === undefined) return false
    callbacks[at] = undefined
    return true
  }

  return {
    requestFrame: (callback) => {
      lastId++
      const timeline = frameTime === undefined ? 0 : frameTime()
      let stamp = timeline
      if (options.inEvent !== undefined && options.inEvent()) stamp = Number.NEGATIVE_INFINITY
      asked.push(callback)
      askedIds.push(lastId)
      askedAt.push(stamp)
      live++
      if (off === undefined) {
        // The opening ask's stamp is the listen's first reference: it and asks stamped no later aren't carried.
        since = timeline
        opening = true
        try {
          off = frames.listen(onFrame)
        } finally {
          opening = false
        }
      }
      return lastId
    },
    // The service's handles are `unknown` (RefreshFrameSource.ts:40-44), so a handle is narrowed, as dom's
    // source narrows rAF's (internal/clock.ts:31-33).
    cancelFrame: (handle) => {
      if (typeof handle !== "number") return
      const id = handle
      if (withdraw(asked, askedIds, id)) {
        live--
        if (live > 0 || running) return
        close()
        asked.length = 0
        askedIds.length = 0
        askedAt.length = 0
        return
      }
      if (running) withdraw(due, dueIds, id)
    },
    now: frames.now,
  }
}
