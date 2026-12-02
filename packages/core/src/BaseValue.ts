/**
 * Where a key starts, and where it returns: a Subject's Base value for a key is the first of its base
 * target (its `animate`, else an inherited variant, else its `initial`), its `initial`, its own `style`,
 * the values it started at, and its Own value, which its Environment reads off it. `of` finds it, and
 * `start` finds where a key with no value yet starts. Pure, and shared by every binding and Environment.
 *
 * @example
 * import * as BaseValue from "@wardic/core/BaseValue"
 *
 * BaseValue.of("opacity", { base: {}, initial: { opacity: 0 }, style: () => Option.none(), own: readOwn })
 * // Option.some({ value: 0, source: "initial" }): where opacity returns once nothing sets it
 */
// Base values (ADR-0022). The read of a Subject's own value is the Environment's (`@wardic/dom`'s
// `ownValues`). Tier 2, for binding and Environment authors, and Effect-native: a missing
// value is an `Option` (ADR-0008 as amended by ADR-0025). Pure and per Subject, so quiet: no span, no log.
import * as Option from "effect/Option"
import * as Rec from "effect/Record"
import type * as Values from "./Values.ts"

/**
 * Each transform key's identity: the value that leaves a Subject untransformed, 1 for a scale and 0 for
 * a translation or rotation. A transform key's Own value is its identity, as Motion's is. These are core's:
 * the translations, scales and turns about each axis, which every Environment draws, and a Path's turn
 * (`pathRotation`), which core's path legs write. An Environment adds keys of its own.
 */
// Motion's `defaultTransformValue` (motion-dom parse-transform.ts:62-64 at 16c61222c4166bbef5ff6ab0051192faa79fa8c8),
// and what Motion uses at runtime, since every motion element's read takes its projected branch
// (HTMLVisualElement.ts:51), over the keys of Motion's list a scene draws too. #1002 (ADR-0073, *Amendment
// (#1002)*): the six only the DOM draws, `translateX`/`Y`/`Z`, `rotate` and `skewX`/`Y`, moved to
// `@wardic/dom`'s table, which also adds its own depth (#887); `@wardic/object` adds them to its keys.
export const TRANSFORM_IDENTITY: Readonly<Record<string, number>> = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  // A scene's third axis (ADR-0069 decision 4, #883); the DOM draws it with #887.
  scaleZ: 1,
  // A path's turn (#438, Motion's `pathRotation`): core's path legs write it; the DOM adds it onto `rotate`.
  pathRotation: 0,
  rotateX: 0,
  rotateY: 0,
  rotateZ: 0,
})

/** A transform key's identity (see {@link TRANSFORM_IDENTITY}), or `None` for any other key, prototype names included. */
export const transformIdentity = (key: string): Option.Option<number> => Rec.get(TRANSFORM_IDENTITY, key)

/** Which link of the chain a Base value came from. */
export type BaseSource = "base" | "initial" | "style" | "started" | "own"

/** A Base value and the link it came from. */
export interface BaseValue {
  readonly value: number | string
  readonly source: BaseSource
}

/** A per-key lookup: a value, or `None` for none. */
export type ValueLookup = (key: string) => Option.Option<number | string>

/**
 * The links of a key's chain, in order.
 *
 * - `base`: the base of the Ward's Override stack: its own `animate`, else an inherited variant,
 *   else its `initial`.
 * - `initial`: the Subject's `initial` values, an inherited `initial` among them.
 * - `style`: the Subject's user style for the key, coerced to the key's shape; a surface
 *   with no style link passes `() => Option.none()`.
 * - `started`: the values a Subject with `initial={false}` started at, its `animate` at mount, as
 *   Motion's `baseTarget`; such a Subject passes an empty `initial`. Optional: left out, no value.
 * - `own`: the Subject's Own value, read by its Environment; asked only when every earlier
 *   link misses.
 */
// ADR-0007 (the base); #50 (an inherited `initial`); #134 (`started`).
export interface BaseSources {
  readonly base: Values.Values
  readonly initial: Values.Values
  readonly style: ValueLookup
  readonly started?: Values.Values | undefined
  readonly own: ValueLookup
}

/** A link's own value for `key`, by own property only; a key set to `undefined` has none. */
const own = (values: Values.Values, key: string): Option.Option<number | string> =>
  Option.flatMap(Rec.get(values, key), Option.fromUndefinedOr)

/**
 * A key's Base value: where it returns once no layer sets it. The first link that has the
 * key wins: `base`, then `initial`, then `style`, then `started`, then `own`. A later link
 * is never asked once one hits. `None` means no link has it, so the key doesn't return (it
 * stays where it is).
 */
export const of = (key: string, sources: BaseSources): Option.Option<BaseValue> =>
  Option.map(own(sources.base, key), (value): BaseValue => ({ value, source: "base" })).pipe(
    Option.orElse(() => Option.map(own(sources.initial, key), (value): BaseValue => ({ value, source: "initial" }))),
    Option.orElse(() => Option.map(sources.style(key), (value): BaseValue => ({ value, source: "style" }))),
    Option.orElse(() =>
      Option.map(
        Option.flatMap(Option.fromUndefinedOr(sources.started), (started) => own(started, key)),
        (value): BaseValue => ({ value, source: "started" }),
      ),
    ),
    Option.orElse(() => Option.map(sources.own(key), (value): BaseValue => ({ value, source: "own" }))),
  )

/**
 * Where a key with no value yet starts: its `style` value, else its Own value. `None` when neither has
 * one: start the key at its target, with no motion, as Motion does.
 */
// `initial` already seeds the Subject's values (ADR-0003). Motion's `unresolvedKeyframes[0] =
// finalKeyframe` (KeyframesResolver.ts:226-228).
export const start = (key: string, sources: Pick<BaseSources, "style" | "own">): Option.Option<BaseValue> =>
  Option.map(sources.style(key), (value): BaseValue => ({ value, source: "style" })).pipe(
    Option.orElse(() => Option.map(sources.own(key), (value): BaseValue => ({ value, source: "own" }))),
  )
