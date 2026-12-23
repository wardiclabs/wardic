/**
 * What core's wards run on under a Wardic scope (`DomWard`, core's `Ward` over the page): resolved once a
 * runtime, from what its provider already reads, for the hooks' wards to be made with.
 *
 * - **The page** (`DomWard.Page`): the provider's runtime and gate, its reduced motion and its Instant
 *   change, its Positional keys, Default transition and value reads, and its root section's Features and
 *   their registry.
 * - **Its layout's commits:** each `commit()` told to every layout element after the render that told it,
 *   as a `layoutDependency` change is.
 * - **Its reactivity:** Solid 2's (`reactivityIn`), under an owner of the runtime's own, which ends with
 *   its Features.
 * - **No callbacks:** Solid 2's wards hear their gestures through `on` and `next` alone, so a rune's
 *   `onHoverStart`, `onTap` and the rest are called by none of them.
 * - **In development** (Solid's `DEV`), a ward's checks, each it finds a warning on the runtime's reporter,
 *   Solid's channel: none throws. A ward a `<Presence>` took whose `exit` was still loading is said in Solid's words,
 *   `WARDIC_EXIT_STILL_LOADING`. And its word on a Feature a `makeWard`'s ward uses and wasn't given,
 *   `WARDIC_FEATURE_MISSING` once a provider, as a `w.*` element's. A production build ships neither.
 *
 * Client-only: a server makes no ward, and writes each element's start (`DomWard.starting`).
 *
 * @module
 */
// #1124's 3b, 5a (L1, Q8, Q14, Q23): Solid's provider pieces for the hooks' switch onto core's ward, which
// nothing calls until it. ADR-0078 decision 13: the checks a binding gives under its own flag.
import * as Diagnostic from "@wardic/core/unstable/Diagnostic"
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import type * as Ward from "@wardic/core/unstable/Ward"
import * as WardDiagnostics from "@wardic/core/unstable/WardDiagnostics"
import * as DomWard from "@wardic/dom/unstable/DomWard"
import * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import * as Feature from "@wardic/dom/unstable/Feature"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Iter from "effect/Iterable"
import * as Layer from "effect/Layer"
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import { isServer } from "@solidjs/web"
import { createEffect, createRoot, createSignal, DEV, getOwner, type Owner, runWithOwner } from "solid-js"
import { fromWardicContext, useFeatureSection } from "./provider.tsx"
import { reducedMotionWith, type WardicContextValue } from "./runtime.ts"
import { CLIENT_ONLY, CLIENT_ONLY_DEFERRED, firstCallOwnerHere, reactivityIn, untracked } from "./solid-reactivity.ts"
import { warnMissing } from "./ward.tsx"

/** A runtime's ward context: what its wards are made with, and how its binding tells a commit. */
export interface WardContext {
  /** Core's ward's Environment on the page, and the binding's reactivity: what `DomWard.makeUnsafe` takes. */
  readonly context: Context.Context<Ward.Environment | Reactivity.Reactivity>
  /** Tells every layout element a render may have moved the page's layout: each measured again after it. */
  readonly commit: () => void
}

/** Each runtime's, resolved at its first ward. */
// Module state (#460, Q7): held weakly by each provider's context value.
const RESOLVED = new WeakMap<WardicContextValue, WardContext>()

/**
 * The ward context of `value`'s runtime, its Features' root `section` among them: resolved once, at its
 * first call, and the same from then on. Its first call makes the runtime's own owner, under the page's
 * standing one, so a component's body run in an effect's callback (a `<Portal>`'s children) may make it.
 */
export const wardContextOf = (value: WardicContextValue, section: Feature.FeatureSection): WardContext => {
  const known = RESOLVED.get(value)
  if (Predicate.isNotUndefined(known)) return known
  const made = resolved(value, section)
  RESOLVED.set(value, made)
  return made
}

/** The ward context of the nearest Wardic scope's runtime, else the page's: the coded error with neither. */
export const useWardContext = (): WardContext => {
  const section = useFeatureSection()
  return fromWardicContext("createWard", (value) => wardContextOf(value, section))
}

/** {@link HOST_OWNER}, made: a root of its own with no owner, in a browser; none on a server. */
const hostOwnerOf = (): Owner | null => {
  if (isServer) return null
  return runWithOwner(null, firstCallOwnerHere)
}

/**
 * The owner each runtime's own is made under, in a browser: a root of its own, made as the module loads, that
 * nothing ends. A page's first ward makes its runtime's owner, and may be made in a component's body that runs in
 * an effect's callback (a `<Portal>`'s children, a dialog that starts open), where Solid refuses a root with no
 * owner. None on a server: nothing runs in an effect's callback there, and a runtime never ended would stay under it.
 */
// #1166: Solid 2.0.6's PRIMITIVE_IN_EFFECT_CALLBACK, a page's first ward in a `<Presence>` inside a `<Portal>`.
// Module state (#460, Q7): the page's, one for every runtime on it, each root under it unlinked as it ends.
const HOST_OWNER: Owner | null = /*#__PURE__*/ hostOwnerOf()

/**
 * An owner of the runtime's own: what lives past a ward is made under it, and it ends with the runtime's Features.
 * Under {@link HOST_OWNER}, which keeps no root once it's ended: Solid unlinks a root from its owner as it's disposed.
 */
const ownerOf = (registry: Feature.FeatureRegistry): Owner | null =>
  runWithOwner(HOST_OWNER, () =>
    createRoot((dispose) => {
      registry.onEnd(dispose)
      return getOwner()
    }, CLIENT_ONLY))

/** A runtime's layout commits: each told by `commit`, and emitted after the render that told it. */
const commitsUnder = (owner: Owner | null): { readonly feed: DomWard.Commits; readonly commit: () => void } => {
  const listeners = new Set<(value: void) => void>()
  // Written wherever a binding tells a commit, in a component's body among them: an owned write, so said.
  const [told, tell] = runWithOwner(owner, () => createSignal(0, { ownedWrite: true }))
  // As a `layoutDependency` change re-measures: an effect's apply, after the render that wrote it.
  runWithOwner(owner, () => createEffect(told, () => Iter.forEach(listeners, (emit) => emit()), CLIENT_ONLY_DEFERRED))
  return {
    feed: (emit) => {
      listeners.add(emit)
      return () => {
        listeners.delete(emit)
      }
    },
    commit: () => void tell((count) => count + 1),
  }
}

/**
 * Development's word on a ward a `<Presence>` took whose `exit` was still loading as it left, so it left with none:
 * core tells the fact, and Solid names its two fixes.
 */
// #1124's PR 4, Q70; Solid's own since the review's Q74 (core's `WardDiagnostics` named Solid's `createPresence`).
const EXIT_STILL_LOADING =
  "a ward a `<Presence>` took left with its `exit` still loading, so it left at once, with no exit: its component ends as the presence takes it, so a value made there never lands. Make the value above the component and let it land before the ward leaves, or show the ward with `createPresence`, which keeps its component while it leaves, and its leave waits for the value."

/**
 * The binding's pieces as services: its reactivity, and in development its checks, each it finds told on
 * `runtime`'s reporter as a warning. A plain `if`, so a production build drops the checks.
 */
const bindingOf = (reactivity: Reactivity.Reactivity, runtime: WardicContextValue["runtime"]): Layer.Layer<Reactivity.Reactivity> => {
  const given = Layer.succeed(Reactivity.Reactivity, reactivity)
  if (DEV) {
    const checks = WardDiagnostics.layer({
      report: (code, message) => {
        runtime.runFork(Diagnostic.report(code, message))
      },
      spine: ElementSetup.SPINE_DIAGNOSTICS,
      exitStillLoading: () => {
        runtime.runFork(Diagnostic.report("WARDIC_EXIT_STILL_LOADING", EXIT_STILL_LOADING))
      },
    })
    return Layer.merge(given, checks)
  }
  return given
}

/**
 * Development's word on a Feature a ward uses that it can't have (a `makeWard`'s, which brings none of its own):
 * `wardWith`'s, `WARDIC_FEATURE_MISSING` once a provider, in its words. A plain `if`, so a production build drops
 * it and them.
 */
// #1124's PR 4, Q16 (b).
const missingOf = (registry: Feature.FeatureRegistry): DomWard.Missing | undefined => {
  if (DEV) return (feature, colour) => warnMissing(registry, feature, missingWhat(feature, colour))
  return undefined
}

/**
 * What needed a missing Feature, in `wardWith`'s words: a colour, as a target shows it or as a leg met it, the
 * layout props, or the gesture's keys and events.
 */
const missingWhat = (feature: Parameters<DomWard.Missing>[0], colour: DomWard.MissingColour | undefined): string => {
  if (Predicate.isNotUndefined(colour)) {
    if (Predicate.isUndefined(colour.key)) return `The colour \`${colour.colour}\``
    return Feature.unreadColorWhat(colour.key, colour.colour, UndefinedOr.match(colour.written, { onUndefined: () => colour.colour, onDefined: identity }))
  }
  if (feature === "layout") return Feature.LAYOUT_PROPS
  if (feature === "colors") return "A colour"
  return GestureFeatures.GESTURE_WORDS[feature]
}

/** `value`'s ward context, made. */
const resolved = (value: WardicContextValue, section: Feature.FeatureSection): WardContext => {
  const owner = ownerOf(value.features)
  const reactivity = reactivityIn(owner)
  const commits = commitsUnder(owner)
  const page: DomWard.Page = {
    runtime: value.runtime,
    gate: value.gate,
    // The provider's: a `WardicConfig` below it is its wards' own, given each as it's made.
    reducedMotion: untracked(reducedMotionWith(value, undefined)),
    skipAnimations: untracked(value.instant.active),
    positionalKeys: value.positionalKeys,
    defaultTransition: value.defaultTransition,
    ...ElementSetup.valueReadsOf(value.valueReads),
    features: section,
    registry: value.features,
  }
  // PR 4's Q1 (ADR-0078 decision 13): Solid 2's rule, as `wardWith` has it. Undriven (Q14): the hooks drive no
  // ward from outside (decision 12), so an app ships none of the page's animation from code for them.
  const environment = DomWard.layerUndriven(page, { commits: commits.feed, callbacks: false, missing: missingOf(value.features) }).pipe(
    Layer.provideMerge(bindingOf(reactivity, value.runtime)),
  )
  // Its layers hold nothing to end: built in a Scope of their own, which nothing closes.
  const context = Effect.runSync(Layer.build(environment).pipe(Scope.provide(Scope.makeUnsafe())))
  return { context, commit: commits.commit }
}
