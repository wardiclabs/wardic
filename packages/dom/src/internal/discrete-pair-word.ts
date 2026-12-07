/**
 * Development's word on a key's Discrete pair: a pair no interpolator reads both ends of, which switches to its
 * target at the first frame (core's `unstable/DiscretePairs`). Said when one end is a value an interpolator
 * reads on its own, once per key and pair on the page, as `WARDIC_CANT_BLEND`, through the runtime's reporter.
 * A pair neither end of which is read switches by design, with no word.
 *
 * @module
 */
// #1107. A binding gives the teller in development alone (`ElementSetup.SPINE_DIAGNOSTICS`), so a production
// build carries none of this.
import * as Diagnostic from "@wardic/core/unstable/Diagnostic"
import * as DiscretePairs from "@wardic/core/unstable/DiscretePairs"
import type * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Effect from "effect/Effect"
import { isUnreadColor } from "./unread-color.ts"

/** How many pairs the page keeps having told of before it starts over, as a registry's cache does. */
const TOLD_CAPACITY = 1024

// Module state (#460, Q7): the page's pairs already told of, by key and ends, bounded.
const toldPairs = new Set<string>()

/** A name an object literal writes bare. */
const BARE_KEY = /^[A-Za-z_$][\w$]*$/

/** A key as an object literal writes it: bare where it's a name, quoted otherwise (`"margin-left"`). */
const keyAsWritten = (key: string): string => {
  if (BARE_KEY.test(key)) return key
  return JSON.stringify(key)
}

/** What's said of `key`'s Discrete pair from `from` to `to`. */
export const discretePairWord = (key: string, from: number | string, to: number | string): string =>
  `\`${key}\`: can't blend \`${String(from)}\` into \`${String(to)}\`: no interpolator reads both, so it switches to \`${String(to)}\` at the first frame. ` +
  `Write both ends the same way (two lengths in one unit, two colours, two shapes alike), or set it with no animation ` +
  `(\`transition: { ${keyAsWritten(key)}: { duration: 0 } }\`) where switching is meant.`

/** Whether an interpolator reads `value` on its own: `resolve` blends it with itself. */
const readAlone = (resolve: InterpolatorRegistry.ResolveByValue, value: number | string): Effect.Effect<boolean> =>
  Effect.map(resolve(value, value), (blend) => !DiscretePairs.isDiscrete(blend))

/**
 * Tells of `key`'s Discrete pair, once per key and pair on the page, where an interpolator reads one end on its
 * own. Not of a pair with a colour at either end only the `colors` Feature reads, while the page reads none: that
 * one blends once `colors` arrives, and the binding has its own word for it, or loads it.
 */
// #1106's: a hook ward holds such a leg while `colors` loads; any other says WARDIC_FEATURE_MISSING.
export const tellDiscretePair: DiscretePairs.Tell = (key, from, to, resolve) => {
  if (isUnreadColor(from) || isUnreadColor(to)) return Effect.void
  const id = `${key}\n${String(from)}\n${String(to)}`
  if (toldPairs.has(id)) return Effect.void
  if (toldPairs.size >= TOLD_CAPACITY) toldPairs.clear()
  toldPairs.add(id)
  const said = Diagnostic.report("WARDIC_CANT_BLEND", discretePairWord(key, from, to))
  return Effect.flatMap(readAlone(resolve, from), (fromRead) => {
    if (fromRead) return said
    return Effect.flatMap(readAlone(resolve, to), (toRead) => {
      if (toRead) return said
      return Effect.void
    })
  })
}
