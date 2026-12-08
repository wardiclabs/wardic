/**
 * Where elements get Wardic's services (ADR-0071, decisions 9 and 31; *Amendment (#791)*): the seam
 * that differs on Foldkit's preview. On 0.170, a **Handle** (`Wardic.make`) holds its **Provider**:
 * Wardic's Layer built on the Handle's `env` into a Scope the Handle owns, by the first `w.*` element to
 * mount while none is live, on that element's Mount fiber (so Foldkit's scheduler is inherited, decision
 * 11), inside the patch (P2). Every `w.*` element counts itself in at mount and out at its release; once
 * the last has left, the Handle closes the Scope at the end of the task, so a patch that swaps every
 * element keeps the runtime. `w.Provider(options)` names the element the subtree options hang on (slice
 * 2's); a second one while that element is mounted is reported and ignored.
 *
 * @module
 */
import * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as FrameLoop from "@wardic/core/FrameLoop"
import * as Probe from "@wardic/core/Probe"
import * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import * as Renderer from "@wardic/core/Renderer"
import * as MeasuredPairs from "@wardic/core/unstable/MeasuredPairs"
import * as OwnValues from "@wardic/core/unstable/OwnValues"
import * as VariableValues from "@wardic/core/unstable/VariableValues"
import * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as FlushGate from "@wardic/dom/FlushGate"
import type * as ProjectionSystem from "@wardic/dom/ProjectionSystem"
import * as Report from "@wardic/dom/Report"
import type * as Style from "@wardic/dom/Style"
import * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import * as Feature from "@wardic/dom/unstable/Feature"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import * as InstanceFeatures from "@wardic/dom/unstable/InstanceFeatures"
import * as LiveStyle from "@wardic/dom/unstable/LiveStyle"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { constFalse, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type { ViewState } from "foldkit/mount"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import type * as Ward from "../Ward.ts"
import type { MakeOptions } from "../Wardic.ts"
import { reactivity } from "./reactivity.ts"
import { rootConfigValueOf } from "./tree.ts"
import { DEV } from "@wardic/foldkit/internal/dev"

/** A live **Provider**: Wardic's services built on an app's `env`, read once, as a Solid provider's context value holds them. */
export interface Provider {
  /** Its runtime: the Runner the legs fork on, with the memo map its Features build into. */
  readonly runtime: Feature.FeatureRuntime
  /** Its services, built: what `Wardic.provide` runs a Command's Effect with. */
  readonly context: Context.Context<Feature.ProviderServices>
  /** Its Frame loop, for the binding's hint (decision 32). */
  readonly loop: FrameLoop.FrameLoop["Service"]
  /** Its Atom registry: what Live values are read through (decision 16). */
  readonly atoms: AtomRegistry.AtomRegistry
  /** The Environment's Renderer (ADR-0003): what a presence's retained node commits its exit through. */
  readonly renderer: Renderer.Renderer["Service"]
  /** Its flush gate (ADR-0006). */
  readonly gate: FlushGate.Shape
  /** Whether reduced motion applies now (ADR-0029): the user's preference, read as each animation starts. */
  readonly reducedMotion: () => boolean
  /** Whether the user prefers reduced motion now, through the Probe's atom: what a `w.Config` setting is applied with. */
  readonly prefers: () => boolean
  readonly positionalKeys: ReducedMotion.PositionalKeys["Service"]
  readonly defaultTransition: DefaultTransition.DefaultTransition["Service"]
  /** Its elements' reads of their values (#672): the Environment's, the DOM's where it gives none. */
  readonly valueReads: ElementSetup.ElementValueReads
  /** The Environment's Refresh frames (ADR-0031), for what waits a frame out; `undefined` for one that gives none. */
  readonly frames: RefreshFrameSource.Shape | undefined
  /** Its Features (#511), each built on first need. */
  readonly registry: Feature.FeatureRegistry
  /**
   * The Handle's Features in it (#516; #793, Q2): their services now, those given built on first need
   * and each load's built as it arrives, and whether a load is still on its way.
   */
  readonly features: Feature.Own
  /** Run `recheck` as a load's Features arrive, until what's returned is called: an element re-checks what it wants then (Q15). */
  readonly onFeatures: (recheck: () => void) => () => void
  /** The Scope the Handle owns it in: closed once its last element has left. */
  readonly scope: Scope.Closeable
  /** The element carrying `w.Provider(options)`, while it's mounted: what the subtree options (slice 2) hang on, and what a selector resolves under. */
  root: Element | undefined
  /** Its members, counted: its mounted `w.*` elements, and the Commands' animations and `provide`s while they run. */
  elements: number
  /**
   * Follow the program's view state for `paused` (decision 34; #849, Q2): the first Mount to arrive
   * starts it with its `viewStateChanges`, in the provider's Scope, so it outlives that Mount and ends
   * with the provider; a Mount after it finds it running. The view state is one per program, so one
   * subscription serves every element.
   */
  readonly followViewState: (viewStateChanges: Stream.Stream<ViewState>) => Effect.Effect<void>
  /** Whether a Mount has started the view-state subscription: a Mount after it then has nothing to start. */
  readonly following: () => boolean
  /** Whether DevTools replay has the view now: every animation then lands at once, no callback Message leaves, and no hint is given. */
  readonly paused: () => boolean
}

/** How the Measure passes are triggered (decision 30; #792, Q17): `Wardic.make`'s `layoutTrigger` and `layoutAttributes`. */
export interface LayoutOptions {
  readonly trigger: "patch" | "declared" | undefined
  readonly attributes: ReadonlyArray<string> | undefined
}

/** What a Handle holds of its provider: the live one, the `Deferred` a build in flight completes, and its Features. */
export interface State {
  readonly env: WardicServices.WardicEnv
  /** Its Features (#516), as a Wardic instance's: those given, and each load started once per Handle (dom's `InstanceFeatures`); none without any. */
  readonly instance: Feature.InstanceFeatures | undefined
  /** The Handle's app-wide config (`Wardic.make({ config })`), the root of every element's `w.Config` chain; none without one. */
  readonly rootConfig: WardicConfigValue.WardicConfigValue | undefined
  /** How its Measure passes are triggered (decision 30). */
  readonly layout: LayoutOptions
  /**
   * Whether the render under way is a View Transition's (decision 33): the next pass asked for by the
   * app's own changes, a `w.LayoutDependency` change or `Wardic.animateLayout` is an Instant change of
   * the layout. Set by each decision, cleared by the pass that consumes it.
   */
  transitioning: boolean
  deferred: Deferred.Deferred<Provider>
  live: Provider | undefined
  /** Whether a build is in flight: an `env` that waits as it builds has the elements after the first await the `Deferred`. */
  building: boolean
  /** A server render's Appear animations (#794, Q3, Q13): `Wardic.make({ appear, nonce })`, read by the walk at the Provider element's build. */
  readonly server: ServerOptions
  /** On a server, in development (#794, Q4): the render under way, or none between renders. */
  render: ServerRender | undefined
  /** Development's words on the server, each said once a Handle. */
  readonly said: Set<string>
  /**
   * Whether a client render names each element's Appear slot (#794, Q9 and Q10): the hydration render,
   * and every render after it while a Handoff is still under way, so hydration keeps the inline
   * `animation` the CSS plays through and no render strips one before its ward has taken it over. Set
   * by `wardic.hydrate` when the page carries the Appear chunk a server rendered; cleared once every
   * Handoff the hydration patch's Mounts found has released (its first commit), or, with none found,
   * after those Mounts ({@link hydrationMounted}).
   */
  hydrating: boolean
  /** The Handoffs under way: hydrated elements whose Appear animation their ward hasn't yet taken over. */
  pending: number
  /** The live `w.Presence`s (#840), each with what the Handle calls on it: see {@link LivePresence}. */
  readonly presences: Set<LivePresence>
  /** Whether the live presences' snapshots stand (#840): taken by {@link snapshotPopLayouts}, spent by {@link snapshotSpent}. */
  snapshotted: boolean
}

/**
 * A live `w.Presence`'s hooks the Handle calls (#840): `snapshot`, its children measured where they are,
 * ahead of a patch, which `popLayout` pins the next change's leavers at; `flush`, its delivery run now
 * from the records its observer holds, ahead of a `w.*` element's mount, so a presence inside an entering
 * child starts that child's elements after this one has pinned its leavers.
 */
export interface LivePresence {
  readonly snapshot: () => void
  readonly flush: () => void
}

/**
 * Every live `popLayout` presence's children measured where they are (#840): called as a view renders a
 * `w.Presence({ mode: "popLayout" })` element, before that render's patch. A presence's delivery comes a
 * microtask after the patch, when a sibling the patch put in has already moved a leaver, so the box to
 * pin the leaver at is read here, as Motion's `PopChild` reads it before React's update. Taken once for
 * every such element a view renders: the snapshots stand until a microtask later, when the patch's
 * deliveries have had them, or until a delivery spends them ({@link snapshotSpent}), so a render after
 * it in the same task, as a Mount's message brings, measures afresh.
 */
export const snapshotPopLayouts = (state: State): void => {
  if (state.snapshotted) return
  Iter.forEach(state.presences, (presence) => presence.snapshot())
  state.snapshotted = true
  queueMicrotask(() => {
    state.snapshotted = false
  })
}

/** The live presences' snapshots spent (#840): what a presence's delivery says as it tells its controller what's shown, which pins at the snapshot and clears it. */
export const snapshotSpent = (state: State): void => {
  state.snapshotted = false
}

/** Every live presence's delivery run now (#840): what a `w.*` element's Mount does before the element registers anything. */
export const flushPresences = (state: State): void => {
  Iter.forEach(state.presences, (presence) => presence.flush())
}

/**
 * What a Handle renders a server's Appear animations with (ADR-0044; #794): `Wardic.make`'s `appear` and
 * `nonce`; and its `noscript` (#1111), which every render's Starting style follows.
 */
export interface ServerOptions {
  readonly appear: boolean | "explain" | undefined
  readonly nonce: string | undefined
  readonly noscript: Style.Noscript | undefined
}

/**
 * A server render under way, in development (#794, Q4): opened by its first `w.*` element and closed by
 * a microtask after the view's build (one synchronous call, the Provider element built last), when it
 * gets its word with no Provider element, or with more than one. One a tick: two views built in one
 * synchronous run share it.
 */
export interface ServerRender {
  /** Its Provider elements, counted as they build. */
  providers: number
}

/** Development's word on a server render with no Provider element (#794, Q4): the Starting style alone, no Appear animation. */
const NO_PROVIDER =
  "wardic.appear: a w.* element rendered on a server with no w.Provider() above it keeps its Starting style until the script runs: its Appear animation needs the Provider element, which renders the rules. Put w.Provider() on the topmost w.* element."

/** Development's word on more than one Provider element in a server render: their Appear rules collide, and a nested one's are dropped for the one above (the client reports and ignores a second). */
const MANY_PROVIDERS =
  "wardic.appear: more than one w.Provider() in a server render: the Appear rules of one collide with another's, and a nested one's are dropped for the one above it. Give w.Provider() once, on the topmost w.* element."

/** Whether a Handle's server render plays Appear animations: unless `Wardic.make({ appear: false })` (ADR-0044 decision 5). */
export const appearsOn = (options: ServerOptions): boolean => options.appear !== false

/**
 * `wardic.hydrate`'s word (#794, Q10): whether the page carries an Appear chunk, so the hydration render
 * names each element's slot ({@link State.hydrating}); no Handoff under way yet.
 */
export const hydrationStarts = (state: State, chunked: boolean): void => {
  state.hydrating = chunked
  state.pending = 0
}

/**
 * A Mount's word while hydration's window is open (#794, Q10): `handoff`, whether its element's Appear
 * animation was found to take over. One found is counted in until what's returned is called, at its
 * first commit (the Handoff's release) or at its teardown, and the last one out closes the window. A
 * microtask after the hydration patch's Mounts, which run in one task, closes it with none found. A
 * render in the window names each slot as the hydration render did; the first after it names none.
 */
export const hydrationMounted = (state: State, handoff: boolean): (() => void) => {
  if (Bool.not(state.hydrating)) return constVoid
  if (handoff) state.pending++
  queueMicrotask(() => closeUnlessPending(state))
  let released = false
  return () => {
    if (released) return
    released = true
    if (Bool.not(handoff)) return
    state.pending--
    closeUnlessPending(state)
  }
}

/** The window closed, unless a Handoff is still under way. */
const closeUnlessPending = (state: State): void => {
  if (state.pending > 0) return
  state.hydrating = false
}

/** Note a `w.*` element's build on a server, in development ({@link ServerRender}): `provider` when it carries `w.Provider()`. None of the words under `appear: false`. */
export const noteServerRender = (state: State, provider: boolean): void => {
  const render = UndefinedOr.match(state.render, {
    onDefined: identity,
    onUndefined: () => {
      const opened: ServerRender = { providers: 0 }
      state.render = opened
      queueMicrotask(() => {
        state.render = undefined
        if (Bool.not(appearsOn(state.server))) return
        if (opened.providers === 0) sayOnce(state, NO_PROVIDER)
        if (opened.providers > 1) sayOnce(state, MANY_PROVIDERS)
      })
      return opened
    },
  })
  if (provider) render.providers++
}

/** `message` said once a Handle, with Effect's logger: a server builds no runtime from the app's `env` (dom's `explainerOf` says its words so too). */
const sayOnce = (state: State, message: string): void => {
  if (state.said.has(message)) return
  state.said.add(message)
  Effect.runSync(Effect.logWarning(message))
}

// Module state (#460, Q7): each Handle's state, held weakly by the Handle, for the Commands' Effects.
const states = new WeakMap<object, State>()

/** Keep `state` as `handle`'s, for {@link stateOf}. */
export const remember = (handle: object, state: State): void => {
  states.set(handle, state)
}

/** The state of a Handle `Wardic.make` made: what `Wardic.animate` and `provide` reach through the `Wardic` service. */
export const stateOf = (handle: object): State => UndefinedOr.getOrThrow(states.get(handle))

/**
 * The registry a Handle's Live values are read through now (#791, Q12): the live Provider's, else a
 * scratch one, which gives a plain Atom its value and a derived one its initial, as a server render
 * reads them, for a Starting style rendered before the Provider exists.
 */
export const registryOf =
  (state: State): (() => AtomRegistry.AtomRegistry) =>
  () =>
    UndefinedOr.match(state.live, { onUndefined: LiveStyle.serverRegistryOf, onDefined: (provider) => provider.atoms })

/** A Handle's state: no provider yet. */
export const makeState = (options: MakeOptions<Feature.InstanceFeaturesProp>): State => ({
  env: options.env,
  instance: UndefinedOr.map(options.features, InstanceFeatures.instanceFeaturesOf),
  rootConfig: rootConfigValueOf(options.config),
  layout: { trigger: options.layoutTrigger, attributes: options.layoutAttributes },
  transitioning: false,
  deferred: Deferred.makeUnsafe<Provider>(),
  live: undefined,
  building: false,
  server: { appear: options.appear, nonce: options.nonce, noscript: options.noscript },
  render: undefined,
  said: new Set(),
  hydrating: false,
  pending: 0,
  presences: new Set(),
  snapshotted: false,
})

/**
 * The service of a Feature the Handle has, built now if nothing has built it (#792, Q9): what
 * `w.Presence` finds its controller by, and a gesture its recognizer. `undefined` when the Handle wasn't
 * given the Feature, or its load hasn't arrived.
 */
export const featureIn = <I, S>(provider: Provider, key: Context.Key<I, S>): S | undefined => GestureFeatures.serviceIn(provider.features.services(), key)

/** A load of the Handle's Features that failed (#793, Q15): reported once, and the rest stand. */
const LOAD_FAILED = "wardic.features: a load of the Handle's Features failed; its Features are left out"

/** Development's word on a Feature the Handle wasn't given (#511, ADR-0067 decision 7): dom's, with how a Handle takes one. */
export const missingMessage = (feature: string, what: string): string =>
  Feature.missingMessage(feature, what, "@wardic/foldkit", `which this Handle wasn't given. Add it: \`import { Features } from "@wardic/foldkit"\`, then \`Wardic.make({ env, features: [Features.${feature}] })\`.`)

/**
 * Development's word on `feature`, wanted by an element without being given (#511, ADR-0067 decision 7):
 * once per provider, and not while a load is on its way (#793, Q15), which may bring it.
 */
export const warnMissing = (provider: Provider, feature: string, what: string): void => {
  if (DEV && Bool.not(provider.features.pending())) provider.registry.warnOnce(feature, missingMessage(feature, what))
}

/** What reports an element's failure on the provider, `label` with its cause, annotated with the element's id. */
export const reporterOf =
  (provider: Provider, id: string): ((label: string, cause: Cause.Cause<never>) => void) =>
  (label, cause) => {
    provider.runtime.runFork(Report.failure(label, cause).pipe(Effect.annotateLogs({ id })))
  }

/** No Features: a Handle made without any. */
const NO_FEATURES: Feature.Own = { services: () => Feature.NONE, pending: constFalse }

/** A second `w.Provider()` for one Handle, while the first's element is mounted: reported, then ignored. */
const SECOND_PROVIDER =
  "wardic.provider: a second w.Provider() mounted while this Handle's is. A Handle has one: put w.Provider() on one w.* element at " +
  "the top of the view, or make a Handle (Wardic.make) for each program."

/** An Option's value, or `undefined`: an optional Environment member read from a built context. */
const optional = <S extends Context.Service<any, any>>(context: Context.Context<never>, service: S): Context.Service.Shape<S> | undefined =>
  Option.getOrUndefined(Context.getOption(context as Context.Context<S>, service))

/**
 * Build Wardic's Layer on `state`'s `env` into a Scope of the Handle's own, with the flush gate and the
 * projection options a provider adds (ADR-0006), on the current fiber: the first element's Mount's.
 */
const build = (state: State): Effect.Effect<Provider> =>
  Effect.gen(function* () {
    // The view state (decision 34), followed once the first Mount brings its stream (#849, Q2).
    let paused = false
    let following = false
    const scope = Scope.makeUnsafe()
    const memoMap = Layer.makeMemoMapUnsafe()
    // Read as each layout animation starts (slice 2), through the Provider's own reader once it's made.
    let reducedMotionNow: () => boolean = constFalse
    const projection: ProjectionSystem.Options = { reducedMotion: () => reducedMotionNow() }
    const layer = Layer.merge(FlushGate.layer({ batch: (apply) => apply() }), Layer.succeed(Feature.ProjectionOptions)(projection)).pipe(Layer.provideMerge(state.env))
    const context = yield* Layer.buildWithMemoMap(layer, memoMap, scope)
    const runner = yield* Effect.provideContext(WardicServices.makeRunner<Feature.ProviderServices>(), Context.add(context, Scope.Scope, scope))
    const runtime: Feature.FeatureRuntime = { ...runner, memoMap }
    // The user's preference, through the Probe's atom (ADR-0029); an app's setting comes with `w.Config` (slice 1, PR 2).
    const atoms = Context.get(context, AtomRegistry.AtomRegistry)
    const probe = Context.get(context, Probe.Probe)
    const prefers = (): boolean => atoms.get(probe.prefersReducedMotion)
    const reducedMotion = (): boolean => ReducedMotion.applies("user", prefers())
    reducedMotionNow = reducedMotion
    const services = context as Context.Context<never>
    // Its Features' Scope is a child of the runtime's, closed with it: nothing more to dispose.
    const registry = Feature.clientRegistry(runtime, () => Promise.resolve())
    // The Handle's Features in it (#793, Q2 and Q15): each load started now, its arrival told to the
    // elements' re-checks directly, since no patch ran; a failed load reported once.
    const rechecks = new Set<() => void>()
    const arrived = (): void => Iter.forEach(rechecks, (recheck) => recheck())
    const host: Feature.InstanceHost = { reactivity: { ...reactivity, trigger: () => ({ track: constVoid, notify: arrived }) }, server: false, report: (cause) => runner.runFork(Report.failure(LOAD_FAILED, cause)) }
    const features = UndefinedOr.match(state.instance, { onUndefined: () => NO_FEATURES, onDefined: (instance) => instance.own(registry, host) })
    return {
      runtime,
      context,
      loop: Context.get(context, FrameLoop.FrameLoop),
      atoms,
      gate: Context.get(context, FlushGate.FlushGate),
      reducedMotion,
      prefers,
      renderer: Context.get(context, Renderer.Renderer),
      positionalKeys: Context.get(context, ReducedMotion.PositionalKeys),
      defaultTransition: Context.get(context, DefaultTransition.DefaultTransition),
      valueReads: ElementSetup.valueReadsOf({
        ownValues: optional(services, OwnValues.OwnValues),
        measuredPairs: optional(services, MeasuredPairs.MeasuredPairs),
        variableValues: optional(services, VariableValues.VariableValues),
      }),
      frames: optional(services, RefreshFrameSource.RefreshFrameSource),
      registry,
      features,
      onFeatures: (recheck) => {
        rechecks.add(recheck)
        return () => {
          rechecks.delete(recheck)
        }
      },
      scope,
      root: undefined,
      elements: 0,
      followViewState: (viewStateChanges) =>
        Effect.suspend(() => {
          if (following) return Effect.void
          following = true
          const follow = Stream.runForEach(viewStateChanges, (view: ViewState) =>
            Effect.sync(() => {
              paused = view === "Paused"
            }),
          )
          return Effect.asVoid(Effect.forkIn(follow, scope))
        }),
      following: () => following,
      paused: () => paused,
    }
  })

/**
 * The Handle's Provider for a mounting element: the live one; else, with a build in flight, the one
 * its `Deferred` completes with; else built now, on this fiber. With `options` (the element carries
 * `w.Provider(options)`), `element` becomes the Provider's root, unless another is mounted as one.
 */
export const providerFor = (state: State, element: Element | undefined, options: Ward.ProviderOptions | undefined): Effect.Effect<Provider> =>
  Effect.gen(function* () {
    let provider = state.live
    if (Predicate.isUndefined(provider)) provider = yield* Bool.match(state.building, { onTrue: () => Deferred.await(state.deferred), onFalse: () => first(state) })
    if (Predicate.isNotUndefined(options)) yield* UndefinedOr.match(element, { onUndefined: () => Effect.void, onDefined: (root) => takeRoot(provider, root) })
    return provider
  })

/**
 * Reduced motion (ADR-0029) under `value`, the nearest `w.Config` (decision 22): its setting applied to
 * the user's preference, read as each animation starts; the Provider's own where no `w.Config` is above.
 */
export const reducedMotionUnder = (provider: Provider, value: WardicConfigValue.WardicConfigValue | undefined): (() => boolean) =>
  UndefinedOr.match(value, {
    onUndefined: () => provider.reducedMotion,
    onDefined: (config) => () => ReducedMotion.applies(UndefinedOr.match(WardicConfigValue.settingOf(config), { onUndefined: () => "user" as const, onDefined: identity }), provider.prefers()),
  })

/** The first element's build: the Provider made live, and the `Deferred` done for the elements after it. */
const first = (state: State): Effect.Effect<Provider> =>
  Effect.gen(function* () {
    state.building = true
    const provider = yield* build(state)
    state.building = false
    state.live = provider
    Deferred.doneUnsafe(state.deferred, Effect.succeed(provider))
    return provider
  })

/** `element` as `provider`'s root, unless another is mounted as one: then reported, and ignored. */
const takeRoot = (provider: Provider, element: Element): Effect.Effect<void> => {
  if (Predicate.isUndefined(provider.root)) {
    provider.root = element
    return Effect.void
  }
  return Report.failure(SECOND_PROVIDER, Cause.die(new Error(SECOND_PROVIDER)))
}

/**
 * Count a member in: a mounted element, or a Command's animation or `provide` (`undefined`, never the
 * root). Returns what its release calls: the count out, the root given up when it was this element, and,
 * once the last member has left, the Scope closed at the end of the task, so a patch that removes every
 * element and inserts new ones keeps the runtime.
 */
export const joined = (state: State, provider: Provider, member: Element | undefined): (() => void) => {
  provider.elements++
  let left = false
  return () => {
    if (left) return
    left = true
    provider.elements--
    if (Bool.and(Predicate.isNotUndefined(member), provider.root === member)) provider.root = undefined
    if (provider.elements > 0) return
    queueMicrotask(() => {
      if (provider.elements > 0) return
      if (state.live !== provider) return
      state.live = undefined
      state.deferred = Deferred.makeUnsafe<Provider>()
      // Its Features ended first (what the layout's observer goes with), then its Scope.
      Effect.runFork(Effect.andThen(Effect.promise(() => provider.registry.dispose()), Scope.close(provider.scope, Exit.void)))
    })
  }
}
