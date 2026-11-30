/**
 * Whether a registry blends a pair of numbers with core's `Interpolator.number`: the first of its kinds that
 * reads both is that one itself. A blend machine asks once per leg, for a pair no Key rule takes, and computes
 * such a pair's frames in its own loop, with no blend to call. A registry made by core's `make` carries the
 * check; any other says no to every pair, and its pairs blend through what it resolves.
 *
 * @internal
 */
// #1036 (ADR-0030, *Amendment (#1036)*): carried on the registry's value, as #1030's projector is on the
// Renderer's, so the stable `InterpolatorRegistry` keeps its shape. Internal: only core reads it, under a key
// no other module can name. A spread of the registry carries it too: `withKeyRules`' keeps it, and a registry an
// app makes from core's with a `resolve` of its own doesn't use it, since it answers for core's `resolve` alone.
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import type * as InterpolatorRegistry from "../InterpolatorRegistry.ts"
import { carriedOf, carry } from "./carried.ts"

/** Whether a pair of numbers blends through core's `Interpolator.number`. */
export type LerpsNumbers = (from: number, to: number) => boolean

/** An `InterpolatorRegistry`'s service. */
type Service = InterpolatorRegistry.InterpolatorRegistry["Service"]

/** What a registry carries: its check, and the `resolve` it answers for. */
interface Carried {
  readonly resolve: Service["resolve"]
  readonly lerps: LerpsNumbers
}

/** Whether a value is what `attach` carries. Only `attach` writes `KEY`, so its fields are read as they are. */
const isCarried = Predicate.and(Predicate.hasProperty("resolve"), Predicate.hasProperty("lerps")) as Predicate.Refinement<unknown, Carried>

/** Where a registry's value carries it. */
const KEY: unique symbol = Symbol("@wardic/core/internal/lerpsNumbers")

/** The check of a registry that carries none, or one made with a `resolve` of its own: no pair. */
const NEVER: LerpsNumbers = () => false

/** `registry`, carrying `lerps`, which answers for its `resolve`. */
export const attach = (registry: Service, lerps: LerpsNumbers): Service => {
  const carried: Carried = { resolve: registry.resolve, lerps }
  return carry(registry, KEY, carried)
}

/** `registry`'s check, or one that says no to every pair when it carries none for its `resolve`. */
export const lerpsNumbersOf = (registry: Service): LerpsNumbers => {
  // Per leg (#460): statements.
  const carried = carriedOf(registry, KEY, isCarried)
  if (Option.isNone(carried)) return NEVER
  const { resolve, lerps } = carried.value
  if (resolve !== registry.resolve) return NEVER
  return lerps
}
