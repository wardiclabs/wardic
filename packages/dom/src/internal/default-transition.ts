/**
 * The DOM Environment's Default transition (CONTEXT.md; ADR-0051, #357): Motion's, by value
 * (`.reference/motion` at 16c6122, `motion-dom/src/animation/utils/default-transitions.ts`,
 * `getDefaultTransition`):
 * - a transform but a scale, the DOM's own among them (`translateX`, `rotate`, `skewX`, the element's
 *   own depth `transformPerspective`…): a spring, 500 / 25, at rest under 10 px/s;
 * - `scale`, `scaleX`, `scaleY`: a spring, 550, critically damped toward 0 (2·√550), else 30;
 * - anything else (opacity, colours, a box's size, a filter): a 0.3 s tween on
 *   `cubic-bezier(0.25, 0.1, 0.35, 1)`, "a slightly shallower version of the browser's default ease".
 *
 * - more than two keyframes (#429): Motion's `keyframesTransition`, a 0.8 s tween, each Interval on
 *   `easeOut`, the `ease` Motion's `animateMotionValue` gives every value before its default.
 *
 * `DomLive` provides the Layer.
 *
 * @module
 */
// #882 (ADR-0073, *Amendment (#882)*, Q2): core's table, `DefaultTransition.byKey`, the same objects.
import * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import * as TransformKeys from "./transform-keys.ts"

/** The transition through more than two keyframes, as Motion's `keyframesTransition`: a 0.8 s tween, eased out. */
export const keyframes: DefaultTransition.KeyframesTransition = DefaultTransition.KEYFRAMES_TWEEN

/**
 * The key of core's each of the DOM's own transform keys runs as: its twin, a translation's or a turn's.
 * The element's own depth runs as a turn's, so a depth and a turn leaving together decay in step.
 */
// #887 (ADR-0073, *Amendment (#887)*, Q10): core's `byKey` knows core's transforms; the DOM's own take a
// twin's, the same object. #1002 (*Amendment (#1002)*, Q3): the six core named until then.
const RUNS_AS: ReadonlyMap<string, string> = new Map([
  ["translateX", "x"],
  ["translateY", "y"],
  ["translateZ", "z"],
  ["rotate", "rotateZ"],
  ["skewX", "rotateZ"],
  ["skewY", "rotateZ"],
  [TransformKeys.PERSPECTIVE, "rotateY"],
])

/** The transition `key` runs on toward `target` when its own isn't defined, in the DOM: Motion's. */
// Per key per Retarget: statements (docs/agents/effect-first.md, the hot path).
export const transitionFor = (key: string, target: number | string): DefaultTransition.Transition => {
  const twin = RUNS_AS.get(key)
  if (Predicate.isUndefined(twin)) return DefaultTransition.byKey(key, target)
  return DefaultTransition.byKey(twin, target)
}

/** The DOM Environment's `DefaultTransition.DefaultTransition`. */
export const DefaultTransitionDomLive: Layer.Layer<DefaultTransition.DefaultTransition> = /*#__PURE__*/ Layer.succeed(DefaultTransition.DefaultTransition, { transitionFor, keyframes })
