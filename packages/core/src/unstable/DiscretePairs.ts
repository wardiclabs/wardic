/**
 * What a binding hears of a key's Discrete pair: a pair no kind reads both ends of, which switches to its
 * target at the first frame. The teller decides what to say of it: a pair one end of which a kind reads on its
 * own (`isDiscrete` of what `resolve` gives that end with itself is false) is a value an app most likely meant
 * to animate, beside one nothing blends it with; a pair with neither end read switches by design.
 *
 * The teller is the binding's, given in development alone, so a production build carries none of it. With
 * none given, nothing is told.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// #1107: a Discrete pair switched with no word. Core names no Environment's syntax (ADR-0036): which values a
// kind reads is the registry's to say, through `resolve`, and the word is the binding's.
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as InterpolatorRegistry from "../InterpolatorRegistry.ts"
import * as Internal from "../internal/discretePairs.ts"

/** Tells of `key`'s Discrete pair, from `from` to `to`, with the registry's `resolve` that found it so. */
export type Tell = (key: string, from: number | string, to: number | string, resolve: InterpolatorRegistry.ResolveByValue) => Effect.Effect<void>

/** The binding's teller of Discrete pairs, if it gave one: none, by default. */
export const DiscretePairs: Context.Reference<Tell | undefined> = /*#__PURE__*/ Context.Reference<Tell | undefined>("@wardic/core/unstable/DiscretePairs", {
  defaultValue: () => undefined,
})

/** Whether `blend`, from a registry's `resolve`, is a Discrete pair's: one no kind read both ends of. */
export const isDiscrete: (blend: object) => boolean = Internal.isDiscrete
