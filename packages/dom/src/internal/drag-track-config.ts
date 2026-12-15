/**
 * A drag track's config, read once as a drag starts: `DragTrack`'s, re-exported there. In a module of its
 * own, so an element's code that reads it ships none of the track, which comes with the `drag` Feature.
 */
// #1124's PR 4, Q14 (the size pass): out of `unstable/DragTrack.ts`. `DomWard` reads it as every element's
// drag starts, and its track comes through the `drag` Feature, so an app whose Features bring no drag ships
// none of it, as `wardWith`'s didn't.
import type * as Drag from "@wardic/core/Drag"
import type * as InputSource from "@wardic/core/InputSource"
import type * as ProjectionSystem from "../ProjectionSystem.ts"
import type * as DragTransition from "../unstable/DragTransition.ts"
import type * as WardConfig from "../unstable/WardConfig.ts"

/** A drag's config, read once as it starts: the `drag` props of a Wardic element. */
export interface DragTrackConfig {
  /** `true` = free; `"x"`/`"y"` = axis-locked. */
  readonly axis: boolean | "x" | "y"
  /**
   * `true`: the drag takes no **Drag claim** and is never refused, so a draggable ancestor can
   * drag with it (Motion's `dragPropagation`). Default `false`.
   */
  readonly propagation?: boolean | undefined
  /**
   * Optional numeric constraints (per axis) on the element's x/y, whichever gesture moved it there
   * (Motion's): the drag keeps it within them, and a Fling springs back
   * to an edge it would cross. A projection node's x/y is its drag offset.
   */
  readonly constraints?: Drag.Bounds | undefined
  /** Rubber-band resistance past `constraints`: 0 a hard clamp. Default {@link DragTransition.DEFAULT_DRAG_ELASTIC}. */
  readonly elastic?: number | undefined
  /** Fling on release (default true); `false` releases with no velocity. */
  readonly momentum?: boolean | undefined
  /** Spring back to the origin on release: both edges at 0. */
  readonly snapToOrigin?: boolean | undefined
  /**
   * Motion's `dragDirectionLock`: each gesture starts once it passes 10 px on one
   * axis, and drags, claims and releases on that axis alone (`DragRecognizer.drag`'s `lock`).
   */
  readonly directionLock?: boolean | undefined
  /** What the release runs on: the element's drag transition, resolved ({@link DragTransition.dragTransitionOf}). */
  readonly transition: ProjectionSystem.DragTransition
  /**
   * Motion's `dragListener`: `false`, the element's own presses start no drag and stop no
   * release; only its **Drag controls**' starts do. Default `true`.
   */
  // A predicate, asked of each down (probe: behaviour-runes): an element that drags from part of itself
  // alone hears a press there, and any press while it doesn't (the hooks' Grips).
  readonly listen?: boolean | ((down: InputSource.PointerLikeEvent) => boolean) | undefined
}

/** The drag props a track's config is read from: an element's, its axis and its constraints resolved by the binding. */
export type DragOptions = Pick<WardConfig.WardDragConfig, "dragElastic" | "dragMomentum" | "dragSnapToOrigin" | "dragPropagation" | "dragDirectionLock" | "dragListener">

/**
 * A track's config from an element's drag props (#793), for every binding: `axis` and `constraints` as
 * the binding resolved them, `transition` the element's drag transition ({@link DragTransition.dragTransitionOf}),
 * which its layout node shares.
 */
// #793 (PR 2): solid's `create-ward.tsx`'s `trackConfig`, moved to dom for both bindings' tracks.
export const trackConfigOf = (c: DragOptions, axis: boolean | "x" | "y", constraints: Drag.Bounds | undefined, transition: ProjectionSystem.DragTransition): DragTrackConfig => ({
  axis,
  constraints,
  elastic: c.dragElastic,
  momentum: c.dragMomentum,
  snapToOrigin: c.dragSnapToOrigin,
  propagation: c.dragPropagation,
  directionLock: c.dragDirectionLock,
  transition,
  listen: c.dragListener,
})
