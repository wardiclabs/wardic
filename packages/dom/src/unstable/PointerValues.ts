/**
 * The pointer over an element as **Live values**, for every DOM binding: where it is in the element's
 * pixels and how far across the element's box, the box's size, and whether it's inside, each an Atom
 * a binding's element binds, set within the pointer's own events and read until the Scope ends.
 * Plain pointer events, not the hover gesture: a finger counts only when asked (it never hovers),
 * and a drag suppresses nothing. Foldkit's `Wardic.pointer` reads it on the Handle's registry.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #833: the storefront's spotlight and magnifier each listened to the pointer
// and did the arithmetic themselves, where the Solid ward's `when("hover")` is its own per-move listener; core's
// recognizer knows hover's edges alone, and a per-move Message on Foldkit would render per move (decision 23).
import * as Report from "@wardic/core/unstable/Report"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Num from "effect/Number"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import type * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"

/** A pointer's type, as its events name it. */
export type PointerType = "mouse" | "pen" | "touch"

/** What `pointer` takes: the pointer types that count, a mouse and a pen unless given, since a finger never hovers. */
export interface Options {
  readonly types?: ReadonlyArray<PointerType> | undefined
}

/**
 * The pointer over an element: its place in the element's pixels, from the box's top left; its
 * progress across the box, from 0 at the left or top edge to 1 at the right or bottom; the box's
 * size, as last measured at a pointer event; and whether it's inside: on since the pointer came in
 * or a finger pressed, off at its leave. A leave keeps the place: what returns to rest with it is a
 * derived Atom over `inside`. A finger's capture keeps `inside` on while it moves off the box, until
 * it lifts, and the place then runs past the box while the progress stays clamped.
 */
export interface PointerValues {
  readonly x: Atom.Atom<number>
  readonly y: Atom.Atom<number>
  readonly xProgress: Atom.Atom<number>
  readonly yProgress: Atom.Atom<number>
  readonly width: Atom.Atom<number>
  readonly height: Atom.Atom<number>
  readonly inside: Atom.Atom<boolean>
}

const MOUSE_AND_PEN: ReadonlyArray<PointerType> = ["mouse", "pen"]

/** The events that place the pointer: its entry, each move, and a press, which is how a finger arrives. */
const PLACING: ReadonlyArray<string> = ["pointerenter", "pointermove", "pointerdown"]

const UNIT = { minimum: 0, maximum: 1 } as const

/** A value whose dependent threw as it was set: an app's Atom over the pointer, say. */
const DEPENDENT_FAILED = "wardic.pointer: its dependent failed"


/** `offset` as progress across `length`: 0 for a box with none. */
const progressOf = (offset: number, length: number): number => {
  if (length <= 0) return 0
  return Num.clamp(offset / length, UNIT)
}

/**
 * The pointer over `element` as {@link PointerValues}, on the Environment's `AtomRegistry`, until the
 * Scope ends: its Atoms are mounted on the registry while read, so a set holds before anything binds
 * them, and its listeners are the element's own.
 */
export const pointer: (element: Element, options?: Options) => Effect.Effect<PointerValues, never, AtomRegistry.AtomRegistry | Scope.Scope> = Effect.fnUntraced(
  function* (element: Element, options: Options = {}) {
    const registry = yield* AtomRegistry.AtomRegistry
    // Where a value's failure is reported (#979, row 14): what the pointer is read in, a provider's runtime.
    const context = yield* Effect.context<never>()
    const types = UndefinedOr.match(options.types, { onUndefined: () => MOUSE_AND_PEN, onDefined: identity })
    const x = Atom.make(0)
    const y = Atom.make(0)
    const xProgress = Atom.make(0)
    const yProgress = Atom.make(0)
    const width = Atom.make(0)
    const height = Atom.make(0)
    const inside = Atom.make(false)
    // Mounted while read, not kept alive, as the scroll reader's Atom is: a kept-alive Atom's node never leaves the registry.
    const unmounts = [registry.mount(x), registry.mount(y), registry.mount(xProgress), registry.mount(yProgress), registry.mount(width), registry.mount(height), registry.mount(inside)]
    const counts = (event: Event): boolean => Arr.contains(types, (event as PointerEvent).pointerType as PointerType)
    // #979, row 14 (ADR-0074): a value whose dependent throws, an app's Atom over it, is its own: every value
    // is set at each event. Before, a throw at `x` left the rest unset, uncaught, every move. Reported once a
    // run of events that threw, at the run's first, with its key; a clean event ends the run.
    // A run of events whose sets threw, reported at its first throw, and whether this event's did.
    let failing = false
    let eventThrew = false
    /** The value `key`'s set threw: reported at a run's first throw. Its failure path alone. */
    const valueFailed = (key: string, defect: unknown): void => {
      if (Bool.not(Bool.or(eventThrew, failing))) Report.failureOn(context, DEPENDENT_FAILED, Cause.die(defect), { key }, "WARDIC_CALLBACK_THREW")
      eventThrew = true
    }
    const place = (event: Event): void => {
      if (Bool.not(counts(event))) return
      const { clientX, clientY } = event as PointerEvent
      const box = element.getBoundingClientRect()
      const left = clientX - box.left
      const top = clientY - box.top
      // Per event, a try at each set, written in place: an event's sets done, a run that threw goes on, or a
      // clean event ends it.
      try {
        registry.set(x, left)
      } catch (defect) {
        valueFailed("x", defect)
      }
      try {
        registry.set(y, top)
      } catch (defect) {
        valueFailed("y", defect)
      }
      try {
        registry.set(xProgress, progressOf(left, box.width))
      } catch (defect) {
        valueFailed("xProgress", defect)
      }
      try {
        registry.set(yProgress, progressOf(top, box.height))
      } catch (defect) {
        valueFailed("yProgress", defect)
      }
      try {
        registry.set(width, box.width)
      } catch (defect) {
        valueFailed("width", defect)
      }
      try {
        registry.set(height, box.height)
      } catch (defect) {
        valueFailed("height", defect)
      }
      try {
        registry.set(inside, true)
      } catch (defect) {
        valueFailed("inside", defect)
      }
      if (eventThrew) {
        eventThrew = false
        failing = true
        return
      }
      if (failing) failing = false
    }
    const leave = (event: Event): void => {
      if (Bool.not(counts(event))) return
      try {
        registry.set(inside, false)
      } catch (defect) {
        valueFailed("inside", defect)
      }
      if (eventThrew) {
        eventThrew = false
        failing = true
        return
      }
      if (failing) failing = false
    }
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        Arr.forEach(PLACING, (type) => element.addEventListener(type, place))
        element.addEventListener("pointerleave", leave)
      }),
      () =>
        Effect.sync(() => {
          Arr.forEach(PLACING, (type) => element.removeEventListener(type, place))
          element.removeEventListener("pointerleave", leave)
          Arr.forEach(unmounts, (unmount) => unmount())
        }),
    )
    return { x, y, xProgress, yProgress, width, height, inside }
  },
)
