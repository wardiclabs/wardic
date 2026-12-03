/**
 * An object's transform keys: core's (`ReducedMotion.isTransform`), and the names Motion gives a transform
 * beside them, `translateX`, `translateY` and `translateZ`, the turn in the plane (`rotate`) and the skews.
 * A key named as Motion names a transform runs as one on any object: on a transform's spring when it gives
 * no transition, and snapped under reduced motion.
 *
 * @module
 */
// #1002 (ADR-0073, *Amendment (#1002)*, Q4): core's table lost the six only the DOM draws, but an object's
// keys are Motion's names (`animate(sprite, { rotate: 90 })`), so it adds them, as three adds `fov` and
// `zoom`. Plain objects' Environment, `OBJECTS`, gives this Default transition through its `layers`, over
// core's, which an Environment built on `WardicObject`'s takes otherwise: three's, since a scene draws none of
// the six (Q9, the review), and which leaves this module out of its bundle.
import * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"

/** Each of an object's own transform keys, with the key of core's it runs as: its twin, a translation's or a turn's. */
// Q3: a twin's transition, the same object, as the DOM's own keys take one.
const RUNS_AS: ReadonlyMap<string, string> = new Map([
  ["translateX", "x"],
  ["translateY", "y"],
  ["translateZ", "z"],
  ["rotate", "rotateZ"],
  ["skewX", "rotateZ"],
  ["skewY", "rotateZ"],
])

/** Whether `key` is one of an object's own transform keys, Motion's names beside core's. */
const isOwnTransformKey = (key: string): boolean => RUNS_AS.has(key)

/** Whether `key` is one of an object's transform keys: core's, or Motion's names beside them. */
const isTransformKey: Predicate.Predicate<string> = /*#__PURE__*/ Predicate.or(ReducedMotion.isTransform, isOwnTransformKey)

/** An object's Positional keys: its transform keys, which reduced motion snaps. */
export const positionalKeys: Layer.Layer<ReducedMotion.PositionalKeys> = /*#__PURE__*/ Layer.succeed(ReducedMotion.PositionalKeys, { isPositional: isTransformKey })

/** The transition `key` runs on toward `target` when its own isn't defined: Motion's, by its name. */
// Per key per Retarget: statements (docs/agents/effect-first.md, the hot path).
const transitionFor = (key: string, target: number | string): DefaultTransition.Transition => {
  const twin = RUNS_AS.get(key)
  if (Predicate.isUndefined(twin)) return DefaultTransition.byKey(key, target)
  return DefaultTransition.byKey(twin, target)
}

/** An object's Default transition: {@link transitionFor} for each key, Motion's keyframes tween through more than two stops. */
export const defaultTransition: Layer.Layer<DefaultTransition.DefaultTransition> = /*#__PURE__*/ Layer.succeed(DefaultTransition.DefaultTransition, {
  transitionFor,
  keyframes: DefaultTransition.KEYFRAMES_TWEEN,
})
