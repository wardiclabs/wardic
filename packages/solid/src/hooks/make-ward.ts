/**
 * The hooks, and `makeWard` (probe: hooks-first).
 *
 * **The hooks need nothing set up.** `createWard`, `createWards` and `createPresence` are imported and
 * called: the page's Environment is the DOM's, and each ward brings the Features its own config uses,
 * loaded the first time one is asked for (`auto.ts`). No provider, no list of Features.
 *
 * **`makeWard(options)` is for a page that gives its Features at once,** in its own bundle, with
 * nothing loaded later, and with them its own Environment or a setting a `<WardicProvider>` took
 * (`strict`, `reducedMotion`, `appear`, `nonce`, `noscript`, `scaleCorrectors`). It returns `createWard` and
 * `createWards` bringing those Features, the layout hooks with `layout`, and `w` when it's given
 * {@link elements}. `createPresence` brings no Features of its own, so it's imported by name, as the
 * page with nothing set up does.
 *
 * Its Features are asked for, not left out for the hooks' own: a `makeWard` that could be given none
 * would hand back the hooks that load a Feature at its first use, and every app that called one would
 * ship that loading, Features given or not (probe: hooks-first, 4.1 KB gzip).
 *
 * `make*` is called once, in a module, as `Wardic.make` is; `create*` in a component, where Solid's own
 * primitives are. It took the place of the binding's own `createWardic`, deleted from Solid 2 (probe:
 * behaviour-runes, after the scopes round).
 *
 * @module
 */
import { DomLive } from "@wardic/dom"
import type * as Feature from "@wardic/dom/unstable/Feature"
import { instanceFeaturesOf } from "@wardic/dom/unstable/InstanceFeatures"
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { createInstantLayoutTransition as instantLayoutTransition, createResetProjection as resetProjection, useAnimateLayout as animateLayout, useInstanceBrought } from "../provider.tsx"
import { type W, withTags, wOf } from "../w.tsx"
import { elementsOf } from "./elements.tsx"
import { SLIM, type WardInternals } from "../ward.tsx"
import type { WardicInstance } from "../wardic-instance.ts"
import { bringing } from "./auto.ts"
import { type PageConfigSettings, type PageOptions, setupDefaultPage, setupPage } from "./setup.ts"
import { auto, type Begun, elementWardOf, fixed, type HookWardOf, hookWardOf, rawWardOf } from "./ward.ts"
import { hookPresence, type HookPresenceOf, type HookWardsOf, hookWardsOf, popBoxNow } from "./wards.ts"

/** What gives a `makeWard` its `w`: {@link elements}, and nothing else. */
// #1124's PR 4, Q14: handed the `makeWard`'s Begun, not a `createWard`, so its wards' maker (`elementWardOf`, which
// `wardWith` runs, Q10 (b)) is `elements`' alone: a `makeWard` given none ships none of `wardWith`.
export type Elements = (kind: WardInternals, begin: () => Begun) => W

/**
 * Today's elements, for a `makeWard` that returns `w` as well: `makeWard({ features, elements })`.
 * A value to import, not a flag, so a page that renders no `w.*` element ships none of their code.
 * Its `w.<tag>` is the hooks' utility (the gap grill's Q27), each element's ward the `makeWard`'s own
 * `createWard`; its `w.create` and `w.ward` are today's, of the `makeWard`'s Features.
 */
export const elements: Elements = (kind, begin) => withTags(wOf(kind), elementsOf(elementWardOf(begin)))

/**
 * A page's settings as `makeWard` takes them: a provider's, its `env` the DOM's unless given, and its
 * wards' `transition`, `skipAnimations` and `transformPagePoint`, a `WardicConfig`'s for the page.
 */
export type MakeWardSettings = Omit<PageOptions, "env"> & { readonly env?: PageOptions["env"] | undefined } & PageConfigSettings

/** What `makeWard` takes: a page's settings, the Features its wards bring, and `elements` for a `w`. */
export type MakeWardOptions<F> = MakeWardSettings & {
  /**
   * The Features every ward, row and element it makes brings, wherever it's made: one, or a list, a
   * load among them (`() => import("./drag.ts").then((m) => m.drag)`). Given at once, they're in the
   * module's own bundle. Always given: the hooks with nothing given are the package's own `createWard`,
   * each ward bringing what its own config uses, so a `makeWard` never ships that loading. A key whose
   * Feature isn't among them, nor a provider's above, does nothing, and development says so once
   * (`WARDIC_FEATURE_MISSING`), naming the Feature to add.
   */
  // #1124's PR 4, Q16 (b): as `wardWith`'s elements had it; core's ward brought it from the switch until then.
  readonly features: F
  /** {@link elements}, for a `w` whose elements bring the same Features. */
  readonly elements?: Elements | undefined
}

/**
 * What `makeWard` returns for Features `F`: the hooks a component calls, the layout hooks when `F` has
 * `layout`, `w` when it was given `elements`, and `with`, the same again with more Features.
 */
export type MadeWard<F, E extends boolean = false> = Omit<WardicInstance<F>, "w"> & {
  /** One element's motion, made of runes: spread it on the element. */
  readonly createWard: HookWardOf
  /** A ward for each item of a list, kept until its exit has landed. */
  readonly createWards: HookWardsOf
  /**
   * The same hooks with `features` beside its own, on the same page: for a module only the pages that
   * lay out or drag import, so the rest ship neither.
   *
   *     // src/lib/wardic-layout.ts
   *     export const { createWard, createWards, useAnimateLayout } = wardic.with(layout)
   */
  readonly with: <const G extends Feature.InstanceFeaturesProp>(features: G) => MadeWard<readonly [F, G], E>
} & ElementsFor<F, E>

/** `w`, for a `makeWard` given `elements`; else nothing. */
type ElementsFor<F, E extends boolean> = E extends true ? { readonly w: W<F> } : unknown

/**
 * The page's settings out of `options`: its Features are its wards' to bring, not the page's section's.
 * `reducedMotion` stays a read, as a provider's prop is, so a getter given for it is still followed.
 */
const pageOf = (options: MakeWardSettings): PageOptions => ({
  env: UndefinedOr.match(options.env, { onUndefined: () => DomLive, onDefined: identity }),
  appear: options.appear,
  nonce: options.nonce,
  noscript: options.noscript,
  scaleCorrectors: options.scaleCorrectors,
  strict: options.strict,
  get reducedMotion() {
    return options.reducedMotion
  },
})

/** The hooks that bring `features`, and `w` when `given` makes one. */
const madeOf = (features: Feature.InstanceFeaturesProp, given: Elements | undefined): object => {
  const instance = instanceFeaturesOf(features)
  /** `hook`, its instance's Features brought first. */
  const brought =
    <A>(hook: () => A) =>
    (): A => {
      useInstanceBrought(instance)
      return hook()
    }
  // A list's rows are made by `rawWardOf`: only a ward an app is handed is one a presence may take.
  const begin = fixed({ ...SLIM, instance })
  // The layout hooks are there at runtime whatever its Features: its type shows them only with `layout`.
  const hooks = {
    createWard: hookWardOf(begin),
    createWards: hookWardsOf(rawWardOf(begin), popBoxNow),
    useAnimateLayout: brought(animateLayout),
    createInstantLayoutTransition: brought(instantLayoutTransition),
    createResetProjection: brought(resetProjection),
    with: (more: Feature.InstanceFeaturesProp) => madeOf([features, more], given),
  }
  if (Predicate.isUndefined(given)) return hooks
  // Its `w.<tag>` elements' wards stay `wardWith`'s (#1124's Q10 (b)), made by `given`.
  return { ...hooks, w: given({ instance }, begin) }
}

/** What a layout hook brings when nothing lists a page's Features: `layout`, loaded at its first call. */
const LAYOUT = /*#__PURE__*/ bringing(["layout"])

/** `hook`, `layout` brought first: a layout hook, where nothing lists a page's Features. */
const broughtLayout =
  <A>(hook: () => A) =>
  (): A => {
    useInstanceBrought(LAYOUT)
    return hook()
  }

/**
 * Makes the hooks for a page that gives its Features at once, with its Environment or a provider's
 * settings beside them. Call it once, in a module of its own; a module that needs more Features asks
 * the one it made, `wardic.with(layout)`.
 *
 *     // src/lib/wardic.ts
 *     export const wardic = makeWard({ features: domAnimation, strict: true })
 *     export const { createWard, createWards } = wardic
 */
export function makeWard<const F extends Feature.InstanceFeaturesProp>(options: MakeWardOptions<F> & { readonly elements: Elements }): MadeWard<F, true>
export function makeWard<const F extends Feature.InstanceFeaturesProp>(options: MakeWardOptions<F>): MadeWard<F>
export function makeWard(options: MakeWardOptions<Feature.InstanceFeaturesProp>): unknown {
  setupPage(pageOf(options), options)
  return madeOf(options.features, options.elements)
}

/**
 * Gives the page its own Environment or a setting a `<WardicProvider>` took, where its wards still
 * bring the Features their own configs use: the hooks imported by name, nothing listed. Call it once,
 * in a module that loads before anything renders, as a `makeWard` is. A page that sets nothing calls
 * nothing; one that gives its Features at once gives them to `makeWard` with its settings instead.
 *
 *     // src/lib/wardic.ts
 *     setupWard({ strict: true, reducedMotion: "user" })
 */
export const setupWard = (settings: MakeWardSettings): void => setupPage(pageOf(settings), settings)

// As this module loads: a page that only imports the hooks below has its context, the DOM's
// Environment. A `setupWard` or a `makeWard` called after it gives the page's own.
setupDefaultPage()

/**
 * The hooks, with nothing to set up: each ward brings the Features its own config uses.
 *
 *     import { createWard } from "@wardic/solid/hooks"
 *
 *     const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, whileHover: { y: -4 } })
 *     return <article {...card} />
 *
 * **A ward is made where its Subject is drawn:** in a component's body, or a row's callback, beside
 * the markup it's spread on. A ward is one Subject, so a hook that handed one out would fix which
 * elements there are, and the line that says what moves would sit away from what it moves. So an
 * app's hooks hold state and give runes ({@link createRune}): runes that close over that state,
 * functions that make one for each element, and `createRuneWith` values. Never a ward. A follower is
 * written out where it's made, beside its leader:
 *
 *     const opens = createRune({ initial: "closed", animate: "open" })
 *     const turns = createRune({ variants: { open: { rotate: 180 }, closed: { rotate: 0 } } })
 *
 *     // In the component:
 *     const panel = createWard(opens)
 *     const chevron = createWard({ follow: panel }, turns)
 *
 * Each its own export, so an app ships only the ones it imports: one object of them all, taken apart
 * as they're exported, kept every hook in every app that imported any (probe: hooks-first), a
 * presence's taking and the layout hooks among them.
 */
export const createWard: HookWardOf = /*#__PURE__*/ hookWardOf(auto)

/**
 * A ward for each item of a list, kept until its exit has landed: {@link createWard}'s, for a list.
 * Made where the list is drawn, as a ward is, from runes made once.
 */
export const createWards: HookWardsOf = /*#__PURE__*/ hookWardsOf(/*#__PURE__*/ rawWardOf(auto), popBoxNow)

/**
 * One ward at a time, for a value that changes: the last one leaves, then the new one enters. Made
 * where its ward is, in the component that draws it, beside that ward.
 */
export const createPresence: HookPresenceOf = hookPresence

/** The layout hooks, `layout` brought at the first call of one. */
export const useAnimateLayout = /*#__PURE__*/ broughtLayout(animateLayout)
export const createInstantLayoutTransition = /*#__PURE__*/ broughtLayout(instantLayoutTransition)
export const createResetProjection = /*#__PURE__*/ broughtLayout(resetProjection)
