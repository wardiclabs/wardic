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
 * - **Its gestures:** hover, press, focus, in view and pan, each through its Feature: the ward's own, or
 *   the provider's. A ward its binding gives the Features' loads ({@link LOADS}) brings one neither gives
 *   from inside the ward, the first time one needs it; any other has only what it's given, and development
 *   says once a page what it lacks ({@link LayerOptions}' `missing`). Its `ready` is told once every Feature
 *   its ward asks for is there, or nothing more is coming.
 * - **Its drag** comes with its `drag`, and one that turns on later brings it then. A `whileDrag` brings
 *   none: only a `drag` starts the drag it shows through (or a lift, a Reorder item's).
 * - **A callback in its runes** (`onHoverStart`, `onTap`…) hears its gesture's events, as Motion's are
 *   called; one that throws is reported, and the gesture goes on.
 * - **Off show,** an element is `display: none`, and on show again as it was.
 * - **`pop`:** an element that leaves pops out of the flow where its `pop` says, pinned where it was until
 *   its leave is over, landed or turned round; the page's layout is told as it pops, comes back and goes.
 * - **A Reorder item** is joined to its group by what its binding gives it ({@link Given}): its drag's axis
 *   and samples, its layout node, its keys and presses, and which presses drag it; its rune's `lifted`
 *   raises its node while a key holds it, and has its `whileDrag` on. An element that wants a layout node drags through it once it's
 *   joined.
 * - **From code** (`Ward.animate`), an element animates through dom's Imperative animation. A binding that
 *   never animates its wards from code builds {@link layerUndriven}, and ships none of it.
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
import * as Imperative from "@wardic/core/unstable/Imperative"
import type * as VariableValues from "@wardic/core/unstable/VariableValues"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as CoreReport from "@wardic/core/unstable/Report"
import * as Rune from "@wardic/core/unstable/Rune"
import * as Spine from "@wardic/core/unstable/Spine"
import * as Ward from "@wardic/core/unstable/Ward"
import * as WardDiagnostics from "@wardic/core/unstable/WardDiagnostics"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import * as Quiet from "@wardic/core/unstable/Quiet"
import * as Arr from "effect/Array"
import * as Rec from "effect/Record"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constFalse, constTrue, constUndefined, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as FlushGate from "../FlushGate.ts"
import type * as ProjectionSystem from "../ProjectionSystem.ts"
import * as AppearAnimations from "./AppearAnimations.ts"
import * as DomWords from "./DomWords.ts"
import * as DragDefaults from "./DragDefaults.ts"
import * as DragTransition from "./DragTransition.ts"
import type * as ElementStyle from "./ElementStyle.ts"
import * as ElementSetup from "./ElementSetup.ts"
import * as Feature from "./Feature.ts"
import * as GestureFeatures from "./GestureFeatures.ts"
import * as GestureInfo from "./GestureInfo.ts"
import * as DomImperative from "./Imperative.ts"
import * as LiveStyle from "./LiveStyle.ts"
import * as OwnerScope from "./OwnerScope.ts"
import * as Press from "./Press.ts"
import type * as WardConfig from "./WardConfig.ts"
import type * as DragTrack from "./DragTrack.ts"
import * as Keys from "./features/Keys.ts"
import * as DragTrackConfig from "../internal/drag-track-config.ts"
import { giveTabStop, takeTabStop } from "../internal/keyboard-press.ts"
import { isWideGamut } from "../internal/unread-color.ts"
import { poppingOf } from "../internal/ward-pop.ts"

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
  /**
   * Its Live values in `style`, its binding's, fed as its binding renders its style: what its element follows,
   * where its setup would make and feed one of its own.
   */
  readonly live?: LiveStyle.LiveStyle | undefined
  /** Whether its layout node paints over the rest while it's dragged, and until it lands: a Reorder item's. */
  readonly raiseWhileDragged?: boolean | undefined
  /** Its drag's axis, read at each drag's start: a Reorder item's, its group's. */
  readonly dragAxis?: (() => boolean | "x" | "y") | undefined
  /** Which presses start its drag, asked of each down, over its `dragListener`: a press on one of its grips, while it has any. */
  readonly dragListen?: ((down: InputSource.PointerLikeEvent) => boolean) | undefined
  /**
   * Whether its drag keeps what its own controls are made of ({@link ownDragOf}), read as its drag starts: a row a
   * grip of which was made. Its binding starts its drag again (`Ward.rewatch`) as one is made later. None keep it
   * where it isn't given.
   */
  // #1129: the owner's word on the review, a row that never has a grip keeps nothing for its controls.
  readonly controllable?: (() => boolean) | undefined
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
  /**
   * How it brings a Feature it needs that neither its own Features nor the provider's give: each one's load
   * ({@link LOADS}), started the first time a ward on the page asks for it. Where it isn't given, it brings
   * none: a key whose Feature it doesn't have does nothing, and development says so ({@link LayerOptions}'
   * `missing`).
   */
  // #1124's PR 4, Q16 (b): a `makeWard`'s wards are given none, as `wardWith`'s brought none, so its app ships
  // none of the loads; the hooks' `createWard` gives them.
  readonly loads?: Loads | undefined
  /**
   * Whether its leave tells the page's layout as it pops and goes, read each time: a presence that took it
   * and says its leaving values affect no layout tells none. Told where none is given.
   */
  readonly affectsLayout?: (() => boolean) | undefined
  /**
   * Whether its leave is what it's inside's, read each time: a ward a leaving row or presence value took as it
   * left, whose element goes with that one's, its binding setting it as it's taken. It's left drawn where its own
   * exit left it, never off show, and its return restores nothing. Off show as it leaves where it isn't set.
   */
  readonly leavesWith?: boolean | undefined
  /**
   * Whether its elements may be ones a server rendered, the page hydrating as its ward was made: an Appear
   * animation a server started is looked for on them only then. Looked for on every element where it isn't given.
   */
  readonly hydrated?: boolean | undefined
  /**
   * Whether its binding draws its start itself: in the markup a server rendered, or in the style its element is
   * rendered with until its first commit. Its ward then writes none of its own as it's attached. Where it isn't
   * given, its ward writes its start, unless a server's Appear animation draws it.
   */
  readonly rendersStart?: boolean | undefined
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

/**
 * The events of the page's own: its layout's, and `ready`, told once every Feature its ward asks for is on
 * the page, so its gestures, its drag and its layout work from there on. A ward that asks for none is ready
 * as it's attached, and a load that fails counts. Told once an attach.
 */
export interface PageEvents extends LayoutEvents {
  readonly ready: Ward.SubjectEvent
}

/** What the page takes: its gestures, its pointer events' own fields, and its own events. */
export interface Takes {
  readonly words: "hover" | "press" | "focus" | "inView" | "pan" | "drag"
  readonly extra: Extra
  readonly events: PageEvents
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

/** The load of each Feature a ward may bring for itself. */
export type Loads = Readonly<Record<"hover" | "press" | "focus" | "inView" | "pan" | "drag" | "layout" | "colors", Feature.FeatureLoad>>

/**
 * Each Feature a ward may bring for itself, for a binding to give the wards that bring their own
 * (`Given.loads`): a bundler gives each a chunk of its own, fetched when its load first runs. An app that
 * gives it to none of its wards ships none of the loads.
 */
// Its copy in `@wardic/solid`'s hooks/auto.ts (`LOADS`) is deleted with PR 4's switch (#1124). #1124's PR 4, Q16
// (b): given to a ward, not read by `DomWard` itself, which kept the loads and Vite's preload helper in every app.
export const LOADS: Loads = {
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
type Loaded = keyof Loads

/** A gesture word whose Feature a ward watches through. */
type Gesture = Exclude<Loaded, "layout" | "colors">

/** Whether `word` is one a ward watches through its Feature: one it has a watch for. */
// #1124's PR 4, Q16 (b): read off the watches, not the loads, which an app none of whose wards brings its own ships none of.
const isGesture = (word: Ward.Word): word is Gesture => Predicate.hasProperty(WATCHES, word)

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
 * provider's, else, for a ward given the loads, one the page's wards brought, its load started the first
 * time one asks for it. A ward given none has the first two alone.
 */
const servicesOf = (page: Page, word: Loaded, reactivity: Reactivity.Reactivity, given: Given): Context.Context<never> => {
  const own = given.features
  if (Predicate.isNotUndefined(own)) {
    const its = own.services()
    if (GestureFeatures.hasService(its, keyOf(word))) return its
    // A load of its own section's still on its way: what it waits for, with none brought meanwhile.
    if (own.pending()) return its
  }
  const provided = page.features.services()
  if (GestureFeatures.hasService(provided, keyOf(word))) return provided
  const loads = given.loads
  if (Predicate.isUndefined(loads)) return provided
  return broughtOf(page, word, reactivity, loads).services()
}

/** `word`'s Feature as the page's wards bring it, by `loads`: its load started the first time one asks for it. */
const broughtOf = (page: Page, word: Loaded, reactivity: Reactivity.Reactivity, loads: Loads): Feature.Own => {
  const asked = UndefinedOr.match(ASKED.get(page.registry), {
    onDefined: identity,
    onUndefined: () => {
      const made = new Map<Loaded, Feature.Own>()
      ASKED.set(page.registry, made)
      return made
    },
  })
  const known = asked.get(word)
  if (Predicate.isNotUndefined(known)) return known
  const own = Feature.ownOf(page.registry.build, loads[word], (cause) => page.runtime.runFork(CoreReport.failure(LOAD_FAILED, cause)), {
    reactivity,
    server: false,
    onCleanup: page.registry.onEnd,
  })
  asked.set(word, own)
  return own
}

/**
 * Whether `word`'s Feature is there for a ward, tracked: given, provided or brought, or its load over. A
 * load that failed counts, as its gesture stays off, and so does one a ward that brings none won't have, once
 * no load that could give it is on its way.
 */
const arrived = (page: Page, word: Loaded, reactivity: Reactivity.Reactivity, given: Given): boolean => {
  if (GestureFeatures.hasService(servicesOf(page, word, reactivity, given), keyOf(word))) return true
  if (ownPending(given)) return false
  const loads = given.loads
  if (Predicate.isUndefined(loads)) return !page.features.pending()
  return !broughtOf(page, word, reactivity, loads).pending()
}

/**
 * Development's word, through `missing`, on `word`'s Feature, a `colour` among what needs it: told for a ward
 * that brings none of its own, once no load that could give it is on its way. Nothing where `missing` isn't given.
 */
// #1124's PR 4, Q16 (b): `wardWith`'s word on a `makeWard`'s element missing one (#511, ADR-0067 decision 7).
const sayMissing = (missing: Missing | undefined, page: Page, given: Given, word: Loaded, colour?: MissingColour): void => {
  if (Predicate.isUndefined(missing)) return
  if (Predicate.isNotUndefined(given.loads)) return
  if (ownPending(given)) return
  if (page.features.pending()) return
  missing(word, colour)
}

/** Each page's Features its wards brought whose load is over, landed or failed: by their words, never pending again. */
// Module state (#460, Q7): a page's, held weakly by its provider's registry. #1124's PR 4, the fourth speed pass
// (Q32): each ward's readiness read the page's and the load's tracked state again for each word it asks for.
const LANDED = new WeakMap<Feature.FeatureRegistry, Set<Loaded>>()

/** Whether `word`'s Feature, brought by `page`'s wards, is over its load. */
// Per Subject at mount (#540): statements.
const landedOn = (page: Page, word: Loaded): boolean => {
  const landed = LANDED.get(page.registry)
  if (Predicate.isUndefined(landed)) return false
  return landed.has(word)
}

/** `word`'s Feature over its load from now on, where `page`'s wards brought it and its load is over: nothing otherwise. */
const landedNow = (page: Page, word: Loaded): void => {
  const asked = ASKED.get(page.registry)
  if (Predicate.isUndefined(asked)) return
  const brought = asked.get(word)
  if (Predicate.isUndefined(brought)) return
  if (brought.pending()) return
  const landed = LANDED.get(page.registry)
  if (Predicate.isNotUndefined(landed)) {
    landed.add(word)
    return
  }
  LANDED.set(page.registry, new Set([word]))
}

/** Whether a load of a ward's own section is still on its way, tracked: none where it has no section of its own. */
const ownPending = (given: Given): boolean => UndefinedOr.match(given.features, { onUndefined: constFalse, onDefined: (section) => section.pending() })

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

/**
 * A watch in a Scope of the element's own, on the page, with its services (the Probe, for in view): closed
 * at its stop. Started by `start` with no Effect run where the page's runtime is quiet, else run on it
 * (`watch`), its span and its log made as it starts.
 */
const run = (
  page: Page,
  start: (context: Context.Context<WardicServices.WardicServices>, scope: Scope.Scope) => void,
  watch: () => Effect.Effect<void, never, Scope.Scope | WardicServices.WardicServices>,
): (() => void) => {
  const scope = OwnerScope.open(page.runtime)
  startIn(page, scope, start, watch)
  return () => OwnerScope.close(page.runtime, scope, END_FAILED)
}

/**
 * A watch started in `scope`: by `start`, with no Effect run, where the page's runtime is quiet, else run on
 * it. A Scope closed already, its runtime's disposed, has its watch run on it, as before.
 */
// #1124's PR 4, the fifth speed pass (Q33): each gesture's start was a fiber run on the page's runtime, 2 to 3
// µs a word of the hooks page's mount past the watch itself.
// Per Subject at mount (#540): statements.
const startIn = (
  page: Page,
  scope: Scope.Closeable,
  start: (context: Context.Context<WardicServices.WardicServices>, scope: Scope.Scope) => void,
  watch: () => Effect.Effect<void, never, Scope.Scope | WardicServices.WardicServices>,
): void => {
  if (scope.state._tag !== "Closed") {
    const quiet = quietOf(page)
    if (Predicate.isNotUndefined(quiet)) {
      start(quiet, scope)
      return
    }
  }
  page.runtime.runSync(Scope.provide(watch(), scope))
}

/**
 * A watch started in `scope` by `start`, with no Effect run, where the page's runtime is quiet and `scope` is
 * open, as {@link startIn} starts one: whether it was. Where it wasn't, its caller runs it on the runtime.
 */
// #1124's PR 4, the sixth speed pass (Q39): a drag's track, whose binding runs it where it wasn't. `startIn` keeps
// its own statements: routed through this, the hooks page's mount measured +2.0% and +2.7% (9 reps each order,
// no drag on it; its unminified profile -1.5%), and back to its base's with them.
// Per Subject at mount (#540): statements.
const startedQuiet = (page: Page, scope: Scope.Scope, start: (context: Context.Context<WardicServices.WardicServices>, scope: Scope.Scope) => void): boolean => {
  if (scope.state._tag === "Closed") return false
  const quiet = quietOf(page)
  if (Predicate.isUndefined(quiet)) return false
  start(quiet, scope)
  return true
}

/** What a page's runtime says of its gestures' watches, read once: its context, where they start quiet on it. */
interface PageQuiet {
  readonly context: Context.Context<WardicServices.WardicServices> | undefined
}

/** Each page runtime's {@link PageQuiet}. */
// Module state (#460, Q7): read once a runtime, held weakly by it. A runtime's context is fixed once it's built.
const QUIET = new WeakMap<object, PageQuiet>()

/**
 * `page`'s runtime's context, where a gesture's watch on it is quiet (`Quiet.quietOn`: the app gives no
 * Wardic spans, and its debug logs are off): none where it isn't. Read once a runtime.
 */
// Per Subject at mount (#540): statements.
const quietOf = (page: Page): Context.Context<WardicServices.WardicServices> | undefined => {
  const known = QUIET.get(page.runtime)
  if (Predicate.isNotUndefined(known)) return known.context
  const context = page.runtime.runSync(Effect.context<WardicServices.WardicServices>())
  let quiet: Context.Context<WardicServices.WardicServices> | undefined
  if (Quiet.quietOn(context)) quiet = context
  QUIET.set(page.runtime, { context: quiet })
  return quiet
}

/**
 * `element`'s focus moves from the page's input, each told as its ward's `focusMove`, with whether the page
 * shows it: a focus on it or inside it already, told first. What its ward's focus reads read.
 */
// #1110's feed.
const focusMovesOf = (input: InputSource.InputSource["Service"], element: Element, feed: Ward.Feed, moved: (event: InputSource.FocusLikeEvent) => void): (() => void) => {
  const told = (event: InputSource.FocusLikeEvent): void => {
    moved(event)
    feed.tell("focusMove", { subject: element, type: event.type, fromTarget: event.fromTarget !== false, visible: event.visible !== false, staysWithin: event.staysWithin === true })
  }
  UndefinedOr.map(input.focusNow, (now) => Option.map(now(element), told))
  return input.focus(element)(told, constVoid)
}

/** What has the focus in `element`'s document, or in its shadow root: `element` where nothing has. */
const activeOn = (element: Element): Element => {
  const active = (element.getRootNode() as Partial<DocumentOrShadowRoot>).activeElement
  if (Predicate.isNullish(active)) return element
  return active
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
const watchHover = ({ page, service, element, feed, onDefect }: Watching): (() => void) => {
  const hover = service as Keys.HoverGesture["Service"]
  const handlers: Recognizer.HoverHandlers = {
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
  }
  return hoverRun(page, hover, element, handlers)
}

/** A hover's watch over `hover`, as {@link run} starts one. */
// Apart from its handlers, so they keep for the watch's life only what they read (V8 gives a function's closures
// one context); each gesture's below is too.
const hoverRun = (page: Page, hover: Keys.HoverGesture["Service"], element: Element, handlers: Recognizer.HoverHandlers): (() => void) =>
  run(
    page,
    (context, scope) => hover.start(element, handlers, context, scope),
    () => hover.watch(element, handlers),
  )

/** A press's watch: its start, its tap or its cancel, and a drag's or a pan's takeover. */
const watchPress = ({ page, service, element, feed, config, onDefect }: Watching): (() => void) => {
  const press = service as Keys.PressGesture["Service"]
  const propagates = (): boolean => Press.tapPropagates((config() as WardConfig.WardConfig).propagate)
  const handlers: InputFeed.Handlers<Recognizer.PressEvent> = {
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
  }
  // A ward whose press look decides its tab stop gives it itself (`tabStopOf`): its watch makes it no tab stop.
  return pressRun(page, press, element, handlers, keysTakenOf(element), propagates, !givesPressLook(config()))
}

/** A press's watch over `press`, as {@link run} starts one. */
const pressRun = (
  page: Page,
  press: Keys.PressGesture["Service"],
  element: Element,
  handlers: InputFeed.Handlers<Recognizer.PressEvent>,
  keysTaken: boolean,
  propagates: () => boolean,
  focusable: boolean,
): (() => void) =>
  run(
    page,
    (context, scope) => press.start(element, handlers, keysTaken, propagates, focusable, context, scope),
    () => press.watch(element, handlers, keysTaken, propagates, focusable),
  )

/** A press look's keys: while either gives a look, a ward that gives one has its tab stop. */
const PRESS_LOOKS: ReadonlyArray<string> = ["whilePress", "whileTap"]

/** Whether a ward's config gives a press look's key, its value unread. */
const givesPressLook = (config: object): boolean => Arr.some(PRESS_LOOKS, (key) => key in config)

/** Whether a ward's press look is on: its `whilePress` or its `whileTap` gives one. */
const pressLookOn = (config: object): boolean => Arr.some(PRESS_LOOKS, (key) => Predicate.isNotUndefined((config as Readonly<Record<string, unknown>>)[key]))

/**
 * Its tab stop, where its runes give a press look's key (`whilePress`, `whileTap`) or may once a slot fills: given while
 * either gives a look, to an element that takes no focus of itself and has no `tabindex` of its own, and taken off
 * once neither does; none where its Enter and Space are someone else's (`Given.keysTaken`). Its press's watch, which
 * its key asks for whatever its value, gives it none then. Its stop.
 */
// The review of #1124's PR 4, Q75: asked for by its key alone since Q63 (B), a card whose look is none
// (`whilePress: () => (interactive ? look : undefined)`) was an empty tab stop, where solid-next and PR 4 before B,
// asking by the value, gave it none. Its value read where its watch tracks it, never in a component's body. Motion
// gives its press's tab stop once a tap key or callback has a value, and never takes it off.
const tabStopOf = (element: HTMLElement, view: () => PageConfig, at: Ward.SetupAt): (() => void) =>
  Bool.match(Bool.or(at.fillsLater, givesPressLook(view())), { onFalse: () => constVoid, onTrue: () => tabStopWatch(element, view, at) })

/** {@link tabStopOf}'s watch: its look read now, and where its watch tracks it from then on. */
const tabStopWatch = (element: HTMLElement, view: () => PageConfig, at: Ward.SetupAt): (() => void) => {
  let given = false
  const turn = (on: boolean): void => {
    if (keysTakenOf(element)) return
    if (on) {
      if (!given) given = giveTabStop(element)
      return
    }
    if (!given) return
    given = false
    takeTabStop(element)
  }
  const lookOn = (): boolean => pressLookOn(view())
  turn(at.reactivity.untrack(lookOn))
  return at.reactivity.watch(lookOn, turn)
}

/**
 * A focus's watch: its look's start and end as the page shows a focus, within it where `whileFocusWithin`
 * asks, else on it; its own focus beside a focus within, where `whileFocus` asks too; and its moves from the
 * page's input. Its look tells each change once: a first end, a focus never shown, tells nothing.
 */
const watchFocus = ({ page, service, element, feed, config, input, onDefect }: Watching): (() => void) => {
  const given = config() as WardConfig.WardConfig
  const within = Predicate.isNotUndefined(given.whileFocusWithin)
  const options = Bool.match(within, { onTrue: () => VISIBLE_FOCUS_WITHIN, onFalse: () => VISIBLE_FOCUS })
  const focus = service as Keys.FocusGesture["Service"]
  // What took the focus last: within it, what its look's end says had it; on it alone, itself.
  let last: Element = element
  const moved = (event: InputSource.FocusLikeEvent): void => {
    if (Bool.and(within, event.type === "focus")) last = activeOn(element)
  }
  // Its focus's moves, with whether each is shown: what its focus reads read.
  const stopMoves = UndefinedOr.match(input(), { onUndefined: () => constVoid, onDefined: (source) => focusMovesOf(source, element, feed, moved) })
  let told = false
  const look: InputFeed.Handlers<boolean> = {
    on: (has: boolean) => {
      if (has === told) return
      told = has
      if (has) {
        if (within) last = activeOn(element)
        feed.tell("focusStart", { subject: element, focusedWithin: within, focused: last })
        return
      }
      feed.tell("focusEnd", { subject: element, focusedWithin: within, focused: last })
    },
    onDefect,
  }
  const stopLook = focusRun(page, focus, element, options, look)
  // Its own focus, for `whileFocus`, where its look follows a focus within it: its entry, no listener told.
  const stopOwn = Bool.match(Bool.and(within, Predicate.isNotUndefined(given.whileFocus)), {
    onTrue: () => {
      const own: InputFeed.Handlers<boolean> = {
        on: (on: boolean) => feed.tell(Ward.OWN_FOCUS, { subject: element, on }),
        onDefect,
      }
      return focusRun(page, focus, element, VISIBLE_FOCUS, own)
    },
    onFalse: () => constVoid,
  })
  return () => {
    stopMoves()
    stopLook()
    stopOwn()
  }
}

/** A focus's watch over `focus`, as {@link run} starts one. */
const focusRun = (page: Page, focus: Keys.FocusGesture["Service"], element: Element, options: Recognizer.FocusOptions, handlers: InputFeed.Handlers<boolean>): (() => void) =>
  run(
    page,
    (context, scope) => focus.start(element, options, handlers, context, scope),
    () => focus.watch(element, options, handlers),
  )

/** An in-view watch: its entry into the viewport, and its leaving it. */
const watchInView = ({ page, service, element, feed, config, onDefect }: Watching): (() => void) => {
  const inView = service as Keys.InViewGesture["Service"]
  const options = GestureFeatures.inViewOptionsOf((config() as WardConfig.WardConfig).viewport)
  const handlers: InputFeed.Handlers<Recognizer.ViewEdge> = {
    on: (edge: Recognizer.ViewEdge) => {
      if (edge.active) {
        feed.tell("viewportEnter", { subject: element, event: edge.raw })
        return
      }
      feed.tell("viewportLeave", { subject: element, event: edge.raw })
    },
    onDefect,
  }
  return inViewRun(page, inView, element, options, handlers)
}

/** An in-view watch over `inView`, as {@link run} starts one. */
const inViewRun = (
  page: Page,
  inView: Keys.InViewGesture["Service"],
  element: Element,
  options: Recognizer.InViewOptions,
  handlers: InputFeed.Handlers<Recognizer.ViewEdge>,
): (() => void) =>
  run(
    page,
    (context, scope) => inView.start(element, options, handlers, context, scope),
    () => inView.watch(element, options, handlers),
  )

/** A pan's watch: its session's start, then its start, each move and its end. */
const watchPan = ({ page, service, element, feed, onDefect }: Watching): (() => void) => {
  const pan = service as Keys.PanGesture["Service"]
  // Its tree's `transformPagePoint` (Q24), read at each down.
  const pagePoint = (): WardConfig.WardicTransformPoint | undefined => UndefinedOr.match(givenOf(element).transformPagePoint, { onUndefined: constUndefined, onDefined: (read) => read() })
  const handlers: InputFeed.Handlers<DragRecognizer.PanSample> = {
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
  }
  return panRun(page, pan, element, handlers, { mapPoint: WardicConfigValue.pointMapOptionOf(pagePoint) })
}

/** A pan's watch over `pan`, as {@link run} starts one. */
const panRun = (
  page: Page,
  pan: Keys.PanGesture["Service"],
  element: Element,
  handlers: InputFeed.Handlers<DragRecognizer.PanSample>,
  options: DragRecognizer.PanOptions,
): (() => void) =>
  run(
    page,
    (context, scope) => pan.start(element, options, handlers, context, scope),
    () => pan.watch(element, handlers, options),
  )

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

/**
 * Whether `word`'s code for a ward on `page` is settled: none of the Features it comes from, the ward's own, the
 * page's or one its wards brought, is on its way, so what it has now it keeps. A section given its Features at
 * once keeps them, and a lazy one keeps what its load gave it.
 */
// #1124's PR 4, the fourth speed pass (Q32): no gesture-code watch where nothing can load later.
// Per Subject at mount (#540): statements.
const gestureSettledOf =
  (page: Page, reactivity: Reactivity.Reactivity) =>
  (word: Ward.Word, given: unknown, config: object): boolean => {
    if (!isGesture(word)) return true
    const own = asGiven(given)
    if (ownPending(own)) return false
    if (page.features.pending()) return false
    // Not answered while its `drag` doesn't drag, which may turn on (#1124's PR 4, Q55).
    if (undragged(word, config)) return false
    if (GestureFeatures.hasService(servicesOf(page, word, reactivity, own), keyOf(word))) return true
    const loads = own.loads
    // One that brings none has what it has for good.
    if (Predicate.isUndefined(loads)) return true
    return !broughtOf(page, word, reactivity, loads).pending()
  }

/**
 * Development's word on `word`'s missing Feature, for a ward that brings none of its own: a watcher that watches
 * nothing and says so as it starts on its Subject. Made at each read, so one started before a load of its own
 * Features landed starts again, and says it then. None where no word is given, or for a ward that brings its own.
 * A drag's is asked for only where its config drags ({@link undragged}).
 */
// #1124's PR 4, Q16 (b): `wardWith` said a drag's where its `drag` gave an axis, each gesture's where its config or a
// listener wanted it.
const missingWatcher = (missing: Missing | undefined, page: Page, given: Given, word: Gesture): Ward.Watcher | undefined => {
  if (Predicate.isUndefined(missing)) return undefined
  if (Predicate.isNotUndefined(given.loads)) return undefined
  return () => {
    sayMissing(missing, page, given, word)
    return constVoid
  }
}

/**
 * Whether `word` is a drag a ward's config doesn't start: its `drag` doesn't drag. Its `whileDrag` asks for its
 * drag, which only its `drag` starts, so a drag is answered only where its `drag` drags: one that doesn't brings
 * none of drag's code, and one that turns on later brings it then.
 */
// #1124's PR 4, Q55: a shared look's `whileDrag` (`createRune({ whileHover, whileDrag })`) on cards none of which
// drags fetched drag's chunk for each, as neither solid-next's hooks nor Motion do. Core keeps the ask: an Environment
// with no `drag` of its own watches a drag by it (`@wardic/object`'s, G21, G36, G37).
const undragged = (word: Gesture, config: object): boolean => {
  if (word !== "drag") return false
  return !isDragged((config as PageConfig).drag)
}

/**
 * `word`'s watcher on `page`, tracked: none while its Feature isn't there, but development's word on it for a ward
 * that brings none of its own (`missing`), and none of a drag while its config doesn't start one. Each service's
 * watcher is made once on `page`, and runs its watches on `page`'s runtime: a ward's watch on its code sees the same
 * watcher until another arrives.
 */
const gestureOf = (page: Page, reactivity: Reactivity.Reactivity, missing: Missing | undefined) => {
  // #1124's PR 4, Q37: the page's own, held by the Environment built over it, each watcher held weakly by its
  // Feature's service. A cache at module scope, of every page's and keyed by the service alone, handed a second page
  // the first page's watchers where a Feature's service is one value every page's build gives (in view's): its
  // watches ran on the first page's runtime, quiet or traced as that one was, reported there, and were over at
  // their start once that page had ended.
  const watchers = new WeakMap<object, Ward.Watcher>()
  return (word: Ward.Word, given: unknown, config: object): Reactivity.Accessor<Ward.Watcher | undefined> => {
    if (!isGesture(word)) return constUndefined
    const own = asGiven(given)
    return () => {
      // Its `drag` read tracked: the watch on its code starts its drag as it turns on (#1124's PR 4, Q55).
      if (undragged(word, config)) return undefined
      const service = GestureFeatures.serviceIn(servicesOf(page, word, reactivity, own), keyOf(word)) as object | undefined
      if (Predicate.isUndefined(service)) return missingWatcher(missing, page, own, word)
      return UndefinedOr.match(watchers.get(service), {
        onDefined: identity,
        onUndefined: () => {
          const made = watcherOf(page, word, service, () => GestureFeatures.serviceIn(servicesOf(page, word, reactivity, own), InputSource.InputSource))
          watchers.set(service, made)
          return made
        },
      })
    }
  }
}

// --- Each element's setup ------------------------------------------------------

/** What its spine reads of its drag, where it's used: written as its track starts. */
interface Held {
  drag: DragTrack.DragTrack | undefined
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

/** The keys that give an element a layout node, as `Feature.wantsLayoutNode` reads them. */
const LAYOUT_KEYS: ReadonlyArray<string> = ["layout", "layoutId", "layoutScroll", "layoutRoot"]

/** A projection node, as the page's layout code registers one. */
type LayoutNode = ReturnType<ProjectionSystem.Shape["register"]>

/** Each element's, from its setup to its stop. */
// Module state (#460, Q7): held weakly by each element.
const ELEMENTS = new WeakMap<object, Element$>()

/** The element-style hooks its binding gave it, laid on its writes: none where its binding renders no Starting style. */
const elementStyleOf = (given: Given): Omit<FlushGate.Sink, "target"> =>
  UndefinedOr.match(given.elementStyle, { onUndefined: (): Omit<FlushGate.Sink, "target"> => ({}), onDefined: (style) => style.hooks })

/**
 * An element's Live values in `style` (#130, ADR-0043), the routed keys its spine follows through the gate:
 * its binding's where it gives them, fed as its binding renders, else its own, fed from its `style` as it
 * changes.
 */
// #1124's PR 4, Q34: the binding's element style needs the one its element follows.
const liveOf = (page: Page, reactivity: Reactivity.Reactivity, given: Given, view: () => PageConfig): { readonly live: LiveStyle.LiveStyle; readonly stop: () => void } => {
  const its = given.live
  if (Predicate.isNotUndefined(its)) return { live: its, stop: constVoid }
  const live = LiveStyle.createLiveStyle({ registry: Spine.registryOf(page.runtime), reactivity, ownValues: page.ownValues })
  live.css(view().style)
  const stop = reactivity.watch(
    () => view().style,
    (style) => {
      live.css(style)
    },
  )
  return { live, stop }
}

/**
 * `element`'s Appear animation, where a server started one: looked for only where its element may be one a
 * server rendered, as its binding gives it.
 */
// #1124's PR 4, the fourth speed pass (Q32): `wardWith` looked only while hydrating; each hooks ward's element read
// its inline style for one.
// Per Subject at mount (#540): statements.
const handoffFor = (element: HTMLElement, given: Given): Spine.SubjectSpineOptions["handoff"] => {
  if (given.hydrated === false) return undefined
  return Option.getOrUndefined(AppearAnimations.handoffOf(element))
}

/** None: an element's gate entry registered with no values, its start drawn by what rendered it. */
const NO_REGISTERED: Readonly<Record<string, unknown>> = {}

/**
 * The values `element`'s gate entry is registered with: its Transform template's, where it has one. Where something
 * drew its start before its ward, its binding (`Given.rendersStart`) or a server whose Appear animation draws it,
 * values are given with no template too, so its ward writes no start of its own as it's attached, as `wardWith`'s
 * wrote none. Where nothing did, its ward writes its start.
 */
// #1124's PR 4, Q35: whoever renders the Subject writes its start; core's ward writes it only where nothing did. A
// hooks ward's spread draws its start, so the write was one more a mount, its commit over its Starting style. Under
// a server's Appear animation (the storefront's /server/before-hydration) it was worse: that commit, a frame
// callback asked for at the attach, came before the frame loop's first tick where nothing else moved, took the
// animation off, and its legs read none of it, so the entrance played again.
const registeredOf = (template: WardConfig.WardConfig["transformTemplate"], given: Given, handoff: Spine.SubjectSpineOptions["handoff"]): Readonly<Record<string, unknown>> | undefined => {
  const values = ElementSetup.registeredValuesOf(template)
  if (Predicate.isNotUndefined(values)) return values
  if (given.rendersStart === true) return NO_REGISTERED
  if (Predicate.isNotUndefined(handoff)) return NO_REGISTERED
  return undefined
}

/** An element's setup at its attach: its Live values, its start, its writes, its layout, and what its spine takes of the page's own. */
const setupOf =
  (page: Page, reactivity: Reactivity.Reactivity, commits: Commits, missing: Missing | undefined) =>
  (subject: object, at: Ward.SetupAt): Ward.SubjectSetup => {
    const element = subject as HTMLElement
    const view = (): PageConfig => at.config() as PageConfig
    const given = asGiven(at.given)
    GIVEN.set(element, given)
    const { live, stop: stopStyle } = liveOf(page, at.reactivity, given, view)
    const styleNow = (): object | string | undefined => view().style
    // Its Appear animation, when it hydrates one the server rendered (ADR-0044 decision 6): taken over by its first Retarget.
    const handoff = handoffFor(element, given)
    const template = view().transformTemplate
    // What its spine reads of its drag where it uses it: seeded from its config, so the spine's drag hook registers at make.
    const held: Held = { drag: undefined, projected: false, dragAxis: DragDefaults.dragAxisOf(view()) }
    const state: Element$ = { element, id: at.id, live, held, recordFrame: at.recordFrame, skipAnimations: at.skipAnimations, spine: undefined, node: undefined, whenNode: undefined }
    ELEMENTS.set(element, state)
    // Its drag's reads as functions, read where its spine uses them: a getter would give each element's record
    // a shape of its own (#1124's PR 4, the speed pass).
    const extras: Spine.SubjectExtras = {
      tag: element.tagName.toLowerCase(),
      styleNow,
      live,
      builtFeatures: page.registry.built,
      handoff,
      drag: () => held.drag,
      projected: () => held.projected,
      dragAxis: () => held.dragAxis,
    }
    const layout = layoutOf(page, reactivity, state, view, at, commits, missing)
    const ready = readinessOf(page, reactivity, element, at, given, view)
    const popping = poppingOf(page, at.reactivity, element, view, UndefinedOr.match(given.affectsLayout, { onUndefined: () => constTrue, onDefined: identity }))
    const stopInput = inputOf(page, reactivity, element, given, at.reactivity)
    const stopTabStop = tabStopOf(element, view, at)
    // A keyboard lift, a Reorder item's (ADR-0037): its `whileDrag` on while a key holds it, as a drag has it.
    const lifted = liftedOf(at.reactivity.untrack(() => view().lifted))
    return {
      links: ElementSetup.startLinksOf(element, styleNow, live),
      entry: ElementSetup.releasingAppear(Spine.withOnUpdate({ target: element, ...elementStyleOf(given) }, view().onUpdate, at.config), handoff, element),
      registered: registeredOf(template, given, handoff),
      spine: extras,
      started: (spine, now) => {
        state.spine = spine
        spine.follow(now)
        layout.join()
        ready.start()
      },
      exiting: popping.exiting,
      lifted,
      stop: () => {
        ready.stop()
        popping.stop()
        stopInput()
        stopTabStop()
        stopStyle()
        layout.stop()
        ELEMENTS.delete(element)
        GIVEN.delete(element)
      },
    }
  }

// --- Its readiness ---------------------------------------------------------------

/**
 * An element's `ready`, told through its ward's feed once every Feature the ward asks for is there: the
 * Features its binding gave it landed, each gesture its runes, its reads and its listeners ask for (a drag only
 * where its `drag` drags), and its layout's where it wants a layout node. Told at once where they're there as its
 * spine is made, else as the last of them lands; once an attach.
 */
// #1124's PR 4, Q33 (ADR-0078 decision 11): the hooks' `when("ready")`, the page's own event.
const readinessOf = (page: Page, reactivity: Reactivity.Reactivity, element: HTMLElement, at: Ward.SetupAt, given: Given, view: () => PageConfig) => {
  // Asked once the Features its binding gave it have landed: a Feature its page's wards brought is there for
  // good once its load is over (the fourth speed pass, Q32).
  const missing = (word: Ward.Word): boolean => {
    if (!isGesture(word)) return false
    if (landedOn(page, word)) return false
    // A drag its config doesn't start isn't asked for (#1124's PR 4, Q55).
    if (undragged(word, view())) return false
    if (!arrived(page, word, reactivity, given)) return true
    landedNow(page, word)
    return false
  }
  const now = (): boolean => {
    const own = given.features
    if (Predicate.isNotUndefined(own)) {
      if (own.pending()) return false
    }
    if (Iter.some(at.asked, missing)) return false
    if (!Feature.wantsLayoutNode(view())) return true
    return arrived(page, "layout", reactivity, given)
  }
  const tell = (): void => at.feed.tell("ready", { subject: element })
  let stop: () => void = constVoid
  return {
    start: (): void => {
      if (at.reactivity.untrack(now)) {
        tell()
        return
      }
      stop = at.reactivity.watch(now, (ready) => {
        if (!ready) return
        stop()
        stop = constVoid
        tell()
      })
    },
    stop: (): void => stop(),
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
 * a Reorder item's keys, blurs and presses. Its watches run in a Scope of the element's own, closed at its stop, and the
 * input waited for through `watching`, its ward's reactivity.
 */
const inputOf = (page: Page, reactivity: Reactivity.Reactivity, element: HTMLElement, given: Given, watching: Reactivity.Reactivity): (() => void) => {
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
  tell(watching.untrack(now))
  // The drag's code on its way: told as it lands.
  const stopWatch = Bool.match(told, { onTrue: () => constVoid, onFalse: () => watching.watch(now, tell) })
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
const layoutOf = (page: Page, reactivity: Reactivity.Reactivity, state: Element$, view: () => PageConfig, at: Ward.SetupAt, commits: Commits, missing: Missing | undefined) => {
  const stops: Array<() => void> = []
  const own = asGiven(at.given)
  const join = (): void => {
    if (Predicate.isNotUndefined(state.node)) return
    if (Predicate.isUndefined(state.spine)) return
    if (!Feature.wantsLayoutNode(view())) return
    const projection = projectionOf(page, reactivity, own)
    if (Predicate.isUndefined(projection)) return
    // Its config as the projection reads it: its layout callbacks told as the ward's events too. Made with its
    // node (#1124's PR 4, the speed pass).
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
    const nodes = Keys.projectionNodesIn(servicesOf(page, "layout", reactivity, own))
    const snapshot = state.spine.host().snapshot
    const given = givenOf(state.element)
    // A keyboard lift, a Reorder item's (ADR-0037): its node raised while it's held, as a drag raises it.
    const lifted = liftedOf(at.reactivity.untrack(() => view().lifted))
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
      if (at.reactivity.untrack(isLifted)) node.setLifted(true)
      stops.push(at.reactivity.watch(isLifted, (on) => node.setLifted(on)))
    })
    // Its drag, held back for its node: its track drives the node from its start.
    const waiting = state.whenNode
    state.whenNode = undefined
    if (Predicate.isNotUndefined(waiting)) waiting()
  }
  // `layout` code that arrives late: the node joined as it lands. For a ward that brings none of its own, development's
  // word where none is coming (#1124's PR 4, Q16 (b)).
  const landed = (): boolean => {
    if (!Feature.wantsLayoutNode(view())) return false
    if (Predicate.isNotUndefined(projectionOf(page, reactivity, own))) return true
    sayMissing(missing, page, own, "layout")
    return false
  }
  // What its runes give, or may give once a slot fills: a part's keys are its own as it's made (PR 4's Q20), so
  // an element whose runes give no layout key never has a node, and one with no `layoutDependency` never
  // changes it. Neither watches it (the speed pass, F3).
  const gives = (key: string): boolean => at.fillsLater || key in view()
  if (Arr.some(LAYOUT_KEYS, gives)) {
    stops.push(at.reactivity.watch(landed, () => join()))
    // The binding's commits: the layout measured after each.
    stops.push(commits(() => UndefinedOr.map(state.node, (node) => node.notify()), constVoid))
  }
  // A change of its `layoutDependency` asks for its node's measure, or, with none, the whole layout's (Motion's).
  if (gives("layoutDependency")) {
    stops.push(
      at.reactivity.watch(
        () => view().layoutDependency,
        () => {
          UndefinedOr.match(state.node, {
            onDefined: (node) => node.notify(),
            onUndefined: () => UndefinedOr.map(projectionOf(page, reactivity, own), (projection) => projection.notify()),
          })
        },
      ),
    )
  }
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
const listenedOf = (config: DragTrackConfig.DragTrackConfig, listen: Given["dragListen"]): DragTrackConfig.DragTrackConfig =>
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
    // A drag its controls cancelled is over, its `whileDrag` off, with no end told: Motion's `cancel` turns
    // `whileDrag` off and tells no `onDragEnd` (#1124's PR 4, Q45).
    if (sample.endedBy === "controls") {
      feed.tell(Ward.DRAG_CANCELLED, { subject: html })
      return
    }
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
  // Its hold on `x`/`y`, from its start through its release: told as it changes, where the track says so at each
  // move as well. A drag's end leaves it on, so a new target takes `x`/`y` from the release (#340).
  // #1124's PR 4: the storefront's notifications.
  let holding = false
  const held = (on: boolean): void => {
    if (on === holding) return
    holding = on
    feed.tell(Ward.DRAG_HELD, { subject: html, on })
  }
  const track = service.drive({
    watch: (watched) => page.runtime.runSync(watched(onDefect).pipe(Scope.provide(owner))),
    // With no Effect run where the page's runtime is quiet, as a gesture's watch starts (#1124's PR 4, Q39).
    start: (track) => startedQuiet(page, owner, (context, scope) => track(onDefect, context, scope)),
    fork: (response) => void page.runtime.runFork(response),
    gate: page.gate,
    id: state.id,
    element: html,
    snapshot: spine.host().snapshot,
    recordFrame: state.recordFrame,
    // A drag's start turns its `style`'s will-change value on (#443).
    setDragging: ElementSetup.draggingWithWillChange(state.live, held, html),
    claim: ElementSetup.claimForDrag(html),
    config: listenedOf(DragTrackConfig.trackConfigOf(c, axis, constraints.constraints, DragTransition.dragTransitionOf(c.dragElastic, c.dragTransition)), given.dragListen),
    // A drag on a layout node feeds the projection (ADR-0016): it follows the pointer and FLIPs to its slot on release.
    projection,
    // A Reorder item's axis, its group's, read at each drag's start.
    axisAt: given.dragAxis,
    onSample: sampled,
    onReleaseEnd: () => feed.tell("dragTransitionEnd", { subject: html }),
    skipAnimations: state.skipAnimations,
    container: constraints.container,
    controls: c.dragControls,
    keepsOwn: UndefinedOr.match(given.controllable, { onUndefined: constFalse, onDefined: (controllable) => controllable() }),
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

/** The key a ward's `drag` asks for its gesture by. */
const DRAG_ASKS: ReadonlyArray<readonly [string, Ward.Word]> = [["drag", "drag"]]

/** The keys {@link wantsOf} reads, each with the word it may ask for. */
const WANTS_KEYS: ReadonlyArray<readonly [string, Ward.Word]> = [...CALLBACK_ASKS, ...DRAG_ASKS]

/** The gestures a page ward's own words ask for, its callbacks and its `drag`: none until a key is there. */
// 3b's Q22.
const wantsOf = (config: object): ReadonlyArray<Ward.Word> => {
  const c = config as Readonly<Record<string, unknown>>
  const asked = Arr.flatMap(CALLBACK_ASKS, ([key, word]): ReadonlyArray<Ward.Word> => {
    if (Predicate.isUndefined(c[key])) return []
    return [word]
  })
  if (!("drag" in c)) return asked
  return Arr.append(asked, "drag")
}

/** A drag's word alone. */
const DRAGGED: ReadonlyArray<Ward.Word> = ["drag"]

/** No word. */
const NO_WORDS: ReadonlyArray<Ward.Word> = []

/**
 * The gestures a page ward's own words ask for where its Environment calls no callbacks: its `drag`'s alone.
 * A callback there hears nothing, so it asks for nothing.
 */
// #1124's PR 4, the fifth speed pass (Q34): Solid 2's hooks call no callback (PR 4's Q1), and each callback key
// asked for its gesture all the same, its watch started and its code brought.
// #1124's PR 4, Q63: by its key, its value unread as its ward is made, as core's asks are: `gesture` answers a drag only
// where its `drag` drags (Q55).
const dragWantsOf = (config: object): ReadonlyArray<Ward.Word> => {
  if (!("drag" in config)) return NO_WORDS
  return DRAGGED
}

// --- The Environment -----------------------------------------------------------

/** What the page's binding says of its own: when its renders commit, and whether its wards call a rune's callbacks. */
export interface LayerOptions {
  /** Told after each render that may have moved the page's layout: what a layout node measures again at. */
  readonly commits?: Commits | undefined
  /**
   * Whether a rune's callbacks (`onHoverStart`, `onTap`, `onLayoutAnimationComplete`…) are called as their
   * events are told, as Motion's are: true where not said. A binding whose wards hear gestures through their
   * events alone says false, and its wards call none; each event is still told to its listeners. There a
   * callback asks for no gesture: a ward's `while` keys, its `drag`, its reads and its listeners still do.
   */
  readonly callbacks?: boolean | undefined
  /**
   * Development's word on a Feature a ward needs and can't have: one its binding gave it no loads to bring
   * (`Given.loads`), that neither its own Features nor the provider's give, with no load of theirs on its way.
   * Told the Feature each time a ward finds it missing: the binding's to say, in its own words, once a page as it
   * says its others. Where it isn't given, as in a production build, nothing is said, and the key does nothing.
   */
  readonly missing?: Missing | undefined
}

/**
 * Development's word on a Feature a ward needs and can't have: the Feature (a gesture's, `layout` or `colors`),
 * and for `colors` the colour that needed it. The binding words it, so an app ships none of the words.
 */
export type Missing = (feature: keyof Loads, colour?: MissingColour) => void

/**
 * A colour that needed `colors`: as a target shows it, or, at an end of a leg, with its key and its value as
 * written (a `var()` that resolved to it, or the colour itself).
 */
export interface MissingColour {
  readonly colour: string
  readonly key?: string | undefined
  readonly written?: string | undefined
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
 * colour an accessor gives later among them, which no check of the runes as written sees. A ward that brings
 * none of its own asks for nothing, and development says so where the page can't read it (`missing`).
 */
// The hooks' `targeted` (#1106). #1124's PR 4, Q16 (b): `wardWith`'s word on a colour of a `makeWard`'s element.
// #1124's PR 4, the tenth speed pass (Q81): told at each of a ward's Retargets, its target's colours are read before
// whether the page has `colors`: nearly every target shows none, and asking the page and the ward's Features for
// the Feature first was 0.3 ms of a Retarget of 1,000 wards, sampled.
const targetedOf =
  (page: Page, reactivity: Reactivity.Reactivity, missing: Missing | undefined) =>
  (values: Values.Values, given: unknown): void => {
    if (!Rec.some(values as Readonly<Record<string, unknown>>, isWideGamut)) return
    const own = asGiven(given)
    if (hasColors(page, own)) return
    if (Predicate.isNotUndefined(own.loads)) {
      servicesOf(page, "colors", reactivity, own)
      return
    }
    if (Predicate.isUndefined(missing)) return
    const unread = Feature.unreadColorIn(values as Readonly<Record<string, unknown>>)
    if (Predicate.isUndefined(unread)) return
    sayMissing(missing, page, own, "colors", { colour: unread })
  }

/** The loads a Subject's ward was given: none where it brings no Feature of its own. */
const loadsOf = (subject: object): Loads | undefined => {
  const given = GIVEN.get(subject)
  if (Predicate.isUndefined(given)) return undefined
  return given.loads
}

/**
 * The page's Variable values, a Subject's telling a colour only the `colors` Feature reads at an end of a leg:
 * where its ward brings its own, the colour asks for `colors`, and says it's coming, so its leg holds for it; where
 * it brings none, development says so (`missing`), and the pair is a Discrete pair.
 */
// #1106 (a hooks ward's), and #1124's PR 4, Q16 (b): `wardWith`'s `withUnreadColorWord` on a `makeWard`'s element.
const variableValuesOf = (page: Page, reactivity: Reactivity.Reactivity, missing: Missing | undefined): VariableValues.Shape => {
  // Each table of loads' rules, made at its first Subject: one a binding gives.
  const bringing = new WeakMap<Loads, VariableValues.Shape>()
  const bringingBy = (loads: Loads): VariableValues.Shape => {
    const known = bringing.get(loads)
    if (Predicate.isNotUndefined(known)) return known
    const made = Feature.tellingUnreadColors(page.variableValues, () => {
      broughtOf(page, "colors", reactivity, loads)
      return true
    })
    bringing.set(loads, made)
    return made
  }
  return {
    ...page.variableValues,
    values: (subject) => {
      const loads = loadsOf(subject)
      if (Predicate.isNotUndefined(loads)) return bringingBy(loads).values(subject)
      if (Predicate.isUndefined(missing)) return page.variableValues.values(subject)
      const given = givenOf(subject)
      return Feature.tellingUnreadColors(page.variableValues, (key, colour, written) => {
        sayMissing(missing, page, given, "colors", { colour, key, written })
        return false
      }).values(subject)
    },
  }
}

/** No `initial`: core's read has given its own already. */
const NO_INITIAL: Values.Values = {}

/**
 * A key's value at rest from a ward's `style`, a Live value read as it is now: what a read gives before
 * anything is drawn, past its `initial`.
 */
// #1124's PR 4, Q36 (ADR-0078 decision 10): the hooks' read before its element is drawn.
const restOfIn = (page: Page, reactivity: Reactivity.Reactivity) => {
  const registry = Spine.registryOf(page.runtime)
  const read = (raw: unknown): unknown => LiveStyle.readLive(raw, registry, reactivity.untrack)
  return (key: string, config: object): unknown => ElementSetup.restingOf(key, NO_INITIAL, (config as PageConfig).style, read)
}

/** What "on show again" restores: the `display` each element had as it left. */
// Module state (#460, Q7): held weakly by each element.
const DISPLAYS = new WeakMap<object, string>()

/** Whether an element's leave is what it's inside's ({@link Given.leavesWith}): it goes with that one, drawn. */
const leavesWithOf = (element: object): boolean => givenOf(element).leavesWith === true

/** An element off show: `display: none`, its own kept for its return. One whose leave is what it's inside's stays drawn. */
// The storefront's /layout/browse (owner, 2026-12-14): a leaving card's pieces were off show as it began to leave.
const leave = (subject: object): void => {
  if (leavesWithOf(subject)) return
  const element = subject as HTMLElement
  DISPLAYS.set(element, element.style.display)
  element.style.display = "none"
}

/**
 * An element on show again, as it was, and the page's layout told: a `layout` element beside it moves out of
 * its way by animation, as one moves into its space as it goes (`ward-pop.ts`).
 */
const enterOn =
  (page: Page) =>
  (subject: object): void => {
    // One whose leave is what it's inside's never went off show: nothing to restore, nothing moved for it.
    if (leavesWithOf(subject)) return
    const element = subject as HTMLElement
    element.style.display = UndefinedOr.match(DISPLAYS.get(element), { onUndefined: () => "", onDefined: identity })
    DISPLAYS.delete(element)
    UndefinedOr.map(Keys.projectionIn(page.registry.built()), (projection) => projection.notify())
  }

/** No Animation scope's watch: a ward's animation from code is its own. */
const UNWATCHED: Imperative.AnimationWatch = { started: () => undefined, ended: () => undefined }

/** How a ward's element is animated from code (`Ward.animate`), on a page. */
type Driving = (page: Page) => Ward.EnvironmentShape["animate"]

/** An element animated from code, on the page: dom's Imperative animation, through its ward's spine while it has one. */
const driven: Driving = (page) => {
  const animate = DomImperative.scopedAnimate(page, constUndefined, UNWATCHED)
  return (subject, values, transition) => animate(subject as Element, values as never, transition as never)
}

/** Nothing animated from code: `Ward.animate` moves nothing, and lands at once. */
const UNDRIVEN: Ward.EnvironmentShape["animate"] = () => Imperative.finishedControls()

/** No ward on the page animated from code. */
const undriven: Driving = () => UNDRIVEN

/** The ward's Environment over `page`, its elements animated from code by `driving`. */
// #1124's PR 4, Q14: how its elements are animated from code is the layer's to say, so an app whose wards nothing
// drives from code (Solid 2's hooks, ADR-0078 decision 12) ships none of dom's Imperative animation.
const environmentWith = (page: Page, options: Options, driving: Driving): Ward.EnvironmentShape => {
  const calls = options.callbacks !== false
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
    variableValues: variableValuesOf(page, options.reactivity, options.missing),
    words: DomWords.words,
    reactivity: options.reactivity,
    setup: setupOf(page, options.reactivity, UndefinedOr.match(options.commits, { onUndefined: () => NO_COMMITS, onDefined: identity }), options.missing),
    gesture: gestureOf(page, options.reactivity, options.missing),
    gestureSettled: gestureSettledOf(page, options.reactivity),
    // Its callbacks ask for their gestures only where it calls them (#1124's PR 4, Q34): its `drag` alone where not.
    wants: Bool.match(calls, { onTrue: () => wantsOf, onFalse: () => dragWantsOf }),
    wantsKeys: Bool.match(calls, { onTrue: () => WANTS_KEYS, onFalse: () => DRAG_ASKS }),
    targeted: targetedOf(page, options.reactivity, options.missing),
    // Off, a binding's that hears gestures through its wards' events alone (Solid 2's, #1124's PR 4 Q1).
    callbacks: Bool.match(calls, { onTrue: () => CALLBACKS, onFalse: constUndefined }),
    animate: driving(page),
    restOf: restOfIn(page, options.reactivity),
    leave,
    enter: enterOn(page),
    diagnostics: options.diagnostics,
  }
}

/** The ward's Environment over `page`, with the binding's own pieces. */
export const environment = (page: Page, options: Options): Ward.EnvironmentShape => environmentWith(page, options, driven)

/** The ward's Environment over `page` as a layer, its elements animated from code by `driving`. */
const layerWith = (page: Page, options: LayerOptions, driving: Driving): Layer.Layer<Ward.Environment, never, Reactivity.Reactivity> =>
  Layer.effect(
    Ward.Environment,
    Effect.gen(function* () {
      const reactivity = yield* Reactivity.Reactivity
      const diagnostics = yield* WardDiagnostics.WardDiagnostics
      return environmentWith(page, { reactivity, diagnostics, commits: options.commits, callbacks: options.callbacks, missing: options.missing }, driving)
    }),
  )

/**
 * The ward's Environment over `page`, as a layer: built from the binding's reactivity and, where a
 * development build provides them, its checks.
 */
// #1124's L1 and Q23: the page a binding's provider fills, as object's runtime is `ObjectWard.layer`'s.
export const layer = (page: Page, options: LayerOptions = {}): Layer.Layer<Ward.Environment, never, Reactivity.Reactivity> => layerWith(page, options, driven)

/**
 * The ward's Environment over `page`, as {@link layer} builds it, for a binding that never animates its
 * wards' elements from code: `Ward.animate` moves nothing there, and lands at once. Its app ships none of
 * the page's animation from code.
 */
// #1124's PR 4, Q14: Solid 2's hooks drive no ward from outside (ADR-0078 decision 12).
export const layerUndriven = (page: Page, options: LayerOptions = {}): Layer.Layer<Ward.Environment, never, Reactivity.Reactivity> =>
  layerWith(page, options, undriven)

// --- Making a ward -------------------------------------------------------------

/** A ward of the page, made at once: core's `Ward.makeUnsafe`, typed with what the page takes. */
export const makeUnsafe = <A extends object>(rune: A, context: Context.Context<Ward.Environment | Rune.RequirementsOf<A>>, options?: Ward.MakeOptions): DomWard =>
  Ward.typed<Takes>(Ward.makeUnsafe(rune, context, options))

/** A ward of the page, ended as its Scope closes: core's `Ward.make`, typed with what the page takes. */
export const make = <A extends object>(rune: A, options?: Ward.MakeOptions): Effect.Effect<DomWard, never, Scope.Scope | Ward.Environment | Rune.RequirementsOf<A>> =>
  Effect.map(Ward.make(rune, options), (ward) => Ward.typed<Takes>(ward))

// --- Its drag's own controls -----------------------------------------------------

/**
 * What `element`'s drag track keeps for its own controls (`DragTrack.OwnTrack`), which `DragTrackControls` makes them
 * from: `undefined` where the element has no drag running (none, one waiting for its layout node, or one ended) and
 * where Drag controls given to it drive it.
 */
// #1129: a hooks grip's `start`, `stop` and `cancel`.
export const ownDragOf = (element: Element): DragTrack.OwnTrack | undefined => UndefinedOr.map(dragTrackOf(element), (track) => track.own)

/** `element`'s drag track, where its drag is running: none before it starts, while it waits for its layout node, or once it's ended. */
export const dragTrackOf = (element: Element): DragTrack.DragTrack | undefined => UndefinedOr.map(ELEMENTS.get(element), (state) => state.held.drag)

// --- Its pop and its start on a server, each in a module of its own --------------

export { popAnchorsOf } from "../internal/ward-pop.ts"
export { type Starting, starting, type StartingOptions } from "../internal/ward-starting.ts"
