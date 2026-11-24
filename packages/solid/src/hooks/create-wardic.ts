/**
 * `createWardic(features)` with the hooks (probe: hooks-first): today's Wardic instance (its `w` and
 * its layout hooks, `../create-wardic.tsx`), and `ward` and `wards` made of parts, bringing the same
 * Features. Beside the binding's own `createWardic`, which it leaves as it is: an app that doesn't
 * import this one carries none of it.
 *
 * @module
 */
import type * as Feature from "@wardic/dom/unstable/Feature"
import { instanceFeaturesOf } from "@wardic/dom/unstable/InstanceFeatures"
import { createInstantLayoutTransition, createResetProjection, useAnimateLayout, useInstanceBrought } from "../provider.tsx"
import { wOf } from "../w.tsx"
import { SLIM } from "../ward.tsx"
import type { WardicInstance } from "../wardic-instance.ts"
import { type HookWardOf, hookWardOf } from "./ward.ts"
import { type HookSwapOf, hookSwapOf, type HookWardsOf, hookWardsOf } from "./wards.ts"

/** A Wardic instance with the hooks: `ward(...parts)` and `wards(source, ...parts)` beside its `w`. */
export type HookInstance<F> = WardicInstance<F> & {
  /** One element's motion, made of parts: spread it on the element. */
  readonly ward: HookWardOf
  /** A ward for each item of a list, kept until its exit has landed. */
  readonly wards: HookWardsOf
  /** One ward at a time, for a value that changes: the last one leaves, then the new one enters. */
  readonly swap: HookSwapOf
}

/**
 * Makes a Wardic instance whose `ward` and `wards` bring `features` wherever they're used.
 *
 *     // src/lib/wardic.ts
 *     export const { ward, wards } = createWardic(domAnimation)
 */
export function createWardic<const F extends Feature.InstanceFeaturesProp>(features: F): HookInstance<F> {
  const instance = instanceFeaturesOf(features)
  const bringing =
    <A>(hook: () => A) =>
    (): A => {
      useInstanceBrought(instance)
      return hook()
    }
  const ward = hookWardOf({ ...SLIM, instance })
  return {
    w: wOf({ instance }),
    useAnimateLayout: bringing(useAnimateLayout),
    createInstantLayoutTransition: bringing(createInstantLayoutTransition),
    createResetProjection: bringing(createResetProjection),
    ward,
    wards: hookWardsOf(ward),
    swap: hookSwapOf(ward),
  } as unknown as HookInstance<F>
}

/**
 * The hooks alone, for measuring (probe: hooks-first): `ward` and `wards` with no `w` and no layout hooks,
 * so an app that renders no Wardic component carries no element's code. What {@link createWardic} would
 * give an app once nothing in it used `w.*`.
 */
export function createHooksOnly<const F extends Feature.InstanceFeaturesProp>(features: F): { readonly ward: HookWardOf; readonly wards: HookWardsOf; readonly swap: HookSwapOf } {
  const ward = hookWardOf({ ...SLIM, instance: instanceFeaturesOf(features) })
  return { ward, wards: hookWardsOf(ward), swap: hookSwapOf(ward) }
}

/** `ward` alone, for measuring (probe: hooks-first): what `wards` adds is {@link createHooksOnly}'s size over this one's. */
export function createWardOnly<const F extends Feature.InstanceFeaturesProp>(features: F): { readonly ward: HookWardOf } {
  return { ward: hookWardOf({ ...SLIM, instance: instanceFeaturesOf(features) }) }
}
