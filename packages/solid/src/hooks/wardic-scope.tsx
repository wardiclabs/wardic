/**
 * `createWardicScope(options)` (probe: behaviour-runes, the scopes round, the gap grill's Q45): a page of
 * its own inside the page, for a test's Environment, or a widget that keeps its own settings whatever
 * page it lands in. It takes what `makeWard` takes: an Environment (the DOM's unless given), Features
 * given at once or by a loader, and its settings, `reducedMotion`, `appear`, `nonce`, `noscript`,
 * `scaleCorrectors`, `strict`, `transition`, `skipAnimations` and `transformPagePoint`.
 *
 * ```tsx
 * function Embedded() {
 *   const scope = createWardicScope({ env: testEnv, features: [domAnimation] })
 *   return scope.within(() => <Widget />)
 * }
 * ```
 *
 * Its runtime is made where it's called, and ends with that owner: a layout animation still waiting
 * then is rejected with an `AbortError`. Its Features are built at the browser's idle time once it has
 * settled, and development warns of a tracer that reads no Wardic span, as `<WardicProvider>`, a
 * utility over it, does. Nothing from around it reaches its wards, neither the page's settings nor a
 * config scope's (the owner's word, after the round's review): what it doesn't set is each setting's
 * default, and the config scopes inside it lay over it alone. Today's `<WardicConfig>` around a
 * `<WardicProvider>` reached in; under the utility, it doesn't.
 *
 * `within` alone (the round's Q11): a scope is no rune, since a ward is made in a scope, not given one.
 * Page-only: a Stage has its own.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import { DomLive } from "@wardic/dom"
import * as Bool from "effect/Boolean"
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { createMemo } from "solid-js"
import { type ScopeProps, scopeOf } from "../provider.tsx"
import { CLIENT_ONLY } from "../solid-reactivity.ts"
import { useWardicConfig, withConfig } from "../wardic-config.tsx"
import type { MakeWardSettings } from "./make-ward.ts"

/** What a Wardic scope takes: `makeWard`'s settings, and its Features, given at once or by a loader. */
export type WardicScopeOptions = MakeWardSettings & {
  /**
   * The Features every `w.*` element in it has: at once (`[domAnimation]`), or loaded with a function
   * (`() => import("./features").then((m) => m.drag)`). Read once. A hook ward brings its own.
   */
  readonly features?: ScopeProps["features"]
}

/** A Wardic scope: `within`, which builds what's in it. */
export interface WardicScope {
  /** Builds `build()` in the scope: every ward made there runs on its runtime, with its Features and settings. */
  readonly within: (build: () => JSX.Element) => JSX.Element
}

/** The scope's own settings, read where it reads them: `reducedMotion` a read, so a getter given for it is followed. */
const propsOf = (options: WardicScopeOptions): ScopeProps => ({
  env: UndefinedOr.match(options.env, { onUndefined: () => DomLive, onDefined: identity }),
  appear: options.appear,
  nonce: options.nonce,
  noscript: options.noscript,
  scaleCorrectors: options.scaleCorrectors,
  strict: options.strict,
  features: options.features,
  get reducedMotion() {
    return options.reducedMotion
  },
})

/** Whether it sets any of a config's settings for its wards. */
const givesConfig = (options: WardicScopeOptions): boolean =>
  Bool.or(Predicate.isNotUndefined(options.transition), Bool.or(Predicate.isNotUndefined(options.skipAnimations), Predicate.isNotUndefined(options.transformPagePoint)))

/** A setting given as a value or an accessor, as it is now. */
const settingOf = <A,>(given: A | (() => A | undefined) | undefined): A | undefined => {
  if (Predicate.isFunction(given)) return (given as () => A | undefined)()
  return given as A | undefined
}

/**
 * `build()` under the scope's own config settings, over nothing from around the scope (Q20): a config
 * scope's `within`, written out with core's own helpers, so a
 * `<WardicProvider>`, which sets none, brings none of a config scope's code (+1.2% gzip in the smallest app).
 */
const configuredOf =
  (options: WardicScopeOptions) =>
  (build: () => JSX.Element): JSX.Element => {
    const parent = useWardicConfig()
    // One object per change, so the wards inside share it, and its caches hit; transparent to hydration ids.
    const transition = createMemo(() => WardicConfigValue.configTransitionOf(settingOf(options.transition), parent), CLIENT_ONLY)
    const value: WardicConfigValue.WardicConfigValue = {
      transition,
      reducedMotion: () => WardicConfigValue.configReducedMotionOf(undefined, parent),
      skipAnimations: () => WardicConfigValue.configSkipAnimationsOf(settingOf(options.skipAnimations), parent),
      isValidProp: () => WardicConfigValue.configIsValidPropOf(undefined, parent),
      transformPagePoint: () => WardicConfigValue.configTransformPagePointOf(options.transformPagePoint, parent),
    }
    return withConfig(value, build)
  }

/**
 * A page of its own inside the page: an Environment, Features and settings for the wards made in its
 * `within`. Made where it's called, its runtime ended with that owner. See the module.
 */
export const createWardicScope = (options: WardicScopeOptions): WardicScope => {
  const inScope = scopeOf(propsOf(options))
  // Where it sets a config's settings, a config of them inside it; with none, its wards read none, what's
  // around it cut off (Q20, `useWardicConfig`). `<WardicProvider>` sets none, so it
  // renders as it did.
  if (!givesConfig(options)) return { within: inScope }
  const configured = configuredOf(options)
  return { within: (build) => inScope(() => configured(build)) }
}
