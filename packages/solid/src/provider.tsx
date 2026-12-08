/**
 * A Wardic scope for Solid 2 (`@wardic/solid`, #209): one Effect runtime for a subtree, as the Solid 1
 * binding's provider (`../../provider.tsx`), over the same runtime and services (`../../runtime.ts`).
 * `<WardicProvider>` is a utility over the hooks' `createWardicScope` now (probe: behaviour-runes, the
 * scopes round's Q45), which makes one with `scopeOf`. What Solid 2 changes:
 *
 * - **No `batch`.** Solid 2 batches every update on a microtask, and a read lags its setter until
 *   then. The flush gate needs a frame's Starting-style switches to have reached the elements
 *   before it commits (ADR-0034), so it gets `flush(apply)`: the switches set their signals in a
 *   synchronous flush scope, drained as it returns, with no microtask scheduled for them (#257
 *   item 12). The gate runs them from its frame flush, outside any owner, where Solid 2 lets a
 *   signal be written.
 * - **A context value is its own provider** (`<WardicContext value={…}>`).
 * - **`onSettled`** opens the Hydration hold where Solid 1 had `onMount` (`onSettledClientOnly`: a
 *   server starts nothing, so it takes no hydration id).
 * - **Appear animations' `<style>` goes through the head registry** (`useHead`, #209 PR 4a) where
 *   Solid 1 had `useAssets`. Registered on the server only, in its function form, which the server
 *   reads when it writes the head, once the shell has rendered: every element is entered then, with
 *   its timing. A client never registers it, and leaves the server's in the head. A late chunk's
 *   elements register their own, which streams with the chunk as a head patch (`ward.tsx`).
 *
 * @module
 */
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { constFalse, constUndefined } from "effect/Function"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as DefaultTransition from "@wardic/core/DefaultTransition"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import type * as Renderer from "@wardic/core/Renderer"
import type * as FlushGate from "@wardic/dom/FlushGate"
import type * as ProjectionSystem from "@wardic/dom/ProjectionSystem"
import * as Style from "@wardic/dom/Style"
import { type HeadTag, isServer, type JSX, useHead } from "@solidjs/web"
import { DEV, flush, getOwner, isHydrating, onCleanup, onSettled, runWithOwner, untrack, useContext } from "solid-js"
import { WardicContext } from "./wardic-context.ts"
import * as Context from "effect/Context"
import * as Report from "@wardic/dom/Report"
import * as Feature from "@wardic/dom/unstable/Feature"
import { sectionUnder } from "./feature-section.ts"
import * as AppearAnimations from "@wardic/dom/unstable/AppearAnimations"
import {
  animateLayoutOf,
  clientContext,
  fromContext,
  interrupted,
  prepareIdle,
  reducedMotionSettingWith,
  reducedMotionWith,
  reported,
  serverContext,
  type WardicContextValue,
  type WardicEnv,
  type WardicRuntime,
  type WardicServices,
  whenIdle,
} from "./runtime.ts"
import type * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import { WAITING_ENV_FIX, WAITING_ENV_LINE } from "./messages.ts"
import { misuse, reporterLayer } from "./diagnostics.ts"
import { warnWithoutSpans } from "./spans-check.ts"
import { onSettledClientOnly, reactivityIn, untracked } from "./solid-reactivity.ts"
import { useWardicConfig } from "./wardic-config.tsx"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import * as Instant from "@wardic/dom/unstable/Instant"
import type * as WardConfig from "@wardic/dom/unstable/WardConfig"

/** A frame's Starting-style switches, applied and drained before the gate commits (ADR-0034): Solid 2's `batch`. */
const applyAndFlush = (apply: () => void): void => {
  flush(apply)
}

/**
 * The page's own context (probe: hooks-first): what `setupWardic` gives, read where no provider is
 * above. `undefined` until an app calls it, so an app that doesn't keeps today's errors.
 */
// Module state (#460, Q7): the page's setup, one a page; a server's read gives each render its own.
let pageContext: () => WardicContextValue | undefined = constUndefined

/** Sets what a hook reads with no provider above it (probe: hooks-first, `hooks/setup.ts`). Internal. */
export const setPageContext = (read: () => WardicContextValue | undefined): void => {
  pageContext = read
}

/** The nearest provider's value, else the page's own (probe: hooks-first); `undefined` with neither. */
const contextValue = (): WardicContextValue | undefined => {
  const given = useContext(WardicContext)
  if (Predicate.isNotNull(given)) return given
  return pageContext()
}

/**
 * How Solid 2's error for a read with neither a provider nor a page ends: in development, the fix, the
 * page its hooks set up needing no provider (the skill grill's Q19); in a production build, the line
 * alone, as `messages.ts`'s are, so a bundle drops the fix it never names (the size step after step 2).
 */
const pageEnding = (): string => {
  if (DEV) return ": render the component that calls it inside one, or set the page up for it with no provider: importing `@wardic/solid/hooks` does, with `DomLive`, and `setupWard({ env })` gives it your own."
  return "."
}

/** `pick` off the nearest provider's value, else the page's, or the coded error naming `name`, ending on Solid 2's ending. */
const fromScope = <A,>(name: string, pick: (value: WardicContextValue) => A): A => fromContext(contextValue(), name, pick, pageEnding(), misuse)

/**
 * What a client provider fails with when its `env` waits as it builds (#746, ADR-0067 *Amendment
 * (#746)*, decision 7): the fix in development, under Solid's `DEV`, and one line in a production
 * build. A server render always gives the fix: Solid 1's server build has no `DEV`, and a client build
 * drops the server's branch.
 */
const waitingEnvMessage = (): string => {
  if (DEV) return WAITING_ENV_FIX
  return WAITING_ENV_LINE
}

/**
 * `env`, with the binding's diagnostics reporter under it (solid-next): what core and dom report goes
 * on Solid's channel, as the binding's own does, unless `env` gives a reporter of its own. Here, not in
 * the runtime Solid 1's binding shares, which has no Solid 2 channel to report to.
 */
const reportingIn = (env: WardicEnv): WardicEnv => Layer.merge(reporterLayer, env)

/**
 * A provider's context: a server render's, inert, or the client's. Decided by a plain `if`: a client
 * build folds `isServer` and drops the server render's code, where `Bool.match` kept it (#518: 8.4 KB
 * gzipped in every Solid 2 app). `env` and `appear` are read once, as the provider's docs say.
 */
const contextOf = (given: ScopeProps): WardicContextValue => {
  if (isServer) {
    const appear = serverAppearOf(given.appear, given.reducedMotion, given.nonce)
    registerNoscript(given.noscript, given.nonce)
    return serverContext(reportingIn(given.env), WAITING_ENV_FIX, appear, () => untrack(() => given.reducedMotion), given.noscript, misuse)
  }
  return clientContext(
    reportingIn(given.env),
    waitingEnvMessage(),
    applyAndFlush,
    () => untrack(() => given.reducedMotion),
    // The provider's setting, tracked too: `createReducedMotionConfig` reads it where it tracks (#584).
    () => given.reducedMotion,
    untrack(() => given.scaleCorrectors),
    untrack(() => given.noscript),
    misuse,
  )
}

/**
 * What a Wardic scope is made of (`<WardicProvider>`'s props, without its children; probe: behaviour-runes,
 * the scopes round's Q45): its Environment, its Features and its settings. Internal: the hooks'
 * `createWardicScope` takes them, and a page's setup.
 */
export interface ScopeProps {
  /**
   * The Environment Wardic runs in: `DomLive` in a browser, from `@wardic/dom`, with Effect's own Layers merged beside it, and
   * `WardicSpans` for Wardic's spans. Read once, and built at once: a Layer that waits as it builds fails it.
   */
  readonly env: WardicEnv
  /**
   * How animations honour the visitor's reduced-motion setting: `"user"` follows it (the default),
   * `"always"` reduces motion, `"never"` doesn't. Under it, what moves or resizes jumps to where it's
   * going, and the rest, such as opacity, still animates. A `WardicConfig` sets it for a subtree.
   */
  readonly reducedMotion?: ReducedMotion.Config | undefined
  /**
   * On a server-rendered page, entrances play from the first paint, before the JavaScript has loaded
   * (the default, `true`). `false` makes them wait for the JavaScript; `"explain"` plays them, and
   * logs on the server why each element that can't play waits.
   */
  readonly appear?: boolean | "explain" | undefined
  /**
   * The nonce your page's Content Security Policy gives inline styles: the `<style>` a server render
   * writes for its entrances carries it, a streamed chunk's too. Motion's `MotionConfig` `nonce`.
   */
  readonly nonce?: string | undefined
  /**
   * What a server-rendered page shows without JavaScript: each element's starting look (`"starting"`,
   * the default), or what your CSS gives it (`"css"`), so a switch's thumb follows its checkbox's
   * `:checked` style. With JavaScript, the page is the same either way. Read once.
   */
  readonly noscript?: Style.Noscript | undefined
  /**
   * Your own corrections of a value a layout animation's scale would distort, by the key each corrects:
   * Motion's `addScaleCorrector`, given here. Read once.
   */
  readonly scaleCorrectors?: Readonly<Record<string, WardConfig.WardicScaleCorrector>> | undefined
  /**
   * The Features every `w.*` element under it has: at once (`[domAnimation]`), or loaded with a
   * function (`() => import("./features").then((m) => m.drag)`). Read once.
   */
  readonly features?: Feature.FeaturesProp | undefined
  /** In development, a `wardic.*` element under it throws, so every element ships only its Features. */
  readonly strict?: boolean | undefined
}

/**
 * A Wardic scope (probe: behaviour-runes, the scopes round's Q45): today's `<WardicProvider>`'s body,
 * made where it's called, and its `within`, which renders what it builds under it as that provider
 * rendered its children. Internal: the hooks' `createWardicScope`.
 */
// As the Solid 1 binding's provider: one runtime made once from `env` (#51: built on first need),
// disposed with its owner, inert during a server render (ADR-0021). reducedMotion is read as each
// animation starts (ADR-0029), a WardicConfig's over it (#434); appear (ADR-0044, #585) on the server once.
export const scopeOf = (props: ScopeProps): ((build: () => JSX.Element) => JSX.Element) => {
  const value = contextOf(props)
  // Disposing the runtime closes its Scope: the projection system, then the gate (#132). Its
  // disposal rejects first, ending every `animateLayout` still waiting: their flights won't end (#257).
  let abort = constUndefined as (reason: DOMException) => void
  const disposed = new Promise<never>((_, reject) => {
    abort = reject
  })
  // Each waiting call races it and handles it; with none, it's handled here.
  disposed.catch(constUndefined)
  disposals.set(value, disposed)
  onCleanup(() => {
    abort(new DOMException("The WardicProvider, or Wardic scope, was disposed before its layout animations ended.", "AbortError"))
    // Its Features end first, then the runtime they stand on (#511).
    void value.features.dispose()
  })
  const section = sectionOf(value, Feature.ROOT, props)
  sections.set(value, section)
  // Built at the browser's idle time, after this render (#535): what a first element would build, so an
  // element mounted after pays none of it. One mounted before then builds it itself, as before. Asked
  // for here, with no computation of the provider's own (an `onSettled`'s would shift a hydration's
  // owners from the server's), and on the client alone.
  if (!isServer) {
    onCleanup(
      whenIdle(() => {
        prepareIdle(value, section)
        // A tracer that reads no Wardic span, development's word (#746).
        if (DEV) warnWithoutSpans(value.runtime)
      }),
    )
  }
  // What it builds read in JSX, where it tracks, as the provider's children were.
  return (build) => <WardicContext value={value}>{build()}</WardicContext>
}

/**
 * Each provider's own section (#511): its Features, the first section of its tree. Kept beside its
 * context value, not in a context of its own, so a provider renders one context, as before.
 */
// Module state (#460, Q7): each provider's root section, held weakly by its context value.
const sections = new WeakMap<WardicContextValue, Feature.FeatureSection>()

/**
 * The section an element is in (#511): its provider's own, or its page's; outside both, none. Internal.
 * `<LazyWardic>`'s sections between went with it (probe: behaviour-runes, deleted after the scopes round).
 */
export function useFeatureSection(): Feature.FeatureSection {
  return UndefinedOr.match(contextValue(), { onUndefined: () => Feature.ROOT, onDefined: (value) => UndefinedOr.getOrThrow(sections.get(value)) })
}

/**
 * The section `props` make under `parent` (#511), on `value`'s registry: a failed lazy load reported
 * as a fiber's failure is (ADR-0030, decision 4).
 */
const sectionOf = (
  value: WardicContextValue,
  parent: Feature.FeatureSection,
  props: { readonly features?: Feature.FeaturesProp | undefined; readonly strict?: boolean | undefined },
): Feature.FeatureSection =>
  sectionUnder(parent, value.features, untrack(() => props.features), untrack(() => props.strict) === true, (cause) => {
    value.runtime.runFork(Report.failure("wardic.features: a lazy load of Features failed", cause))
  })

/**
 * Where Solid 2 gives `strict`, for development's word on a Complete element under it: the page's settings
 * (`setupWard` or `makeWard`), a `createWardicScope`, or a `<WardicProvider strict>`. dom's own words name
 * Solid 1's, a provider or a `LazyWardic`, which Solid 2 no longer has (probe: behaviour-runes).
 */
const STRICT_UNDER = "a strict page, Wardic scope or WardicProvider"

/**
 * The Features an element has (#511): its section's, and those it brings, a Complete element's every
 * one (`brings`), built at once. A Complete element under a `strict` section is an error in
 * development. Internal.
 */
export function useElementFeatures(internal: Feature.ElementFeatures): Feature.FeatureSection {
  const { brings, instance } = internal
  const complete = internal.complete === true
  const section = useFeatureSection()
  if (DEV && complete && section.strict) throw misuse("WARDIC_COMPLETE_UNDER_STRICT", Feature.strictMessage("wardic.*, wardic.create, ward()", "w.*, w.create, w.ward()", STRICT_UNDER))
  // A Wardic instance's element (#516): its instance's Features, given at once or loaded, beside its section's;
  // and what it brings besides, a hooks Reorder row's (the Reorder round's RF3), where it brings any.
  if (Predicate.isNotUndefined(instance)) return broughtBeside(Feature.joinSections(section, useInstanceFeatures(instance)), brings)
  if (Predicate.isUndefined(brings)) return section
  // A Complete element has every Feature, whatever its section has: one section per provider.
  if (complete) return useFeatureRegistry().section(brings)
  return broughtBeside(section, brings)
}

/** `section`, with what an element `brings` built beside it: as it is, where it brings none. */
const broughtBeside = (section: Feature.FeatureSection, brings: ReadonlyArray<Feature.Feature> | undefined): Feature.FeatureSection => {
  if (Predicate.isUndefined(brings)) return section
  const own = useFeatureRegistry().build(brings)
  return Feature.joinSections(section, { services: () => own, pending: constFalse })
}

/**
 * A Wardic instance's Features in this provider (#516), one per instance (`InstanceFeatures.own`): what's
 * given built on first need, each load started the first time it's asked for, on the client. Internal.
 */
export function useInstanceFeatures(instance: Feature.InstanceFeatures): Feature.Own {
  return fromScope("makeWard", (value) =>
    instance.own(value.features, {
      reactivity: reactivityIn(getOwner()),
      server: isServer,
      report: (cause) => {
        value.runtime.runFork(Report.failure("wardic.makeWard: a lazy load of Features failed", cause))
      },
    }),
  )
}

/**
 * A Wardic instance's Features brought by one of its hooks (#516, Q13): in a provider, what's given is
 * built and its loads start, as at its first element's mount, so its layout hooks bring `layout`.
 * Outside one, nothing. Internal.
 */
export function useInstanceBrought(instance: Feature.InstanceFeatures): void {
  if (Predicate.isUndefined(contextValue())) return
  const own = useInstanceFeatures(instance)
  untrack(() => own.services())
}

/** The provider's Features (#511). Internal. */
export function useFeatureRegistry(): Feature.FeatureRegistry {
  return fromScope("useFeatureRegistry", (value) => value.features)
}

/**
 * The services of `features`, which a hook or component brings (#511, decision 12) whatever its
 * section has: built the first time they're read, on the client. `features` is a list the caller keeps,
 * so its provider joins it once. Internal.
 */
export function useBrought(features: ReadonlyArray<Feature.Feature>): () => Context.Context<never> {
  const registry = useFeatureRegistry()
  return () => registry.build(features)
}

/** Each client provider's disposal (#257): a promise that rejects with an `AbortError` then. */
// Module state (#460, Q7): each provider's disposal, held weakly by its context value.
const disposals = new WeakMap<WardicContextValue, Promise<never>>()

/**
 * A page's context for `setupWardic` (probe: hooks-first): what a provider builds from the same
 * props, with its root section, and a disposal that never comes, since it lives as long as the page.
 * A server render's has its Appear animations with no `<style>` registered for them: a provider
 * registers its own where it renders, at the shell, and a page with none has no such place, so
 * `setupWardic` registers it itself (`hooks/setup.ts`). Internal.
 */
export const pageContextOf = (props: ScopeProps): WardicContextValue => {
  const value = pageValueOf(props)
  disposals.set(value, new Promise<never>(constUndefined))
  sections.set(value, sectionOf(value, Feature.ROOT, props))
  return value
}

/** {@link pageContextOf}'s value: a plain `if`, so a client build drops the server's half (#518). */
const pageValueOf = (props: ScopeProps): WardicContextValue => {
  // eslint-disable-next-line solid/reactivity -- a server renders once: its props read as its context is made
  if (isServer) return serverContext(reportingIn(props.env), WAITING_ENV_FIX, AppearAnimations.serverAppearUnder(props.appear, props.reducedMotion, props.nonce), () => untrack(() => props.reducedMotion), props.noscript, misuse)
  return contextOf(props)
}

/**
 * A server render's Appear animations (#48, ADR-0044), with the head's `<style>` registered for
 * them, or `undefined` with `appear={false}`. Each element takes a slot as it renders; the head
 * gets every rule and timing once the shell has rendered.
 */
const serverAppearOf = (appear: boolean | "explain" | undefined, reducedMotion: ReducedMotion.Config | undefined, nonce: string | undefined): AppearAnimations.ServerAppear | undefined => {
  const state = AppearAnimations.serverAppearUnder(appear, reducedMotion, nonce)
  UndefinedOr.map(state, (made) => useHead(appearStyle(() => made.css(), nonce)))
  return state
}

/**
 * The head tags for an Appear `<style>` whose CSS `css` gives, in `useHead`'s function form: read
 * when the server writes the head, and once, so a second read can't find it written already. No
 * tag when there's none to write. With a `nonce` (#618, P1), the tag carries it. Internal: the
 * provider's, and a late chunk's (`ward.tsx`).
 */
export const appearStyle = (css: () => string, nonce: string | undefined): (() => Array<HeadTag>) => {
  let tags: Array<HeadTag> | undefined
  return () => {
    if (Predicate.isUndefined(tags)) tags = styleTags("data-wardic-appear", css(), nonce)
    return tags
  }
}

/**
 * A `<style>` head tag carrying `attribute` and `css`, with the `nonce` when there's one: an Appear rules', or
 * the `noscript` rule's (#1111), which is `key`ed. None for no CSS.
 */
const styleTags = (attribute: string, css: string, nonce: string | undefined, key?: string): Array<HeadTag> => {
  if (css === "") return []
  const props = { [attribute]: "", ...UndefinedOr.match(nonce, { onUndefined: () => ({}), onDefined: (given) => ({ nonce: given }) }), children: css }
  if (Predicate.isUndefined(key)) return [{ tag: "style", props }]
  return [{ tag: "style", key, props }]
}

/**
 * The head tag for a page's `noscript: "css"` (#1111): its rule, with the `nonce` when there's one, keyed so a
 * second scope's or ward's registration gives the same tag and the head keeps one. None for the default.
 * Internal: the provider's, and a page's (`hooks/setup.ts`).
 */
export const noscriptTags = (noscript: Style.Noscript | undefined, nonce: string | undefined): Array<HeadTag> => {
  if (noscript !== "css") return []
  return styleTags(Style.NOSCRIPT_ATTRIBUTE, Style.NOSCRIPT_RULE, nonce, Style.NOSCRIPT_ATTRIBUTE)
}

/** The head's `noscript` tag registered on a server (#1111), where a scope is made: nothing for the default. */
const registerNoscript = (noscript: Style.Noscript | undefined, nonce: string | undefined): void => {
  const tags = noscriptTags(noscript, nonce)
  if (tags.length > 0) useHead(tags)
}

/** A server render's Appear animations; `undefined` on the client, or with `appear={false}`. Internal. */
export function useWardicAppear(): AppearAnimations.ServerAppear | undefined {
  return UndefinedOr.match(contextValue(), { onUndefined: constUndefined, onDefined: (value) => value.appear })
}

/**
 * The page's `noscript` (#1111): what a server writes each Starting style for, and a hydrating client
 * renders the same. `undefined` outside a provider and a page's setup, or for the default. Internal.
 */
export function useWardicNoscript(): Style.Noscript | undefined {
  return UndefinedOr.match(contextValue(), { onUndefined: constUndefined, onDefined: (value) => value.noscript })
}

/**
 * The nearest `WardicProvider`'s Effect runtime, for running Effect code on Wardic's services: its
 * clock, frame loop, renderer, probe and the rest. Throws outside a provider. During a server render
 * it isn't built: hold it, but run on it only once the element has mounted.
 *
 * @example
 * const runtime = useWardicRuntime()
 * onSettled(() => {
 *   runtime.runFork(Effect.log("mounted"))
 * })
 * @see https://wardic.dev/reference/solid/advanced/runtime
 */
// ADR-0021: a server builds no runtime, and DomLive refuses with its client-only error.
export function useWardicRuntime(): WardicRuntime {
  return fromScope("useWardicRuntime", (value) => value.runtime)
}

/** The nearest provider's runtime, or none outside one: where a transform's failure is reported (#979). */
export function useProvidedRuntime(): WardicRuntime | undefined {
  return UndefinedOr.map(contextValue(), (value) => value.runtime)
}

/**
 * The nearest `WardicProvider`'s flush gate: what a binding registers its elements with, and writes
 * their values into, committed once a frame. For building an element of your own on Wardic's
 * rendering. Throws outside a provider; during a server render it's an inert gate that does nothing.
 *
 * @see https://wardic.dev/reference/solid/advanced/flush-gate
 */
// ADR-0006; inert on a server (ADR-0021, decision 9).
export function useWardicGate(): FlushGate.Shape {
  return fromScope("useWardicGate", (value) => value.gate)
}

/** The Environment's Renderer (ADR-0003), read once by the provider: what an element and a presence project and commit through. Internal. */
export function useWardicRenderer(): Renderer.Renderer["Service"] {
  return fromScope("useWardicRenderer", (value) => value.renderer)
}

/** The Environment's Positional keys (ADR-0036): which keys reduced motion Snaps. Internal. */
export function useWardicPositionalKeys(): ReducedMotion.PositionalKeys["Service"] {
  return fromScope("useWardicPositionalKeys", (value) => value.positionalKeys)
}

/**
 * The Environment's reads of its Subjects' values (#672): its own values, Measured pairs and Variable
 * values, each `undefined` when it gives none (dom's `ElementSetup.valueReadsOf` fills them with the
 * DOM's). Internal.
 */
export function useWardicValueReads(): ElementSetup.ValueReads {
  return fromScope("useWardicValueReads", (value) => value.valueReads)
}

/** The Environment's Default transition (ADR-0051): what a key with no transition of its own runs on. Internal. */
export function useWardicDefaultTransition(): DefaultTransition.DefaultTransition["Service"] {
  return fromScope("useWardicDefaultTransition", (value) => value.defaultTransition)
}

/**
 * Whether reduced motion applies now (ADR-0029): the nearest `WardicConfig`'s `reducedMotion` (#434),
 * else the provider's, and the user's preference; always `false` during a server render. Internal.
 */
// Untracked: read as each animation starts, an exit's in its presence's effect apply among them, where
// a config's `reducedMotion={signal()}` was Solid 2's STRICT_READ_UNTRACKED.
export function useWardicReducedMotion(own?: WardicConfigValue.WardicConfigValue): () => boolean {
  const config = configHere(own)
  return fromScope("useWardicReducedMotion", (value) => untracked(reducedMotionWith(value, config)))
}

/** A ward's own config settings where it gives them (probe: behaviour-runes), else the nearest `WardicConfig`'s. */
const configHere = (own: WardicConfigValue.WardicConfigValue | undefined): WardicConfigValue.WardicConfigValue | undefined => {
  if (Predicate.isNotUndefined(own)) return own
  return useWardicConfig()
}

/**
 * Whether the elements here skip their animations now (#468): the nearest `WardicConfig`'s
 * `skipAnimations`, or the provider's Instant change while one runs (#443). Read when each starts.
 * Internal.
 */
// Untracked, as `useWardicReducedMotion`: a config's `skipAnimations={signal()}` is read as each starts.
export function useWardicSkipAnimations(own?: WardicConfigValue.WardicConfigValue): () => boolean {
  const config = WardicConfigValue.skipAnimationsOf(configHere(own))
  const value = contextValue()
  if (Predicate.isUndefined(value)) return untracked(config)
  const instant = value.instant
  return untracked(() => Bool.or(instant.active(), config()))
}

/**
 * Makes a layout change land at once: `start(fn)` runs `fn`, and every layout element goes straight
 * to its new box, a running layout animation ending there too. The change's other animations run as
 * ever. `start()` with no function does the same for a change made later in the task. Motion's
 * `useInstantLayoutTransition`. On a server it runs `fn`.
 *
 * @example
 * const start = createInstantLayoutTransition()
 * start(() => setOrder(sorted()))
 * @see https://wardic.dev/reference/solid/layout/create-instant-layout-transition
 */
// #443, as Solid 1's: an Instant change of the layout, the projection system's `instant`.
export function createInstantLayoutTransition(): (fn?: () => void) => void {
  return fromScope("createInstantLayoutTransition", (value) => Instant.instantLayoutOf(() => value.projection))
}

/**
 * Makes a change land at once, with no animation: `start(fn)` runs `fn`, and its layout change and
 * every animation that starts until two frames after the call land where they're going. A later call
 * extends it, and `start.end()` ends it now. For a change that shouldn't animate: a reset, a jump to
 * a route. Motion's `useInstantTransition`.
 *
 * @example
 * const start = createInstantTransition()
 * <button onClick={() => start(() => setOpen(all))}>Open all</button>
 * @see https://wardic.dev/reference/solid/layout/create-instant-transition
 */
// #443, as Solid 1's: an Instant change, each animation it covers a Skipped animation (#468).
export function createInstantTransition(): Instant.InstantTransition {
  return fromScope("createInstantTransition", (value) => Instant.instantTransitionOf(() => value.projection, () => value.instant))
}

/**
 * Starts layout animations afresh: `reset()` ends every running layout animation where the layout puts
 * its element, lets go of every leaving `layoutId` element, and has the next measure take every box as
 * it is, animating none. For a change that replaces the page wholesale. Motion's `useResetProjection`.
 * On a server it does nothing.
 *
 * @example
 * const reset = createResetProjection()
 * const openWorkspace = (id: string) => {
 *   reset()
 *   setWorkspace(id)
 * }
 * @see https://wardic.dev/reference/solid/layout/create-reset-projection
 */
// #443, as Solid 1's: a Projection reset, the projection system's `reset`: leavers and Switch seeds dropped.
export function createResetProjection(): () => void {
  return fromScope("createResetProjection", (value) => Instant.resetOf(() => value.projection))
}

/**
 * The reduced-motion setting that applies here (#443): the nearest `WardicConfig`'s `reducedMotion`,
 * else the provider's, else `"user"`, each tracked (#584). Internal.
 */
export function useWardicReducedMotionSetting(): () => ReducedMotion.Config {
  const config = useWardicConfig()
  return fromScope("useWardicReducedMotionSetting", (value) => reducedMotionSettingWith(value, config))
}

/**
 * `read` of the nearest provider's context value, named `name` in the error outside one: for a hook in
 * a module of its own (#548), such as `useWardicProjection`, which brings `layout`.
 */
export const fromWardicContext = <A,>(name: string, read: (value: WardicContextValue) => A): A => fromScope(name, read)

/**
 * The provider's projection system once its `layout` Feature is built (#511), read as it's needed;
 * `undefined` until then, and during a server render. For what brings no `layout` and works with the
 * layout elements that are there: an element registering its values, a presence. Internal.
 */
export function useBuiltProjection(): () => ProjectionSystem.Shape | undefined {
  return fromScope("useBuiltProjection", (value) => () => value.projection)
}

/**
 * `useAnimateLayout()`'s function: `animateLayout(fn)` runs `fn` at once, a throw from it thrown here,
 * and animates the layout change it makes. Its promise resolves with what `fn` returns once every
 * layout animation the change started has ended, however each ended; calls in one task resolve
 * together. It rejects with an `AbortError` if the provider goes first. On a server, `fn` just runs.
 */
// #4, ADR-0038; #257, ADR-0046: a Declared layout change, its promise replacing ADR-0039's `onSettled`.
export type AnimateLayout = <A>(fn: () => A) => Promise<Awaited<A>>

/**
 * Animates a layout change you make: `animateLayout(fn)` runs `fn`, and every layout element animates
 * from where it was at the call to where the change puts it. For a change nothing else sees, such as a
 * keyed `<For>` reordered or a plain element's class changed. A write Solid holds, inside an `action`
 * or beside a write that starts async work, animates once it lands. Its promise resolves with what
 * `fn` returns once the animations it started have ended. Only what `fn` changes synchronously
 * animates. Throws outside a `WardicProvider`.
 *
 * @example
 * const animateLayout = useAnimateLayout()
 * const shuffle = () => animateLayout(() => setItems(shuffled(items())))
 * @see https://wardic.dev/reference/solid/layout/use-animate-layout
 */
export function useAnimateLayout(): AnimateLayout {
  const value = contextValue()
  const declare = animateLayoutOf(value, pageEnding(), misuse)
  const disposed = UndefinedOr.match(value, { onUndefined: constUndefined, onDefined: (v) => disposals.get(v) })
  return <A,>(fn: () => A): Promise<Awaited<A>> => {
    // A server render has nothing to animate, and never settles.
    if (isServer) return Promise.resolve(declare(fn)) as Promise<Awaited<A>>
    let settle = constUndefined as () => void
    const settled = new Promise<void>((resolve) => {
      settle = resolve
    })
    // A throw from `fn` is thrown here: `settled` is just dropped, unsettled.
    const result = declare(fn)
    // Once what the call is part of has settled, a pass from the boxes the last one kept: it folds into
    // the call's own when nothing was held, and measures a write Solid 2 held (inside an action, or in
    // the frame of a write that started async work) once it lands. The promise waits for that pass's
    // animations (#618, decision 13). Unowned, so it runs once whatever the caller's owner does: an
    // owner disposed first would drop it, and the promise with it.
    runWithOwner(null, () =>
      onSettled(() => {
        declare(constUndefined, { from: "lastPass", onSettled: () => settle() })
      }),
    )
    const waiting = UndefinedOr.match(disposed, { onUndefined: () => settled, onDefined: (gone) => Promise.race([settled, gone]) })
    return waiting.then(() => result) as Promise<Awaited<A>>
  }
}

/**
 * Runs `effect` on `runtime`, and interrupts it as the current owner is cleaned up, its Scope closed
 * with it. Returns its fiber. A failure is logged and reported to the Environment's error reporters;
 * an interruption is neither. On a server it starts nothing, and while hydrating it starts once its owner has settled.
 * Call it within a Solid owner.
 *
 * @example
 * runScoped(runtime, Stream.runForEach(ticks, (t) => Effect.sync(() => setTick(t))))
 * @see https://wardic.dev/reference/solid/advanced/runtime
 */
// ADR-0006: the per-element fiber lifecycle; a failure is `wardic.runScoped: a fiber failed`
// (ADR-0030, decision 4); the Hydration hold (ADR-0021 decisions 8 and 9).
export function runScoped<A, E>(runtime: WardicRuntime, effect: Effect.Effect<A, E, WardicServices>): Fiber.Fiber<A, E> {
  if (isServer) return interrupted<A, E>()
  const run = reported(effect)
  if (isHydrating()) {
    const latch = Latch.makeUnsafe(false)
    const held = runtime.runFork(Effect.andThen(latch.await, run))
    onSettledClientOnly(() => {
      latch.openUnsafe()
    })
    onCleanup(() => held.interruptUnsafe())
    return held
  }
  const fiber = runtime.runFork(run)
  // Interrupted where the cleanup runs, nothing waiting on its end, as `runCallback`'s interruptor
  // does: a forked `Fiber.interrupt` was a fiber of its own for each (#618, L2).
  onCleanup(() => fiber.interruptUnsafe())
  return fiber
}

/**
 * Runs the Effect `effectThunk` makes on the provider's runtime, as `runScoped` does, until the
 * current owner is cleaned up. The thunk is called once; not on a server. Returns its fiber.
 *
 * @example
 * useWardicFiber(() => Stream.runForEach(ticks, (t) => Effect.sync(() => setTick(t))))
 * @see https://wardic.dev/reference/solid/advanced/runtime
 */
export function useWardicFiber<A, E>(effectThunk: () => Effect.Effect<A, E, WardicServices>): Fiber.Fiber<A, E> {
  const runtime = useWardicRuntime()
  if (isServer) return interrupted<A, E>()
  return runScoped(runtime, effectThunk())
}
