/**
 * A ward on a Stage's Subject: what `ward(mesh, config)` makes under a `<WardicStage>`, a Stage's own
 * `ward`. `stageWard(environment)` binds one to a Stage's Environment, for the Stage to hand out.
 *
 * It moves its Subject as a ward moves an element: `initial`, `animate` (an async one held with
 * `held`), `transition`, its own `variants`, `whileHover` and `whileTap` through the Stage's input, its
 * events, `read` and `atom`. Given an accessor, it follows each Subject it gives: a new one takes the
 * ward over, starting as the ward did, with no exit.
 *
 * A Stage over `@wardic/object`'s runtime gives it the runtime's `stageEnvironment` and its scene's input:
 * `stageWard({ ...runtime.stageEnvironment, input })`.
 *
 * Where its Subject joins and leaves its scene is its Stage's `attach`'s, wards first (the Stage API
 * rethink): the Scene object that did it here, `stageSceneObject` with its membership and its own exit,
 * went with `@wardic/three/solid`.
 *
 * @module
 */
// #884's PR 4 (ADR-0073 decisions 8, 10 and 20; *Amendment (#884)*, Q2, Q3 and Q5): a second, smaller ward
// on core's spine and the DOM ward's config view, variant node and lifecycle. The DOM's own parts (its
// Starting style, server render, hydration, layout, drag, presence, `style`'s Live values) stay `wardWith`'s.
import type { JSX } from "@solidjs/web"
import * as BaseValue from "@wardic/core/BaseValue"
import * as DragRecognizer from "@wardic/core/DragRecognizer"
import * as InputSource from "@wardic/core/InputSource"
import * as Recognizer from "@wardic/core/Recognizer"
import * as AnimationControls from "@wardic/core/unstable/AnimationControls"
import * as Imperative from "@wardic/core/unstable/Imperative"
import type * as OwnValues from "@wardic/core/unstable/OwnValues"
import * as Report from "@wardic/core/unstable/Report"
import * as Spine from "@wardic/core/unstable/Spine"
import * as VariantTree from "@wardic/core/unstable/VariantTree"
import * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import * as OwnerScope from "@wardic/dom/unstable/OwnerScope"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { constFalse, constUndefined, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import * as Option from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as Rec from "effect/Record"
import * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, createMemo, createSignal, DEV, getOwner, onCleanup, runWithOwner, untrack } from "solid-js"
import { followAtom } from "./bridge.tsx"
import { LIFECYCLE, Lifecycle, type WardElement } from "./lifecycle.ts"
import { CLIENT_ONLY, CLIENT_ONLY_SYNC, CLIENT_ONLY_SYNC_DEFERRED } from "./solid-reactivity.ts"
import type { Stage, StageDrag, StageDragConfig, StageWard, StageWardConfig } from "./stage.ts"
import { GraphParent, provide, type StageGraph } from "./stage-graph.ts"
import { createVariantNode } from "./variant-node.ts"
import { configAtSetup, configuredView, gateOf, sameTarget, STARTS_AT_PENDING, WARD_VIEW, type WardConfigValues } from "./ward.tsx"
import { misuse, refuseExitWhen } from "./diagnostics.ts"
import { useWardicConfig } from "./wardic-config.tsx"

/**
 * What a Stage ward runs on: what `animate` runs on (its runtime, gate, Subjects' values, Positional keys,
 * Default transitions, reduced motion and `skipAnimations`), where a Subject starts, and the scene's
 * pointer input. `@wardic/object`'s `stageEnvironment`, with the Stage's input, is one.
 */
export interface StageWardEnvironment extends Imperative.AnimateEnv {
  /** Where each key of a Subject starts: its Environment's Base-value links. */
  readonly startLinksOf: (subject: object) => Spine.StartLinks
  /** The scene's pointer input, which its hovers and presses are heard through. */
  readonly input: InputSource.InputSource["Service"]
  /**
   * The scene's graph, which variants pass down (#885, decision 17): a Variant child follows the nearest
   * ward above its Subject. None: each ward has only its own variants.
   */
  readonly graph?: StageGraph | undefined
  /** What drags its Subjects (#885's PR 4): a `drag` with none is an error in development. */
  readonly drag?: StageDrag | undefined
}

/**
 * Development's diagnostics for a Stage's spine: the word on a key's Discrete pair, as an element's has, and
 * none of the DOM's others, with no Handoff and no Base-value log on a Stage.
 */
// #1107. Given under Solid's `DEV` alone ({@link devStageDiagnostics}), so a production build drops it.
const STAGE_DIAGNOSTICS: Spine.SpineDiagnostics = {
  checkHandoff: constVoid,
  baseLog: () => Effect.void,
  discretePairs: ElementSetup.tellDiscretePair,
}

/** A Stage's spine's development diagnostics: under Solid's `DEV` alone. */
const devStageDiagnostics = (): Spine.SpineDiagnostics | undefined => {
  if (DEV) return STAGE_DIAGNOSTICS
  return undefined
}

/** The keys a ward on a Stage's Subject takes: any other is the page's, or a scene's hook ward's (decision 5). */
const STAGE_KEYS: ReadonlySet<string> = new Set([
  "initial",
  "animate",
  "transition",
  "variants",
  "whileHover",
  "whileTap",
  "custom",
  "inherit",
  // A scene's drag (#885's PR 4): its Stage's `drag` reads them.
  "whileDrag",
  "drag",
  "dragPlane",
  "dragConstraints",
  "dragElastic",
  "dragMomentum",
  "dragTransition",
  "dragSnapToOrigin",
])

/** A scene's drag keys, read from its config as given, at each gesture's start. */
const DRAG_KEYS = ["drag", "dragPlane", "dragConstraints", "dragElastic", "dragMomentum", "dragTransition", "dragSnapToOrigin"] as const

/** A `drag` on a Stage with nothing to drag with. */
const NO_DRAG =
  "a ward's `drag`: its Stage drags nothing, as it has no `drag`. With `@wardic/solid/three`, give `createStage` the feature: `createStage({ …, features: [stageDrag] })`."

/** `config`'s drag keys now, each an accessor's value as it's read. */
const dragConfigOf = (config: StageWardConfig): StageDragConfig => {
  const given = config as Readonly<Record<string, unknown>>
  const out: Record<string, unknown> = {}
  Arr.forEach(DRAG_KEYS, (key) => {
    const value = given[key]
    out[key] = Bool.match(Predicate.isFunction(value), { onTrue: () => (value as () => unknown)(), onFalse: () => value })
  })
  return out as StageDragConfig
}

/**
 * Where a Stage ward given a `drag` keeps its grips (the Stage round's Q15): the Subjects of those on show,
 * made at the first. While it has any, only a down on one of them, or below one, starts its drag.
 */
export const GRIPS: unique symbol = Symbol("wardic.grips")

/**
 * Where a ward made before its Stage hands that Stage its lifecycle (the Stage API rethink's Q1): the
 * options `stage.ward(subject, config, options)` is given by the hooks that attach it.
 */
export const LATE: unique symbol = Symbol("wardic.late")

/** A ward's own lifecycle, made before its Stage: what it waits and listens on from the start. */
export interface LateWard {
  readonly lifecycle: Lifecycle
  /** Takes what starts a gesture's recognizer once a wait asks for it: its Stage's ward's, while it's on one. */
  readonly onWant: (start: () => void) => void
  /**
   * The parent its Subject joins in its Stage's graph, before it has: where a ward that follows the one
   * above its Subject looks. None: the parent it has.
   */
  readonly joinsUnder?: ((subject: object) => object | undefined) | undefined
}

/** The lifecycle a ward's options carry, of one made before its Stage: none for any other. */
const lateOf = (options: unknown): LateWard | undefined => {
  if (!Predicate.hasProperty(options, LATE)) return undefined
  return options[LATE] as LateWard
}

/**
 * A Stage hook ward's word on whether it's leaving, a mark on the config it's made of: its `show`, off
 * with its exit running. Under reduced motion, a leave's Positional keys hold where they are, and land as
 * its other keys land. A mark by a symbol, as the Stage's `ward` takes no internals of its own, and its
 * Environment's split of a config's colours carries one as it is.
 */
// #1108, ADR-0029 *Amendment (#1108)*.
export const LEAVING: unique symbol = Symbol("wardic.leaving")

/** Marks `config` with how the Stage ward made of it knows it's leaving ({@link LEAVING}). */
export const markLeaving = (config: object, leaving: () => boolean): void => {
  Object.defineProperty(config, LEAVING, { value: leaving, configurable: true })
}

/** A Stage hook ward's word on whether it's leaving, where its config carries one. */
const leavingMarkOf = (config: object): (() => boolean) | undefined => (config as { readonly [LEAVING]?: () => boolean })[LEAVING]

/**
 * Whether `down` starts a drag whose grips on show are `grips`: any down with none, else one on a grip or
 * below one. Once an input event: statements, its hit looked for only once there are grips.
 */
const gripListen =
  (drags: StageDrag, grips: () => ReadonlySet<object> | undefined) =>
  (down: InputSource.PointerLikeEvent): boolean => {
    const on = grips()
    if (Predicate.isUndefined(on)) return true
    if (on.size === 0) return true
    const hit = drags.hitOf(down)
    if (Predicate.isUndefined(hit)) return false
    return Iter.some(on, (grip) => drags.within(hit, grip))
  }

/** A key of the page's alone: a scene has no focus or viewport. */
const PAGE_ONLY: ReadonlySet<string> = new Set(["whileFocus", "whileFocusWithin", "whileInView", "viewport"])

/** Animation controls given as its `animate`, which a ward on a Stage's Subject doesn't follow. */
const NO_CONTROLS = "ward(subject, config): a ward on a Stage's Subject doesn't follow Animation controls. Give its `animate` a target, or call the Stage's `animate`."

/** In development: a key a ward on a Stage's Subject doesn't take, named; `exit` is a scene's hook ward's. */
const checkKeys = (config: StageWardConfig): void =>
  Arr.forEach(Rec.keys(config as Readonly<Record<string, unknown>>), (key) => {
    if (STAGE_KEYS.has(key)) return
    if (PAGE_ONLY.has(key)) {
      throw misuse("WARDIC_SCENE_KEY_NOT_CARRIED", `a ward on a Stage's Subject: \`${key}\` is the page's: a scene has no focus or viewport. Give it to a ward on an element.`)
    }
    if (key === "exit") {
      throw misuse(
        "WARDIC_SCENE_KEY_NOT_CARRIED",
        "ward(subject, config): `exit` is a scene's hook ward's: `createWard({ show, exit })`, attached by its Stage, plays it as its `show` hides it.",
      )
    }
    throw misuse(
      "WARDIC_SCENE_KEY_NOT_CARRIED",
      `a ward on a Stage's Subject takes initial, animate, transition, variants, whileHover, whileTap, whileDrag, custom and the drag keys; \`${key}\` is a ward on an element's.`,
    )
  })

/** Its hover, press and drag, on the Subject they were heard on: a state recorded on another reads as none. */
interface Gestures {
  readonly subject: object | undefined
  readonly hovered: boolean
  readonly pressed: boolean
  readonly dragged: boolean
}
const NO_GESTURES: Gestures = { subject: undefined, hovered: false, pressed: false, dragged: false }

/** The Subject it's on: its spine, its gate registration, and which of its recognizers run. */
interface Mounted {
  readonly subject: object
  readonly spine: Spine.SubjectSpine
  hover: boolean
  press: boolean
  drag: boolean
  pan: boolean
  readonly watch: (watch: Effect.Effect<void, never, Scope.Scope | InputSource.InputSource>) => void
  readonly dispose: () => void
}

/**
 * `links` with each key's own value read once, before the ward first moves it: what a key a gesture moved
 * returns to once no entry sets it (ADR-0022's Own value), as Motion's base value is. An object's
 * property read again is where the ward left it, so a hover would have nothing to return to.
 */
const baseHeld = (links: Spine.StartLinks, ownValues: OwnValues.Shape): Spine.StartLinks => {
  const first = new Map<string, Option.Option<number | string>>()
  const ownValue = (key: string): Option.Option<number | string> => {
    const known = first.get(key)
    if (Predicate.isNotUndefined(known)) return known
    const read = links.ownValue(key)
    first.set(key, read)
    return read
  }
  const linksFor = (like: number | string): ReturnType<Spine.StartLinks["linksFor"]> => ({
    style: links.linksFor(like).style,
    own: (key) => Option.flatMap(ownValue(key), (raw) => ownValues.valueLike(raw, like)),
  })
  return { ownValue, linksFor, startLinkOf: (key, like) => BaseValue.start(key, linksFor(like)) }
}

/**
 * A Subject's own value for `key` now, as its Environment reads where a key starts (#939): none for a key
 * with no value of its own to start from, which the Environment's reading refuses with an error.
 */
const ownValueOf: (links: Spine.StartLinks, key: string) => Option.Option<Option.Option<number | string>> = /*#__PURE__*/ Option.liftThrowable(
  (links: Spine.StartLinks, key: string) => links.ownValue(key),
)

/** The Stage wards' gate ids, counted: unique across every gate. */
// Module state (#460, Q7): an id counter. Not `createUniqueId`, so a scene leaves the page's hydration keys alone.
let stageIds = 0

/** A Subject as the lifecycle's events carry it: its `element`, typed as the page's (`StageEvents` says otherwise). */
const asElement = (subject: object): WardElement => subject as WardElement

/** `given`, a Subject or an accessor of one, as an accessor. */
const subjectAccessorOf = (given: unknown): Accessor<object | undefined> => {
  if (Predicate.isFunction(given)) return given as Accessor<object | undefined>
  return () => given as object
}

/** A ward on `given` on `environment`: a Stage's, on its Subject, or on each one its accessor gives. */
const wardOn = (environment: StageWardEnvironment, given: unknown, config: StageWardConfig, late?: LateWard): StageWard => {
    if (DEV) checkKeys(config)
    // A hook ward's word on whether it's leaving, resolved once: never, for any other.
    const hookLeaving: () => boolean = UndefinedOr.match(leavingMarkOf(config as object), { onUndefined: () => constFalse, onDefined: identity })
    const { runtime, gate } = environment
    const owner = getOwner()
    const registry = Spine.registryOf(runtime)
    const id = `wardic-stage-${stageIds++}`
    const subjectOf = subjectAccessorOf(given)
    // Its config per key (#259), as a ward's: a `WardicConfig`'s transition its own when it gives none (#434).
    const view = configuredView(WARD_VIEW.of(config, undefined), useWardicConfig())
    const cfg = (): WardConfigValues => view
    const setup = WARD_VIEW.setupOf(view)
    if (DEV && Predicate.isNotUndefined(AnimationControls.controlsOf(setup.config.animate))) throw new Error(NO_CONTROLS)
    const initialConfig = configAtSetup(setup)
    // Variants down a scene's graph (decision 17): a Variant child follows the nearest ward above its
    // Subject. A value Subject finds it now, from the parent it joins, so it registers for its stagger
    // slot before any Retarget reads one, as a ward on the page registers in its component's body.
    const graph = environment.graph
    const follower = UndefinedOr.match(graph, {
      onUndefined: (): GraphParent | undefined => undefined,
      onDefined: (on) =>
        Bool.match(VariantTree.isVariantChild(initialConfig), {
          onTrue: (): GraphParent | undefined => new GraphParent(on, UndefinedOr.map(late, (made) => made.joinsUnder)),
          onFalse: constUndefined,
        }),
    })
    // A variant that throws is this Subject's alone (#979): its failures, which its spine keeps and its
    // orchestration reports to, once.
    const variantFailures = Spine.variantFailuresOf(runtime)
    const node = createVariantNode(cfg, initialConfig, follower, undefined, variantFailures)
    UndefinedOr.map(follower, (f) => {
      if (Bool.not(Predicate.isFunction(given))) f.early(given as object)
    })
    // A ward with variants of its own provides them to the wards below its Subject, a value's from now.
    const provides = Bool.and(Predicate.isNotUndefined(graph), VariantTree.hasOwnVariants(initialConfig))
    let providing: { readonly subject: object; readonly stop: () => void } | undefined
    const stopProviding = (): void => {
      UndefinedOr.map(providing, (p) => p.stop())
      providing = undefined
    }
    const provideOn = (subject: object): void => {
      if (Bool.not(provides)) return
      if (UndefinedOr.match(providing, { onUndefined: () => false, onDefined: (p) => p.subject === subject })) return
      stopProviding()
      providing = { subject, stop: provide(graph as StageGraph, subject, node.provided as VariantTree.WardicVariantContextValue) }
    }
    if (Bool.not(Predicate.isFunction(given))) provideOn(given as object)
    if (Bool.and(Arr.contains(setup.pending, "animate"), initialConfig.initial === false)) throw new Error(STARTS_AT_PENDING)
    const start = Spine.startOf(initialConfig, node.inherited, false, untrack)
    // A variant whose resolver throws is this Subject's alone: reported once until it resolves, keeping
    // its last target (#979; ADR-0074).
    Spine.reportStart(variantFailures, start)
    const snapshot = Spine.snapshotOf(start)
    const reuse = Spine.makeReuse()
    // Where its Subject starts: the ward's start, or a fresh one for the next Subject an accessor gives.
    let begun = start
    const beginFresh = (): void => {
      begun = Spine.startOf(WARD_VIEW.setupOf(view).config, node.inherited, false, untrack)
      Spine.reportStart(variantFailures, begun)
      snapshot.values = { ...begun.initialValues }
      snapshot.velocities = {}
      snapshot.drawnAt = {}
    }

    const [gestureState, setGestureState] = createSignal<Gestures>(NO_GESTURES)
    const setGesture = (subject: object, layer: "hovered" | "pressed" | "dragged", on: boolean): void => {
      setGestureState((g) => {
        if (g.subject !== subject) return Bool.match(on, { onTrue: (): Gestures => ({ ...NO_GESTURES, subject, [layer]: true }), onFalse: () => g })
        if (g[layer] === on) return g
        return { ...g, [layer]: on }
      })
    }
    const gestures = (): Gestures => {
      const g = gestureState()
      if (g === NO_GESTURES) return g
      if (g.subject === subjectOf()) return g
      return NO_GESTURES
    }
    const wantsHover = (): boolean => Predicate.isNotUndefined(cfg().whileHover)
    const wantsPress = (): boolean => Predicate.isNotUndefined(cfg().whileTap)
    const wantsDrag = (): boolean => {
      const drag = cfg().drag
      return Bool.and(Predicate.isNotUndefined(drag), drag !== false)
    }
    if (DEV && Bool.and(Predicate.isUndefined(environment.drag), untrack(wantsDrag))) throw misuse("WARDIC_STAGE_DRAG_NOT_GIVEN", NO_DRAG)

    const target = createMemo<Spine.Resolution>(
      () => {
        const g = gestures()
        // `dragging` stays off: a scene's drag holds its keys as the Stage's `animate` does (#433), `z` among them.
        return Spine.keptOf(variantFailures, Spine.resolutionOf(cfg(), node.inherited, start.initialLink, { inView: false, focusedWithin: false, focused: false, hovered: g.hovered, pressed: g.pressed, dragged: g.dragged, dragging: false }, snapshot, undefined))
      },
      { equals: sameTarget, transparent: true },
    )

    let mounted: Mounted | undefined
    // Its grips on show (the Stage round's Q15), made by the first a ward given a `drag` is given.
    let grips: Set<object> | undefined
    /** A gesture a wait asked for: its recognizer started, while it's on a Subject. */
    const wanted = (): void => {
      UndefinedOr.map(mounted, startRecognizers)
    }
    // Its own, or the one a ward made before its Stage has waited on since (Q1), whose wants come here from now.
    const lifecycle = UndefinedOr.match(late, {
      onUndefined: () => new Lifecycle(owner, wanted),
      onDefined: (made) => {
        made.onWant(wanted)
        return made.lifecycle
      },
    })
    /** A handler's throw, reported as a fiber's failure is (ADR-0030, decision 4); the watch goes on. */
    const onDefect = (cause: Cause.Cause<never>): void => {
      runtime.runFork(Report.failure("wardic.ward: a gesture handler failed", cause))
    }
    /** Its hover and press recognizers, each once a Subject, as its config or a `next` wants them. */
    const startRecognizers = (m: Mounted): void => {
      if (Bool.and(Bool.or(untrack(wantsHover), lifecycle.wantsHover), Bool.not(m.hover))) {
        m.hover = true
        m.watch(
          Recognizer.watchHover(m.subject, {
            on: (edge) => {
              setGesture(m.subject, "hovered", edge.active)
              lifecycle.hovered(edge, asElement(m.subject))
            },
            onMove: (event) => lifecycle.hoverMoved(event, asElement(m.subject)),
            onDefect,
          }),
        )
      }
      if (Bool.and(Bool.or(untrack(wantsPress), lifecycle.wantsPress), Bool.not(m.press))) {
        m.press = true
        m.watch(
          Recognizer.watchPress(
            m.subject,
            {
              on: (press) => {
                setGesture(m.subject, "pressed", press.phase === "start")
                lifecycle.pressed(press, asElement(m.subject))
              },
              onDefect,
            },
            // A scene's object takes no keys: it has no focus.
            { keys: false },
          ),
        )
      }
      // Its drag, its Stage's (#885's PR 4): each sample told as a ward's, `whileDrag` on from its start to its end.
      if (Bool.and(untrack(wantsDrag), Bool.not(m.drag))) {
        UndefinedOr.map(environment.drag, (drags) => {
          m.drag = true
          m.watch(
            drags.watch(m.subject, () => untrack(() => dragConfigOf(config)), {
              sample: (sample) => {
                if (sample.phase === "start") setGesture(m.subject, "dragged", true)
                lifecycle.dragged(sample, false, asElement(m.subject))
                if (sample.phase === "end") setGesture(m.subject, "dragged", false)
              },
              released: () => lifecycle.released(),
              onDefect,
              listen: gripListen(drags, () => grips),
            }),
          )
        })
      }
      // Its pan (the Stage round's Q13), heard through the scene's input as the page's is through the page's:
      // a press and a move on its Subject that moves nothing, a dial's. It sets no layer: only a `next` wants it.
      if (Bool.and(lifecycle.wantsPan, Bool.not(m.pan))) {
        m.pan = true
        m.watch(DragRecognizer.watchPan(m.subject, { on: (sample) => lifecycle.panned(sample, asElement(m.subject)), onDefect }))
      }
    }

    const mount = (subject: object): Mounted => {
      const unregister = gate.register(id, { target: subject })
      // Its `initial`, written before its first frame is drawn (ADR-0070 decision 5).
      if (Bool.not(Rec.isEmptyRecord(begun.initialValues))) gate.write(id, begun.initialValues)
      const spine = Spine.makeSubjectSpine({
        runtime,
        gate,
        id,
        subject,
        tag: undefined,
        config: cfg,
        parent: node.inherited,
        canStart: node.canStart,
        extraDelay: node.extraDelay,
        byName: node.names,
        onFrame: node.onFrame,
        reducedMotion: environment.reducedMotion,
        // Leaving (#1108): a hook ward's `show` that says so.
        leaving: hookLeaving,
        skipAnimations: environment.skipAnimations,
        positionalKeys: environment.positionalKeys,
        defaultTransition: environment.defaultTransition,
        ownValues: environment.ownValues,
        measuredPairs: environment.measuredPairs,
        variableValues: environment.variableValues,
        start: begun,
        snapshot,
        reuse,
        links: baseHeld(environment.startLinksOf(subject), environment.ownValues),
        styleNow: undefined,
        live: undefined,
        presence: undefined,
        projected: false,
        dragAxis: undefined,
        handoff: undefined,
        animation: lifecycle,
        diagnostics: devStageDiagnostics(),
      })
      // The Stage's `animate` on its Subject goes through its spine while it's on it (#433).
      const unregisterAnimatable = Imperative.registerAnimatable(subject, spine)
      // Its recognizers' Scope, made at the first: a ward with no gesture makes none.
      let watchScope: Scope.Closeable | undefined
      const watch = (made: Effect.Effect<void, never, Scope.Scope | InputSource.InputSource>): void => {
        if (Predicate.isUndefined(watchScope)) watchScope = OwnerScope.open(runtime)
        runtime.runSync(made.pipe(Effect.provideService(InputSource.InputSource, environment.input), Scope.provide(watchScope)))
      }
      const m: Mounted = {
        subject,
        spine,
        hover: false,
        press: false,
        drag: false,
        pan: false,
        watch,
        dispose: () => {
          unregisterAnimatable()
          UndefinedOr.map(watchScope, (scope) => OwnerScope.close(runtime, scope, "wardic.ward: a finalizer failed"))
          spine.dispose()
          unregister()
        },
      }
      startRecognizers(m)
      return m
    }

    /** Off its Subject: its recognizers, its spine and its gate registration end now. */
    const off = (): void => {
      const m = mounted
      mounted = undefined
      UndefinedOr.map(m, (was) => was.dispose())
    }
    onCleanup(() => {
      off()
      // A lifecycle made before its Stage is its ward's, which may be attached again: it ends with that ward.
      UndefinedOr.match(late, { onUndefined: () => lifecycle.dispose(), onDefined: (made) => made.onWant(constVoid) })
      UndefinedOr.map(follower, (f) => f.release())
      stopProviding()
    })

    // A `whileHover` or `whileTap` set later starts its recognizer then (#87).
    createEffect(
      () => Bool.some([wantsHover(), wantsPress(), wantsDrag()]),
      () => {
        UndefinedOr.map(mounted, startRecognizers)
      },
      CLIENT_ONLY_SYNC_DEFERRED,
    )

    // Its keys still loading at setup, and its Subject, read where `held` renders: its component's
    // `<Loading>` holds until they land, as a ward's style does (#257 item 1).
    const loaded = Bool.match(setup.pending.length === 0, {
      onTrue: () => constVoid,
      onFalse: () => {
        const config = cfg() as unknown as Readonly<Record<string, unknown>>
        const memo = createMemo((): true => {
          Arr.forEach(setup.pending, (key) => void config[key])
          target()
          return true
        }, CLIENT_ONLY)
        return (): void => {
          memo()
        }
      },
    })

    // Mount on its Subject, then Retarget on each change of its target or its `when` gate; a new Subject
    // takes the ward over, starting as the ward did, and the last keeps what it shows (decision 10).
    const open = gateOf(node)
    createEffect(
      () => {
        const subject = subjectOf()
        if (Predicate.isUndefined(subject)) return undefined
        return { subject, resolution: target(), open: open() }
      },
      (mounting) => {
        if (Predicate.isUndefined(mounting)) {
          off()
          return
        }
        const { subject, resolution } = mounting
        if (Predicate.isUndefined(mounted) || mounted.subject !== subject) {
          // Its next Subject starts as the ward did.
          const fresh = Predicate.isNotUndefined(mounted)
          off()
          // On the graph: it follows the ward above this Subject, and provides for the ones below it. A
          // follower starts from the `initial` that ward hands down.
          UndefinedOr.map(follower, (f) => f.attach(subject))
          provideOn(subject)
          if (Bool.or(fresh, Predicate.isNotUndefined(follower))) beginFresh()
          mounted = untrack(() => mount(subject))
        }
        const spine = mounted.spine
        untrack(() => spine.retarget(resolution))
      },
      CLIENT_ONLY_SYNC,
    )

    const held = (() => {
      subjectOf()
      loaded()
      return undefined
    }) as unknown as JSX.Element

    // Its value per key: the gate's output while it holds the key, else its start, else its Subject's own
    // value now (#939), so a key the ward hasn't moved reads what the Subject holds. One accessor a key.
    const reads = new Map<string, Accessor<unknown>>()
    // Its Subject's own values now (#939): one reading of each Subject it's on, for the keys it hasn't moved.
    let reading: { readonly subject: object; readonly links: Spine.StartLinks } | undefined
    const ownNow = (key: string): number | string | undefined =>
      UndefinedOr.match(subjectOf(), {
        onUndefined: constUndefined,
        onDefined: (subject) => {
          if (Predicate.isUndefined(reading) || reading.subject !== subject) reading = { subject, links: environment.startLinksOf(subject) }
          return Option.getOrUndefined(Option.flatten(ownValueOf(reading.links, key)))
        },
      })
    const atom = (key: string): Atom.Atom<unknown> => gate.valueOf(id, key)
    const read = (key: string): Accessor<unknown> => {
      const known = reads.get(key)
      if (Predicate.isNotUndefined(known)) return known
      const output = atom(key)
      const started = Atom.make((get) => UndefinedOr.match(get(output), { onUndefined: () => start.initialValues[key], onDefined: identity }))
      const followed = runWithOwner(owner, () => followAtom(registry(), started))
      const made = (): unknown => UndefinedOr.match(followed(), { onDefined: identity, onUndefined: () => ownNow(key) })
      reads.set(key, made)
      return made
    }

    const made = {
      held,
      settled: () => lifecycle.read(),
      tapped: () => lifecycle.tapped(),
      next: (name) => lifecycle.wait(name as never),
      each: (name) => lifecycle.each(name as never),
      // A ward's `when` takes no exits: an effect over one ends with its owner, which its exits outlive.
      when: (name) => {
        refuseExitWhen(name)
        return lifecycle.when(name as never)
      },
      on: (name, fn) => lifecycle.on(name as never, fn as never),
      read: read as StageWard["read"],
      atom,
    } as StageWard
    // Its lifecycle, for the hooks' reads and the exits they tell (the Stage round's Q9).
    Object.defineProperty(made, LIFECYCLE, { value: lifecycle })
    // Its grips, where it's given a `drag` (Q15): what a grip's `ref` puts its Subject in while it's on show.
    if (Predicate.hasProperty(config, "drag")) {
      Object.defineProperty(made, GRIPS, {
        get: (): Set<object> => {
          if (Predicate.isUndefined(grips)) grips = new Set()
          return grips
        },
      })
    }
    return made
  }

/**
 * The `ward` a Stage on `environment` hands out: `ward(subject, config, options?)` under a `<WardicStage>`
 * comes here, in the component that called it.
 */
export const stageWard =
  (environment: StageWardEnvironment): Stage["ward"] =>
  (given, config, options): StageWard =>
    wardOn(environment, given, config, lateOf(options))
