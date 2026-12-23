/**
 * **An element's own drag controls**: a binding's `start`, `stop` and `cancel` of an element's drag from code, as
 * **Drag controls** do, with no controls given to the element. `start(event)` hands a pointer pressed elsewhere, a
 * handle or a track, to the element's drag, which then follows it as if it had pressed the element; `stop()` ends a
 * drag as a release would, and `cancel()` where it is, whether the element's own press started it or a handed one did.
 *
 * Made at their first use from what the element's drag track keeps ({@link DragTrack.OwnTrack}): the watch of the
 * presses handed to it is started at the first `start`, and the ends of its own presses' drag at the first `stop` or
 * `cancel`. A page whose app never asks for them makes none of it, and one that never imports this module ships none.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// #1129: a hooks grip's `start`, `stop` and `cancel` (`@wardic/solid/hooks`' `createGrip`). Apart from `DragTrack`, so
// an app that drags and never asks for them ships none of this (the size gate's `s2-drag`, the grill's Q2).
import * as DragRecognizer from "@wardic/core/DragRecognizer"
import * as InputFeed from "@wardic/core/InputFeed"
import * as InputSource from "@wardic/core/InputSource"
import * as DragStart from "@wardic/core/unstable/DragStart"
import * as WatchStart from "@wardic/core/unstable/WatchStart"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as DragControls from "./DragControls.ts"
import * as DragTrack from "./DragTrack.ts"
import * as DomWard from "./DomWard.ts"

/** Each track's own controls, made at their first use. */
// Module state (#460, Q7): each track's, held weakly by what it keeps.
const MADE = /*#__PURE__*/ new WeakMap<DragTrack.OwnTrack, DragControls.ControlledDrag>()

/**
 * The controls over `element`'s drag, its ward's on the page: `undefined` where it has no drag running (none, one
 * waiting for its layout node, or one ended) and where Drag controls given to it drive it.
 *
 * @example
 * UndefinedOr.map(DragTrackControls.controlledDragOf(card), (controls) => controls.cancel())
 */
export const controlledDragOf = (element: Element): DragControls.ControlledDrag | undefined => UndefinedOr.map(DomWard.ownDragOf(element), controlledOf)

/**
 * Whether `element`'s drag is at rest, held by no gesture and with no release of its running: `undefined` where it has
 * no drag running. For a binding that starts its drag again as a grip of it is made, so it keeps what its controls are
 * made of, without ending a release on its way.
 */
export const dragAtRest = (element: Element): boolean | undefined => UndefinedOr.map(DomWard.dragTrackOf(element), DragTrack.atRest)

/** The controls over a track's drag, what it keeps `own`: made at the first call, none once its Scope has closed. */
const controlledOf = (own: DragTrack.OwnTrack): DragControls.ControlledDrag | undefined => {
  if (own.scope.state._tag === "Closed") return undefined
  const made = MADE.get(own)
  if (Predicate.isNotUndefined(made)) return made
  const controls = controlsOf(own)
  MADE.set(own, controls)
  return controls
}

/**
 * A track's own controls: `start` hands a press elsewhere to its element, through the watch of the downs handed to
 * it, started at the first `start`, and does nothing while the element is held by a drag; `stop` and `cancel` end
 * the gesture on, its own presses' or a handed one's, the ends of its own presses' made at the first.
 */
const controlsOf = (own: DragTrack.OwnTrack): DragControls.ControlledDrag => {
  let handed: DragControls.ControlledDrag | undefined = undefined
  let ends: DragRecognizer.AdoptableDrag | undefined = undefined
  const endsNow = (): DragRecognizer.AdoptableDrag => {
    if (Predicate.isUndefined(ends)) ends = DragStart.endsOf(own.drag, own.scope)
    return ends
  }
  return {
    start: (event, options) => {
      if (MutableRef.get(own.state).held) return
      if (Predicate.isUndefined(handed)) handed = handedOf(own)
      UndefinedOr.map(handed, (controls) => controls.start(event, options))
    },
    stop: () => {
      endsNow().stop()
      UndefinedOr.map(handed, (controls) => controls.stop())
    },
    cancel: () => {
      endsNow().cancel()
      UndefinedOr.map(handed, (controls) => controls.cancel())
    },
  }
}

/**
 * The grabs of the downs handed to a track's element, and of their ends alone, told to its own grabs' handlers,
 * which hear the rest: a down handed to it stops its running release as its own press does, and a press of one
 * that ends with no drag lets it go on.
 */
const handedGrabsOf = (grabs: InputFeed.Handlers<InputSource.PointerLikeEvent>): InputFeed.Handlers<InputSource.PointerLikeEvent> => {
  let pressing = false
  return {
    on: (event) => {
      if (DragTrack.isAdoptedGrab(event)) {
        pressing = true
        return grabs.on(event)
      }
      if (Bool.and(pressing, DragTrack.isPressEnd(event))) {
        pressing = false
        grabs.on(event)
      }
    },
    onDefect: grabs.onDefect,
  }
}

/**
 * The watch of the downs handed to a track's element, beside its own presses' drag, which goes on as it was: a drag of
 * those alone, on the adoptable feed, its samples told to the track's, and their grabs. Started as the track's were,
 * with no Effect run where they were, else on its binding's runtime; the controls over it.
 */
const handedOf = (own: DragTrack.OwnTrack): DragControls.ControlledDrag | undefined => {
  const element = own.opts.element
  const handed: DragTrack.HandedThreshold = { distance: undefined }
  const options = DragTrack.handedOptionsOf(own.opts, handed)
  const pointer = InputSource.adoptablePointerOf(own.input, element)
  const grabs = handedGrabsOf(own.grabs)
  const context = own.context
  if (Predicate.isNotUndefined(context)) {
    const drag = DragStart.startDrag(element, options, own.samples, own.input, context, own.scope)
    WatchStart.startFeed(pointer, grabs, context, own.scope)
    return DragTrack.controlledOf(own.opts, own.state, own.input, drag, handed)
  }
  let made: DragControls.ControlledDrag | undefined = undefined
  own.opts.watch(() =>
    Effect.gen(function* () {
      const drag = yield* DragRecognizer.watchDrag(element, options, own.samples)
      yield* InputFeed.watch(pointer, grabs)
      made = DragTrack.controlledOf(own.opts, own.state, own.input, drag, handed)
    })
  )
  return made
}
