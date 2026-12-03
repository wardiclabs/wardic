/**
 * `ClockDomLive` — the browser realization of `Clock` and of the Environment's
 * `RefreshFrameSource` (ADR-0031): `requestAnimationFrame`, whose callbacks are the browser's
 * Refresh frames, as the member, and core's shared `Clock.layer` built from it. The flush gate
 * requests its flushes from the same member, so the Clock and the gate share the browser's
 * frames. Everything else — the ref-counted Refresh frame loop, the `dt` computation and the
 * `wardic.clock` span — lives in core, so every Environment's Clock behaves the same (ADR-0004).
 * So the Clock's `frameAt` (#791) is the last tick's `requestAnimationFrame` timestamp: what
 * `document.timeline.currentTime` reads inside that frame, which a binding's hint passes to the
 * Frame loop (ADR-0071, decision 32).
 */
import * as Clock from "@wardic/core/Clock"
import * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import { requireGlobal } from "./require-global.ts"

/**
 * The browser's Refresh frames: `requestAnimationFrame` itself, so the Clock and the gate make
 * the browser's own calls, in the order they make them (ADR-0031, decision 7). `cancelFrame`
 * wraps `cancelAnimationFrame` for the member's `unknown` handle; it runs only on a cancel. Both
 * are read when the Layer builds, after the client-only check.
 */
const frames: Layer.Layer<RefreshFrameSource.RefreshFrameSource> = Layer.effect(RefreshFrameSource.RefreshFrameSource)(
  requireGlobal("DomClock.layer", "requestAnimationFrame").pipe(
    Effect.map((): RefreshFrameSource.Shape => {
      const cancel = cancelAnimationFrame
      return {
        requestFrame: requestAnimationFrame,
        cancelFrame: (handle: unknown) => {
          if (Predicate.isNumber(handle)) cancel(handle)
        },
      }
    }),
  ),
)

/**
 * Core's `Clock` and the Environment's `RefreshFrameSource`, from one `requestAnimationFrame`, needing
 * nothing: the frame loop runs in the Layer's own scope. It reads `requestAnimationFrame` when the Layer
 * is built, not when `@wardic/dom` is imported, so a test that stubs it first drives this Clock. Building
 * it on a server fails, with an error that says it's client-only.
 */
// ADR-0021, decision 7: the client-only error.
export const ClockDomLive: Layer.Layer<Clock.Clock | RefreshFrameSource.RefreshFrameSource> = Clock.layer.pipe(
  Layer.provideMerge(frames),
)

/**
 * The DOM's late frames, for its Frame loop (`Clock.LateFrames`): `requestAnimationFrame`'s timestamps are on
 * `performance.now()`'s timebase, the Clock's `now()`, so a frame whose callback ran more than 25 ms after its
 * timestamp was delayed by a long task.
 */
// #1026; 25 ms since #1028 (Q11), 40 before, Motion's line for "main thread work" (`MAX_START_DELAY`,
// motion-dom 14.6 `resolve-start-time.mjs`). ADR-0027 *Amendment (#1028)* has the sources (Chromium's
// `time_clamper.cc` and `page_animator.cc`, Firefox's `Performance.cpp` and `nsRFPService.cpp`, Brave's
// `time_clamper.cc`, Tor Browser's base profile).
// - On time, a frame's callback reads less than 3 ms after its timestamp in Chrome, Safari and Brave, and in
//   Firefox at its defaults or with its fingerprinting protection. With `privacy.resistFingerprinting` (Tor
//   Browser's), both clocks sit on a 16.7 ms grid with jitter: 16.7 ms often, 33.3 rarely (late, at 25), never
//   50. Only a 100 ms clamp misreads past 40 (resistFingerprinting before Firefox 102, or a raised
//   `privacy.reduceTimerPrecision.microseconds`), which 40 didn't guard against either.
// - Why 25: past resistFingerprinting's common 16.7 ms reading, and short of two 60 Hz frames (33.3 ms) by
//   more than a frame's jitter.
// - What 25 catches (measured in Chromium at 60 Hz): the frame after a held one is stamped at the last vsync
//   the held one ran past. A frame held 33.3–40 ms, past two frames, is followed by one whose dt holds a frame
//   of the task's time, which a new row's fade took at its second frame at 40, 0.06 → 0.17 (Solid's HL3). One
//   held 25–33 ms is followed by one stamped a frame after it, whose dt holds none. Faster displays' two frames
//   are shorter, so there a 25–33 ms hold hitches too, and 25 catches it.
// - What 25 costs: nothing at 60 Hz or faster, since the rule leaves a step of a 60 Hz frame or less alone.
//   Slower, a misread trims one step of a new run to 1/60 s: no jump, it lands half a frame later. Telling a
//   frame late is the line's one use: since #1050 a frame a long task delayed is told by its gap too (core's
//   `FirstSteps.lateByGap`), which WebKit and Gecko need, stamping a late frame near when it ran, so that it
//   never reads late. Before, the line also trimmed a run that waited past it for its first frame (#1048).
export const LateFramesDomLive = Layer.succeed(Clock.LateFrames, { ranAfter: 25 })
