/**
 * A map's value at a key, made from the key when it has none.
 *
 * @internal
 */
// #1053: the shape core wrote out at each site (read, made when missing, set), here once. A module's cache
// keyed by an object is Effect's `Function.memoize`; this is for a map a call builds and reads.
import * as Predicate from "effect/Predicate"

/** A `Map` or a `WeakMap`, as `getOrInsertComputed` reads and writes it. */
interface Keyed<K, V> {
  readonly get: (key: K) => V | undefined
  readonly set: (key: K, value: V) => unknown
}

/**
 * `map`'s value at `key`, made from the key with `make` and set there when it has none, as TC39's
 * `Map.prototype.getOrInsertComputed`. A value stored as `undefined` reads as none, and is made again. A
 * `make` that captures nothing, declared once, costs no allocation of its own.
 */
export const getOrInsertComputed = <K, V>(map: Keyed<K, V>, key: K, make: (key: K) => V): V => {
  const known = map.get(key)
  if (Predicate.isNotUndefined(known)) return known
  const made = make(key)
  map.set(key, made)
  return made
}
