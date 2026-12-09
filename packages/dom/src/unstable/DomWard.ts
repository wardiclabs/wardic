/**
 * A ward's Environment over the page: what core's `Ward` runs on for the DOM's elements. A page binding's
 * layer builds it once from its provider (a {@link Page}) and the binding's pieces, its reactivity and, in
 * development, its checks:
 *
 * ```ts
 * const binding = Layer.succeed(Reactivity.Reactivity, reactivity)
 * const context = yield* Layer.build(DomWard.layer(page).pipe(Layer.provide(binding)))
 * const card = DomWard.makeUnsafe(fadesIn, context)
 * Ward.attachUnsafe(card, element)
 * ```
 *
 * - **Its words** are the DOM's (`DomWords`): `style`, `props`, the callbacks.
 * - **Each element's setup:** its Live values in `style`, where each key starts, its writes through the
 *   gate with its `onUpdate` and its Appear handoff, and what its spine takes of the page's own.
 * - **Its gestures:** hover, press, focus, in view and pan, each through its Feature, loaded from inside
 *   the ward the first time one needs it where the provider doesn't give it.
 * - **A callback in its runes** (`onHoverStart`, `onTap`…) hears its gesture's events, as Motion's are
 *   called; one that throws is reported, and the gesture goes on.
 * - **Off show,** an element is `display: none`, and on show again as it was.
 * - **`pop`:** an element that leaves pops out of the flow where its `pop` says, pinned where it was until
 *   its leave is over, landed or turned round; the page's layout is told as it pops, comes back and goes.
 * - **A Reorder item** is joined to its group by what its binding gives it ({@link Given}): its drag's axis
 *   and samples, its layout node, its keys and presses, and which presses drag it; its rune's `lifted`
 *   raises its node while a key holds it, and has its `whileDrag` on. An element that wants a layout node drags through it once it's
 *   joined.
 * - **A server makes no ward:** {@link starting} is the look an element starts with, which a binding
 *   writes as it renders.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// #1124's 3b (3b's grill Q1, Q4 to Q6, Q9, Q11, Q13, Q22 to Q24; ADR-0078 decision 13). Foldkit's element
// setup (`packages/foldkit/src/internal/element.ts`, `gestures.ts`) is its pattern: a page's ward with no
// framework, over the provider a binding builds.
import type * as Drag from "@wardic/core/Drag"
import type * as InputFeed from "@wardic/core/InputFeed"
import * as InputSource from "@wardic/core/InputSource"
import type * as Values from "@wardic/core/Values"
import type * as DragRecognizer from "@wardic/core/DragRecognizer"
import type * as Recognizer from "@wardic/core/Recognizer"
import type * as Imperative from "@wardic/core/unstable/Imperative"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as PresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as CoreReport from "@wardic/core/unstable/Report"
import * as Rune from "@wardic/core/unstable/Rune"
import * as Spine from "@wardic/core/unstable/Spine"
import * as VariantTree from "@wardic/core/unstable/VariantTree"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as Ward from "@wardic/core/unstable/Ward"
import * as WardDiagnostics from "@wardic/core/unstable/WardDiagnostics"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import * as Arr from "effect/Array"
import * as Rec from "effect/Record"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constFalse, constTrue, constUndefined, constVoid, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as FlushGate from "../FlushGate.ts"
import type * as ProjectionSystem from "../ProjectionSystem.ts"
import * as Style from "../Style.ts"
import * as AppearAnimations from "./AppearAnimations.ts"
import * as DomValues from "./DomValues.ts"
import * as DomWords from "./DomWords.ts"
import * as DragDefaults from "./DragDefaults.ts"
import * as DragTrack from "./DragTrack.ts"
import * as DragTransition from "./DragTransition.ts"
import type * as ElementStyle from "./ElementStyle.ts"
import * as ElementSetup from "./ElementSetup.ts"
import * as Feature from "./Feature.ts"
import * as GestureFeatures from "./GestureFeatures.ts"
import * as GestureInfo from "./GestureInfo.ts"
import * as DomImperative from "./Imperative.ts"
import * as LiveStyle from "./LiveStyle.ts"
import * as OwnerScope from "./OwnerScope.ts"
import * as PresenceController from "./PresenceController.ts"
import * as Press from "./Press.ts"
import type * as WardConfig from "./WardConfig.ts"
import * as Keys from "./features/Keys.ts"
import { isWideGamut } from "../internal/unread-color.ts"

// --- What it runs on -----------------------------------------------------------

/**
 * A page binding's provider, as a ward reads it: what an animation runs on, and the provider's Features
 * and their registry. Each binding fills it from the provider it already has.
 */
export interface Page extends Imperative.AnimateEnv {
  /** The Features the provider gives, tracked: those it was given, and whether a load of them is on its way. */
  readonly features: Feature.FeatureSection
  /** Its Feature registry: what a ward's own Features are built in, the first time one needs them. */
  readonly registry: Feature.FeatureRegistry
}

/** What a ward's tree gives it of the page's own, through core's `MakeOptions.given`. */
export interface Given {
  /** Where a drag's and a pan's points are: its nearest config's `transformPagePoint`, read at each down. */
  readonly transformPagePoint?: (() => WardConfig.WardicTransformPoint | undefined) | undefined
  /** The layout group it's in: the namespace its `layoutId` goes in. */
  readonly layoutGroup?: string | undefined
  /** The style its binding renders it with, whose hooks switch it from its Starting style to the user's at its first commit. */
  readonly elementStyle?: ElementStyle.ElementStyle | undefined
  /** Whether its layout node paints over the rest while it's dragged, and until it lands: a Reorder item's. */
  readonly raiseWhileDragged?: boolean | undefined
  /** Its drag's axis, read at each drag's start: a Reorder item's, its group's. */
  readonly dragAxis?: (() => boolean | "x" | "y") | undefined
  /** Which presses start its drag, asked of each down, over its `dragListener`: a press on one of its grips, while it has any. */
  readonly dragListen?: ((down: InputSource.PointerLikeEvent) => boolean) | undefined
  /** Told each sample of its drag, its node's write done, before its events: a Reorder item's group. */
  readonly onDragSample?: ((sample: Drag.Sample) => void) | undefined
  /** Told its layout node once it's registered: a Reorder item's group. What it hands back is called as the node goes. */
  readonly onLayoutHandle?: ((handle: ProjectionSystem.NodeHandle) => () => void) | undefined
  /**
   * Told its element and its gestures' input once the input is there, with how to watch it and how to fork a
   * response: a Reorder item's keys, blurs and presses. The input comes with the drag's code, brought from
   * inside the ward where the page gives none.
   */
  readonly onInput?: ((element: HTMLElement, input: InputSource.InputSource["Service"], watch: InputWatch, fork: (effect: Effect.Effect<void>) => void) => void) | undefined
  /** Whether its keys are its own, a keyboard reorder's, read as its press starts: its press hears no Enter or Space. */
  readonly keysTaken?: (() => boolean) | undefined
  /**
   * Its own Features, read before the provider's and before any the page's wards bring for themselves: a
   * binding's that hands a ward the Features it was made with, given at once.
   */
  readonly features?: Feature.FeatureSection | undefined
}

/** What a ward's tree gave it, as its setup and its gestures read it: nothing, where it gave nothing. */
const asGiven = (given: unknown): Given => UndefinedOr.match(given as Given | undefined, { onUndefined: (): Given => ({}), onDefined: identity })

/** How a watch of an element's input runs: in a Scope of the element's own, closed as it goes, a run of throws told to `onDefect`. */
export type InputWatch = (make: (onDefect: InputFeed.OnDefect) => Effect.Effect<void, never, Scope.Scope | WardicServices.WardicServices>) => void

/** What a pointer's events on an element carry of the page's own: where it was in the viewport, and the platform's event. */
export interface Extra {
  readonly point: GestureInfo.WardicPoint
  readonly event: unknown
}

/** The events of the page's own words: a layout animation's start, and its landing. */
export interface LayoutEvents {
  readonly layoutStart: Ward.SubjectEvent
  readonly layoutComplete: Ward.SubjectEvent
}

/** What the page takes: its gestures, its pointer events' own fields, and its layout's events. */
export interface Takes {
  readonly words: "hover" | "press" | "focus" | "inView" | "pan" | "drag"
  readonly extra: Extra
  readonly events: LayoutEvents
}

/** A ward of the page. */
export type DomWard = Ward.Ward<Takes>

/** A page ward's config as its setup reads it: dom's, its `style`, and how it leaves the flow. */
interface PageConfig extends WardConfig.WardConfig {
  readonly style?: object | string | undefined
  /** Whether it pops out of the flow as it leaves, and by which corner. */
  readonly pop?: unknown
  /** Where its binding measured it before the change that took it away. */
  readonly popBox?: unknown
  /** Whether a keyboard lift holds it: a Reorder item's. */
  readonly lifted?: unknown
}

/** What each element's tree gave its ward of the page's own, kept from its setup for its gestures. */
// Module state (#460, Q7): held weakly by each element.
const GIVEN = new WeakMap<object, Given>()

/** What `element`'s ward was given: nothing where its binding gave nothing. */
const givenOf = (element: object): Given => UndefinedOr.match(GIVEN.get(element), { onUndefined: (): Given => ({}), onDefined: identity })

/** Whether `element`'s keys are its own, as its press starts: a keyboard reorder's Enter and Space. */
const keysTakenOf = (element: object): boolean => UndefinedOr.match(givenOf(element).keysTaken, { onUndefined: constFalse, onDefined: (taken) => taken() })

// --- Its gestures --------------------------------------------------------------

/** Each Feature a ward may bring for itself: a bundler gives each a chunk of its own, fetched when its load first runs. */
// Its copy in `@wardic/solid`'s hooks/auto.ts (`LOADS`) is deleted with PR 4's switch (#1124).
const LOADS: Readonly<Record<"hover" | "press" | "focus" | "inView" | "pan" | "drag" | "layout" | "colors", Feature.FeatureLoad>> = {
  hover: () => import("./features/Hover.ts").then((m) => m.hover),
  press: () => import("./features/Press.ts").then((m) => m.press),
  focus: () => import("./features/Focus.ts").then((m) => m.focus),
  inView: () => import("./features/InView.ts").then((m) => m.inView),
  pan: () => import("./features/Pan.ts").then((m) => m.pan),
  drag: () => import("./features/Drag.ts").then((m) => m.drag),
  layout: () => import("./features/Layout.ts").then((m) => m.layout),
  colors: () => import("./features/Colors.ts").then((m) => m.colors),
}

/** A Feature a ward may bring for itself. */
type Loaded = keyof typeof LOADS

/** A gesture word whose Feature a ward watches through. */
type Gesture = Exclude<Loaded, "layout" | "colors">

/** Whether `word` is one a ward watches through its Feature. */
const isGesture = (word: Ward.Word): word is Gesture => Predicate.hasProperty(LOADS, word)

/** A load of a Feature a ward asked for that failed: reported once, and the gesture stays off. */
const LOAD_FAILED = "wardic.features: a load of a Feature a ward asked for failed; its gesture stays off"

/** A recognizer's own handler threw, past the app's callbacks. */
const HANDLER_FAILED = "wardic.gesture: a recognizer's handler failed"

/** A recognizer's end that failed, at the detach. */
const END_FAILED = "wardic.gesture: a recognizer's end failed"

/** Focus as the browser shows it (`:focus-visible`), and on it or inside it. */
const VISIBLE_FOCUS: Recognizer.FocusOptions = { visible: true }
const VISIBLE_FOCUS_WITHIN: Recognizer.FocusOptions = { visible: true, within: true }

/** Each page's Features its wards asked for, each one's own, loaded once. */
// Module state (#460, Q7): a page's loads, held weakly by its provider's registry.
const ASKED = new WeakMap<Feature.FeatureRegistry, Map<Loaded, Feature.Own>>()

/**
 * `word`'s Feature for a ward on `page`: its own Features' where its binding gave it some, else the
 * provider's, else one the page's wards brought, its load started the first time one asks for it.
 */
const servicesOf = (page: Page, word: Loaded, reactivity: Reactivity.Reactivity, given: Given): Context.Context<never> => {
  const its = UndefinedOr.map(given.features, (section) => section.services())
  if (Predicate.isNotUndefined(its)) {
    if (GestureFeatures.hasService(its, keyOf(word))) return its
  }
  const provided = page.features.services()
  if (GestureFeatures.hasService(provided, keyOf(word))) return provided
  const asked = UndefinedOr.match(ASKED.get(page.registry), {
    onDefined: identity,
    onUndefined: () => {
      const made = new Map<Loaded, Feature.Own>()
      ASKED.set(page.registry, made)
      return made
    },
  })
  const known = asked.get(word)
  if (Predicate.isNotUndefined(known)) return known.services()
  const own = Feature.ownOf(page.registry.build, LOADS[word], (cause) => page.runtime.runFork(CoreReport.failure(LOAD_FAILED, cause)), {
    reactivity,
    server: false,
    onCleanup: page.registry.onEnd,
  })
  asked.set(word, own)
  return own.services()
}

/** Each gesture's Feature key. */
const keyOf = (word: Loaded): Context.Key<unknown, unknown> => KEYS[word] as Context.Key<unknown, unknown>
const KEYS = {
  hover: Keys.HoverGesture,
  press: Keys.PressGesture,
  focus: Keys.FocusGesture,
  inView: Keys.InViewGesture,
  pan: Keys.PanGesture,
  drag: Keys.DragGesture,
  layout: Keys.ProjectionNodes,
  colors: Keys.Colors,
} as const

/** Where `point` is on `element`: a fraction of its box on each axis. */
const withinOf = (element: Element, point: GestureInfo.WardicPoint): Ward.Within => {
  const box = element.getBoundingClientRect()
  if (box.width === 0) return { x: 0, y: 0 }
  if (box.height === 0) return { x: 0, y: 0 }
  return { x: (point.x - box.left) / box.width, y: (point.y - box.top) / box.height }
}

/** A pointer's event on `element`, at `point`. */
const pointerOf = (element: Element, point: GestureInfo.WardicPoint, event: unknown): Ward.PointerEvent<Extra> => ({
  subject: element,
  within: withinOf(element, point),
  point,
  event,
})

/** Each press phase's event: a press a drag took over tells none. */
const PRESS_EVENTS: Readonly<Record<string, "pressStart" | "tap" | "tapCancel">> = { start: "pressStart", tap: "tap", cancel: "tapCancel" }

/** Each pan phase's event. */
const PAN_EVENTS: Readonly<Record<string, "panStart" | "pan" | "panEnd">> = { start: "panStart", move: "pan", end: "panEnd" }

/** A watch run in a Scope of the element's own, on the page, with its services (the Probe, for in view): closed at its stop. */
const run = (page: Page, watch: Effect.Effect<void, never, Scope.Scope | WardicServices.WardicServices>): (() => void) => {
  const scope = OwnerScope.open(page.runtime)
  page.runtime.runSync(watch.pipe(Scope.provide(scope)))
  return () => OwnerScope.close(page.runtime, scope, END_FAILED)
}

/**
 * `element`'s focus moves from the page's input, each told as its ward's `focusMove`, with whether the page
 * shows it: a focus on it or inside it already, told first. What its ward's focus reads read.
 */
// #1110's feed.
const focusMovesOf = (input: InputSource.InputSource["Service"], element: Element, feed: Ward.Feed): (() => void) => {
  const told = (event: InputSource.FocusLikeEvent): void =>
    feed.tell("focusMove", { subject: element, type: event.type, fromTarget: event.fromTarget !== false, visible: event.visible !== false, staysWithin: event.staysWithin === true })
  UndefinedOr.map(input.focusNow, (now) => Option.map(now(element), told))
  return input.focus(element)(told, constVoid)
}

/** What a gesture's watch on an element is handed: the page, its Feature's service, and what it tells its ward through. */
interface Watching {
  readonly page: Page
  readonly service: unknown
  readonly element: Element
  readonly feed: Ward.Feed
  readonly config: () => object
  /** The page's gestures' input, once it's there. */
  readonly input: () => InputSource.InputSource["Service"] | undefined
  readonly onDefect: InputFeed.OnDefect
}

/** A hover's watch: its start and its end, and each move over it a `hover`. */
const watchHover = ({ page, service, element, feed, onDefect }: Watching): (() => void) =>
  run(
    page,
    (service as Keys.HoverGesture["Service"]).watch(element, {
      on: (edge: Recognizer.Edge) => {
        const at = pointerOf(element, GestureInfo.pointInfoOf(edge.event).point, edge.event.raw)
        if (edge.active) {
          feed.tell("hoverStart", at)
          feed.tell("hover", at)
          return
        }
        feed.tell("hoverEnd", at)
      },
      onMove: (event: InputSource.PointerLikeEvent) => feed.tell("hover", pointerOf(element, GestureInfo.pointInfoOf(event).point, event.raw)),
      onDefect,
    }),
  )

/** A press's watch: its start, its tap or its cancel, and a drag's or a pan's takeover. */
const watchPress = ({ page, service, element, feed, config, onDefect }: Watching): (() => void) => {
  const propagates = (): boolean => Press.tapPropagates((config() as WardConfig.WardConfig).propagate)
  return run(
    page,
    (service as Keys.PressGesture["Service"]).watch(
      element,
      {
        on: (event: Recognizer.PressEvent) => {
          const info = GestureInfo.pressInfoOf(event, element)
          const at = { ...pointerOf(element, info.point, event.event.raw), input: info.input }
          // A press a drag or a pan took over: over, and neither a tap nor a cancel.
          if (event.phase === "dragged") {
            feed.tell(Ward.PRESS_TAKEN_OVER, at)
            return
          }
          const name = PRESS_EVENTS[event.phase]
          if (Predicate.isUndefined(name)) return
          feed.tell(name, at)
        },
        onDefect,
      },
      keysTakenOf(element),
      propagates,
    ),
  )
}

/** A focus's watch: its look's start and end as the page shows a focus, and its moves from the page's input. */
const watchFocus = ({ page, service, element, feed, config, input, onDefect }: Watching): (() => void) => {
  const within = Predicate.isNotUndefined((config() as WardConfig.WardConfig).whileFocusWithin)
  const options = Bool.match(within, { onTrue: () => VISIBLE_FOCUS_WITHIN, onFalse: () => VISIBLE_FOCUS })
  // Its focus's moves, with whether each is shown: what its focus reads read.
  const stopMoves = UndefinedOr.match(input(), { onUndefined: () => constVoid, onDefined: (source) => focusMovesOf(source, element, feed) })
  const stopLook = run(
    page,
    (service as Keys.FocusGesture["Service"]).watch(element, options, {
      on: (has: boolean) => {
        const focused = UndefinedOr.match(Option.getOrUndefined(Option.fromNullishOr(element.ownerDocument.activeElement)), { onUndefined: () => element, onDefined: identity })
        if (has) {
          feed.tell("focusStart", { subject: element, focusedWithin: within, focused })
          return
        }
        feed.tell("focusEnd", { subject: element, focusedWithin: within, focused })
      },
      onDefect,
    }),
  )
  return () => {
    stopMoves()
    stopLook()
  }
}

/** An in-view watch: its entry into the viewport, and its leaving it. */
const watchInView = ({ page, service, element, feed, config, onDefect }: Watching): (() => void) =>
  run(
    page,
    (service as Keys.InViewGesture["Service"]).watch(element, GestureFeatures.inViewOptionsOf((config() as WardConfig.WardConfig).viewport), {
      on: (edge: Recognizer.ViewEdge) => {
        if (edge.active) {
          feed.tell("viewportEnter", { subject: element, event: edge.raw })
          return
        }
        feed.tell("viewportLeave", { subject: element, event: edge.raw })
      },
      onDefect,
    }),
  )

/** A pan's watch: its session's start, then its start, each move and its end. */
const watchPan = ({ page, service, element, feed, onDefect }: Watching): (() => void) => {
  // Its tree's `transformPagePoint` (Q24), read at each down.
  const pagePoint = (): WardConfig.WardicTransformPoint | undefined => UndefinedOr.match(givenOf(element).transformPagePoint, { onUndefined: constUndefined, onDefined: (read) => read() })
  return run(
    page,
    (service as Keys.PanGesture["Service"]).watch(
      element,
      {
        on: (sample: DragRecognizer.PanSample) => {
          if (sample.phase === "session") {
            feed.tell("panSessionStart", pointerOf(element, GestureInfo.pointOfSample(sample).point, sample.raw))
            return
          }
          const name = PAN_EVENTS[sample.phase]
          if (Predicate.isUndefined(name)) return
          const info = GestureInfo.dragInfoOf(sample)
          const at = { ...pointerOf(element, info.point, sample.raw), offset: info.offset, delta: info.delta, velocity: info.velocity }
          if (name === "panEnd") {
            feed.tell(name, { ...at, endedBy: GestureInfo.dragEndInfoOf(sample).endedBy })
            return
          }
          feed.tell(name, at)
        },
        onDefect,
      },
      { mapPoint: WardicConfigValue.pointMapOptionOf(pagePoint) },
    ),
  )
}

/** A drag's watch: dom's track ({@link dragOf}). */
const watchDrag = ({ page, service, element, feed, config, onDefect }: Watching): (() => void) => dragOf(page, service as Keys.DragGesture["Service"], element, feed, config, onDefect)

/** Each gesture's watch over its Feature's service, by its word. */
const WATCHES: Readonly<Record<Gesture, (watching: Watching) => () => void>> = {
  hover: watchHover,
  press: watchPress,
  focus: watchFocus,
  inView: watchInView,
  pan: watchPan,
  drag: watchDrag,
}

/** `word`'s watcher over its Feature's service, `input` the page's gestures' input: what tells the ward its events. */
const watcherOf = (page: Page, word: Gesture, service: unknown, input: () => InputSource.InputSource["Service"] | undefined): Ward.Watcher => {
  const onDefect = (cause: Cause.Cause<unknown>): void => {
    page.runtime.runFork(CoreReport.failure(HANDLER_FAILED, cause))
  }
  const watch = WATCHES[word]
  return (subject, feed, config) => watch({ page, service, element: subject as Element, feed, config, input, onDefect })
}

/** Each service's watcher, made once: a ward's watch on its code sees the same watcher until another arrives. */
// Module state (#460, Q7): held weakly by each Feature's service.
const WATCHERS = new WeakMap<object, Ward.Watcher>()

/** `word`'s watcher on `page`, tracked: none while its Feature isn't there. */
const gestureOf =
  (page: Page, reactivity: Reactivity.Reactivity) =>
  (word: Ward.Word, given: unknown): Reactivity.Accessor<Ward.Watcher | undefined> => {
    if (!isGesture(word)) return constUndefined
    return () => {
      const service = GestureFeatures.serviceIn(servicesOf(page, word, reactivity, asGiven(given)), keyOf(word)) as object | undefined
      if (Predicate.isUndefined(service)) return undefined
      return UndefinedOr.match(WATCHERS.get(service), {
        onDefined: identity,
        onUndefined: () => {
          const made = watcherOf(page, word, service, () => GestureFeatures.serviceIn(servicesOf(page, word, reactivity, asGiven(given)), InputSource.InputSource))
          WATCHERS.set(service, made)
          return made
        },
      })
    }
  }

// --- Each element's setup ------------------------------------------------------

/** What its spine reads of its drag, where it's used: written as its track starts. */
interface Held {
  drag: Spine.SpineDrag | undefined
  projected: boolean
  dragAxis: boolean | "x" | "y" | undefined
}

/** What an element's setup keeps of it for its drag and its layout. */
interface Element$ {
  readonly element: HTMLElement
  readonly id: string
  readonly live: LiveStyle.LiveStyle
  readonly held: Held
  readonly recordFrame: (values: Values.Values) => void
  /** Whether its ward's animations are skipped: its tree's, else the page's. Its drag's release reads it. */
  readonly skipAnimations: () => boolean
  /** Its spine, once made: whose Snapshot its drag reads and writes `x`/`y` through. */
  spine: Spine.SubjectSpine | undefined
  /** Its layout node, once joined. */
  node: LayoutNode | undefined
  /** Its drag, held back until its node is joined, so its track drives the node: none while nothing waits. */
  whenNode: (() => void) | undefined
}

/** A projection node, as the page's layout code registers one. */
type LayoutNode = ReturnType<ProjectionSystem.Shape["register"]>

/** Each element's, from its setup to its stop. */
// Module state (#460, Q7): held weakly by each element.
const ELEMENTS = new WeakMap<object, Element$>()

/** The element-style hooks its binding gave it, laid on its writes: none where its binding renders no Starting style. */
const elementStyleOf = (given: Given): Omit<FlushGate.Sink, "target"> =>
  UndefinedOr.match(given.elementStyle, { onUndefined: (): Omit<FlushGate.Sink, "target"> => ({}), onDefined: (style) => style.hooks })

/** An element's setup at its attach: its Live values, its start, its writes, its layout, and what its spine takes of the page's own. */
const setupOf =
  (page: Page, reactivity: Reactivity.Reactivity, commits: Commits) =>
  (subject: object, at: Ward.SetupAt): Ward.SubjectSetup => {
    const element = subject as HTMLElement
    const view = (): PageConfig => at.config() as PageConfig
    const given = asGiven(at.given)
    GIVEN.set(element, given)
    // Its Live values in `style` (#130, ADR-0043): routed keys the spine follows through the gate.
    const live = LiveStyle.createLiveStyle({ registry: Spine.registryOf(page.runtime), reactivity, ownValues: page.ownValues })
    live.css(view().style)
    const stopStyle = reactivity.watch(
      () => view().style,
      (style) => {
        live.css(style)
      },
    )
    const styleNow = (): object | string | undefined => view().style
    // Its Appear animation, when it hydrates one the server rendered (ADR-0044 decision 6): taken over by its first Retarget.
    const handoff = Option.getOrUndefined(AppearAnimations.handoffOf(element))
    const template = view().transformTemplate
    // What its spine reads of its drag where it uses it: seeded from its config, so the spine's drag hook registers at make.
    const held: Held = { drag: undefined, projected: false, dragAxis: DragDefaults.dragAxisOf(view()) }
    const state: Element$ = { element, id: at.id, live, held, recordFrame: at.recordFrame, skipAnimations: at.skipAnimations, spine: undefined, node: undefined, whenNode: undefined }
    ELEMENTS.set(element, state)
    const extras: Spine.SubjectExtras = Object.defineProperties(
      { tag: element.tagName.toLowerCase(), styleNow, live, builtFeatures: page.registry.built, handoff },
      {
        drag: { enumerable: true, get: () => held.drag },
        projected: { enumerable: true, get: () => held.projected },
        dragAxis: { enumerable: true, get: () => held.dragAxis },
      },
    )
    const layout = layoutOf(page, reactivity, state, view, at, commits)
    const popping = poppingOf(page, reactivity, element, view)
    const stopInput = inputOf(page, reactivity, element, given)
    // A keyboard lift, a Reorder item's (ADR-0037): its `whileDrag` on while a key holds it, as a drag has it.
    const lifted = liftedOf(reactivity.untrack(() => view().lifted))
    return {
      links: ElementSetup.startLinksOf(element, styleNow, live),
      entry: ElementSetup.releasingAppear(Spine.withOnUpdate({ target: element, ...elementStyleOf(given) }, view().onUpdate, at.config), handoff, element),
      registered: ElementSetup.registeredValuesOf(template),
      spine: extras,
      started: (spine, now) => {
        state.spine = spine
        spine.follow(now)
        layout.join()
      },
      exiting: popping.exiting,
      lifted,
      stop: () => {
        popping.stop()
        stopInput()
        stopStyle()
        layout.stop()
        ELEMENTS.delete(element)
        GIVEN.delete(element)
      },
    }
  }

// --- Its input -------------------------------------------------------------------

/** A watch of an element's input that failed, a Reorder item's keys. */
const INPUT_FAILED = "wardic.ward: a watch of an element's input failed"

/** The gestures' input, as it comes with the drag's code: the page's, else the drag a ward brought. */
const inputIn = (page: Page, reactivity: Reactivity.Reactivity, given: Given) => (): InputSource.InputSource["Service"] | undefined =>
  GestureFeatures.serviceIn(servicesOf(page, "drag", reactivity, given), InputSource.InputSource)

/**
 * Its binding told its element and its gestures' input, once the input is there, where its binding asked:
 * a Reorder item's keys, blurs and presses. Its watches run in a Scope of the element's own, closed at its stop.
 */
const inputOf = (page: Page, reactivity: Reactivity.Reactivity, element: HTMLElement, given: Given): (() => void) => {
  const onInput = given.onInput
  if (Predicate.isUndefined(onInput)) return constVoid
  const scope = OwnerScope.open(page.runtime)
  const onDefect = (cause: Cause.Cause<unknown>): void => {
    page.runtime.runFork(CoreReport.failure(INPUT_FAILED, cause))
  }
  let told = false
  const tell = (input: InputSource.InputSource["Service"] | undefined): void => {
    if (told) return
    if (Predicate.isUndefined(input)) return
    told = true
    onInput(element, input, (make) => page.runtime.runSync(make(onDefect).pipe(Scope.provide(scope))), (effect) => void page.runtime.runFork(effect))
  }
  const now = inputIn(page, reactivity, given)
  tell(reactivity.untrack(now))
  // The drag's code on its way: told as it lands.
  const stopWatch = Bool.match(told, { onTrue: () => constVoid, onFalse: () => reactivity.watch(now, tell) })
  return () => {
    stopWatch()
    OwnerScope.close(page.runtime, scope, END_FAILED)
  }
}

// --- Its layout ------------------------------------------------------------------

/** The binding's commits: told after each render that may have moved the page's layout. */
// 3b's Q14.
export type Commits = InputFeed.InputFeed<void>

/** No commits told: a binding whose layout moves only where an element's `layoutDependency` says. */
const NO_COMMITS: Commits = () => constVoid

/** The projection system the page has now, the `layout` Feature's: the provider's, else one a ward brought. */
const projectionOf = (page: Page, reactivity: Reactivity.Reactivity, given: Given): ProjectionSystem.Shape | undefined =>
  Keys.projectionIn(servicesOf(page, "layout", reactivity, given))

/** A rune's `lifted`, a value or an accessor, as an accessor: none where it gives none. */
const liftedOf = (given: unknown): (() => boolean) | undefined => {
  if (Predicate.isFunction(given)) return given as () => boolean
  if (given === true) return constTrue
  return undefined
}

/** An element's layout: its node joined once its spine is made and the `layout` Feature is there, its `layoutDependency` followed. */
const layoutOf = (page: Page, reactivity: Reactivity.Reactivity, state: Element$, view: () => PageConfig, at: Ward.SetupAt, commits: Commits) => {
  const stops: Array<() => void> = []
  const own = asGiven(at.given)
  // Its config as the projection reads it: its layout callbacks told as the ward's events too.
  const told = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (key === "onLayoutAnimationStart") return () => at.feed.tell("layoutStart", { subject: state.element })
        if (key === "onLayoutAnimationComplete") return () => at.feed.tell("layoutComplete", { subject: state.element })
        return Reflect.get(view(), key)
      },
    },
  ) as WardConfig.WardConfig
  const join = (): void => {
    if (Predicate.isNotUndefined(state.node)) return
    if (Predicate.isUndefined(state.spine)) return
    if (!Feature.wantsLayoutNode(view())) return
    const projection = projectionOf(page, reactivity, own)
    if (Predicate.isUndefined(projection)) return
    const nodes = Keys.projectionNodesIn(servicesOf(page, "layout", reactivity, own))
    const snapshot = state.spine.host().snapshot
    const given = givenOf(state.element)
    // A keyboard lift, a Reorder item's (ADR-0037): its node raised while it's held, as a drag raises it.
    const lifted = liftedOf(reactivity.untrack(() => view().lifted))
    const node = projection.register(
      nodes.registrationOf(
        nodes.optionsOf({
          id: state.id,
          element: state.element,
          config: () => told,
          // Its layout animation's transition, where it gives none: the ward's it inherits from.
          parent: at.parent,
          snapshot,
          dragTransition: DragTransition.dragTransitionOf(view().dragElastic, view().dragTransition),
          raiseWhileDragged: Bool.or(given.raiseWhileDragged === true, Predicate.isNotUndefined(lifted)),
          layoutGroup: given.layoutGroup,
          // Its ward's, its tree's where it gives them, else the page's.
          reducedMotion: at.reducedMotion,
          skipAnimations: at.skipAnimations,
          heldTransform: ElementSetup.heldTransformFor(snapshot, view().transformTemplate, () => view().transformTemplate),
        }),
      ),
    )
    state.node = node
    stops.push(UndefinedOr.match(Keys.projectionIn(page.registry.built()), { onUndefined: () => constVoid, onDefined: (built) => built.registerValues(state.element, () => snapshot.values) }))
    // What its binding joins to its node: a Reorder item's group, which reads its box and its drag's offset.
    UndefinedOr.map(given.onLayoutHandle, (onHandle) => stops.push(onHandle(node)))
    UndefinedOr.map(lifted, (isLifted) => {
      if (reactivity.untrack(isLifted)) node.setLifted(true)
      stops.push(reactivity.watch(isLifted, (on) => node.setLifted(on)))
    })
    // Its drag, held back for its node: its track drives the node from its start.
    const waiting = state.whenNode
    state.whenNode = undefined
    if (Predicate.isNotUndefined(waiting)) waiting()
  }
  // `layout` code that arrives late: the node joined as it lands.
  const landed = (): boolean => {
    if (!Feature.wantsLayoutNode(view())) return false
    return Predicate.isNotUndefined(projectionOf(page, reactivity, own))
  }
  stops.push(reactivity.watch(landed, () => join()))
  // A change of its `layoutDependency` asks for its node's measure, or, with none, the whole layout's (Motion's).
  stops.push(
    reactivity.watch(
      () => view().layoutDependency,
      () => {
        UndefinedOr.match(state.node, {
          onDefined: (node) => node.notify(),
          onUndefined: () => UndefinedOr.map(projectionOf(page, reactivity, own), (projection) => projection.notify()),
        })
      },
    ),
  )
  // The binding's commits: the layout measured after each.
  stops.push(commits(() => UndefinedOr.map(state.node, (node) => node.notify()), constVoid))
  return {
    join,
    stop: () => {
      Arr.forEach(stops, (stop) => stop())
      UndefinedOr.map(state.node, (node) => node.dispose())
      state.node = undefined
    },
  }
}

// --- Its drag --------------------------------------------------------------------

/** A drag's track's end that failed. */
const DRAG_END_FAILED = "wardic.drag: the track's end failed"

/** A track's config, with the presses its binding says start its drag where it says: over its `dragListener`. */
const listenedOf = (config: DragTrack.DragTrackConfig, listen: Given["dragListen"]): DragTrack.DragTrackConfig =>
  UndefinedOr.match(listen, { onUndefined: () => config, onDefined: (asked) => ({ ...config, listen: asked }) })

/** Whether an element's drag waits for its layout node: it wants one, and has none yet. */
const waitsForNode = (state: Element$, config: PageConfig): boolean => {
  if (Predicate.isNotUndefined(state.node)) return false
  return Feature.wantsLayoutNode(config)
}

/**
 * `element`'s drag: dom's track, started as its watcher starts, driving its layout node where it has one,
 * its samples told as the ward's drag events, and its hold on `x`/`y` and the track to its spine. One that
 * wants a layout node holds its drag back until the node is joined, so its track drives the node: its
 * `layout` code may land after its drag's, and a track made before the node would never move it.
 */
const dragOf = (page: Page, service: Keys.DragGesture["Service"], element: Element, feed: Ward.Feed, config: () => object, onDefect: InputFeed.OnDefect): (() => void) => {
  const state = ELEMENTS.get(element)
  if (Predicate.isUndefined(state)) return constVoid
  if (!waitsForNode(state, config() as PageConfig)) return trackOf(page, service, state, feed, config, onDefect)
  let stop: () => void = constVoid
  state.whenNode = () => {
    stop = trackOf(page, service, state, feed, config, onDefect)
  }
  return () => {
    state.whenNode = undefined
    stop()
  }
}

/** `state`'s element's drag track, started now. */
const trackOf = (page: Page, service: Keys.DragGesture["Service"], state: Element$, feed: Ward.Feed, config: () => object, onDefect: InputFeed.OnDefect): (() => void) => {
  const spine = state.spine
  if (Predicate.isUndefined(spine)) return constVoid
  const c = config() as PageConfig
  const axis = DragDefaults.dragAxisOf(c)
  if (Predicate.isUndefined(axis)) return constVoid
  const html = state.element
  const given = givenOf(html)
  UndefinedOr.map(DragDefaults.dragDefaultsOf(c), (defaults) => DragDefaults.applyDragDefaults(html, defaults))
  const pagePoint = (): WardConfig.WardicTransformPoint | undefined => UndefinedOr.match(givenOf(html).transformPagePoint, { onUndefined: constUndefined, onDefined: (read) => read() })
  const constraints = service.constraintsOf(c.dragConstraints, html, () => (config() as PageConfig).onMeasureDragConstraints, pagePoint)
  const projection = state.node
  const owner = OwnerScope.open(page.runtime)
  const told = UndefinedOr.match(given.onDragSample, { onUndefined: () => constVoid, onDefined: identity })
  const sampled = (sample: Drag.Sample): void => {
    // Its binding's first, every sample: a Reorder item's group ends its hold at a cancelled drag's end too.
    told(sample)
    // A drag its controls cancelled ends untold, as Motion's `cancel` tells no `onDragEnd`.
    if (sample.endedBy === "controls") return
    const info = GestureInfo.dragInfoOf(sample)
    const at = { ...pointerOf(html, info.point, sample.raw), offset: info.offset, delta: info.delta, velocity: info.velocity }
    if (sample.phase === "start") {
      if ((config() as PageConfig).dragDirectionLock === true) feed.tell("directionLock", { subject: html, axis: sample.axis as "x" | "y" })
      feed.tell("dragStart", at)
      feed.tell("drag", at)
      return
    }
    if (sample.phase === "move") {
      feed.tell("drag", at)
      return
    }
    feed.tell("dragEnd", { ...at, endedBy: GestureInfo.dragEndInfoOf(sample).endedBy })
  }
  const track = service.drive({
    watch: (watched) => page.runtime.runSync(watched(onDefect).pipe(Scope.provide(owner))),
    fork: (response) => void page.runtime.runFork(response),
    gate: page.gate,
    id: state.id,
    element: html,
    snapshot: spine.host().snapshot,
    recordFrame: state.recordFrame,
    // A drag's start turns its `style`'s will-change value on (#443).
    setDragging: ElementSetup.draggingWithWillChange(state.live, constVoid, html),
    claim: ElementSetup.claimForDrag(html),
    config: listenedOf(DragTrack.trackConfigOf(c, axis, constraints.constraints, DragTransition.dragTransitionOf(c.dragElastic, c.dragTransition)), given.dragListen),
    // A drag on a layout node feeds the projection (ADR-0016): it follows the pointer and FLIPs to its slot on release.
    projection,
    // A Reorder item's axis, its group's, read at each drag's start.
    axisAt: given.dragAxis,
    onSample: sampled,
    onReleaseEnd: () => feed.tell("dragTransitionEnd", { subject: html }),
    skipAnimations: state.skipAnimations,
    container: constraints.container,
    controls: c.dragControls,
    mapPoint: pagePoint,
  })
  state.held.dragAxis = axis
  state.held.drag = track
  state.held.projected = Predicate.isNotUndefined(projection)
  return () => {
    OwnerScope.close(page.runtime, owner, DRAG_END_FAILED)
    state.held.drag = undefined
    state.held.projected = false
  }
}

// --- Its pop ---------------------------------------------------------------------

/** An element popped by its top left. */
const TOP_LEFT: PresenceController.PopAnchors = { x: "left", y: "top" }

/** Each `pop` that pins its element, by the corner it names. */
const ANCHORS: ReadonlyMap<unknown, PresenceController.PopAnchors> = new Map<unknown, PresenceController.PopAnchors>([
  [true, TOP_LEFT],
  ["top-left", TOP_LEFT],
  ["top-right", { x: "right", y: "top" }],
  ["bottom-left", { x: "left", y: "bottom" }],
  ["bottom-right", { x: "right", y: "bottom" }],
])

/**
 * The edges a `pop` pins a leaving element by: its top left for `true`, or the corner it names. None for
 * anything else: an element that leaves in the flow.
 */
export const popAnchorsOf = (pop: unknown): PresenceController.PopAnchors | undefined => ANCHORS.get(pop)

/** What a pin sets on a popped element, taken off again as it comes back or has gone. */
const PINNED = ["position", "width", "height", "top", "bottom", "left", "right", "pointer-events"] as const

/** A popped element back in the flow: every property its pin set, removed. */
const unpin = (element: HTMLElement): void => Arr.forEach(PINNED, (property) => void element.style.removeProperty(property))

/** An element to pop: where it is, its anchors, and what pins it once it's measured. */
interface Pop {
  readonly element: HTMLElement
  readonly anchors: PresenceController.PopAnchors
  readonly pinAt: (box: PresenceController.PopBox | undefined) => void
}

/** The elements that started to leave in this task, popped together at its end. */
// Module state (#460, Q7): one task's leavers, emptied as they're popped.
const leavingNow: Array<Pop> = []

/**
 * Every element that started to leave in this task: each measured where it is, then each pinned. One at a
 * time, a pin would take its element out of the flow before the next was measured, which would then read
 * as having moved into its place: several leaving together would all end where the first was.
 */
const popAll = (): void => {
  const pops = leavingNow.splice(0)
  const boxes = Arr.map(pops, (pop) => PresenceController.popBoxOf(pop.element, pop.anchors, undefined))
  Arr.forEach(pops, (pop, at) => pop.pinAt(boxes[at]))
}

/** `pop`, with whatever else starts to leave in this task: at its end, before the page is drawn. */
const popTogether = (pop: Pop): void => {
  if (Arr.isArrayEmpty(leavingNow)) queueMicrotask(popAll)
  leavingNow.push(pop)
}

/** A box its binding measured before the change that took the element away: a list's, for a row it took out. */
type PopBoxOf = () => PresenceController.PopBox | undefined

/**
 * An element's place in the page's layout as it leaves: out of the flow where its `pop` says, pinned where
 * it was until its leave is over, landed or turned round. The page's layout is told as it pops, comes back
 * and goes, so a `layout` element beside it moves into or out of its space by animation.
 */
// The hooks' `popping` and `poppedOf` (`@wardic/solid`'s hooks/ward.ts), told by core as the ward's
// `exiting` turns (#1124's 3b, 4c-2; 3a's Q6: the Environment's leave says what off show means). Their copy
// there is deleted with PR 4's switch (#1124).
const poppingOf = (page: Page, reactivity: Reactivity.Reactivity, element: HTMLElement, view: () => PageConfig) => {
  // Which leave it's in: a measure taken for a leave that's over pins nothing.
  let leave = 0
  let pinned = false
  // The layout code the page has built: none is brought for this.
  const told = (): void => {
    UndefinedOr.map(Keys.projectionIn(page.registry.built()), (projection) => projection.notify())
  }
  const back = (): void => {
    if (!pinned) return
    pinned = false
    unpin(element)
  }
  const popOut = (anchors: PresenceController.PopAnchors): void => {
    const now = leave
    const pinAt = (box: PresenceController.PopBox | undefined): void => {
      if (Predicate.isUndefined(box)) return
      if (now !== leave) return
      PresenceController.pin(box)
      pinned = true
      told()
    }
    // Where it was before the change, where its binding measured it then; else where it is, measured with
    // every other element leaving in this task, before any of them is pinned.
    const ahead = UndefinedOr.map(reactivity.untrack(() => view().popBox) as PopBoxOf | undefined, (measured) => measured())
    UndefinedOr.match(ahead, { onDefined: pinAt, onUndefined: () => popTogether({ element, anchors, pinAt }) })
  }
  return {
    exiting: (on: boolean): void => {
      leave += 1
      if (on) UndefinedOr.map(popAnchorsOf(reactivity.untrack(() => view().pop)), popOut)
      if (!on) back()
      told()
    },
    stop: (): void => {
      leave += 1
      back()
    },
  }
}

// --- Its callbacks ---------------------------------------------------------------

/** Each callback a rune may give: the event it hears, and what it's called with, as Motion's are. */
const CALLBACKS: ReadonlyArray<Ward.Callback> = [
  { key: "onHoverStart", event: "hoverStart", args: (e: Ward.PointerEvent<Extra>) => [e.event, { point: e.point }] },
  { key: "onHoverEnd", event: "hoverEnd", args: (e: Ward.PointerEvent<Extra>) => [e.event, { point: e.point }] },
  { key: "onTapStart", event: "pressStart", args: (e: Ward.PressEvent<Extra>) => [e.event, { point: e.point, input: e.input }] },
  { key: "onTap", event: "tap", args: (e: Ward.PressEvent<Extra>) => [e.event, { point: e.point, input: e.input }] },
  { key: "onTapCancel", event: "tapCancel", args: (e: Ward.PressEvent<Extra>) => [e.event, { point: e.point, input: e.input }] },
  { key: "onPanSessionStart", event: "panSessionStart", args: (e: Ward.PointerEvent<Extra>) => [e.event, { point: e.point }] },
  { key: "onPanStart", event: "panStart", args: (e: Ward.DragEvent<Extra>) => [e.event, movedOf(e)] },
  { key: "onPan", event: "pan", args: (e: Ward.DragEvent<Extra>) => [e.event, movedOf(e)] },
  { key: "onPanEnd", event: "panEnd", args: (e: Ward.DragEndEvent<Extra>) => [e.event, { ...movedOf(e), endedBy: e.endedBy }] },
  { key: "onDragStart", event: "dragStart", args: (e: Ward.DragEvent<Extra>) => [e.event, movedOf(e)] },
  { key: "onDrag", event: "drag", args: (e: Ward.DragEvent<Extra>) => [e.event, movedOf(e)] },
  { key: "onDragEnd", event: "dragEnd", args: (e: Ward.DragEndEvent<Extra>) => [e.event, { ...movedOf(e), endedBy: e.endedBy }] },
  { key: "onDirectionLock", event: "directionLock", args: (e: { readonly axis: "x" | "y" }) => [e.axis] },
  { key: "onDragTransitionEnd", event: "dragTransitionEnd", args: () => [] },
  { key: "onViewportEnter", event: "viewportEnter", args: (e: { readonly event?: unknown }) => [e.event] },
  { key: "onViewportLeave", event: "viewportLeave", args: (e: { readonly event?: unknown }) => [e.event] },
  { key: "onLayoutAnimationStart", event: "layoutStart", args: () => [] },
  { key: "onLayoutAnimationComplete", event: "layoutComplete", args: () => [] },
]

/** A drag's or a pan's info, as Motion's callbacks are handed it. */
const movedOf = (e: Ward.DragEvent<Extra>) => ({ point: e.point, offset: e.offset, delta: e.delta, velocity: e.velocity })

/** Whether a config's `drag` asks for a drag. */
const isDragged = (drag: unknown): boolean => {
  if (drag === true) return true
  if (drag === "x") return true
  return drag === "y"
}

/** Each callback that asks for its gesture, as Motion's do: a pan's alone of its gesture's. Core's `while` keys ask for theirs. */
const CALLBACK_ASKS: ReadonlyArray<readonly [string, Ward.Word]> = [
  ["onHoverStart", "hover"],
  ["onHoverEnd", "hover"],
  ["onTapStart", "press"],
  ["onTap", "press"],
  ["onTapCancel", "press"],
  ["onPanSessionStart", "pan"],
  ["onPanStart", "pan"],
  ["onPan", "pan"],
  ["onPanEnd", "pan"],
  ["onViewportEnter", "inView"],
  ["onViewportLeave", "inView"],
]

/** The gestures a page ward's own words ask for, its callbacks and its `drag`: none until a key is there. */
// 3b's Q22.
const wantsOf = (config: object): ReadonlyArray<Ward.Word> => {
  const c = config as Readonly<Record<string, unknown>>
  const asked = Arr.flatMap(CALLBACK_ASKS, ([key, word]): ReadonlyArray<Ward.Word> => {
    if (Predicate.isUndefined(c[key])) return []
    return [word]
  })
  if (!isDragged(c.drag)) return asked
  return Arr.append(asked, "drag")
}

// --- The Environment -----------------------------------------------------------

/** What the page's binding says of its own: when its renders commit. */
export interface LayerOptions {
  /** Told after each render that may have moved the page's layout: what a layout node measures again at. */
  readonly commits?: Commits | undefined
}

/** What a binding that builds the Environment by hand gives it. */
export interface Options extends LayerOptions {
  /** The binding's reactivity. */
  readonly reactivity: Reactivity.Reactivity
  /** Development's checks: given there alone. */
  readonly diagnostics?: WardDiagnostics.WardDiagnostics | undefined
}

/** Whether the `colors` Feature is there for a ward, or on its way: asked for once a page. */
const hasColors = (page: Page, given: Given): boolean => {
  const asked = ASKED.get(page.registry)
  if (Predicate.isNotUndefined(asked)) {
    if (asked.has("colors")) return true
  }
  if (GestureFeatures.hasService(page.features.services(), Keys.Colors)) return true
  return UndefinedOr.match(given.features, { onUndefined: constFalse, onDefined: (own) => GestureFeatures.hasService(own.services(), Keys.Colors) })
}

/**
 * A target that shows a colour only the `colors` Feature reads asks for it, the first time one does: a
 * colour an accessor gives later among them, which no check of the runes as written sees.
 */
// The hooks' `targeted` (#1106).
const targetedOf =
  (page: Page, reactivity: Reactivity.Reactivity) =>
  (values: Values.Values, given: unknown): void => {
    const own = asGiven(given)
    if (hasColors(page, own)) return
    if (!Rec.some(values as Readonly<Record<string, unknown>>, isWideGamut)) return
    servicesOf(page, "colors", reactivity, own)
  }

/** What "on show again" restores: the `display` each element had as it left. */
// Module state (#460, Q7): held weakly by each element.
const DISPLAYS = new WeakMap<object, string>()

/** An element off show: `display: none`, its own kept for its return. */
const leave = (subject: object): void => {
  const element = subject as HTMLElement
  DISPLAYS.set(element, element.style.display)
  element.style.display = "none"
}

/** An element on show again, as it was. */
const enter = (subject: object): void => {
  const element = subject as HTMLElement
  element.style.display = UndefinedOr.match(DISPLAYS.get(element), { onUndefined: () => "", onDefined: identity })
  DISPLAYS.delete(element)
}

/** No Animation scope's watch: a ward's animation from code is its own. */
const UNWATCHED: Imperative.AnimationWatch = { started: () => undefined, ended: () => undefined }

/** The ward's Environment over `page`, with the binding's own pieces. */
export const environment = (page: Page, options: Options): Ward.EnvironmentShape => {
  // An element animated from code, on the page: through its ward's spine while it has one.
  const animate = DomImperative.scopedAnimate(page, constUndefined, UNWATCHED)
  return {
    runtime: page.runtime,
    gate: page.gate,
    reducedMotion: page.reducedMotion,
    skipAnimations: page.skipAnimations,
    positionalKeys: page.positionalKeys,
    defaultTransition: page.defaultTransition,
    ownValues: page.ownValues,
    measuredPairs: page.measuredPairs,
    // A Variable value's colour only `colors` reads asks for it, and says it's coming: its leg holds for it (#1106).
    variableValues: Feature.tellingUnreadColors(page.variableValues, () => {
      servicesOf(page, "colors", options.reactivity, {})
      return true
    }),
    words: DomWords.words,
    reactivity: options.reactivity,
    setup: setupOf(page, options.reactivity, UndefinedOr.match(options.commits, { onUndefined: () => NO_COMMITS, onDefined: identity })),
    gesture: gestureOf(page, options.reactivity),
    wants: wantsOf,
    targeted: targetedOf(page, options.reactivity),
    callbacks: CALLBACKS,
    animate: (subject, values, transition) => animate(subject as Element, values as never, transition as never),
    leave,
    enter,
    diagnostics: options.diagnostics,
  }
}

/**
 * The ward's Environment over `page`, as a layer: built from the binding's reactivity and, where a
 * development build provides them, its checks.
 */
// #1124's L1 and Q23: the page a binding's provider fills, as object's runtime is `ObjectWard.layer`'s.
export const layer = (page: Page, options: LayerOptions = {}): Layer.Layer<Ward.Environment, never, Reactivity.Reactivity> =>
  Layer.effect(
    Ward.Environment,
    Effect.gen(function* () {
      const reactivity = yield* Reactivity.Reactivity
      const diagnostics = yield* WardDiagnostics.WardDiagnostics
      return environment(page, { reactivity, diagnostics, commits: options.commits })
    }),
  )

// --- Making a ward -------------------------------------------------------------

/** A ward of the page, made at once: core's `Ward.makeUnsafe`, typed with what the page takes. */
export const makeUnsafe = <A extends object>(rune: A, context: Context.Context<Ward.Environment | Rune.RequirementsOf<A>>, options?: Ward.MakeOptions): DomWard =>
  Ward.typed<Takes>(Ward.makeUnsafe(rune, context, options))

/** A ward of the page, ended as its Scope closes: core's `Ward.make`, typed with what the page takes. */
export const make = <A extends object>(rune: A, options?: Ward.MakeOptions): Effect.Effect<DomWard, never, Scope.Scope | Ward.Environment | Rune.RequirementsOf<A>> =>
  Effect.map(Ward.make(rune, options), (ward) => Ward.typed<Takes>(ward))

// --- Where it starts, on a server ------------------------------------------------

/** What an element's starting look is read under. */
export interface StartingOptions {
  /** The context it takes names from: its leader's, from the binding's tree. */
  readonly parent?: VariantTree.WardicVariantContextValue | undefined
  /** The presence it's under, from the binding's tree: one holding its first render's elements at their `animate` starts it there. */
  readonly presence?: PresenceRecord.PresenceContextValue | undefined
  /** The page's `noscript`: its starting look behind the page's switch. */
  readonly noscript?: Style.Noscript | undefined
  /** The server render's Appear animations: its entry among them, none without. */
  readonly appear?: AppearAnimations.ServerAppear | undefined
  /** Its nearest config's reduced motion and skipped animations, for its Appear entry. */
  readonly reducedMotion?: ReducedMotion.Config | undefined
  readonly skipAnimations?: boolean | undefined
  /** Its Appear slot's name, where the binding names them by its place. */
  readonly slot?: string | undefined
}

/** An element's start on a server: its Starting style, and its entry in the render's Appear animations. */
export interface Starting {
  readonly style: Readonly<Record<string, unknown>>
  readonly appear: ElementSetup.ServerAppearOf
}

/** A plain read: a server has nothing to track. */
const untracked = <A>(fn: () => A): A => fn()

/**
 * The look an element of `tag` starts with, from `rune`: pure and safe on a server, before any element
 * exists, which a binding writes as it renders, with its entry in the render's Appear animations. Its user
 * `style`, its Appear slot's style and its drag's defaults are the binding's to lay over it.
 *
 * @example
 * const { style, appear } = DomWard.starting(fadesIn, "div", { noscript, appear: serverAppear })
 */
// Q9: what Solid's server ward composed (`Style.starting`, `drawnAtRest`, `serverStartingStyle`, `forNoscript`).
export const starting = (rune: object, tag: string | undefined, options: StartingOptions = {}): Starting => {
  const parts = Rune.partsOf(rune)
  const config = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (!Predicate.isString(key)) return undefined
        return Rune.acrossConfig(DomWords.words, parts, key)
      },
    },
  ) as PageConfig
  const blocked = PresenceRecord.presenceBlocksInitial(options.presence)
  const begun = Spine.startOf(config, options.parent, blocked, untracked)
  const layoutNode = Spine.isLayoutNode(config)
  const seed = Style.starting(tag, ElementSetup.drawnAtRest(begun.initialValues, layoutNode, config.transformTemplate))
  const routed = LiveStyle.split(config.style, DomValues.ownValues).routed
  const style = Style.forNoscript(ElementSetup.serverStartingStyle(tag, seed.style, begun.initialValues, routed, layoutNode, untracked, config.transformTemplate), options.noscript)
  // Its Appear animation (#48, ADR-0044): its slot in the render's, and the group its followers join when it leads one.
  const node = VariantTree.serverVariantNode(config, options.parent)
  const quiet = VariantTree.startsQuiet(config, node.inherited, blocked, untracked)
  const appear = ElementSetup.appearEntryOf(options.appear, config, tag, begun.initialValues, node, quiet, options.reducedMotion, options.skipAnimations, options.slot)
  return { style, appear }
}
