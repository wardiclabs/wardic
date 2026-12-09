/**
 * An element's place in variant orchestration on Solid 2 (ADR-0007, #50, #209): the variant context a
 * ward's `.Provider` and every `wardic.*` element provide, and the node each element runs, core's, over
 * Solid 2's memos and signals, made under the element's owner and given up with it.
 *
 * A Solid 2 signal's read lags its write until the flush, and an effect's apply runs in an order the
 * binding doesn't choose. Core's node is built for that: nothing a child reads at its Retarget is written
 * by an effect at the trigger.
 *
 * @module
 */
// #1124's 3b review (Q40): the node moved to core as `unstable/VariantNode` (3b's Q8), which this runs, its
// rules and their timing core's alone.
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import { type Accessor, createContext, onCleanup, useContext } from "solid-js"
import type * as AnimationControls from "@wardic/core/unstable/AnimationControls"
import type * as Spine from "@wardic/core/unstable/Spine"
import * as CoreVariantNode from "@wardic/core/unstable/VariantNode"
import type * as VariantTree from "@wardic/core/unstable/VariantTree"
import { reactivityHere } from "./solid-reactivity.ts"

/**
 * The variant context: what the nearest variant parent hands its children, its names, transition and
 * orchestration. Wardic's elements read it to follow their parent's variants; a binding of your own
 * provides or reads it the same way. `null` outside a parent.
 *
 * @see https://wardic.dev/reference/solid/advanced/variant-context
 */
// ADR-0007.
// Solid 2 reads a context made with `undefined` as having none, and throws in `useContext`.
export const WardicVariantContext = createContext<VariantTree.WardicVariantContextValue | null>(null)

/**
 * The nearest variant parent's context, or `undefined` outside one: its current variant name,
 * `initial`, transition and orchestration, for an element of your own that follows a parent's variants.
 *
 * @example
 * const parent = useVariantContext()
 * const name = () => parent?.variant()
 * @see https://wardic.dev/reference/solid/advanced/variant-context
 */
// ADR-0007: local `animate` over the inherited name over `initial`.
export const useVariantContext = (): VariantTree.WardicVariantContextValue | undefined =>
  Option.getOrUndefined(Option.fromNullishOr(useContext(WardicVariantContext)))

/** An element's place in variant orchestration, on the client: core's node. */
export type VariantNode = CoreVariantNode.VariantNode

/**
 * An element's place in variant orchestration on the client, from its config (`cfg`, read where it
 * tracks; `config`, the ward's plain copy at setup, #259) and the nearest context
 * (`useVariantContext()`). Call within a Solid owner.
 */
export const createVariantNode = (
  cfg: Accessor<VariantTree.VariantConfig>,
  config: VariantTree.VariantConfig,
  parent: VariantTree.WardicVariantContextValue | undefined,
  controls?: Accessor<AnimationControls.ControlsChange | undefined>,
  failures?: Spine.VariantFailures,
  leaving?: () => boolean,
): VariantNode => {
  const node = CoreVariantNode.make(reactivityHere, { config: cfg, at: config, parent, controls, failures, leaving })
  // A Variant child's place in its parent's registry, given up with its owner: a node that joins none holds none.
  if (Predicate.isNotUndefined(node.inherited)) onCleanup(node.dispose)
  return node
}
