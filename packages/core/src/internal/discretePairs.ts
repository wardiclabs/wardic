/**
 * A Discrete pair's blend, as the registry that resolved it marks it: a pair no kind read both ends of. A key's
 * pair so marked is told to the binding's teller (`unstable/DiscretePairs`), where it gave one.
 *
 * @internal
 */
// #1107. A WeakSet, so a blend no one keeps goes with its mark: added once per Discrete pair resolved, a pair of
// strings once per registry, since its cache keeps the blend.

// Module state (#460, Q7): each Discrete pair's blend, weakly.
const DISCRETE = new WeakSet<object>()

/** `blend`, marked as a Discrete pair's. */
export const mark = <B extends object>(blend: B): B => {
  DISCRETE.add(blend)
  return blend
}

/** Whether `blend` is a Discrete pair's: one no kind read both ends of. */
export const isDiscrete = (blend: object): boolean => DISCRETE.has(blend)
