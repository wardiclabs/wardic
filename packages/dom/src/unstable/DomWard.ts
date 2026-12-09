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
import type * as InputSource from "@wardic/core/InputSource"
import type * as DragRecognizer from "@wardic/core/DragRecognizer"
import type * as Recognizer from "@wardic/core/Recognizer"
import type * as Imperative from "@wardic/core/unstable/Imperative"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as CoreReport from "@wardic/core/unstable/Report"
import * as Rune from "@wardic/core/unstable/Rune"
import * as Spine from "@wardic/core/unstable/Spine"
import type * as VariantTree from "@wardic/core/unstable/VariantTree"
import * as Ward from "@wardic/core/unstable/Ward"
import * as WardDiagnostics from "@wardic/core/unstable/WardDiagnostics"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constUndefined, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Style from "../Style.ts"
import * as AppearAnimations from "./AppearAnimations.ts"
import * as DomValues from "./DomValues.ts"
import * as DomWords from "./DomWords.ts"
import * as DragDefaults from "./DragDefaults.ts"
import * as ElementSetup from "./ElementSetup.ts"
import * as Feature from "./Feature.ts"
import * as GestureFeatures from "./GestureFeatures.ts"
import * as GestureInfo from "./GestureInfo.ts"
import * as DomImperative from "./Imperative.ts"
import * as LiveStyle from "./LiveStyle.ts"
import * as OwnerScope from "./OwnerScope.ts"
import * as Press from "./Press.ts"
import type * as WardConfig from "./WardConfig.ts"
import * as Keys from "./features/Keys.ts"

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
  /** The layout group it's in. */
  readonly layoutGroup?: string | undefined
}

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

/** A page ward's config as its setup reads it: dom's, and its `style`. */
interface PageConfig extends WardConfig.WardConfig {
  readonly style?: object | string | undefined
}

/** What each element's tree gave its ward of the page's own, kept from its setup for its gestures. */
// Module state (#460, Q7): held weakly by each element.
const GIVEN = new WeakMap<object, Given>()

/** What `element`'s ward was given: nothing where its binding gave nothing. */
const givenOf = (element: object): Given => UndefinedOr.match(GIVEN.get(element), { onUndefined: (): Given => ({}), onDefined: identity })

// --- Its gestures --------------------------------------------------------------

/** Each Feature a ward may bring for itself: a bundler gives each a chunk of its own, fetched when its load first runs. */
const LOADS: Readonly<Record<"hover" | "press" | "focus" | "inView" | "pan", Feature.FeatureLoad>> = {
  hover: () => import("./features/Hover.ts").then((m) => m.hover),
  press: () => import("./features/Press.ts").then((m) => m.press),
  focus: () => import("./features/Focus.ts").then((m) => m.focus),
  inView: () => import("./features/InView.ts").then((m) => m.inView),
  pan: () => import("./features/Pan.ts").then((m) => m.pan),
}

/** A gesture word whose Feature a ward watches through. */
type Gesture = keyof typeof LOADS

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
const ASKED = new WeakMap<Feature.FeatureRegistry, Map<Gesture, Feature.Own>>()

/** `word`'s Feature on `page`: the provider's, else the ward's own, its load started the first time it's asked for. */
const servicesOf = (page: Page, word: Gesture, reactivity: Reactivity.Reactivity): Context.Context<never> => {
  const given = page.features.services()
  if (GestureFeatures.hasService(given, keyOf(word))) return given
  const asked = UndefinedOr.match(ASKED.get(page.registry), {
    onDefined: identity,
    onUndefined: () => {
      const made = new Map<Gesture, Feature.Own>()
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
const keyOf = (word: Gesture): Context.Key<unknown, unknown> => KEYS[word] as Context.Key<unknown, unknown>
const KEYS = {
  hover: Keys.HoverGesture,
  press: Keys.PressGesture,
  focus: Keys.FocusGesture,
  inView: Keys.InViewGesture,
  pan: Keys.PanGesture,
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

/** `word`'s watcher over its Feature's service: what tells the ward its events. */
const watcherOf = (page: Page, word: Gesture, service: unknown): Ward.Watcher => {
  const onDefect = (cause: Cause.Cause<unknown>): void => {
    page.runtime.runFork(CoreReport.failure(HANDLER_FAILED, cause))
  }
  return (subject, feed, config) => {
    const element = subject as Element
    if (word === "hover") {
      const hover = service as Keys.HoverGesture["Service"]
      return run(
        page,
        hover.watch(element, {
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
    }
    if (word === "press") {
      const press = service as Keys.PressGesture["Service"]
      const propagates = (): boolean => Press.tapPropagates((config() as WardConfig.WardConfig).propagate)
      return run(
        page,
        press.watch(
          element,
          {
            on: (event: Recognizer.PressEvent) => {
              const name = PRESS_EVENTS[event.phase]
              if (Predicate.isUndefined(name)) return
              const info = GestureInfo.pressInfoOf(event, element)
              feed.tell(name, { ...pointerOf(element, info.point, event.event.raw), input: info.input })
            },
            onDefect,
          },
          false,
          propagates,
        ),
      )
    }
    if (word === "focus") {
      const focus = service as Keys.FocusGesture["Service"]
      const within = Predicate.isNotUndefined((config() as WardConfig.WardConfig).whileFocusWithin)
      const options = Bool.match(within, { onTrue: () => VISIBLE_FOCUS_WITHIN, onFalse: () => VISIBLE_FOCUS })
      return run(
        page,
        focus.watch(element, options, {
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
    }
    if (word === "inView") {
      const inView = service as Keys.InViewGesture["Service"]
      return run(
        page,
        inView.watch(element, GestureFeatures.inViewOptionsOf((config() as WardConfig.WardConfig).viewport), {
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
    }
    const pan = service as Keys.PanGesture["Service"]
    // Its tree's `transformPagePoint` (Q24), read at each down.
    const pagePoint = (): WardConfig.WardicTransformPoint | undefined => UndefinedOr.match(givenOf(element).transformPagePoint, { onUndefined: constUndefined, onDefined: (read) => read() })
    return run(
      page,
      pan.watch(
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
}

/** Each service's watcher, made once: a ward's watch on its code sees the same watcher until another arrives. */
// Module state (#460, Q7): held weakly by each Feature's service.
const WATCHERS = new WeakMap<object, Ward.Watcher>()

/** `word`'s watcher on `page`, tracked: none while its Feature isn't there. */
const gestureOf =
  (page: Page, reactivity: Reactivity.Reactivity) =>
  (word: Ward.Word): Reactivity.Accessor<Ward.Watcher | undefined> => {
    if (!isGesture(word)) return constUndefined
    return () => {
      const service = GestureFeatures.serviceIn(servicesOf(page, word, reactivity), keyOf(word)) as object | undefined
      if (Predicate.isUndefined(service)) return undefined
      return UndefinedOr.match(WATCHERS.get(service), {
        onDefined: identity,
        onUndefined: () => {
          const made = watcherOf(page, word, service)
          WATCHERS.set(service, made)
          return made
        },
      })
    }
  }

// --- Each element's setup ------------------------------------------------------

/** An element's setup at its attach: its Live values, its start, its writes, and what its spine takes of the page's own. */
const setupOf =
  (page: Page, reactivity: Reactivity.Reactivity) =>
  (subject: object, config: () => object, _feed: Ward.Feed, given: unknown): Ward.SubjectSetup => {
    const element = subject as HTMLElement
    const view = (): PageConfig => config() as PageConfig
    if (Predicate.isNotUndefined(given)) GIVEN.set(element, given as Given)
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
    return {
      links: ElementSetup.startLinksOf(element, styleNow, live),
      entry: ElementSetup.releasingAppear(Spine.withOnUpdate({ target: element }, view().onUpdate, config), handoff, element),
      registered: ElementSetup.registeredValuesOf(template),
      spine: {
        tag: element.tagName.toLowerCase(),
        styleNow,
        live,
        builtFeatures: page.registry.built,
        handoff,
        dragAxis: DragDefaults.dragAxisOf(view()),
      },
      started: (spine, now) => spine.follow(now),
      stop: () => {
        stopStyle()
        GIVEN.delete(element)
      },
    }
  }

// --- Its callbacks ---------------------------------------------------------------

/** Each callback a rune may give: the event it hears, and what it's called with, as Motion's. */
const CALLBACKS: ReadonlyArray<readonly [string, keyof Ward.AnyEvents | keyof LayoutEvents, (event: never) => ReadonlyArray<unknown>]> = [
  ["onHoverStart", "hoverStart", (e: Ward.PointerEvent<Extra>) => [e.event, { point: e.point }]],
  ["onHoverEnd", "hoverEnd", (e: Ward.PointerEvent<Extra>) => [e.event, { point: e.point }]],
  ["onTapStart", "pressStart", (e: Ward.PressEvent<Extra>) => [e.event, { point: e.point, input: e.input }]],
  ["onTap", "tap", (e: Ward.PressEvent<Extra>) => [e.event, { point: e.point, input: e.input }]],
  ["onTapCancel", "tapCancel", (e: Ward.PressEvent<Extra>) => [e.event, { point: e.point, input: e.input }]],
  ["onPanSessionStart", "panSessionStart", (e: Ward.PointerEvent<Extra>) => [e.event, { point: e.point }]],
  ["onPanStart", "panStart", (e: Ward.DragEvent<Extra>) => [e.event, { point: e.point, offset: e.offset, delta: e.delta, velocity: e.velocity }]],
  ["onPan", "pan", (e: Ward.DragEvent<Extra>) => [e.event, { point: e.point, offset: e.offset, delta: e.delta, velocity: e.velocity }]],
  ["onPanEnd", "panEnd", (e: Ward.DragEndEvent<Extra>) => [e.event, { point: e.point, offset: e.offset, delta: e.delta, velocity: e.velocity, endedBy: e.endedBy }]],
  ["onViewportEnter", "viewportEnter", (e: { readonly event?: unknown }) => [e.event]],
  ["onViewportLeave", "viewportLeave", (e: { readonly event?: unknown }) => [e.event]],
  ["onLayoutAnimationStart", "layoutStart", () => []],
  ["onLayoutAnimationComplete", "layoutComplete", () => []],
]

/** A callback that threw: reported, the gesture going on. */
const callbackThrew = (name: string): string => `wardic.gesture: ${name} failed`

/** Each callback `rune` gives, as a listener of its ward: called with what Motion's is, a throw reported on `runtime`. */
const listenFor = (ward: Ward.Any, rune: object, runtime: WardicServices.Runner<WardicServices.WardicServices>): void => {
  const parts = Rune.partsOf(rune)
  Arr.forEach(CALLBACKS, ([key, name, args]) => {
    if (Predicate.isUndefined(Rune.across(DomWords.words, parts, key))) return
    Ward.on(ward as DomWard, name as keyof Ward.Events<Takes>, (event: unknown) => {
      // Read where it's called: a rune's accessor or a later rune's callback is the one called now.
      const callback = Rune.across(DomWords.words, parts, key)
      if (!Predicate.isFunction(callback)) return
      try {
        callback(...args(event as never))
      } catch (defect) {
        runtime.runFork(CoreReport.callbackFailed(callbackThrew(key), Cause.die(defect)))
      }
    })
  })
}

// --- The Environment -----------------------------------------------------------

/** What a binding that builds the Environment by hand gives it. */
export interface Options {
  /** The binding's reactivity. */
  readonly reactivity: Reactivity.Reactivity
  /** Development's checks: given there alone. */
  readonly diagnostics?: WardDiagnostics.WardDiagnostics | undefined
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
  variableValues: page.variableValues,
  words: DomWords.words,
  reactivity: options.reactivity,
  setup: setupOf(page, options.reactivity),
  gesture: gestureOf(page, options.reactivity),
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
export const layer = (page: Page): Layer.Layer<Ward.Environment, never, Reactivity.Reactivity> =>
  Layer.effect(
    Ward.Environment,
    Effect.gen(function* () {
      const reactivity = yield* Reactivity.Reactivity
      const diagnostics = yield* WardDiagnostics.WardDiagnostics
      return environment(page, { reactivity, diagnostics })
    }),
  )

// --- Making a ward -------------------------------------------------------------

/**
 * A ward of the page, made at once: core's `Ward.makeUnsafe`, typed with what the page takes, its runes'
 * callbacks listening.
 */
export const makeUnsafe = <A extends object>(rune: A, context: Context.Context<Ward.Environment | Rune.RequirementsOf<A>>, options?: Ward.MakeOptions): DomWard => {
  const ward = Ward.typed<Takes>(Ward.makeUnsafe(rune, context, options))
  listenFor(ward, rune, Context.get(context as Context.Context<Ward.Environment>, Ward.Environment).runtime)
  return ward
}

/** A ward of the page, ended as its Scope closes: core's `Ward.make`, typed, its runes' callbacks listening. */
export const make = <A extends object>(rune: A, options?: Ward.MakeOptions): Effect.Effect<DomWard, never, Scope.Scope | Ward.Environment | Rune.RequirementsOf<A>> =>
  Effect.flatMap(Ward.make(rune, options), (ward) =>
    Effect.map(Effect.service(Ward.Environment), (environment) => {
      listenFor(ward, rune, environment.runtime)
      return Ward.typed<Takes>(ward)
    }),
  )

// --- Where it starts, on a server ------------------------------------------------

/** What an element's starting look is read under. */
export interface StartingOptions {
  /** The context it takes names from: its leader's, from the binding's tree. */
  readonly parent?: VariantTree.WardicVariantContextValue | undefined
  /** The page's `noscript`: its starting look behind the page's switch. */
  readonly noscript?: Style.Noscript | undefined
}

/** A plain read: a server has nothing to track. */
const untracked = <A>(fn: () => A): A => fn()

/**
 * The look an element of `tag` starts with, from `rune`: pure and safe on a server, before any element
 * exists, which a binding writes as it renders. Its user `style`, its Appear slot and its drag's defaults
 * are the binding's to lay over it.
 *
 * @example
 * const style = DomWard.starting(fadesIn, "div", { noscript })
 */
// Q9: what Solid's server ward composed (`Style.starting`, `drawnAtRest`, `serverStartingStyle`, `forNoscript`).
export const starting = (rune: object, tag: string | undefined, options: StartingOptions = {}): Readonly<Record<string, unknown>> => {
  const parts = Rune.partsOf(rune)
  const config = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (!Predicate.isString(key)) return undefined
        return Rune.across(DomWords.words, parts, key)
      },
    },
  ) as PageConfig
  const begun = Spine.startOf(config, options.parent, false, untracked)
  const layoutNode = Spine.isLayoutNode(config)
  const seed = Style.starting(tag, ElementSetup.drawnAtRest(begun.initialValues, layoutNode, config.transformTemplate))
  const routed = LiveStyle.split(config.style, DomValues.ownValues).routed
  return Style.forNoscript(ElementSetup.serverStartingStyle(tag, seed.style, begun.initialValues, routed, layoutNode, untracked, config.transformTemplate), options.noscript)
}
