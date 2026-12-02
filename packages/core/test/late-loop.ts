// The late-frame loop the Batch's and the Live values' tests share (#1026, #1046).
import * as Clock from "@wardic/core/Clock"
import * as FrameLoop from "@wardic/core/FrameLoop"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as PubSub from "effect/PubSub"
import * as Stream from "effect/Stream"

/**
 * A Frame loop on a Clock whose frames the test pushes: each stamped and run when the test says, the loop
 * telling a frame run more than 40 ms past its stamp late (`Clock.LateFrames`, #1026). Shared by the tests
 * of what a late frame does to a run's first steps (#1046).
 */
export const lateLoop = Effect.fnUntraced(function* () {
  const pubsub = yield* PubSub.unbounded<number>()
  const at = { stamp: Number.NaN, ran: 0 }
  const clock = Layer.succeed(Clock.Clock, { ticks: Stream.fromPubSub(pubsub), tick: () => Effect.void, now: () => at.ran, frameAt: () => at.stamp })
  const loop = FrameLoop.layer.pipe(Layer.provide(Layer.succeed(Clock.LateFrames, { ranAfter: 40 })), Layer.provideMerge(clock))
  /** A frame stamped `stamp` (ms), its callback run at `ran`, `dt` seconds since the one before. */
  const advance = (dt: number, stamp: number, ran: number) =>
    Effect.suspend(() => {
      at.stamp = stamp
      at.ran = ran
      return PubSub.publish(pubsub, dt)
    })
  return { loop, advance, at }
})
