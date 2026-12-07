/**
 * **Features** (#511, ADR-0067): what an element pays for only when it needs it, shared by every DOM
 * binding: each binding's `WardicProvider`, `LazyWardic` and elements read them through it.
 *
 * Each Feature is an Effect `Layer` (ADR-0067, *Features are Layers*): its services, built once per
 * provider into the provider's runtime's `MemoMap` (`Layer.buildWithMemoMap`), so a Layer two Features
 * share is built once, and ended with the provider. A Feature that arrives late, loaded lazily, is built
 * the same way when it arrives: the runtime, made once, needn't change. A section of the tree (its
 * `WardicProvider`, each `LazyWardic`) holds the services of the Features it has, a `Context`, joined
 * with its parent's; an element looks a Feature up there.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `feature.ts`, moved to dom with the Features, on a Runner
// (Q10), naming the Features that add props (Q9).
import * as Color from "../Color.ts"
import type * as FlushGate from "../FlushGate.ts"
import type * as ProjectionSystem from "../ProjectionSystem.ts"
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constFalse, constVoid, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import * as OwnerScope from "./OwnerScope.ts"
import type * as WardConfig from "./WardConfig.ts"
import * as Diagnostic from "@wardic/core/unstable/Diagnostic"
import type * as Reactivity from "@wardic/core/unstable/Reactivity"
import type * as VariableValues from "@wardic/core/unstable/VariableValues"
import { isWideGamut, type TellUnreadColor, UnreadColor } from "../internal/unread-color.ts"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"

/**
 * A **Feature**: its name, the key of the service its Layer gives (what an element looks up),
 * and that Layer, built on the provider's runtime: its Environment, its flush gate and its projection
 * options. `server` is what a server render, which builds no runtime, does with it: the
 * `colors` Feature registers its colour spaces there too, as the render reads colours; the rest do
 * nothing. `N` is its name as a type, by which each binding finds the props it adds.
 */
// `N`: #516, ADR-0067 *Amendment (#516)*, decision 3. A Feature typed without it adds no props.
export interface Feature<I = any, S = any, N extends string = string> {
  readonly name: N
  readonly key: Context.Key<I, S>
  readonly layer: Layer.Layer<I, never, ProviderServices>
  readonly server?: (() => void) | undefined
}

/** Features as an app gives them: one, or a list, a preset's nested in it (`[domAnimation, layout]`). */
export type Features = Feature | ReadonlyArray<Features>

/**
 * The names of the Features in `F` (#516): a Feature's own, every one's in a list, nested lists
 * flattened, and what a load resolves to. What a Wardic instance's types find their props by. A
 * Feature typed without its name (`Feature`, whose `N` is `string`) names none: as a member of a
 * union, `string` would swallow every other name.
 */
// Unconstrained: `F extends Features` would send it down `Features`' own recursion (TS2589).
export type FeatureNames<F> = F extends ReadonlyArray<infer E>
  ? FeatureNames<E>
  : F extends () => PromiseLike<infer L>
    ? FeatureNames<L>
    : F extends { readonly name: infer N extends string }
      ? string extends N
        ? never
        : N
      : never

/**
 * What a prop of a Feature a Wardic instance doesn't have takes: nothing, so giving it is an error
 * naming the Feature, `Type 'boolean' is not assignable to type 'NeedsFeature<"drag">'`.
 */
// #516, Q15.
export interface NeedsFeature<N extends string> {
  readonly "needs the Feature": N
}

/** A union's members, intersected. */
type UnionToIntersection<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never

/** The props `Groups` gives the Features named `N`, a binding's map from a Feature's name to its props (#516). */
export type GroupsOf<Groups, N extends string> = UnionToIntersection<Groups[N & keyof Groups]>

/** Every prop of the Features `Groups` has and `N` doesn't name, each {@link NeedsFeature} its own. */
export type AbsentGroupsOf<Groups, N extends string> = UnionToIntersection<
  Exclude<keyof Groups, N> extends infer A ? (A extends keyof Groups & string ? { readonly [P in keyof Groups[A]]?: NeedsFeature<A> } : never) : never
>

/**
 * The Features that add props to an element (#516): the gestures and `layout`. `colors` and `scroll`
 * add none. Each binding's props for them are a map over these names.
 */
// #672 (the build grill's Q9): named here, not as the keys of the DOM's props, so a binding whose props
// differ (Foldkit's) names the same Features; each binding's map of props satisfies it.
export type PropFeature = "hover" | "press" | "focus" | "inView" | "pan" | "drag" | "layout"

/**
 * The names of those of Features `F` that add props (#516), on any binding. A Wardic instance's
 * types take these, not `F`: every list with each of them is one type, and an error prints names, not
 * each Feature's service.
 */
export type PropFeatureNames<F> = Extract<FeatureNames<F>, PropFeature>

/** Whether `N` names every Feature in `Groups`: a Wardic instance whose props are the binding's plain ones. */
export type NamesEvery<Groups, N extends string> = [Exclude<keyof Groups, N>] extends [never] ? true : false

/** A Wardic instance's layout hooks, `Hooks`, when its Features named `N` include `layout`; else nothing (#516, Q6). */
export type LayoutHooksFor<N extends string, Hooks> = "layout" extends N ? Hooks : unknown

/** Features loaded lazily: `() => import("./features.ts").then((m) => m.domMax)`. */
export type FeatureLoad = () => Promise<Features>

/** Features given to a `WardicProvider` or a `LazyWardic`: at once, or loaded lazily. */
export type FeaturesProp = Features | FeatureLoad

/**
 * `key`'s Layer for a Feature: the Environment's service when it gives one (`@wardic/test`'s `TestLive`),
 * else `layer`, the DOM's, which a provider's `MemoMap` builds once for every Feature standing on it.
 */
// ADR-0067 decision 14 (the gestures' input) and *Amendment (#518)*, decision 5 (the scroll). A Feature
// module's call to it is marked pure, so an app that never imports the module drops `layer`.
export const fromEnvironmentOr = <I, S, R>(key: Context.Key<I, S>, layer: Layer.Layer<I, never, R>): Layer.Layer<I, never, R> =>
  Layer.unwrap(
    Effect.map(
      Effect.serviceOption(key),
      Option.match({
        onSome: (given): Layer.Layer<I, never, R> => Layer.succeed(key)(given),
        onNone: (): Layer.Layer<I, never, R> => layer,
      }),
    ),
  )

/** Features as one flat list, each once, in order. */
export const flatten = (features: Features): ReadonlyArray<Feature> => Arr.dedupeWith(flattenInto(features), (a, b) => a === b)

const flattenInto = (features: Features): ReadonlyArray<Feature> => {
  if (isFeature(features)) return [features]
  return Arr.flatMap(features as ReadonlyArray<Features>, flattenInto)
}

const isFeature = (value: Features): value is Feature => Predicate.hasProperty(value, "layer")

/** Whether a `features` prop loads lazily: a function, where Features are values. */
export const isLoad = (prop: FeaturesProp): prop is FeatureLoad => Predicate.isFunction(prop)

/**
 * What a Wardic instance is made with (#516, Q8): Features, loads of them, or lists of either, nested
 * (`[domAnimation, () => import("./drag-feature.ts").then((m) => m.drag)]`).
 */
export type InstanceFeaturesProp = Feature | FeatureLoad | ReadonlyArray<InstanceFeaturesProp>

/**
 * A Wardic instance's Features (#516): what its elements and hooks join their section's with, one per
 * provider. Its code is its binding's, which only the binding's `createWardic` imports, so an app with no
 * Wardic instance ships none of it: the spine only calls `own`.
 */
export interface InstanceFeatures {
  /**
   * Its Features in `registry`'s provider, one per provider: those given at once, built on first need,
   * and each load, started on the client the first time it's asked for and built as it arrives, until
   * the provider ends. A server render builds what's given and loads nothing.
   */
  readonly own: (registry: FeatureRegistry, host: InstanceHost) => Own
}

/** What an element's Features come from (#511, #516): those it brings, a Complete element's every one, or a Wardic instance's. */
export interface ElementFeatures {
  readonly brings?: ReadonlyArray<Feature> | undefined
  readonly complete?: boolean | undefined
  readonly instance?: InstanceFeatures | undefined
}

/** No Features. */
export const NONE: Context.Context<never> = Context.empty()

/**
 * A section of the tree's Features (#511): a `WardicProvider`'s, a `LazyWardic`'s, or an element's,
 * each its own joined with its parent's. Each binding makes its sections with its own signals.
 */
export interface FeatureSection {
  /** The services of the Features it has now. Tracked: a lazy one arriving changes it. */
  readonly services: () => Context.Context<never>
  /** Whether a lazy load of its own or a parent's is still on its way: no missing-Feature warning while one is. */
  readonly pending: () => boolean
  /** Whether it, or a section above it, is `strict`: a Complete element under it is an error in development. */
  readonly strict: boolean
}

/** Outside every provider, and above each provider's own: no Features, nothing on its way, not strict. */
export const ROOT: FeatureSection = { services: () => NONE, pending: constFalse, strict: false }

/** What a section takes from its binding: its reactivity, whether it renders on a server, and its owner's cleanup. */
export interface SectionHost {
  readonly reactivity: Reactivity.Reactivity
  readonly server: boolean
  readonly onCleanup: (fn: () => void) => void
}

/**
 * A section under `parent` with `prop`'s Features (#511):
 * - **Given at once**, they're built on first need, the first time an element in it asks (#51: a
 *   provider with no element under it builds nothing); a server render runs their `server` part at
 *   once, as its elements may read what it registers.
 * - **Loaded lazily** (decision 8), the load starts now on the client and they're built as they
 *   arrive, from then on; `pending` until it settles. A failed load is `report`ed, once. A server
 *   render loads nothing: it renders as it would without them.
 *
 * Its services join its own and its parent's, joined again only when either changes.
 */
export const makeSection = (
  parent: FeatureSection,
  registry: FeatureRegistry,
  prop: FeaturesProp | undefined,
  strict: boolean,
  report: (cause: Cause.Cause<unknown>) => void,
  host: SectionHost,
): FeatureSection => {
  const own = ownOf(registry.build, prop, report, host)
  return { ...joinSections(parent, own), strict: strict || parent.strict }
}

/** `parent`'s Features and `own`'s, as a section: `parent`'s `strict`. */
export const joinSections = (parent: FeatureSection, own: Own): FeatureSection => ({ ...joinOwns(parent, own), strict: parent.strict })

/** `a`'s services and `b`'s, joined again only when either changes, and whether either's load is on its way. */
export const joinOwns = (a: Own, b: Own): Own => {
  let last: { readonly a: Context.Context<never>; readonly b: Context.Context<never>; readonly joined: Context.Context<never> } | undefined
  const services = (): Context.Context<never> => {
    const first = a.services()
    const second = b.services()
    if (Predicate.isNotUndefined(last) && last.a === first && last.b === second) return last.joined
    const joined = Context.merge(first, second)
    last = { a: first, b: second, joined }
    return joined
  }
  return { services, pending: () => b.pending() || a.pending() }
}

/** A section's own Features: their services and whether they're on their way. */
export interface Own {
  readonly services: () => Context.Context<never>
  readonly pending: () => boolean
}

const NO_OWN: Own = { services: () => NONE, pending: constFalse }

export const ownOf = (build: Build, prop: FeaturesProp | undefined, report: (cause: Cause.Cause<unknown>) => void, host: SectionHost): Own => {
  if (Predicate.isUndefined(prop)) return NO_OWN
  if (isLoad(prop)) return loaded(build, prop, report, host)
  const features = flatten(prop)
  if (host.server) build(features)
  let built: Context.Context<never> | undefined
  return {
    services: () =>
      UndefinedOr.match(built, {
        onDefined: identity,
        onUndefined: () => {
          built = build(features)
          return built
        },
      }),
    pending: constFalse,
  }
}

/** What builds Features: a registry's `build`. */
export type Build = (features: ReadonlyArray<Feature>) => Context.Context<never>

/** Features loaded lazily: none until they arrive, which a trigger tells; on the client only. */
const loaded = (build: Build, load: FeatureLoad, report: (cause: Cause.Cause<unknown>) => void, host: SectionHost): Own => {
  if (host.server) return NO_OWN
  const changed = host.reactivity.trigger()
  let services = NONE
  let pending = true
  let live = true
  host.onCleanup(() => {
    live = false
  })
  load().then(
    (features) => {
      if (!live) return
      services = build(flatten(features))
      pending = false
      changed.notify()
    },
    (error: unknown) => {
      if (!live) return
      pending = false
      changed.notify()
      report(Cause.die(error))
    },
  )
  return {
    services: () => {
      changed.track()
      return services
    },
    pending: () => {
      changed.track()
      return pending
    },
  }
}

/**
 * A provider's Features: each built once, on first need, and every list it's asked for joined once.
 * `build` is synchronous; a Feature's Layer that can't build at once is a defect.
 */
export interface FeatureRegistry {
  /** The services of `features`, each Feature built the first time it's asked for. */
  readonly build: (features: ReadonlyArray<Feature>) => Context.Context<never>
  /** A section of exactly `features`, nothing on its way: one per list, a Complete element's (#511). */
  readonly section: (features: ReadonlyArray<Feature>) => FeatureSection
  /**
   * The services of every Feature built so far, whichever section asked: what a part of the provider
   * that brings no Feature works with when one is there (the projection system, for a presence).
   */
  readonly built: () => Context.Context<never>
  /**
   * Logs `message` at Warning the first time `feature` is named: development's word on a missing Feature.
   * With `code`, reports it as that coded diagnostic instead (`Diagnostic.report`, solid-next).
   */
  readonly warnOnce: (feature: string, message: string, code?: Diagnostic.Code) => void
  /** Runs `end` as the provider ends, before its Features: what a Wardic instance's loads stop by (#516). */
  readonly onEnd: (end: () => void) => void
  /** Ends every Feature built, the provider's runtime after (a Feature's Layer may stand on it). */
  readonly dispose: () => Promise<void>
}

/**
 * What a Wardic instance's Features take from the binding asking for them (#516): a section's host but
 * its cleanup, which is its provider's (`FeatureRegistry.onEnd`), and what reports a failed load.
 */
export interface InstanceHost extends Omit<SectionHost, "onCleanup"> {
  readonly report: (cause: Cause.Cause<unknown>) => void
}

/**
 * A registry's sections of exactly a list, one per list; what runs as it ends (`onEnd`, run by `end`);
 * and its warnings, one per Feature.
 */
const sectionsAndWarnings = (build: Build, warn: (message: string, code: Diagnostic.Code | undefined) => void) => {
  const sections = new WeakMap<ReadonlyArray<Feature>, FeatureSection>()
  const ends: Array<() => void> = []
  const warned = new Set<string>()
  return {
    onEnd: (end: () => void): void => {
      ends.push(end)
    },
    end: (): void => Arr.forEach(ends.splice(0), (end) => end()),
    section: (features: ReadonlyArray<Feature>): FeatureSection =>
      UndefinedOr.match(sections.get(features), {
        onDefined: identity,
        onUndefined: () => {
          const services = build(features)
          const section: FeatureSection = { services: () => services, pending: constFalse, strict: false }
          sections.set(features, section)
          return section
        },
      }),
    warnOnce: (feature: string, message: string, code?: Diagnostic.Code): void => {
      if (warned.has(feature)) return
      warned.add(feature)
      warn(message, code)
    },
  }
}

/**
 * What a client provider hands its projection system (#511): whether reduced motion applies now
 * (ADR-0029), and the app's scale correctors (#443). The `layout` Feature's Layer reads it from the
 * provider's runtime, as the projection system is no longer built with it.
 */
export class ProjectionOptions extends /*#__PURE__*/ Context.Service<ProjectionOptions, ProjectionSystem.Options>()("@wardic/dom/unstable/ProjectionOptions") {}

/** What a provider's runtime holds: its Environment, and its flush gate and projection options over it. */
// #672: out of solid's runtime.ts, with the Features that build on it.
export type ProviderServices = WardicServices.WardicServices | FlushGate.FlushGate | ProjectionOptions

/** What a provider's Features are built on (#672, Q10): its runtime as a Runner, with the MemoMap they share. */
export type FeatureRuntime = WardicServices.Runner<ProviderServices> & { readonly memoMap: Layer.MemoMap }

/**
 * A client provider's Features (#511): built into `runtime`'s `MemoMap` in a Scope of their own, a child
 * of the runtime's that closes before its Layers do, so a Feature ends before the Environment it stands
 * on. A list asked for again (the Complete element's every Feature) is joined once.
 */
// #618 (decision 4): the Scope was detached, closed by `dispose` before the runtime's, and a failing
// Feature finalizer skipped the runtime's disposal. A child forked after `ManagedRuntime.make`'s own
// closes first in its Scope's reverse order. #672 (Q10): it runs on a Runner with its MemoMap, and its
// binding disposes the runtime (`dispose`), so a Feature reads no binding's runtime type.
export const clientRegistry = (runtime: FeatureRuntime, dispose: () => Promise<void>): FeatureRegistry => {
  const scope = OwnerScope.open(runtime)
  const built = new Map<Feature, Context.Context<never>>()
  const lists = new WeakMap<ReadonlyArray<Feature>, Context.Context<never>>()
  let all = NONE
  const one = (feature: Feature): Context.Context<never> =>
    UndefinedOr.match(built.get(feature), {
      onDefined: (services) => services,
      onUndefined: () => {
        const services = runtime.runSync(Layer.buildWithMemoMap(feature.layer, runtime.memoMap, scope)) as Context.Context<never>
        built.set(feature, services)
        all = Context.merge(all, services)
        return services
      },
    })
  const build = (features: ReadonlyArray<Feature>): Context.Context<never> =>
    UndefinedOr.match(lists.get(features), {
      onDefined: (services) => services,
      onUndefined: () => {
        const services = Arr.reduce(features, NONE, (joined, feature) => Context.merge(joined, one(feature)))
        lists.set(features, services)
        return services
      },
    })
  const { end, ...rest } = sectionsAndWarnings(build, (message, code) => {
    runtime.runFork(UndefinedOr.match(code, { onUndefined: () => Effect.logWarning(message), onDefined: (given) => Diagnostic.report(given, message) }))
  })
  return {
    build,
    built: () => all,
    ...rest,
    dispose: () => {
      end()
      return dispose()
    },
  }
}

/**
 * A server render's Features (ADR-0021): none built, as no runtime is; each one's `server` run once,
 * the first time it's asked for. Disposing disposes the unbuilt runtime (`dispose`), as on unmount.
 */
export const serverRegistry = (dispose: () => Promise<void>): FeatureRegistry => {
  const ran = new Set<Feature>()
  const build = (features: ReadonlyArray<Feature>): Context.Context<never> => {
    Arr.forEach(features, (feature) => {
      if (ran.has(feature)) return
      ran.add(feature)
      UndefinedOr.map(feature.server, (server) => server())
    })
    return NONE
  }
  // A server render says nothing: the client, rendering the same, does.
  const { end, ...rest } = sectionsAndWarnings(build, constVoid)
  return {
    build,
    built: () => NONE,
    ...rest,
    dispose: () => {
      end()
      return dispose()
    },
  }
}

/**
 * The first of `values` that only the `colors` Feature would read as a colour (#511, decision 7): a
 * string naming a wide-gamut space, while no space beyond sRGB's is registered on the page.
 * `undefined` when there's none. Asked of the page, not of an element's Features: culori's spaces are
 * the page's, so one registered by any provider is read by every element (`features/Colors`).
 */
export const unreadColorIn = (values: Readonly<Record<string, unknown>>): string | undefined => {
  if (Color.spacesRegistered()) return undefined
  return Arr.findFirst(Object.values(values), isWideGamut).pipe(Option.getOrUndefined)
}

export { isWideGamut, type TellUnreadColor, UnreadColor }

/**
 * `variableValues` with each rule it makes telling `tell` when an end of a leg is a colour only the
 * `colors` Feature reads, while the page reads none: a Variable value's, written, or read off the page as
 * the leg starts. How a binding gives its element's legs development's word, or asks for the Feature.
 * The check of values as written ({@link unreadColorIn}) can't see a resolved or read one.
 */
// ADR-0067 *Amendment (#1092)*; #1106, any end. Per leg, for a pair the rule takes: the step providing `tell`,
// built once here (compose once, #460), on the Effect the rule built; the rule reads the Reference only for
// an end that tells.
export const tellingUnreadColors = (variableValues: VariableValues.Shape, tell: TellUnreadColor): VariableValues.Shape => {
  const providing = Effect.provideService(UnreadColor, tell)
  return {
    ...variableValues,
    values: (subject) => {
      const rule = variableValues.values(subject)
      return {
        name: rule.name,
        blend: (key, from, to, resolve, next) => Option.map(rule.blend(key, from, to, resolve, next), providing),
      }
    },
  }
}

/**
 * Development's word on a Complete element under a `strict` section (#511, ADR-0067 decision 7,
 * Motion's), naming the binding's `complete` forms and the `slim` ones to use, and `under`, where
 * its `strict` was given: by default Solid 1's, a provider or a `LazyWardic`.
 */
export const strictMessage = (complete: string, slim: string, under: string = "a strict WardicProvider or LazyWardic"): string =>
  `wardic: a Complete element (${complete}) is rendered under ${under}. ` +
  `It brings every Feature's code with it; render the Slim element (${slim}) instead.`

/** What development's word on a missing `layout` Feature names (#511): the props that need it. */
export const LAYOUT_PROPS = "A layout prop (`layout`, `layoutId`, `layoutScroll` or `layoutRoot`)"

/** Whether a config makes its element a projection node: `layout` (or a mode), a `layoutId`, `layoutScroll` or `layoutRoot`. */
export const wantsLayoutNode = (c: WardConfig.WardConfig): boolean =>
  c.layout === true || Predicate.isString(c.layout) || Predicate.isNotUndefined(c.layoutId) || c.layoutScroll === true || c.layoutRoot === true

/**
 * What needs `colors` in development's word, for a colour a leg was told ({@link TellUnreadColor}): a
 * `var()` and what it resolved to, else the colour and its key, written or read off the page.
 */
// #1092's word for a `var()`, as it was; #1106, any end.
export const unreadColorWhat = (key: string, colour: string, written: string): string => {
  if (written !== colour) return `The colour \`${written}\` (resolved to \`${colour}\`)`
  return `The colour \`${colour}\` of \`${key}\``
}

/**
 * Development's word on a missing Feature (#511, ADR-0067 decision 7): what needed it, and `how` to
 * add it: by default a Solid provider's `features`, the Feature imported from the binding's `entry`;
 * a binding with another way (Foldkit's `Wardic.make`) says so. Not a Complete element, which a
 * `strict` section makes an error (#581).
 */
export const missingMessage = (feature: string, what: string, entry: string, how: string = providerHow(feature, entry)): string => `wardic: ${what} needs the \`${feature}\` Feature, ${how}`

/** How a Solid app adds a Feature (the default `how`): a provider's `features`, the Feature imported from `entry`. */
const providerHow = (feature: string, entry: string): string =>
  `which no WardicProvider or LazyWardic above this element has. ` +
  `Add it: \`import { ${feature} } from "${entry}"\`, then \`<WardicProvider features={[${feature}]}>\` or \`<LazyWardic features={[${feature}]}>\`.`
