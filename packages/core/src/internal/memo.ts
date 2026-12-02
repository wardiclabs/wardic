/**
 * Values made once and kept: one per key in a map, or one for a thunk.
 *
 * @internal
 */
// #1053: the shapes core wrote out at each site, a `let` read, made when missing and set, here once.
import type { LazyArg } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"

/** A `Map` or a `WeakMap`, as `getOrInsert` reads and writes it. */
interface Keyed<K, V> {
  readonly get: (key: K) => V | undefined
  readonly set: (key: K, value: V) => unknown
}

/**
 * `map`'s value at `key`, made from the key with `make` and set there when it has none. A `make` that
 * captures nothing, declared once, costs no allocation of its own.
 */
export const getOrInsert = <K, V>(map: Keyed<K, V>, key: K, make: (key: K) => V): V => {
  const known = map.get(key)
  if (Predicate.isNotUndefined(known)) return known
  const made = make(key)
  map.set(key, made)
  return made
}

/** A value made at its first read and kept. */
export interface Lazy<A> {
  /** The value: made at the first call, and the same one at every call after. */
  readonly get: LazyArg<A>
  /** The value once it's made, without making it: `None` before. */
  readonly made: () => Option.Option<A>
}

/** `make`'s value, made at the first `get` and kept. */
export const lazyOf = <A>(make: LazyArg<A>): Lazy<A> => {
  const kept = MutableRef.make(Option.none<A>())
  return {
    get: () => {
      const known = MutableRef.get(kept)
      if (Option.isSome(known)) return known.value
      const value = make()
      MutableRef.set(kept, Option.some(value))
      return value
    },
    made: () => MutableRef.get(kept),
  }
}

/** `make`'s value, made at the first call and kept for every call after. */
export const lazy = <A>(make: LazyArg<A>): LazyArg<A> => lazyOf(make).get
