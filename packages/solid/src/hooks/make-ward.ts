/**
 * `makeWard(options)` (probe: hooks-first): Wardic for a page, in one call. It takes what a
 * `<WardicProvider>` took (its `env`, and `strict`, `reducedMotion`, `appear`, `nonce`,
 * `scaleCorrectors`) and the Features its wards bring, and returns the hooks a component calls:
 * `createWard`, `createWards` and `createSwap`, and the layout hooks with `layout`. Given
 * {@link elements}, it returns `w` too, today's elements bringing the same Features.
 *
 * `make*` is called once, in a module, as `Wardic.make` is; `create*` in a component, where Solid's own
 * primitives are. Beside the binding's own `createWardic`, which it leaves as it is: an app that
 * doesn't import this one carries none of it.
 *
 * @module
 */
import type * as Feature from "@wardic/dom/unstable/Feature"
import { instanceFeaturesOf } from "@wardic/dom/unstable/InstanceFeatures"
import * as Predicate from "effect/Predicate"
import { createInstantLayoutTransition, createResetProjection, useAnimateLayout, useInstanceBrought } from "../provider.tsx"
import { type W, wOf } from "../w.tsx"
import { SLIM, type WardInternals } from "../ward.tsx"
import type { WardicInstance } from "../wardic-instance.ts"
import { type PageOptions, setupPage } from "./setup.ts"
import { type HookWardOf, hookWardOf } from "./ward.ts"
import { type HookSwapOf, hookSwapOf, type HookWardsOf, hookWardsOf } from "./wards.ts"

/** What gives a `makeWard` its `w`: {@link elements}, and nothing else. */
export type Elements = (kind: WardInternals) => W

/**
 * Today's elements, for a `makeWard` that returns `w` as well: `makeWard({ env, features, elements })`.
 * A value to import, not a flag, so a page that renders no `w.*` element ships none of their code.
 */
export const elements: Elements = wOf

/** What `makeWard` takes: a provider's settings, the Features its wards bring, and `elements` for a `w`. */
export type MakeWardOptions<F> = PageOptions & {
  /**
   * The Features every ward, row and element it makes brings, wherever it's made: one, or a list, a
   * load among them (`() => import("./drag.ts").then((m) => m.drag)`).
   */
  readonly features: F
  /** {@link elements}, for a `w` whose elements bring the same Features. */
  readonly elements?: Elements | undefined
}

/**
 * What `makeWard` returns for Features `F`: the hooks a component calls, the layout hooks when `F` has
 * `layout`, `w` when it was given `elements`, and `with`, the same again with more Features.
 */
export type MadeWard<F, E extends boolean = false> = Omit<WardicInstance<F>, "w"> & {
  /** One element's motion, made of parts: spread it on the element. */
  readonly createWard: HookWardOf
  /** A ward for each item of a list, kept until its exit has landed. */
  readonly createWards: HookWardsOf
  /** One ward at a time, for a value that changes: the last one leaves, then the new one enters. */
  readonly createSwap: HookSwapOf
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
const pageOf = <F>(options: MakeWardOptions<F>): PageOptions => ({
  env: options.env,
  appear: options.appear,
  nonce: options.nonce,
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
  const bringing =
    <A>(hook: () => A) =>
    (): A => {
      useInstanceBrought(instance)
      return hook()
    }
  const createWard = hookWardOf({ ...SLIM, instance })
  // The layout hooks are there at runtime whatever its Features: its type shows them only with `layout`.
  const hooks = {
    createWard,
    createWards: hookWardsOf(createWard),
    createSwap: hookSwapOf(createWard),
    useAnimateLayout: bringing(useAnimateLayout),
    createInstantLayoutTransition: bringing(createInstantLayoutTransition),
    createResetProjection: bringing(createResetProjection),
    with: (more: Feature.InstanceFeaturesProp) => madeOf([features, more], given),
  }
  if (Predicate.isUndefined(given)) return hooks
  return { ...hooks, w: given({ instance }) }
}

/**
 * Makes Wardic for the page: its Environment and settings, with no provider to render, and the hooks
 * whose wards bring `features`. Call it once, in a module of its own; a module that needs more Features
 * asks the one it made, `wardic.with(layout)`.
 *
 *     // src/lib/wardic.ts
 *     export const wardic = makeWard({ env: DomLive, features: domAnimation })
 *     export const { createWard, createWards, createSwap } = wardic
 *
 *     // a component, or a hook of your own
 *     const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
 *     return <article {...card} />
 */
export function makeWard<const F extends Feature.InstanceFeaturesProp>(options: MakeWardOptions<F> & { readonly elements: Elements }): MadeWard<F, true>
export function makeWard<const F extends Feature.InstanceFeaturesProp>(options: MakeWardOptions<F>): MadeWard<F>
export function makeWard<const F extends Feature.InstanceFeaturesProp>(options: MakeWardOptions<F>): MadeWard<F, boolean> {
  setupPage(pageOf(options))
  return madeOf(options.features, options.elements) as MadeWard<F, boolean>
}
