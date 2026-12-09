/**
 * What a sensor or a scroll given a hooks ward that core's ward runs reads of it: its events, heard by name,
 * and the element it's on, followed. Kept on the ward under a key of its own, so what reads it brings no
 * ward with it.
 *
 * @module
 */
// #1124's PR 4: `sensedOf`'s (`ward.tsx`) for core's wards. With step 6 every hooks ward's is this one.
import type * as Drag from "@wardic/core/Drag"
import * as Predicate from "effect/Predicate"
import type { Accessor } from "solid-js"
import type { WardEvent, WardEvents } from "../lifecycle.ts"
import type { Listener } from "../waiters.ts"

/** Where a hooks ward that core's ward runs keeps what a sensor reads of it. */
export const CORE_SENSED: unique symbol = Symbol("wardic.hooks.core.sensed")

/** What a sensor reads of a hooks ward that core's ward runs: its events, each payload the hooks' own, and its element. */
export interface CoreSensed {
  /** `listener` told each `name` from now on, until the stop it hands back: the gesture it's of watched from now on. */
  readonly listen: <E extends WardEvent>(name: E, listener: Listener<WardEvents[E]>) => () => void
  /** `listener` told each sample its drag tells from now on, until the stop it hands back: none for one that doesn't drag. */
  readonly listenSamples: (listener: (sample: Drag.Sample) => void) => () => void
  /** The element it's on, followed: none before its first. */
  readonly element: Accessor<HTMLElement | undefined>
}

/** What a sensor reads of `ward`, a hooks ward that core's ward runs: none for any other. */
export const coreSensedOf = (ward: unknown): CoreSensed | undefined => {
  if (!Predicate.hasProperty(ward, CORE_SENSED)) return undefined
  return ward[CORE_SENSED] as CoreSensed
}
