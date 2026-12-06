/**
 * Variable values in the DOM (#55, ADR-0035 *Amendment (#55)*; CONTEXT.md): a value that is wholly a
 * `var(--name)`, with or without a fallback, stands for that custom property's value on the element.
 * `variableValues(element)` is a Key rule bound to one element, which a binding adds to each leg it
 * builds (`InterpolatorRegistry.withKeyRules`). Motion's rule (`getVariableValue`,
 * css-variables-conversion.ts:18-53, and `DOMKeyframesResolver.readKeyframes` at 16c6122):
 *
 * - Either end that is a Variable value is resolved against the element, once, when the leg is
 *   built: the custom property's computed value, else its fallback, following a fallback that is
 *   itself a Variable value up to 4 deep. A numeric result is a number.
 * - The resolved pair goes on through `next`, so the rules after this one still apply (`"none"` →
 *   `var(--shadow)` grows from its Animatable none), then blends by value.
 * - The leg's last frame writes the target as written, so at rest the element follows the custom
 *   property again; a change mid-leg is followed from there.
 * - A Variable value that doesn't resolve leaves the pair as written: the rule declines, and it
 *   switches as a Discrete pair, as Motion's does. A `var()` inside a larger value is text (#158).
 * - One that resolves to a colour only the `colors` Feature reads, while the page reads none, is told
 *   to the leg's `UnreadColor`, which a binding gives as development's word (#1092) or the load of
 *   `colors`. So is such a colour at an end with no `var()`, written or read off the page as the leg
 *   starts (#1106): the rule takes that pair too, which goes on through `next` as it was.
 *
 * Client-only: it reads the element's computed style, after mount (ADR-0021).
 *
 * @module
 */
import * as Clock from "@wardic/core/Clock"
import type * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Str from "effect/String"
import { spacesRegistered } from "./colors.ts"
import { isUnreadColor, UnreadColor } from "./unread-color.ts"

/** A value a key blends: a number or a string. */
/** What a Variable value resolves to: a number or a string. */
type Value = number | string

/** A Variable value's custom property, and its fallback when it has one (Motion's `parseCSSVariable`). */
const PARTS_RE = /^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]*?))?\s*\)$/

/** The cheap first check: a string that starts as a `var()` does. */
const VAR_START_RE = /^\s*var\(/

/** How a character moves the bracket depth. */
const depthStep = (ch: string): number => Bool.match(ch === "(", { onTrue: () => 1, onFalse: () => Bool.match(ch === ")", { onTrue: () => -1, onFalse: () => 0 }) })

/** Brackets that close as they open: a fallback that is one value, not the rest of a longer string. */
const isBalanced = (text: string): boolean => {
  const end = Arr.reduce(Str.split(text, ""), 0, (depth, ch) => Bool.match(depth < 0, { onTrue: () => depth, onFalse: () => depth + depthStep(ch) }))
  return end === 0
}

/** A Variable value's parts: its custom property's name and its fallback. */
interface Parts {
  readonly name: string
  readonly fallback: Option.Option<string>
}

/**
 * A Variable value's parts, or `None` for any other value: `var(--name)` or `var(--name, fallback)`,
 * the fallback's brackets balanced, at any depth of nested `var()`s (a pattern alone stops at one).
 * So `var(--a, 1px) var(--b)` isn't one: two values side by side.
 */
const partsOf = (value: string): Option.Option<Parts> => {
  // Asked of a string end of every key, each leg (#460): one that doesn't start as one builds nothing.
  if (!VAR_START_RE.test(value)) return Option.none()
  return pipe(
    Option.fromNullishOr(PARTS_RE.exec(Str.trim(value))),
    Option.map(([, name, fallback]): Parts => ({ name, fallback: Option.map(Option.fromUndefinedOr(fallback), Str.trim) })),
    Option.filter((parts) => Option.match(parts.fallback, { onNone: () => true, onSome: isBalanced })),
  )
}

/** How deep a fallback that is itself a Variable value is followed (Motion's `maxDepth`). */
const MAX_DEPTH = 4

/** A numeric string, which a resolved value becomes a number from (Motion's `isNumericalString`). */
const NUMERIC_RE = /^-?\d*\.?\d+(?:e[-+]?\d+)?$/i

/** Whether `value` is a Variable value: a string that's wholly a `var()`. */
// CONTEXT.md's Variable value.
export const isVariableValue = (value: unknown): value is string => Predicate.isString(value) && Option.isSome(partsOf(value))

/** A resolved value as a key blends it: a number when it reads as one, else the string. */
const valueOf = (raw: string): Value => Bool.match(NUMERIC_RE.test(raw), { onTrue: () => Number.parseFloat(raw), onFalse: () => raw })

/**
 * What a Variable value stands for on `element`: its custom property's computed value, else its
 * fallback, a fallback that is itself a Variable value followed up to 4 deep. `None` when nothing
 * resolves. Reads the element's computed style.
 */
export const resolveVariable = (element: Element, value: string): Option.Option<Value> => resolveAt(element, value, 1)

/** {@link resolveVariable} at `depth`, following a fallback that's itself a Variable value. */
// #618 (F7): the depth counter was the public function's third parameter.
const resolveAt = (element: Element, value: string, depth: number): Option.Option<Value> => {
  if (depth > MAX_DEPTH) return Option.none()
  return Option.flatMap(partsOf(value), ({ name, fallback }) => {
    const own = Str.trim(getComputedStyle(element).getPropertyValue(name))
    if (Str.isNonEmpty(own)) return Option.some(valueOf(own))
    return pipe(
      fallback,
      Option.filter(Str.isNonEmpty),
      Option.flatMap((rest) =>
        Bool.match(isVariableValue(rest), {
          onTrue: () => resolveAt(element, rest, depth + 1),
          onFalse: () => Option.some(valueOf(rest)),
        })),
    )
  })
}

/** An end as the leg blends it: a Variable value resolved on `element`, any other value as it is. */
const endOf = (element: Element, value: Value): Option.Option<Value> =>
  Bool.match(isVariableValue(value), {
    onTrue: () => resolveVariable(element, value as string),
    onFalse: () => Option.some(value),
  })

/**
 * A blend that writes its target as written on the run's last Frame: a Variable value rests as the
 * `var()` itself, so the element follows its custom property again. Per frame: a statement `if`.
 */
const landOn =
  (blend: InterpolatorRegistry.KeyBlend, to: Value): InterpolatorRegistry.KeyBlend =>
  (t, done) => {
    if (done) return to
    return blend(t, done)
  }

/**
 * How long a leg holds its start while the Feature that reads a colour of it is on its way, in ms of
 * frame time: about where a wait starts to read as lag.
 */
// #1106, the grill's Q5′.
const HOLD_MS = 100

/**
 * `now`, a pair's blend as it resolved without the Feature that reads a colour of it, held at its start
 * while the Feature is on its way: once the page reads the colour, `again` resolves the pair, and the leg
 * goes on from its progress; after {@link HOLD_MS} of its frames on `clock`, or at its last frame, it's
 * `now`'s, switched, as it would have been at its first.
 */
// #1106 (the grill's Q3, Q5′). Per frame (ADR-0025): statements; the start read once, as the hold's first
// frame's time is. `again` runs once, the frame after the spaces register, by when each registry has
// forgotten the pair it resolved without them: not an Effect round trip per frame.
const holding = (now: InterpolatorRegistry.KeyBlend, again: Effect.Effect<InterpolatorRegistry.KeyBlend>, clock: Clock.Clock["Service"]): InterpolatorRegistry.KeyBlend => {
  const start = now(0, false)
  let since = Number.NaN
  let going: InterpolatorRegistry.KeyBlend | undefined
  return (t, done) => {
    if (Predicate.isNotUndefined(going)) return going(t, done)
    if (spacesRegistered()) {
      going = Effect.runSync(again)
      return going(t, done)
    }
    // Frame time, as a run's Hold counts it: the frame's own, or a Clock's that hasn't ticked yet.
    let at = clock.frameAt()
    if (Number.isNaN(at)) at = clock.now()
    if (Number.isNaN(since)) since = at
    if (done || at - since >= HOLD_MS) {
      going = now
      return now(t, done)
    }
    return start
  }
}

/**
 * `built`, after telling the leg's `UnreadColor` of each end (`a`, `b`) that is a colour the page can't
 * read yet, with that end as written (`from`, `to`): a Variable value that resolved to it, or the colour
 * itself. When either says the Feature that reads it is on its way, its blend holds its start a moment
 * ({@link holding}), on the leg's Clock. Most legs tell nothing, and read nothing.
 */
// #1092; #1106, any end, and the hold. Per leg (#460): statements; the Reference is read only for a pair with
// an end that tells. The two checks are kept as booleans, so the narrowing goes: a helper per end cost
// about 60 B gzipped in `s1-slim`. Both ends are told, each for its own word.
const withUnreadColorsTold = (key: string, from: Value, a: Value, to: Value, b: Value, built: Effect.Effect<InterpolatorRegistry.KeyBlend>): Effect.Effect<InterpolatorRegistry.KeyBlend> => {
  const fromUnread = isUnreadColor(a)
  const toUnread = isUnreadColor(b)
  if (!fromUnread && !toUnread) return built
  return Effect.flatMap(Effect.service(UnreadColor), (tell) => {
    const fromComing = fromUnread && tell(key, a as string, String(from))
    const toComing = toUnread && tell(key, b as string, String(to))
    if (!fromComing && !toComing) return built
    // A leg with no Clock has no frames to count: it switches, as it did.
    return Effect.flatMap(Effect.serviceOption(Clock.Clock), (clock) => {
      if (Option.isNone(clock)) return built
      return Effect.map(built, (now) => holding(now, built, clock.value))
    })
  })
}

/**
 * The Key rule for `element`'s Variable values: a pair with one at either end blends what they resolve
 * to on `element`, through the rules after it and then by value, and lands on its target as written. It
 * declines one that doesn't resolve. An end that is a colour the page can't read yet, resolved, written
 * or read off the page, is told to the leg's `UnreadColor`; a pair with one and no Variable value goes on
 * as it was. It declines every other pair.
 *
 * @example
 * yield* buildLegs.pipe(InterpolatorRegistry.withKeyRules([Variables.values(element)]))
 */
// #55. #1092: an end resolving to a colour the page can't read yet is told. #1106: one at either end, the
// Variable values' or not, so a colour read off the page as a leg starts brings `colors` too.
export const variableValues = (element: Element): InterpolatorRegistry.KeyRule => ({
  name: "variable values",
  blend: (key, from, to, _resolve, next) => {
    // Per key, each leg (#460): statements.
    if (!isVariableValue(from) && !isVariableValue(to)) {
      if (!isUnreadColor(from) && !isUnreadColor(to)) return Option.none()
      return Option.some(withUnreadColorsTold(key, from, from, to, to, next(key, from, to)))
    }
    return Option.map(Option.all([endOf(element, from), endOf(element, to)]), ([a, b]) =>
      withUnreadColorsTold(key, from, a, to, b, Effect.map(next(key, a, b), (blend) => landOn(blend, to))))
  },
})
