/**
 * `WardicConfig` on the Solid 2 binding (#434, Motion's `MotionConfig`): settings for the Wardic
 * elements below it, as on the Solid 1 binding. A context value is its own provider.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import { constUndefined } from "effect/Function"
import * as Predicate from "effect/Predicate"
import { createContext, useContext } from "solid-js"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import type * as WardConfig from "@wardic/dom/unstable/WardConfig"
import type * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import type { WardicContextValue } from "./runtime.ts"
import { useInWardicScope, useWardicScopeHere } from "./wardic-context.ts"

// `null` for none, as the binding's other contexts: Solid 2 throws on a read of a context made with
// `undefined` and no provider above, and most elements have no `WardicConfig` above them.
const WardicConfigContext = createContext<WardicConfigValue.WardicConfigValue | null>(null)

/** `WardicConfig`'s props. */
export interface WardicConfigProps {
  /**
   * The **Config transition**: each Wardic element below runs on it when it gives no `transition` of
   * its own, a Variant child in place of its parent's, as Motion's `MotionConfig` `transition`. It
   * replaces an enclosing config's, or with `inherit: true` lays its own fields over it. Read when
   * each animation starts.
   */
  readonly transition?: WardConfig.WardicVariantTransition | undefined
  /**
   * How the Wardic elements below honour the user's `prefers-reduced-motion`, as Motion's
   * `MotionConfig` `reducedMotion`: `"user"` follows it, `"always"` reduces motion whatever it is,
   * `"never"` animates whatever it is. It replaces an enclosing config's, and the `WardicProvider`'s
   * for them; with none, theirs applies. Read when each animation starts.
   */
  readonly reducedMotion?: ReducedMotion.Config | undefined
  /**
   * Every animation of the Wardic elements below lands at its end on the next frame, as Motion's
   * `MotionConfig` `skipAnimations`: its legs, exits, layout animations, a drag's release,
   * `createAnimate` and `createSpring`, each still told. For end-to-end and visual-regression tests.
   * An inner config's `false` animates its subtree again. Read when each animation starts.
   */
  readonly skipAnimations?: boolean | undefined
  /**
   * Which of the props given a Wardic element's tag below reach the element (Motion's
   * `MotionConfig` `isValidProp`): one it returns `false` for is kept off it, for a prop a styling
   * system reads that shouldn't render as an attribute. Asked of no prop starting with `on`, nor a
   * wrapped component's, which get every prop, as Motion's do. It replaces an enclosing config's. Read as
   * each element is made, for the props it has then.
   */
  readonly isValidProp?: ((key: string) => boolean) | undefined
  /**
   * Where the points a drag or a pan below uses are (Motion's `MotionConfig`
   * `transformPagePoint`): handed each point in the viewport's coordinates, it gives the one the
   * gesture uses. Read at each drag or pan start, and applied to its down, each move, a drag
   * controls' start and its snap to the cursor, and to the boxes drag constraints are measured from;
   * never to a layout animation's boxes, which Wardic already reads through their ancestors'
   * transforms. `correctParentTransform(parent)` makes one for a zoomed or rotated parent, and
   * `transformViewBoxPoint(svg)` one for an SVG's viewBox. It replaces an enclosing config's.
   */
  readonly transformPagePoint?: WardConfig.WardicTransformPoint | undefined
  readonly children?: JSX.Element
}

// `<WardicConfig>` itself is a utility over the hooks' `createConfigScope` (probe: behaviour-runes, the
// scopes round's Q43): `hooks/config.tsx`, built from their public names alone. This module keeps its
// props' type, its context and what reads it.

// Module state (#460, Q7): the page's own settings for its wards (probe: behaviour-runes, the scopes
// round's Q41), what `setupWard` and `makeWard` give: `undefined` until a page gives one.
let pageConfig: () => WardicConfigValue.WardicConfigValue | undefined = constUndefined

/**
 * Sets the page's settings for its wards, read where no `WardicConfig` is above (probe: behaviour-runes,
 * `hooks/setup.ts`): the outermost config, under every one an app nests. Internal.
 */
export const setPageConfig = (read: () => WardicConfigValue.WardicConfigValue | undefined): void => {
  pageConfig = read
}

// Module state (#460, Q7): the Wardic scope each config was made in, `null` for none, held weakly by the
// config: a config reaches no ward of another scope (probe: behaviour-runes, the scopes round's Q20).
const MADE_IN = new WeakMap<WardicConfigValue.WardicConfigValue, WardicContextValue | null>()

/**
 * `build()` under `value`, a config made where this is called: a config scope's `within`, and a Wardic
 * scope's own settings (probe: behaviour-runes). The Wardic scope it's made in is kept, so a scope inside
 * it takes none of it. Internal.
 */
export const withConfig = (value: WardicConfigValue.WardicConfigValue, build: () => JSX.Element): JSX.Element => {
  MADE_IN.set(value, useWardicScopeHere())
  return <WardicConfigContext value={value}>{build()}</WardicConfigContext>
}

/**
 * The nearest config, where it reaches here: none where a Wardic scope it wasn't made in is between, as a
 * scope takes nothing from around it (the owner's word, after the scopes round's review: the page's
 * settings reached a scope's wards through a config scope around it).
 */
const nearestConfig = (): WardicConfigValue.WardicConfigValue | null | undefined => {
  const given = useContext(WardicConfigContext)
  if (Predicate.isNull(given)) return null
  const made = MADE_IN.get(given)
  if (Predicate.isUndefined(made)) return given
  if (made !== useWardicScopeHere()) return undefined
  return given
}

/** The nearest `WardicConfig`'s settings, and not the page's: for `useConfigScope` (probe: behaviour-runes). Internal. */
export const useConfigContext = (): WardicConfigValue.WardicConfigValue | undefined => {
  const nearest = nearestConfig()
  if (Predicate.isNull(nearest)) return undefined
  return nearest
}

/**
 * The nearest `WardicConfig`'s settings, else the page's own, or none. Under a Wardic scope, nothing from
 * around it: a scope is a page of its own inside the page, and takes neither the page's settings nor a
 * config's around it (probe: behaviour-runes, the scopes round's Q20). Internal.
 */
export const useWardicConfig = (): WardicConfigValue.WardicConfigValue | undefined => {
  const nearest = nearestConfig()
  // One that reaches here, or `undefined`, cut off by a scope between.
  if (Predicate.isNotNull(nearest)) return nearest
  const page = pageConfig()
  // Asked of the scope around only where the page has settings: most pages give none.
  if (Predicate.isUndefined(page)) return undefined
  if (useInWardicScope()) return undefined
  return page
}

