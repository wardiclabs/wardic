/**
 * `createFocus` (#548): in a module of its own, so it brings the `focus` Feature only to an app that uses it,
 * and on the pages that do (ADR-0067, *Amendment (#548)*).
 *
 * @module
 */
import type * as Feature from "@wardic/dom/unstable/Feature"
import * as Focus from "@wardic/dom/unstable/features/Focus"
import * as Keys from "@wardic/dom/unstable/features/Keys"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import { isServer } from "@solidjs/web"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect } from "solid-js"
import { useBrought } from "./provider.tsx"
import { type Sensor, type PageTarget, watchSensorOf } from "./sensors.tsx"
import { CLIENT_ONLY } from "./solid-reactivity.ts"
import { isWard, sensedOf } from "./ward.tsx"
import { coreSensedOf } from "./hooks/core-sensed.ts"

/** What it brings (ADR-0067 decision 12): its gesture's Feature, whatever its section has (#511). */
const FOCUS: ReadonlyArray<Feature.Feature> = [Focus.focus]

/** `createFocus`'s forms: a sensor to give to a `ref`; or, given its element or a ward first, its reading. */
export interface CreateFocus {
  (): Sensor<boolean>
  (target: PageTarget): Accessor<boolean>
}

/**
 * `true` while the element it's given to as a `ref` has focus, `false` once it loses it, however it
 * got it: a pointer's click counts, where `whileFocus` counts only a focus the browser shows. Given its
 * element first, it reads that one; given a ward, the element the ward is on.
 *
 * @example
 * const focused = createFocus()
 * <input ref={focused} />
 * <p class="hint" hidden={!focused()}>Press Enter to search</p>
 * @see https://wardic.dev/reference/solid/gestures/create-focus
 */
// The core focus watch, not `visible` only. Given a ward (#884), it watches the ward's element, following
// it: a ward's focus events (#1110) are a visible focus's, so its own recognizer, any focus, can't be asked.
export const createFocus: CreateFocus = ((target?: PageTarget): Sensor<boolean> | Accessor<boolean> => {
  const services = useBrought(FOCUS)
  if (isWard(target)) {
    const sensor = watchSensorOf<boolean>((element, handlers) => GestureFeatures.serviceOf(services(), Keys.FocusGesture).watch(element, {}, handlers), false)
    if (isServer) return () => sensor()
    // A ward `wardWith` runs, or one core's ward runs (#1124's PR 4): the element it's on, followed.
    const element = UndefinedOr.match(sensedOf(target), { onDefined: (sensed) => sensed.element, onUndefined: () => UndefinedOr.map(coreSensedOf(target), (core) => core.element) })
    if (Predicate.isUndefined(element)) return () => sensor()
    createEffect(
      element,
      (element) => {
        if (Predicate.isNotUndefined(element)) sensor(element)
      },
      CLIENT_ONLY,
    )
    return () => sensor()
  }
  return watchSensorOf<boolean>((element, handlers) => GestureFeatures.serviceOf(services(), Keys.FocusGesture).watch(element, {}, handlers), false, target)
}) as CreateFocus
