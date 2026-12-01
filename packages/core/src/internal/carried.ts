/**
 * A value a service carries beside its stable shape, under a key of its own: how core hands Wardic's own code
 * what a stable service doesn't say, with no member added to the service.
 *
 * @internal
 */
// #1030 (a Renderer's projector, `unstable/Projector.ts`) and #1036 (the registry's number check,
// `internal/lerpsNumbers.ts`). A spread of the service keeps what it carries: a symbol key is copied too.
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"

/** `self`, carrying `value` under `key`. */
export const carry = <S extends object>(self: S, key: symbol, value: unknown): S => ({ ...self, [key]: value })

/** What `self` carries under `key`, when `is` holds of it; `None` otherwise. */
export const carriedOf = <A>(self: object, key: symbol, is: Predicate.Refinement<unknown, A>): Option.Option<A> => {
  // Per leg (#460): statements.
  if (!Predicate.hasProperty(self, key)) return Option.none()
  const value = self[key]
  if (!is(value)) return Option.none()
  return Option.some(value)
}
