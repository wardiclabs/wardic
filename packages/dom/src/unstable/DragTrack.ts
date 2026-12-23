/**
 * The binding-orchestrated drag track (ADR-0004 response half), for every DOM binding: each binding
 * runs it through `driveDragTrack`, handing it a `watch` for its element's watch Scope, a `fork` for
 * its responses and a `setDragging` for its `dragging` state.
 *
 * DESIGN (locked via grilling, subtask 22c): on a drag-enabled element `x`/`y`
 * are DIRECT-SET by the pointer (1:1, NOT sprung) while the spring spine keeps
 * driving every OTHER key + `whileDrag`. Ownership of `x`/`y` is DYNAMIC: the
 * drag owns them while held AND during the release tail; once the release
 * settles, ownership returns to the spring (so a later `animate.x`/`y` or a
 * layout/Reorder FLIP can take over from the rested position). A Retarget that
 * changes `x` or `y` during the release takes them over sooner (#340, ADR-0016
 * *Amendment (#340)*), as a newer animation of Motion's value does: the release
 * stops where it is, tells no end, and the spring goes on from there, at the
 * release's velocity ({@link DragTrack.takeRelease}).
 *
 * This module is the RESPONSE half (binding orchestration). Core ships the
 * RECOGNITION (`drag()`, kept to its axis and holding its **Drag claim**), the
 * constraint (`Drag.constrain`) and the inertia PRIMITIVE (`inertia`, `inertiaVec`); the
 * constraints on the element's x/y, the release driver, the gate writes, and the
 * snapshot sync are response concerns and live here (ADR-0004, ADR-0016 *Amendment (#140)*).
 *
 * STRUCTURE (ADR-0032, ADR-0055 *Amendment (#379)*): input is handled inside its event, by two
 * watches in the element's watch Scope, with no fiber of the track's own at rest:
 *   - the drag's samples (`DragRecognizer.watchDrag`): a gesture's bookkeeping, then the direct-set,
 *     or at the "end" the release;
 *   - bare pointer-downs from the Primary pointer ("grabs", `InputFeed.watch`), which stop a
 *     running release, so a re-grab mid-release stops the tail where it is, and the ends of its
 *     presses, which let a projection node's release go on after a press that didn't drag.
 * Each response is an Effect, run by `fork` on the provider runtime: its fiber starts at once and
 * runs to its end inside the event (stopping a release interrupts a parked fiber in the caller's
 * stack), and a release it starts, in a `FiberHandle`, is forked from it, keeping the runtime's
 * scheduler, so it is on the Frame loop before its task ends. The next sample or grab interrupts it,
 * which removes it from the loop at once. A response that fails is reported, and the next event's
 * runs (ADR-0055 *Amendment (#379)*, Q4).
 *
 * **Drag controls** (#431, Motion's `useDragControls`) given to the element start its drag from a
 * pointer pressed elsewhere: the track hands it to the element's pointer feed
 * (`InputSource.adoptPointer`), whose adopted down the recognizer starts from as from a press on the
 * element, and its grab stops a running release. `snapToCursor` moves the element's centre under the
 * pointer there and then; `distanceThreshold` is that gesture's threshold. Their `stop` ends the drag
 * as a release would; `cancel` ends it where it is, with no release and no `onDragEnd`. With
 * `listen: false` (Motion's `dragListener={false}`) the element's own presses neither drag it nor stop
 * its release. The track subscribes to the controls while its watch Scope is open, so an element an
 * `<AnimatePresence>` is taking out (disposed) starts none, as Motion's doesn't.
 *
 * The samples subscribe before the grabs, so one event's samples reach the track
 * before its grab: a Stale gesture's "end" (ADR-0019, rule B) starts its release and
 * the grab of the same down stops it before its first frame, on every Environment.
 * The track's state is a plain `MutableRef`: each response runs to completion, and a
 * release is stopped before the next response changes the state.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `drag-track.ts`, moved to dom for every DOM binding's drag.
import * as Drag from "@wardic/core/Drag"
import type * as FrameLoop from "@wardic/core/FrameLoop"
import * as Inertia from "@wardic/core/Inertia"
import * as InputFeed from "@wardic/core/InputFeed"
import * as InputSource from "@wardic/core/InputSource"
import type * as Point from "@wardic/core/Point"
import * as DragRecognizer from "@wardic/core/DragRecognizer"
import type * as Values from "@wardic/core/Values"
import * as Machine from "@wardic/core/Machine"
import * as Microtask from "@wardic/core/Microtask"
import * as Probe from "@wardic/core/Probe"
import type * as FlushGate from "../FlushGate.ts"
import type * as ProjectionSystem from "../ProjectionSystem.ts"
import * as Report from "../Report.ts"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FiberHandle from "effect/FiberHandle"
import { constFalse, constUndefined, constVoid, identity } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as DragConstraints from "./DragConstraints.ts"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as Diagnostic from "@wardic/core/unstable/Diagnostic"
import type * as WardConfig from "./WardConfig.ts"
import * as DragControls from "./DragControls.ts"
import * as DragTransition from "./DragTransition.ts"
import * as Failing from "../internal/failing.ts"
import type { DragTrackConfig } from "../internal/drag-track-config.ts"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import * as DragStart from "@wardic/core/unstable/DragStart"
import * as WatchStart from "@wardic/core/unstable/WatchStart"


/**
 * The element's values as its drag reads and writes them: `values` and `velocities` by key, when `x`
 * and `y` last moved, and the clock's time. The drag goes on from where the element is, and leaves it
 * where the drag left it, its speed with it.
 */
// The spine's mutable Snapshot, the same object `runSpine` holds: each key's last value, a number or a
// string (ADR-0024).
export interface DragSnapshot {
  values: Values.Values
  velocities: Record<string, number>
  /** When the drag last moved `x` and `y`: their velocity holds 30 ms from then. */
  drawnAt: Record<string, number>
  /** The time now, on the element's provider's Clock. */
  readonly now: () => number
}

// #1124's PR 4, Q14: a track's config, in a module of its own, so an element's code that reads it as its drag
// starts (`DomWard`'s) ships none of the track, which comes with the `drag` Feature.
export { type DragOptions, type DragTrackConfig, trackConfigOf } from "../internal/drag-track-config.ts"

/** What the track's watches and responses run with: the provider's services and the gestures' input (#511). */
export type TrackServices = WardicServices.WardicServices | InputSource.InputSource

/** Options for {@link driveDragTrack}. */
export interface DragTrackOptions {
  /**
   * Runs the track in the element's watch Scope: its watches subscribed now, with no
   * fiber, until the element goes and the Scope closes, which stops a running release. A run of throws
   * from a watch's fold goes to the `onDefect` it's given, at its first (#209: each binding owns the Scope).
   */
  readonly watch: (track: (onDefect: InputFeed.OnDefect) => Effect.Effect<void, never, Scope.Scope | TrackServices>) => void
  /**
   * Starts the track in the element's watch Scope now, with no Effect run, where its runtime is quiet
   * (`Quiet.quietOn`): `track` handed the runtime's `context`, the Scope and the gestures' input, its watches
   * subscribed as `watch` subscribes them, with no span and no log. Whether it did: where it didn't, or none is
   * given, `watch` runs the track.
   */
  // #1124's PR 4, the sixth speed pass (Q39).
  readonly start?:
    | ((track: (onDefect: InputFeed.OnDefect, context: Context.Context<WardicServices.WardicServices>, scope: Scope.Scope, input: InputSource.InputSource["Service"]) => void) => boolean)
    | undefined
  /**
   * Runs a response forked on the provider runtime: its fiber starts at once and runs to its
   * end inside the event. A release it forks keeps the runtime's scheduler, a host's if it gave one,
   * not a `runSync`'s sync one, which would resume
   * the release's yields on a microtask.
   */
  readonly fork: (response: Effect.Effect<void, never, TrackServices>) => void
  /** The provider-owned flush gate; the drag writes `x`/`y` into `id`. */
  readonly gate: FlushGate.Shape
  /** The element's gate id (shared with the spine, so writes merge). */
  readonly id: string
  /** The live element the drag recognizer attaches to. */
  readonly element: HTMLElement
  /** The spine's Snapshot object (shared — see {@link DragSnapshot}). */
  readonly snapshot: DragSnapshot
  /** Merge a value-map into the presence snapshot (mirrors the spine's recordFrame). */
  readonly recordFrame: (value: Values.Values) => void
  /** Flip the reactive `dragging` signal the spine reads for `whileDrag` + key stripping. */
  readonly setDragging: (dragging: boolean) => void
  /**
   * Told before the drag reads where the element rests, or writes `x`/`y`: a Batch member's element
   * takes its transform from its Batch then (#665's PR 4), so the drag starts where the Batch drew it,
   * and is the only one drawing it. Omitted, nothing is told.
   */
  readonly claim?: (() => void) | undefined
  /** The static drag config (read once at setup). */
  readonly config: DragTrackConfig
  /**
   * When the element is a projection node, the drag feeds the projection
   * instead of writing raw `x`/`y`, which stay the element's own, drawn on top:
   * grab → `dragStart`, each sample → `dragMove(offset)`, release →
   * `dragEnd(velocity)` (its Release offset — the free tail is skipped), a press →
   * `stopRelease`, a press that ends with no drag → `resumeRelease`. Absent ⇒ free drag.
   */
  readonly projection?: ProjectionSystem.DragHandle | undefined
  /**
   * The gesture's axis, read at each gesture's "start" and held until its "end"
   * (`true` = free), in place of `config.axis`: the axis it moves on and claims
   * (internal: a `<Reorder>` item, whose group decides the axis per gesture, D5).
   */
  readonly axisAt?: (() => boolean | "x" | "y") | undefined
  /**
   * Each sample, after its projection write: after `dragMove` for "start" and
   * "move", after `dragEnd` for "end", so a reader of the handle's `dragOffset()`
   * sees this sample (internal: a `<Reorder>` item's group).
   */
  readonly onSample?: ((sample: Drag.Sample) => void) | undefined
  /**
   * The release came to rest on its own (Motion's `onDragTransitionEnd`): its Fling or its
   * spring back finished, or it was dropped where it rests. Told after the gate's flush of the rest
   * value. Not for one a grab stopped. A free drag's only: a layout node's release is its Release
   * offset, which the projection tells.
   */
  readonly onReleaseEnd?: (() => void) | undefined
  /**
   * Whether its animations are skipped (its nearest `WardicConfig`'s `skipAnimations`), read at
   * each release: a skipped one lands at once where it would come to rest. Omitted, never.
   */
  readonly skipAnimations?: (() => boolean) | undefined
  /**
   * An element constraint (Motion's `dragConstraints={ref}`): the container whose box
   * the element's must stay inside, in place of `config.constraints`. It's measured at each drag's
   * start, and again when the element or the container resizes; a resize that changes the bounds
   * moves an element at rest (or releasing, which it stops) to keep its place within them (Motion's
   * `scalePositionWithinConstraints`). A container not there at a drag's start leaves it unconstrained.
   */
  readonly container?: DragConstraints.DragContainer | undefined
  /**
   * The **Drag controls** given to the element (Motion's `dragControls`): the track subscribes to
   * them while its watch Scope is open.
   */
  readonly controls?: DragControls.WardicDragControls | undefined
  /**
   * Whether the track keeps what its own controls are made of ({@link DragTrack}'s `own`), for a binding that may start,
   * stop or cancel its drag from code: none kept where it's not given, and where `controls` are, which drive it.
   */
  // #1129: the owner's word on the review, only a row a grip was made for keeps it.
  readonly keepsOwn?: boolean | undefined
  /**
   * Where the drag's points are (its nearest `WardicConfig`'s `transformPagePoint`): read at
   * each down, and applied to its every point and to the box its snap to the cursor measures.
   * Omitted, as they are.
   */
  readonly mapPoint?: (() => WardConfig.WardicTransformPoint | undefined) | undefined
}

/** A point mapping now (#443): the config's, else the point as it is. */
const mapPointOf = (mapPoint: DragTrackOptions["mapPoint"]): WardConfig.WardicTransformPoint =>
  UndefinedOr.match(UndefinedOr.match(mapPoint, { onUndefined: constUndefined, onDefined: (read) => read() }), { onUndefined: () => identity, onDefined: identity })

/** A drag config's axis as core's: `true` (free) is `"xy"`. */
const toDragAxis = (axis: boolean | "x" | "y"): Drag.Axis =>
  Match.value(axis).pipe(
    Match.when("x", () => "x" as const),
    Match.when("y", () => "y" as const),
    Match.orElse(() => "xy" as const),
  )

/**
 * The track's state: `base` is the rebase point, `position` the live absolute position,
 * `held` whether a gesture is on (from its "start" to its "end"), `axis` the axes it
 * moves on, read at its "start", `bounds` the constraints: the config's, or an element
 * constraint's as last measured (#273), and whether a release runs, or a grab stopped one (#279).
 */
interface DragTrackState {
  readonly base: Point.Point
  readonly position: Point.Point
  readonly held: boolean
  readonly axis: Drag.Axis
  readonly bounds: Drag.Bounds | undefined
  /** A free drag's release runs (#279): set at its start, cleared at its rest. */
  readonly releasing: boolean
  /** A grab stopped that release (#279): a press that ends with no drag starts it again, from rest. */
  readonly stopped: boolean
  /**
   * A layout node's snap to the cursor at its controls' start (#431): its drag offset, the projection's
   * drag begun there, until the gesture starts from it or the press ends with none.
   */
  readonly snapped: Point.Point | undefined
}

/** The track's one cell, written by its handlers and by its release's sink, never at once. */
export type TrackState = MutableRef.MutableRef<DragTrackState>

/** A track's kinds of failure, each with its own run: a response at each sample, a measure, a release. */
// #979 group I, row 28 (ADR-0074 decision 3): each was reported at every throw.
type TrackFailure = "release" | "measuring" | "response"

/** `report`, at the start of a run of `kind`'s failures on the track: nothing while one is on. */
const atRunStart = (failing: Failing.Failing<TrackFailure>, kind: TrackFailure, report: Effect.Effect<void>): Effect.Effect<void> =>
  Effect.suspend(() => {
    if (Failing.firstThrowOf(failing, kind)) return report
    return Effect.void
  })

const ORIGIN: Point.Point = { x: 0, y: 0 }

/**
 * A projection node's release velocity (ADR-0016, *Amendment (velocity family)*, decision 2):
 * the "end" sample's, the pointer's over its last 100 ms (ADR-0004, *Amendment (#139)*); at
 * rest with `dragMomentum={false}`.
 */
const releaseVelocity = (config: DragTrackConfig, velocity: Point.Point): Point.Point =>
  Bool.match(config.momentum === false, {
    onTrue: () => ORIGIN,
    onFalse: () => velocity,
  })

/**
 * Where the drag puts the element: `p`, kept within the constraints on each axis the gesture moves,
 * pulled back past an edge by `dragElastic` (Motion's `applyConstraints`). They bound the element's
 * x/y, whichever gesture moved it there (ADR-0016, *Amendment (#140)*); an axis it doesn't move stays
 * where it is. Per pointer event: statement `if`s.
 */
const constrainedTo = (p: Point.Point, axis: Drag.Axis, bounds: Drag.Bounds | undefined, config: DragTrackConfig): Point.Point => {
  if (Predicate.isUndefined(bounds)) return p
  const elastic = DragTransition.elasticOf(config.elastic)
  let x = p.x
  let y = p.y
  if (axis !== "y") x = Drag.constrain(p.x, bounds.x, elastic)
  if (axis !== "x") y = Drag.constrain(p.y, bounds.y, elastic)
  return { x, y }
}

/** Both edges at the origin: what `dragSnapToOrigin` releases toward (Motion's `{ min: 0, max: 0 }`). */
const AT_ORIGIN: Drag.Bounds = { x: { min: 0, max: 0 }, y: { min: 0, max: 0 } }
const NO_EDGES: Drag.Bounds = {}

/** The edges a release springs back to: both at the origin with `snapToOrigin`, else the constraints. */
const edgesOf = (config: DragTrackConfig, bounds: Drag.Bounds | undefined): Drag.Bounds =>
  Bool.match(config.snapToOrigin === true, {
    onTrue: () => AT_ORIGIN,
    onFalse: () => UndefinedOr.match(bounds, { onUndefined: () => NO_EDGES, onDefined: identity }),
  })

/** Whether `v` sits within `range`, or there's none: a hard clamp leaves it where it is. */
const within = (v: number, range: Drag.AxisRange | undefined): boolean => Drag.constrain(v, range, 0) === v

/**
 * Whether a release with `velocity` from `position` rests where it was dropped: no speed, no
 * `modifyTarget` to move it, and within its edges on each axis it moves. Motion's inertia is done on
 * its first frame then; Wardic commits it at once.
 */
const restsWhereDropped = (position: Point.Point, velocity: Point.Point, axis: Drag.Axis, edges: Drag.Bounds, transition: ProjectionSystem.DragTransition): boolean =>
  Bool.every([
    velocity.x === 0,
    velocity.y === 0,
    Predicate.isUndefined(transition.modifyTarget),
    Bool.or(axis === "y", within(position.x, edges.x)),
    Bool.or(axis === "x", within(position.y, edges.y)),
  ])
/**
 * Read the current rested `x`/`y` off the snapshot (defaulting to 0, as for a string
 * translate the drag can't continue from). Captured at a drag's "start" so a drag (or a
 * re-grab mid-release) continues from where the element currently sits instead of
 * snapping to origin.
 */
const snapshotPos = (snapshot: DragSnapshot): Point.Point => {
  const { x, y } = snapshot.values
  return { x: numberOrZero(x), y: numberOrZero(y) }
}

/** Its `claim` told, when it has one (#665's PR 4): before each read of where it rests and each write. */
const claimed = (opts: DragTrackOptions): void => {
  if (Predicate.isNotUndefined(opts.claim)) opts.claim()
}

/** Where the element rests now, read off the snapshot once its `claim` is told: a Batch member's where its Batch drew it. */
const restingAt = (opts: DragTrackOptions): Point.Point => {
  claimed(opts)
  return snapshotPos(opts.snapshot)
}

/** A value that's a number, else 0. Built once, at module load. */
const numberOrZero: (value: unknown) => number = Match.type<unknown>().pipe(
  Match.when(Match.number, (n) => n),
  Match.orElse(() => 0),
)

/**
 * Direct-set `x`/`y` onto the element + the shared snapshot for one drag frame.
 * The drag is the SOLE owner of `x`/`y` while dragging, so it sets them on the
 * snapshot with zeroed velocities (the spring never fights them — the spine
 * strips the translate keys from its target while `dragging()` is true).
 */
const directSet = (opts: DragTrackOptions, p: Point.Point): void => {
  // Projection node (ADR-0016): feed the live pointer offset to the projection, whose
  // target moves the node; its own x/y are its animations', drawn on top (#363), so
  // the drag leaves them be. `base` stays 0 and `position` is the pure pointer offset,
  // which IS the dragDelta.
  if (Predicate.isNotUndefined(opts.projection)) {
    opts.projection.dragMove({ x: p.x, y: p.y })
    return
  }
  claimed(opts)
  opts.gate.write(opts.id, { x: p.x, y: p.y })
  opts.snapshot.values.x = p.x
  opts.snapshot.values.y = p.y
  opts.snapshot.velocities.x = 0
  opts.snapshot.velocities.y = 0
  // Moved now (#464): its release's velocity holds from here.
  const now = opts.snapshot.now()
  opts.snapshot.drawnAt.x = now
  opts.snapshot.drawnAt.y = now
  opts.recordFrame({ x: p.x, y: p.y })
}

/**
 * A gesture's bookkeeping, run as each sample arrives, before its response: "start"
 * marks the gesture held; "end" clears it and, for a projection node (ADR-0016), starts its
 * Release offset at the sample's velocity (`dragEnd`) and hands back `dragging`. The "end" is
 * reported after its response, once the release runs, as Motion's `onDragEnd` comes after its
 * release starts: a target for `x`/`y` the app sets there takes it over (#340).
 */
const settleGesture = (sample: Drag.Sample, state: TrackState, opts: DragTrackOptions): void =>
  Match.value(sample.phase).pipe(
    Match.when("start", () => {
      MutableRef.update(state, (st) => ({ ...st, held: true }))
    }),
    Match.when("move", constVoid),
    Match.when("end", () => {
      MutableRef.update(state, (st) => ({ ...st, held: false }))
      UndefinedOr.match(opts.projection, {
        onUndefined: constVoid,
        onDefined: (projection) => {
          projection.dragEnd(releaseVelocity(opts.config, sample.velocity))
          opts.setDragging(false)
        },
      })
    }),
    Match.exhaustive,
  )

/** A down from the Primary pointer: a grab, which stops a running release where it is. */
const isGrab: Predicate.Predicate<InputSource.PointerLikeEvent> = Predicate.and(
  (e: InputSource.PointerLikeEvent) => e.type === "down",
  InputSource.isPrimaryPointer,
)

/** A down the element adopted from its **Drag controls** (#431). */
const isAdopted: Predicate.Predicate<InputSource.PointerLikeEvent> = (e) => e.adopted === true

/** A drag's `listen`: whether it hears its own presses, or which of them. */
type Listen = boolean | ((down: InputSource.PointerLikeEvent) => boolean)

/**
 * Which downs grab, by the drag's `listen` (#431): every grab, only an adopted one, or one it's asked of
 * and says it hears, or adopted (probe: behaviour-runes, the hooks' Grips). Built once, at module load.
 */
const grabsOf: (listen: Listen) => Predicate.Predicate<InputSource.PointerLikeEvent> = Match.type<Listen>().pipe(
  Match.when(true, () => isGrab),
  Match.when(false, () => Predicate.and(isGrab, isAdopted)),
  Match.orElse((hears) => (e: InputSource.PointerLikeEvent): boolean => {
    if (Bool.not(isGrab(e))) return false
    if (hears(e)) return true
    return isAdopted(e)
  }),
)

/**
 * A layout node's snap to the cursor ended with no drag (#431): its drag ended at rest, back to its
 * slot. Whether there was one. A module's, not a track's (#507): a track given no Drag controls never
 * snaps, and makes nothing for it.
 */
const unsnap = (state: TrackState, projection: ProjectionSystem.DragHandle): boolean => {
  if (Predicate.isUndefined(MutableRef.get(state).snapped)) return false
  MutableRef.update(state, (s) => ({ ...s, snapped: undefined }))
  projection.dragEnd(ORIGIN)
  return true
}

/**
 * Snap the element's centre under `down`'s point (#431, Motion's `snapToCursor`), on the axes it drags,
 * measured from its box now: a plain element's x/y moved by the difference, a layout node's projection
 * drag begun at it. A module's (#507), as {@link unsnap} is.
 */
const snapTo = (opts: DragTrackOptions, state: TrackState, down: InputSource.PointerLikeEvent): void => {
  const box = opts.element.getBoundingClientRect()
  const axis = UndefinedOr.match(opts.axisAt, { onUndefined: () => toDragAxis(opts.config.axis), onDefined: (at) => toDragAxis(at()) })
  // The pointer and the box's centre, each mapped as the drag's points are (#443, Motion's).
  const map = mapPointOf(opts.mapPoint)
  const cursor = map({ x: down.x, y: down.y })
  const centre = map({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
  const by = onAxes({ x: cursor.x - centre.x, y: cursor.y - centre.y }, axis)
  UndefinedOr.match(opts.projection, {
    onUndefined: () => {
      const from = restingAt(opts)
      const to = { x: from.x + by.x, y: from.y + by.y }
      MutableRef.update(state, (s) => ({ ...s, position: to }))
      directSet(opts, to)
    },
    onDefined: (projection) => {
      const was = MutableRef.get(state).snapped
      const at = UndefinedOr.match(was, { onUndefined: () => by, onDefined: (prev) => ({ x: prev.x + by.x, y: prev.y + by.y }) })
      if (Predicate.isUndefined(was)) projection.dragStart()
      projection.dragMove(at)
      MutableRef.update(state, (s) => ({ ...s, snapped: at }))
    },
  })
}

/**
 * The end of a Primary pointer's press: its up, its cancel, or a move with no button pressed
 * (its release was lost, ADR-0019). A press with no drag lets a projection node's stopped
 * release go on; any other unpressed move (a hover) finds none stopped.
 */
const isPressEnd: Predicate.Predicate<InputSource.PointerLikeEvent> = Predicate.and(
  (e: InputSource.PointerLikeEvent) =>
    Bool.some([e.type === "up", e.type === "cancel", Bool.and(e.type === "move", Bool.not(e.pressed))]),
  InputSource.isPrimaryPointer,
)

/** Hand `sample` to `onSample`, when there is one (a `<Reorder>` item's group). */
const reportSample = (opts: DragTrackOptions, sample: Drag.Sample): void =>
  UndefinedOr.match(opts.onSample, { onUndefined: constVoid, onDefined: (onSample) => onSample(sample) })

/**
 * Where a drag starts from (ADR-0004, ADR-0016): wherever a plain element rests (the snapshot's
 * x/y); a projection node's slot, the origin, since its drag offset moves its projection target
 * from its slot, and its own x/y are drawn on top of that (#363), or where a snap to the cursor put
 * it (#431).
 */
const startOf = (opts: DragTrackOptions, st: DragTrackState): Point.Point =>
  UndefinedOr.match(opts.projection, {
    onUndefined: () => restingAt(opts),
    onDefined: () => UndefinedOr.match(st.snapped, { onUndefined: () => ORIGIN, onDefined: identity }),
  })

/**
 * Follow the pointer for a "start" or "move" sample: absolute position = base + drag
 * offset, kept within the constraints. A "start" rebases to where the drag starts from
 * ({@link startOf}); for a projection node, the origin, and the "start" begins the
 * projection's drag first, so `dragStart` runs before the first `dragMove`, unless a snap to the
 * cursor began it (#431).
 */
const follow = (sample: Drag.Sample, state: TrackState, opts: DragTrackOptions): void => {
  const st = MutableRef.get(state)
  const starts = sample.phase === "start"
  const base = Bool.match(starts, { onTrue: () => startOf(opts, st), onFalse: () => st.base })
  // The axes the gesture moves on, as the recognizer read them at its start: a `<Reorder>` item's
  // group decides them per gesture (D5), a direction lock at its lock (#273).
  const axis = Bool.match(starts, { onTrue: () => sample.axis, onFalse: () => st.axis })
  const p = constrainedTo({ x: base.x + sample.offset.x, y: base.y + sample.offset.y }, axis, st.bounds, opts.config)
  MutableRef.set(state, { ...st, base, position: p, axis, snapped: undefined })
  opts.setDragging(true)
  if (Bool.and(starts, Predicate.isUndefined(st.snapped))) UndefinedOr.match(opts.projection, { onUndefined: constVoid, onDefined: (projection) => projection.dragStart() })
  directSet(opts, p)
  reportSample(opts, sample)
}

/**
 * The release driver (ADR-0004 binding orchestration; ADR-0016, *Amendment (#140)*), Motion's: an
 * inertia on the drag transition on each axis the gesture moved, from the release position and
 * velocity (none with `momentum: false`), toward its edges: both at the origin with `snapToOrigin`,
 * else the constraints. A Fling glides on and springs back to an edge it would cross, or starts past.
 * One that rests where it was dropped (no velocity, within its edges) commits the exact release
 * position once (so the element rests at the pointer-up point, not the last move), and hands `x`/`y`
 * back at the end of the release's task.
 *
 * Each release frame taps `gate.write` + snapshot sync + recordFrame, and the track's
 * state, so a re-grab mid-tail rebases from where the tail reached. On completion
 * `setDragging(false)` hands ownership of `x`/`y` back to the spring. The inertia runs on the
 * Frame loop (ADR-0027); interrupting the release removes its run from the loop at once,
 * before the next handler touches the state.
 *
 * A release that dies, on a drag transition core rejects (#66, ADR-0025 *Amendment (#66)*) or a
 * throw in its frames, fails alone: reported, the element rests where it was dropped, and the track
 * goes on to the next drag.
 *
 * Its velocity stays on the Snapshot, each frame's, from the release's own at its start; and once
 * `taken` is done (#340, {@link DragTrack.takeRelease}), it stops where it is and tells no end: a
 * Retarget has `x`/`y`, from that position and velocity.
 */
const release = (
  opts: DragTrackOptions,
  state: TrackState,
  position: Point.Point,
  velocity: Point.Point,
  taken: Deferred.Deferred<void>,
  failing: Failing.Failing<TrackFailure>,
): Effect.Effect<void, never, FrameLoop.FrameLoop> => {
  const cfg = opts.config

  // A run's sink on the Frame loop is a plain call (ADR-0027, decision 8). One a takeover beat to
  // the loop writes nothing: the fiber's interruption comes through the scheduler (#340).
  const tapFrame = (p: Point.Point, v: Point.Point): undefined => {
    if (Bool.not(MutableRef.get(state).releasing)) return undefined
    MutableRef.update(state, (s) => ({ ...s, position: p }))
    directSet(opts, p)
    keepVelocity(opts, v)
    return undefined
  }

  // At rest, the drag hands back, then its release's end is told (#273) after the gate's next flush,
  // with the rest value on the element, as Motion's comes with it set: only here, so a release a
  // grab interrupted tells nothing.
  const done = Effect.sync(() => {
    MutableRef.update(state, (s) => ({ ...s, releasing: false }))
    opts.setDragging(false)
    UndefinedOr.map(opts.onReleaseEnd, (ended) => opts.gate.afterFlush(ended))
  })
  // A release that dies is reported at the first of the track's run of them, and rests where it was
  // dropped; one that lands ends the run.
  const failed = (defect: unknown): Effect.Effect<void> =>
    atRunStart(failing, "release", Report.failure("wardic.drag: a release failed", Cause.die(defect))).pipe(Effect.andThen(Effect.sync(() => tapFrame(position, ORIGIN))))
  const landed = Effect.sync(() => Failing.endRunOf(failing, "release"))
  const { axis, bounds } = MutableRef.get(state)
  const edges = edgesOf(cfg, bounds)
  const v = releaseVelocity(cfg, velocity)
  const transition = cfg.transition
  // Before its first frame, a takeover starts from the release's velocity, on the axes it runs on.
  keepVelocity(opts, onAxes(v, axis))

  // The position now; the hand-back at the end of the release's task, once every other
  // consumer of the same event has handled it: a press that ends with the drag (`whileTap`)
  // then finds `x`/`y` still the drag's, so a key the drag moved stays where it was dropped.
  // A takeover ends the release at once, its end untold (#340).
  const untilTaken = (run: Effect.Effect<void, never, FrameLoop.FrameLoop>) => Effect.raceFirst(run, Deferred.await(taken))
  if (restsWhereDropped(position, v, axis, edges, transition)) {
    return untilTaken(
      Effect.sync(() => {
        if (MutableRef.get(state).releasing) directSet(opts, position)
      }).pipe(Effect.andThen(Microtask.next), Effect.andThen(done)),
    )
  }
  // Skipped (#468): it lands at once where its inertia would come to rest, on each axis it runs on,
  // with no velocity. Motion's skipped release goes to its keyframes' last, the drag's origin; Wardic's
  // lands where the release would. Its end is told as a release's at rest.
  if (UndefinedOr.match(opts.skipAnimations, { onUndefined: constFalse, onDefined: (skips) => skips() })) {
    return untilTaken(
      Effect.sync(() => {
        keepVelocity(opts, ORIGIN)
        if (MutableRef.get(state).releasing) directSet(opts, restOfRelease(position, v, axis, edges, transition))
      }).pipe(
        Effect.andThen(landed),
        Effect.catchDefect(failed),
        Effect.andThen(Microtask.next),
        Effect.andThen(done),
      ),
    )
  }
  // Only the axes the gesture moved run (Motion's `shouldDrag`): the other stays where it is.
  return untilTaken(
    Match.value(axis).pipe(
      Match.when("x", () =>
        Machine.inertia(position.x, v.x, { ...transition, ...edges.x }).pipe(
          Machine.run((frame) => tapFrame({ x: frame.value, y: position.y }, { x: frame.velocity, y: 0 })),
        )),
      Match.when("y", () =>
        Machine.inertia(position.y, v.y, { ...transition, ...edges.y }).pipe(
          Machine.run((frame) => tapFrame({ x: position.x, y: frame.value }, { x: 0, y: frame.velocity })),
        )),
      Match.orElse(() => Machine.inertiaVec(position, v, { ...transition, ...edges }).pipe(Machine.run((frame) => tapFrame(frame.value, frame.velocity)))),
      Effect.andThen(landed),
      Effect.catchDefect(failed),
      Effect.andThen(done),
    ),
  )
}

/**
 * Where a release from `position` at `v` comes to rest (#468): each axis it runs on where its inertia
 * would ({@link Inertia.restOf}), the other where it is.
 */
const restOfRelease = (position: Point.Point, v: Point.Point, axis: Drag.Axis, edges: Drag.Bounds, transition: ProjectionSystem.DragTransition): Point.Point =>
  Match.value(axis).pipe(
    Match.when("x", () => ({ x: Inertia.restOf(position.x, v.x, { ...transition, ...edges.x }), y: position.y })),
    Match.when("y", () => ({ x: position.x, y: Inertia.restOf(position.y, v.y, { ...transition, ...edges.y }) })),
    Match.orElse(() => ({ x: Inertia.restOf(position.x, v.x, { ...transition, ...edges.x }), y: Inertia.restOf(position.y, v.y, { ...transition, ...edges.y }) })),
  )

/** `v` on the axes a release runs on, 0 on the other. */
const onAxes = (v: Point.Point, axis: Drag.Axis): Point.Point =>
  Match.value(axis).pipe(
    Match.when("x", () => ({ x: v.x, y: 0 })),
    Match.when("y", () => ({ x: 0, y: v.y })),
    Match.orElse(() => v),
  )

/** Whether `retargeted` names an axis a release on `axis` runs on (#340). */
const onReleaseAxis = (axis: Drag.Axis, retargeted: { readonly x: boolean; readonly y: boolean }): boolean =>
  Match.value(axis).pipe(
    Match.when("x", () => retargeted.x),
    Match.when("y", () => retargeted.y),
    Match.orElse(() => Bool.or(retargeted.x, retargeted.y)),
  )

/** A release's velocity on the Snapshot, after its direct-set zeroed it (#340). */
const keepVelocity = (opts: DragTrackOptions, v: Point.Point): void => {
  opts.snapshot.velocities.x = v.x
  opts.snapshot.velocities.y = v.y
  const now = opts.snapshot.now()
  opts.snapshot.drawnAt.x = now
  opts.snapshot.drawnAt.y = now
}

/** A running drag track, for the spine's Retargets (#340). */
export interface DragTrack {
  /**
   * Take `x`/`y` from a free drag's running release (#340) for a Retarget that gives `retargeted`
   * new targets, as a newer animation of Motion's value stops the one running: the release stops
   * where it is and tells no end, and `dragging` is handed back at the end of the task (not in the
   * caller's Retarget, which reads it). `false`, and nothing done, when no release runs, a gesture
   * is on, or none of `retargeted` is an axis the release runs on (Motion's runs one per axis).
   */
  readonly takeRelease: (retargeted: { readonly x: boolean; readonly y: boolean }) => boolean
  /**
   * What the track keeps for its own controls, a binding's `start`, `stop` and `cancel` of its drag from code,
   * which `DragTrackControls` makes at their first use: `undefined` before the track has started, and for a track
   * given Drag controls, which drive it.
   */
  // #1129: a hooks grip's. What the controls are made of lives apart, so an app that never asks ships none of it.
  readonly own: OwnTrack | undefined
  /** Its state: where it is, and whether a gesture holds it or a release runs ({@link atRest}). */
  readonly state: TrackState
}

/**
 * What a started track keeps for its own controls, each a reference to what it has: its options and state, the Scope
 * its watches close with, its own presses' drag, which they end from outside, its samples' and its grabs' handlers,
 * which the downs handed to it are told to, its gestures' input, and the runtime's context where its watches started
 * with no Effect run (none where they ran on the runtime, `opts.watch`). Kept only where `keepsOwn` asks.
 */
// #1129: what `DragTrackControls` makes a hooks grip's controls from.
export interface OwnTrack {
  readonly opts: DragTrackOptions
  readonly state: TrackState
  readonly scope: Scope.Scope
  readonly drag: DragStart.Endable
  readonly samples: InputFeed.Handlers<Drag.Sample>
  readonly grabs: InputFeed.Handlers<InputSource.PointerLikeEvent>
  readonly input: InputSource.InputSource["Service"]
  readonly context: Context.Context<never> | undefined
}

/**
 * A track's watches, as its watch and its start subscribe them: its drag's options and its samples' handlers,
 * its grabs' feed and handlers, and its Drag controls' subscription as a feed, where it's given them.
 */
interface TrackWatches {
  readonly drag: DragRecognizer.DragOptions
  readonly samples: InputFeed.Handlers<Drag.Sample>
  readonly pointer: InputFeed.InputFeed<InputSource.PointerLikeEvent>
  readonly grabs: InputFeed.Handlers<InputSource.PointerLikeEvent>
  readonly controls: ((drag: DragRecognizer.AdoptableDrag) => InputFeed.InputFeed<never>) | undefined
}

/** Whether `track`'s element is at rest: no gesture holds it, and no release of its runs. */
// #1129: when a hooks row's drag may start again, to keep what a grip made late needs.
export const atRest = (track: DragTrack): boolean => {
  const st = MutableRef.get(track.state)
  return Bool.not(Bool.or(st.held, st.releasing))
}

/** The `distanceThreshold` of the controls' start handing a down to the element, set for the length of that start. */
// #431's; shared with `DragTrackControls` since #1129.
export interface HandedThreshold {
  distance: number | undefined
}

/** The axes a track's drag moves on: a `<Reorder>` item's, its group's, read at each gesture's start (D5). */
const axisOf = (opts: DragTrackOptions): Drag.Axis | (() => Drag.Axis) =>
  UndefinedOr.match(opts.axisAt, {
    onUndefined: () => toDragAxis(opts.config.axis),
    onDefined: (at) => () => toDragAxis(at()),
  })

/**
 * A track's drag's options: its axis and its claim, as its config says, with the presses it hears (`listen`), whether
 * it hears those handed to it (`adoptable`), and their threshold. The constraints bound the element's x/y, so they're
 * applied where the gesture's offset meets its base, in `follow` and at the release (ADR-0016, *Amendment (#140)*).
 */
const dragOptionsOf = (
  opts: DragTrackOptions,
  listen: Listen,
  adoptable: boolean,
  threshold: ((down: InputSource.PointerLikeEvent) => Option.Option<number>) | undefined,
): DragRecognizer.DragOptions => ({
  axis: axisOf(opts),
  claim: opts.config.propagation !== true,
  lock: opts.config.directionLock === true,
  listen,
  adoptable,
  threshold,
  mapPoint: UndefinedOr.map(opts.mapPoint, WardicConfigValue.pointMapOptionOf),
})

/** The options of a track's drag of the downs handed to its element alone, under `handed`'s threshold. */
// #1129: the drag `DragTrackControls` starts at the first `start`.
export const handedOptionsOf = (opts: DragTrackOptions, handed: HandedThreshold): DragRecognizer.DragOptions & { readonly adoptable: true } =>
  dragOptionsOf(opts, false, true, thresholdOf(handed)) as DragRecognizer.DragOptions & { readonly adoptable: true }

/** A down handed to an element that grabs its drag: its primary pointer's, adopted. */
// #1129: what `DragTrackControls` tells the track's grabs.
export const isAdoptedGrab: Predicate.Predicate<InputSource.PointerLikeEvent> = /*#__PURE__*/ Predicate.and(isGrab, isAdopted)

export { isPressEnd }

/** The threshold of the gesture a down claims: an adopted one's, its start's (`handed`); any other's, the recognizer's own. */
const thresholdOf =
  (handed: HandedThreshold) =>
  (down: InputSource.PointerLikeEvent): Option.Option<number> => {
    if (down.adopted === true) return Option.fromUndefinedOr(handed.distance)
    return Option.none()
  }

/**
 * The controls over `drag`, a track's drag of the downs handed to its element: `start` hands `event`'s pointer to the
 * element, under `handed`'s threshold, then snaps it to the cursor where it's asked; `stop` and `cancel` end its
 * gesture, and a layout node's snap to the cursor that no gesture took.
 */
// #431's; shared with `DragTrackControls` since #1129.
export const controlledOf = (
  opts: DragTrackOptions,
  state: TrackState,
  input: InputSource.InputSource["Service"],
  drag: DragRecognizer.AdoptableDrag,
  handed: HandedThreshold,
): DragControls.ControlledDrag => {
  /** A layout node's snap that no gesture took, ended once its controls end the drag. */
  const unsnapped = (): void => UndefinedOr.match(opts.projection, { onUndefined: constVoid, onDefined: (projection) => void unsnap(state, projection) })
  return {
    start: (event, options) => {
      handed.distance = options.distanceThreshold
      const down = input.adoptPointer(opts.element, event)
      handed.distance = undefined
      if (Option.isNone(down)) return
      if (options.snapToCursor === true) snapTo(opts, state, down.value)
    },
    stop: () => {
      drag.stop()
      unsnapped()
    },
    cancel: () => {
      drag.cancel()
      unsnapped()
    },
  }
}

/** A watch's handlers that hear nothing: its Drag controls' feed tells nothing. */
const HEARS_NOTHING: InputFeed.Handlers<never> = { on: constVoid }

/** A fiber handle made in its Scope at its first run, so a track nothing drags or grabs makes none. */
// #1124's PR 4, the sixth speed pass (Q39): a track's two were made as it started, each an Effect run's steps.
interface LazyHandle {
  readonly scope: Scope.Scope
  made: FiberHandle.FiberHandle<void> | undefined
}

/** A {@link LazyHandle} in `scope`, none made yet. */
const handleIn = (scope: Scope.Scope): LazyHandle => ({ scope, made: undefined })

/** `handle`'s running fiber interrupted, where it has one: none before its first run. */
const cleared = (handle: LazyHandle): Effect.Effect<void> =>
  Effect.suspend(() => UndefinedOr.match(handle.made, { onUndefined: () => Effect.void, onDefined: FiberHandle.clear }))

/**
 * `effect` run in `handle`, a fiber of its own, its running one interrupted: the handle made in its Scope at its
 * first run. In a Scope closed already, it's made closed, and the run is interrupted, as a closed handle's is.
 */
const runIn = <R>(handle: LazyHandle, effect: Effect.Effect<void, never, R>): Effect.Effect<void, never, R> =>
  Effect.suspend(() =>
    UndefinedOr.match(handle.made, {
      onDefined: (made) => Effect.asVoid(FiberHandle.run(made, effect)),
      onUndefined: () =>
        Effect.flatMap(Scope.provide(FiberHandle.make<void>(), handle.scope), (made) => {
          handle.made = made
          return Effect.asVoid(FiberHandle.run(made, effect))
        }),
    })
  )

/**
 * Run the drag track for one element. Recognize `drag(element)` on its axis (read at
 * each gesture's start for a `<Reorder>` item) with its **Drag claim** (none with
 * `propagation`), then consume it, kept within its constraints, and the element's bare
 * pointer-down grabs, each in place as it arrives (ADR-0032; the module doc). A drag
 * refused its claim emits nothing, so a draggable ancestor of the element that claimed
 * neither follows the pointer nor turns `whileDrag` on; its grab still stops its running
 * release (ADR-0019, *Amendment (#29)*). The track runs in the element's watch Scope
 * (`opts.watch`, #379), with no fiber at rest: closing it stops the watches (dropping the
 * shared feed's count) and any in-flight release. A response that fails, or a release, is
 * reported, and the track goes on.
 *
 * The drag config is read ONCE at setup (the caller passes a static
 * {@link DragTrackConfig} — drag config is a document, not reactive); only the
 * `dragging` signal the spine reads is reactive.
 */
export const driveDragTrack = (opts: DragTrackOptions): DragTrack => {
  const { config, element } = opts
  const state: TrackState = MutableRef.make<DragTrackState>({
    base: ORIGIN,
    position: ORIGIN,
    held: false,
    axis: "xy",
    bounds: config.constraints,
    releasing: false,
    stopped: false,
    snapped: undefined,
  })
  // The running release's takeover (#340): done by `takeRelease`, from outside the track's responses.
  let taken: Deferred.Deferred<void> = Deferred.makeUnsafe<void>()

  /**
   * The track's watches over the page's `probe` and `input`, its responses' fibers held in `scope`: what its watch
   * and its start share, each starting them its own way. An element constraint's container already there is
   * watched from now.
   */
  const watchesOf = (onDefect: InputFeed.OnDefect, probe: Probe.Probe["Service"], input: InputSource.InputSource["Service"], scope: Scope.Scope): TrackWatches => {
    // The running release, if any: the next sample or grab interrupts it.
    const releasing = handleIn(scope)

    // --- An element constraint (#273, ADR-0047) ------------------------------------------------
    // Measured at each drag's start, and when the element or its container resizes: the observers'
    // fiber, one container at a time, from the first time the container is there.
    const watching = handleIn(scope)
    let watched: Element | undefined = undefined
    let warned = false
    const failing: Failing.Failing<TrackFailure> = { failing: undefined }
    const setBounds = (bounds: Drag.Bounds | undefined): void => {
      MutableRef.update(state, (st) => ({ ...st, bounds }))
    }
    /** The bounds measured against `container`'s `box`; none, reported, if measuring throws (an app's `onMeasureDragConstraints`). */
    const measured = (container: DragConstraints.DragContainer, box: Element): Effect.Effect<Drag.Bounds | undefined> =>
      Effect.sync((): Drag.Bounds | undefined => {
        const bounds = container.bounds(box)
        Failing.endRunOf(failing, "measuring")
        return bounds
      }).pipe(
        Effect.catchDefect((defect) => atRunStart(failing, "measuring", Report.failure("wardic.drag: measuring dragConstraints failed", Cause.die(defect))).pipe(Effect.as(undefined))),
      )
    /**
     * A resize of the element or its container: the bounds measured again. The first measure only
     * records them; a later one that changed them moves an element at rest, or releasing (stopped),
     * to keep its place within them (Motion's `scalePositionWithinConstraints`). A held drag, or a
     * layout node (back on its slot at rest), only takes the new bounds.
     */
    const resized = (container: DragConstraints.DragContainer, box: Element): Effect.Effect<void> =>
      measured(container, box).pipe(
        Effect.flatMap((next) => {
          const st = MutableRef.get(state)
          if (Bool.or(Predicate.isUndefined(next), Predicate.isUndefined(st.bounds))) return Effect.sync(() => setBounds(next))
          const from = st.bounds as Drag.Bounds
          const to = next as Drag.Bounds
          if (Drag.sameBounds(from, to)) return Effect.void
          if (Bool.or(st.held, Predicate.isNotUndefined(opts.projection))) return Effect.sync(() => setBounds(to))
          return cleared(releasing).pipe(
            Effect.andThen(Effect.sync(() => {
              const kept = Drag.keepPlace(restingAt(opts), toDragAxis(config.axis), from, to)
              MutableRef.update(state, (s) => ({ ...s, bounds: to, position: kept }))
              directSet(opts, kept)
              opts.setDragging(false)
            })),
          )
        }),
      )
    /** Watch the element and `box` for resizes, from now on: once per container. */
    const watchResizes = (container: DragConstraints.DragContainer, box: Element): Effect.Effect<void> =>
      Effect.suspend(() => {
        if (watched === box) return Effect.void
        watched = box
        return runIn(
          watching,
          Stream.runForEach(Stream.merge(probe.observeResize(element), probe.observeResize(box)), () => resized(container, box)),
        )
      })
    /** At a drag's start: the bounds measured against the container, which is watched from then on; none if it isn't there. */
    const measureAtStart: Effect.Effect<void> = UndefinedOr.match(opts.container, {
      onUndefined: () => Effect.void,
      onDefined: (container) =>
        Effect.suspend(() =>
          UndefinedOr.match(container.element(), {
            onUndefined: () =>
              Effect.sync(() => setBounds(undefined)).pipe(
                Effect.andThen(Bool.match(warned, {
                  onTrue: () => Effect.void,
                  onFalse: () => {
                    warned = true
                    return Diagnostic.report(
                      "WARDIC_DRAG_CONTAINER_MISSING",
                      "`dragConstraints`' container isn't on the page at a drag's start, so the element drags unconstrained. Render the container before the element can be dragged, or give `dragConstraints` a box of numbers.",
                    )
                  },
                })),
              ),
            onDefined: (box) => measured(container, box).pipe(Effect.tap((bounds) => Effect.sync(() => setBounds(bounds))), Effect.andThen(watchResizes(container, box))),
          })
        ),
    })
    // A container already there is watched from the start: its first delivery records the bounds.
    // Forked, so its fiber runs on the runtime's scheduler, not this setup's `runSync`'s.
    UndefinedOr.match(opts.container, {
      onUndefined: constVoid,
      onDefined: (container) => UndefinedOr.match(container.element(), { onUndefined: constVoid, onDefined: (box) => opts.fork(watchResizes(container, box)) }),
    })

    // The gesture's axis is read by the recognizer at each start (`axisOf`): a `<Reorder>` item's group
    // decides it per gesture (D5). Then the numeric shaping (Probe-free, ADR-0004).
    const listens = UndefinedOr.match(config.listen, { onUndefined: (): Listen => true, onDefined: identity })

    // --- Drag controls (#431), only for an element given them (#507) ----------------------------
    const controlled = Predicate.isNotUndefined(opts.controls)
    // The threshold of the gesture an adopted down claims: its controls' `distanceThreshold`, set for
    // the length of the start that adopts it. Any other down's is the recognizer's own, and a track
    // with no controls has none to set, until its own are first used (#1129).
    let handed: HandedThreshold | undefined
    let threshold: ((down: InputSource.PointerLikeEvent) => Option.Option<number>) | undefined
    if (controlled) {
      handed = { distance: undefined }
      threshold = thresholdOf(handed)
    }

    /** A free drag's release from `position` with `velocity`, run in `releasing` (#279: recorded as running). */
    const startRelease = (position: Point.Point, velocity: Point.Point): Effect.Effect<void, never, FrameLoop.FrameLoop> =>
      Effect.sync(() => {
        MutableRef.update(state, (s) => ({ ...s, releasing: true, stopped: false }))
        taken = Deferred.makeUnsafe<void>()
        return taken
      }).pipe(Effect.flatMap((ended) => runIn(releasing, release(opts, state, position, velocity, ended, failing))))

    // A free drag's "end" starts its release; a projection node's Release offset already
    // began in `settleGesture`, so its drag track skips the tail (ADR-0016, Q3c).
    const releaseFrom = (sample: Drag.Sample): Effect.Effect<void, never, FrameLoop.FrameLoop> =>
      UndefinedOr.match(opts.projection, {
        onDefined: () => Effect.void,
        onUndefined: () => {
          const { axis, base, bounds } = MutableRef.get(state)
          const position = constrainedTo({ x: base.x + sample.offset.x, y: base.y + sample.offset.y }, axis, bounds, config)
          return startRelease(position, sample.velocity)
        },
      })

    // Each sample: its bookkeeping, then its response. A "start" or "move" stops a running
    // release first, as each new event did under `switchMap`.
    const onSample = (sample: Drag.Sample): Effect.Effect<void, never, FrameLoop.FrameLoop> =>
      Effect.suspend(() => {
        settleGesture(sample, state, opts)
        return Match.value(sample.phase).pipe(
          // A start measures an element constraint first (#273), so it follows within this drag's bounds.
          Match.when("start", () =>
            cleared(releasing).pipe(Effect.andThen(measureAtStart), Effect.andThen(Effect.sync(() => follow(sample, state, opts))))),
          Match.when("move", () =>
            cleared(releasing).pipe(Effect.andThen(Effect.sync(() => follow(sample, state, opts))))),
          // An end drag controls cancelled (#431) stays where it is: no release, `x`/`y` handed back. Any
          // other is released, a pointer's cancel too, which carries no velocity and so doesn't fling (#1042).
          Match.when("end", () =>
            Bool.match(sample.endedBy === "controls", {
              onTrue: () => Effect.sync(() => UndefinedOr.match(opts.projection, { onUndefined: () => opts.setDragging(false), onDefined: constVoid })),
              onFalse: () => releaseFrom(sample),
            }).pipe(Effect.andThen(Effect.sync(() => reportSample(opts, sample))))),
          Match.exhaustive,
        )
      })

    // A grab stops a running release where it is. With no gesture held, the stopped
    // release (or the one a same-down "end" just started) hands `x`/`y` back to the
    // spring; a drag that follows takes them again at its "start", where it rebases (a
    // new down from a pointer whose release was lost also ends the old gesture, a Stale
    // gesture, ADR-0019). A projection node's Release offset stops where it is too, and a
    // drag that follows starts from there; a press that ends with no drag lets it go on,
    // from rest (Motion's `stopAnimation` at the press and `resumeAnimation`, ADR-0016,
    // *Amendment (velocity family)*). The InputSource is a Shared source, so this shares
    // the recognizer's single listener-set (CONTEXT.md Shared source contract).
    const onGrab: Effect.Effect<void> = cleared(releasing).pipe(
      Effect.andThen(Effect.sync(() => {
        // A free drag's release this grab stopped, to start again if the press ends with no drag (#279).
        MutableRef.update(state, (s) => ({ ...s, stopped: s.releasing, releasing: false }))
        UndefinedOr.match(opts.projection, { onUndefined: constVoid, onDefined: (projection) => projection.stopRelease() })
        if (!MutableRef.get(state).held) opts.setDragging(false)
      })),
    )
    /**
     * A free drag's release a grab stopped, started again from rest where it stopped, toward its edges
     * (#279, Motion's `resumeAnimation`): only with `snapToOrigin` or constraints, which give it
     * somewhere to go. Motion's starts one at any press that ends with no drag, so a click at rest on
     * a constrained element tells `onDragTransitionEnd`; this only starts the one the grab stopped, as
     * a layout node's `resumeRelease` does.
     */
    const resumeFree: Effect.Effect<void, never, FrameLoop.FrameLoop> = Effect.suspend(() => {
      const st = MutableRef.get(state)
      if (Bool.not(st.stopped)) return Effect.void
      MutableRef.update(state, (s) => ({ ...s, stopped: false }))
      if (Bool.and(config.snapToOrigin !== true, Predicate.isUndefined(st.bounds))) return Effect.void
      return startRelease(st.position, ORIGIN)
    })
    // The samples subscribe first, so a drag's own up has ended its gesture by now: only a
    // press that never dragged finds no gesture held.
    // A layout node a snap to the cursor moved (#431) goes back to its slot instead.
    const onPressEnd: Effect.Effect<void, never, FrameLoop.FrameLoop> = Effect.suspend(() => {
      if (MutableRef.get(state).held) return Effect.void
      return UndefinedOr.match(opts.projection, {
        onUndefined: () => resumeFree,
        onDefined: (projection) =>
          Effect.sync(() => {
            if (unsnap(state, projection)) return
            projection.resumeRelease()
          }),
      })
    })

    /**
     * A response, run inside its event (`opts.fork`): one that fails is reported at the first of a run
     * of them, and the next event's runs (ADR-0055 *Amendment (#379)*, Q4). A release reports its own (#66).
     */
    // Made once a track: a sample's response allocates nothing more than its fold. An interruption
    // neither starts a run nor ends one.
    const responded = Effect.sync(() => Failing.endRunOf(failing, "response"))
    const responseExits = {
      onSuccess: () => responded,
      onFailure: (cause: Cause.Cause<never>): Effect.Effect<void> =>
        Bool.match(Cause.hasInterruptsOnly(cause), {
          onTrue: () => Effect.void,
          onFalse: () => atRunStart(failing, "response", Report.failure("wardic.drag: a response failed", cause)),
        }),
    }
    const respond = (response: Effect.Effect<void, never, FrameLoop.FrameLoop>): void => opts.fork(Effect.matchCauseEffect(response, responseExits))

    // A down grabs when the drag listens to it (#431): with `listen: false`, only an adopted one.
    const grabs = grabsOf(listens)
    return {
      drag: dragOptionsOf(opts, listens, controlled, threshold),
      samples: {
        on: (sample) => respond(onSample(sample)),
        onDefect,
      },
      // The adoptable feed with controls (#507), so a grab hears an adopted down; the plain one without.
      pointer: Bool.match(controlled, { onTrue: () => InputSource.adoptablePointerOf(input, element), onFalse: () => input.pointer(element) }),
      grabs: {
        on: (event) => {
          if (grabs(event)) return respond(onGrab)
          if (isPressEnd(event)) respond(onPressEnd)
        },
        onDefect,
      },
      // Its controls, subscribed until the Scope closes (#431): a feed that tells nothing, its stop their
      // unsubscribe. A start adopts the pointer, whose down the recognizer claims and the grabs stop a release
      // at, inside the call; then the snap.
      controls: UndefinedOr.map(
        opts.controls,
        (controls) => (adoptable: DragRecognizer.AdoptableDrag): InputFeed.InputFeed<never> => () =>
          DragControls.subscribeDragControls(controls, controlledOf(opts, state, input, adoptable, UndefinedOr.getOrThrow(handed))),
      ),
    }
  }

  const track: { -readonly [K in keyof DragTrack]: DragTrack[K] } = {
    takeRelease: (retargeted) => {
      const st = MutableRef.get(state)
      if (Bool.or(st.held, Bool.not(st.releasing))) return false
      if (Bool.not(onReleaseAxis(st.axis, retargeted))) return false
      MutableRef.update(state, (s) => ({ ...s, releasing: false }))
      Deferred.doneUnsafe(taken, Exit.void)
      // A gesture begun since, in this task, keeps `dragging`.
      queueMicrotask(() => {
        if (Bool.not(MutableRef.get(state).held)) opts.setDragging(false)
      })
      return true
    },
    own: undefined,
    state,
  }

  // Started with no Effect run where its binding says its runtime is quiet, else run on it (#1124's PR 4, Q39). Its
  // watches subscribe in this order, so the samples hear an event before the grabs. Given Drag controls, they drive it
  // (#431); else it keeps what its own are made of, at their first use (#1129).
  const started = UndefinedOr.match(opts.start, {
    onUndefined: constFalse,
    onDefined: (start) =>
      start((onDefect, context, scope, input) => {
        const watches = watchesOf(onDefect, Context.get(context, Probe.Probe), input, scope)
        const drag = DragStart.startEndable(element, watches.drag, watches.samples, input, context, scope)
        WatchStart.startFeed(watches.pointer, watches.grabs, context, scope)
        const controls = watches.controls
        if (Predicate.isNotUndefined(controls)) return WatchStart.startFeed(controls(DragStart.endsOf(drag, scope)), HEARS_NOTHING, context, scope)
        if (opts.keepsOwn === true) track.own = { opts, state, scope, drag, samples: watches.samples, grabs: watches.grabs, input, context }
      }),
  })
  if (Bool.not(started)) {
    opts.watch((onDefect) =>
      Effect.gen(function* () {
        const scope = yield* Scope.Scope
        const probe = yield* Probe.Probe
        const input = yield* InputSource.InputSource
        const watches = watchesOf(onDefect, probe, input, scope)
        const drag = yield* DragStart.watchEndable(element, watches.drag, watches.samples)
        yield* InputFeed.watch(watches.pointer, watches.grabs)
        const controls = watches.controls
        if (Predicate.isNotUndefined(controls)) return yield* InputFeed.watch(controls(DragStart.endsOf(drag, scope)), HEARS_NOTHING)
        if (opts.keepsOwn === true) track.own = { opts, state, scope, drag, samples: watches.samples, grabs: watches.grabs, input, context: undefined }
      })
    )
  }

  return track
}
