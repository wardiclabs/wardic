/**
 * The DOM Environment's **Key rules** (CONTEXT.md; ADR-0035): how a CSS property's pair blends,
 * by the property's name, which core's `InterpolatorRegistry` asks before blending a pair by value.
 * Core holds none. Both rules take a key by its CSS name or in camelCase (`box-shadow`, `boxShadow`):
 * `WardicValues` types keys as CSS names, and camelCase works as well.
 *
 * - **`visibility`** (ADR-0024, decision 4): `display` and `visibility` turning to `none` or
 *   `hidden` show their start until the run's last Frame (Motion's `mixVisibility`), keyed on the
 *   Frame's `done`, so a spring crossing its target can't flicker them.
 * - **`animatableNone`** (ADR-0015, *Amendment (#61)*): an empty end (`"none"`, `0`, `"0"`, a zero
 *   with a unit) facing a complex value or a lone colour stands for that value at zero, numbers 0
 *   and colours transparent (Motion's `getAnimatableNone`). A filter puts each function at its
 *   identity and a mask keeps its colours opaque. A plain length isn't a template: `none` isn't 0
 *   for `max-height`. A shadow list (`box-shadow`, `text-shadow`) blends shadow by shadow: a length
 *   missing from either end's shadow counts as 0 (the target's since #1086), and a missing shadow
 *   grows from its zero. Either way the run's last Frame writes the target as given, so a shadow,
 *   filter or fill animated to `none` rests at `none`, with no stacking context, containing block or
 *   painted fill left.
 * - **`filterLists`** (#1085; CSS Filter Effects 1, "Interpolation of Filters"): two filter lists
 *   blend function by function, each function in the browser's computed spelling first (`110%` as
 *   `1.1`, `0.5turn` as `180deg`, a drop-shadow's colour first and its omitted blur `0px`), a list
 *   whose names start the other's taking the other's functions at their identity, as `none` does.
 *   The run's last Frame writes the target as given. Lists whose names differ, or that hold a
 *   `url()`, switch at the first frame with a warning, as a pair core can't blend does, not at 50%
 *   as the browser does. Lists of the same functions spelt alike are left to core, as before.
 *
 * Each rule declines synchronously, allocating nothing, for a key it can't take: the registry asks
 * every rule for every key of every leg it builds. The blends they hand back are on the per-frame
 * path (ADR-0025): statement `if`s, and a counted loop for a shadow list.
 *
 * @module
 */
import * as Interpolator from "@wardic/core/Interpolator"
import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Diagnostic from "@wardic/core/unstable/Diagnostic"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Str from "effect/String"
import { type Color, cssColor, formatColor, parseColor } from "./colors.ts"
import { cssComplex } from "./complex.ts"
import { dashCase } from "./svg.ts"

/** A value a key blends: a number or a string. */
type Value = number | string

/** A pair the registry blends by value. */
type Pair = readonly [from: Value, to: Value]

/** A key's pairs, from the Animatable none rule: one, or, for a shadow list, one per shadow. */
interface Prepared {
  readonly pairs: ReadonlyArray<Pair>
}

// The DOM's own Interpolators' `parse` and `format` (ADR-0036; plain functions since #511): a
// template's colours are tokens and its `var()`s text, as the DOM's registry reads them, so a zero
// keeps a variable's name as written (#160).
const decodeComplex = cssComplex.parse
const encodeComplex = cssComplex.format
const decodeColor = parseColor
const encodeColor = formatColor

/** The keys whose empty end takes each filter function's identity (Motion's `filter` type, and the backdrop it leaves out). */
const FILTER_KEYS: ReadonlySet<string> = new Set(["filter", "-webkit-filter", "backdrop-filter", "-webkit-backdrop-filter"])
/** The keys whose empty end keeps its colours opaque (Motion's `mask` type, and the images it leaves out). */
const MASK_KEYS: ReadonlySet<string> = new Set(["mask", "-webkit-mask", "mask-image", "-webkit-mask-image"])
/** The keys matched shadow by shadow. */
const SHADOW_KEYS: ReadonlySet<string> = new Set(["box-shadow", "text-shadow"])

/** Whether `key`, written either way, is in `keys`. */
const isOneOf =
  (keys: ReadonlySet<string>): Predicate.Predicate<string> =>
  (key) =>
    keys.has(dashCase(key))

// Built once (#460): `mayApply` asks of every key, each leg.
const isFilterKey = isOneOf(FILTER_KEYS)
const isMaskKey = isOneOf(MASK_KEYS)
const isShadowKey = isOneOf(SHADOW_KEYS)

/** The filter functions whose identity is 1 (or 100%); every other is at its identity at 0 (Motion's `maxDefaults`). */
const IDENTITY_ONE: ReadonlySet<string> = new Set(["brightness", "contrast", "saturate", "opacity"])

/** The words an empty end can be. */
const EMPTY_WORDS: ReadonlySet<string> = new Set(["none", "0"])
/** A zero with a unit: `"0px"`, `"0%"`, `"0deg"` (Motion's `isZeroValueString`). */
const ZERO_WITH_UNIT_RE = /^0[^.\s]+$/

/** An empty string end: `"none"`, `"0"`, or a zero with a unit. */
const isEmptyWord: Predicate.Predicate<string> = Predicate.mapInput(
  Predicate.or((word: string) => EMPTY_WORDS.has(word), (word: string) => ZERO_WITH_UNIT_RE.test(word)),
  Str.trim,
)

/** The number 0. */
const isZero: Predicate.Predicate<Value> = (value) => value === 0

/** An empty end (Motion's `isNone`): the number 0, `"none"`, `"0"`, or a zero with a unit. */
const isEmptyEnd: Predicate.Predicate<Value> = Predicate.or(isZero, (value: Value) => Predicate.isString(value) && isEmptyWord(value))

/** The first number in a filter function's arguments. */
const FIRST_NUMBER_RE = /-?\d*\.?\d+(?:e[-+]?\d+)?/i

/** How an empty end's colours turn: transparent, or opaque in a mask. */
type ColorTurn = (color: Color) => Color

const transparent: ColorTurn = (color) => ({ ...color, alpha: 0 })
const opaque: ColorTurn = (color) => ({ ...color, alpha: 1 })

/** A number written straight after a `/`: a `calc()` divisor, kept, since a 0 there is NaN (Motion's `convertToZero`). */
const isDivisor = (partBefore: string): boolean => Str.endsWith("/")(Str.trim(partBefore))

/** A colour token of the DOM's complex tier. */
const isColorToken = (token: Interpolator.KindToken): token is { readonly kind: string; readonly value: Color } => token.kind === cssColor.name

/** A complex value at zero: every number 0 (but a divisor), every colour turned. */
const zeroComplex = (complex: Interpolator.Complex, turn: ColorTurn): string =>
  encodeComplex({
    parts: complex.parts,
    tokens: Arr.map(complex.tokens, (token, i): Interpolator.ComplexToken =>
      Match.value(token).pipe(
        Match.when(Predicate.isNumber, (n) =>
          Bool.match(isDivisor(complex.parts[i]), { onTrue: () => n, onFalse: () => 0 })),
        Match.when(isColorToken, (color) => ({ kind: color.kind, value: turn(color.value) })),
        Match.orElse((token) => token),
      )),
  })

/** A value at zero, as a complex value or a lone colour; `None` when it's neither. */
const zeroOf = (value: string, turn: ColorTurn): Option.Option<string> =>
  Option.orElse(
    Option.map(decodeComplex(value), (complex) => zeroComplex(complex, turn)),
    () => Option.map(decodeColor(value), (color) => encodeColor(turn(color))),
  )

/** How many numbers a complex value holds outside its colours: what complex matching counts. 0 for one that isn't. */
const numberCountOf = (value: string): number =>
  Option.match(decodeComplex(value), {
    onNone: () => 0,
    onSome: (complex) => Arr.filter(complex.tokens, Predicate.isNumber).length,
  })

/** A top-level comma: one not inside a bracket (a shadow's colour, `rgba(…)`, holds commas). One level deep, as shadows are. */
const TOP_LEVEL_COMMA_RE = /,(?![^(]*\))/

/** A filter's functions, each with what's in its brackets, one bracket level deep (`drop-shadow(0px 0px 4px rgb(…))`). */
const FILTER_FUNCTION_RE = /[a-z-]+\((?:[^()]|\([^()]*\))*\)/gi

/** A shadow list's shadows, trimmed. */
const shadowsOf = (value: string): ReadonlyArray<string> => Arr.filter(Arr.map(value.split(TOP_LEVEL_COMMA_RE), Str.trim), Str.isNonEmpty)

/** A filter's functions. */
const filterFunctionsOf = (value: string): ReadonlyArray<string> => Option.getOrElse(Str.match(FILTER_FUNCTION_RE)(value), () => [])

/**
 * One filter function at its identity (Motion's `applyDefaultFilter`): its first number becomes 1
 * (or 100) for `brightness`, `contrast`, `saturate` and `opacity`, 0 for the rest, keeping its unit.
 * A `drop-shadow()` grows from a transparent zero, as a shadow does (#61; Motion keeps it as is).
 * One with no number (`url(#f)`) stays as it is.
 */
const filterFunctionAtIdentity = (fn: string): string => {
  const name = Str.trim(fn.slice(0, Math.max(0, fn.indexOf("("))))
  const args = fn.slice(fn.indexOf("(") + 1, fn.lastIndexOf(")"))
  return Bool.match(name === "drop-shadow", {
    onTrue: () => Option.getOrElse(zeroOf(fn, transparent), () => fn),
    onFalse: () =>
      Option.match(Option.fromNullishOr(FIRST_NUMBER_RE.exec(args)), {
        onNone: () => fn,
        onSome: ([number]) => {
          const unit = Str.replace(number, "")(args)
          const one = Bool.match(Str.isEmpty(unit), { onTrue: () => 1, onFalse: () => 100 })
          const identity = Bool.match(IDENTITY_ONE.has(name), { onTrue: () => one, onFalse: () => 0 })
          return `${name}(${identity}${unit})`
        },
      }),
  })
}

/** A filter at its identity: each top-level function at its own (Motion's `filter.getAnimatableNone`). */
const filterAtIdentity = (value: string): Option.Option<string> =>
  Option.map(decodeComplex(value), () => Arr.join(Arr.map(filterFunctionsOf(value), filterFunctionAtIdentity), " "))

/** What `key`'s empty end stands for, facing `template` (CONTEXT.md's Animatable none); `None` when `template` can't be one. */
const noneOf = (key: string, template: string): Option.Option<string> =>
  Bool.match(isFilterKey(key), {
    onTrue: () => filterAtIdentity(template),
    onFalse: () => zeroOf(template, Bool.match(isMaskKey(key), { onTrue: () => opaque, onFalse: () => transparent })),
  })

/** `auto`, which carries nothing to grow from. */
const isAuto: Predicate.Predicate<string> = (s) => Str.trim(s) === "auto"

/** An end a template can come from: a string other than an empty end or `auto`. */
const templateOf = (value: Value): Option.Option<string> =>
  Option.filter(Option.liftPredicate(value, Predicate.isString), Predicate.not(Predicate.or(isEmptyWord, isAuto)))

/** `from` empty and `to` a template: the pair from `to`'s Animatable none. */
const fromNone = (key: string, from: Value, to: Value): Option.Option<Prepared> =>
  pipe(
    Option.liftPredicate(from, isEmptyEnd),
    Option.flatMap(() => templateOf(to)),
    Option.flatMap((template) => noneOf(key, template)),
    Option.map((none): Prepared => ({ pairs: [[none, to]] })),
  )

/** `to` empty and `from` a template: the pair to `from`'s Animatable none, landing on `to` as given. */
const toNone = (key: string, from: Value, to: Value): Option.Option<Prepared> =>
  pipe(
    Option.liftPredicate(to, isEmptyEnd),
    Option.flatMap(() => templateOf(from)),
    Option.flatMap((template) => noneOf(key, template)),
    Option.map((none): Prepared => ({ pairs: [[from, none]] })),
  )


/** A number's unit, at the start of the text after it: its letters or `%`, perhaps none. */
const UNIT_RE = /^[a-z%]*/i

/**
 * A shadow with `missing` lengths more, each `0px`, straight after its last length and its unit
 * (#1086), where CSS writes a blur and a spread: a colour between two lengths isn't a shadow, so the
 * frames, written from the target's text, would be dropped. As given with none missing, or no length.
 */
const withZeroLengths = (shadow: string, missing: number): string => {
  if (missing === 0) return shadow
  // `$&` writes the unit back before the zeros.
  const zeros = Str.replace(UNIT_RE, "$&" + Str.repeat(missing)(" 0px"))
  return Option.match(decodeComplex(shadow), {
    onNone: () => shadow,
    onSome: (complex) => {
      // The part after the last number; 0, the text before the first token, with none.
      const after = Arr.reduce(complex.tokens, 0, (at, token, i) => {
        if (Predicate.isNumber(token)) return i + 1
        return at
      })
      if (after === 0) return shadow
      return encodeComplex({
        parts: Arr.map(complex.parts, (part, i) => {
          if (i === after) return zeros(part)
          return part
        }),
        tokens: complex.tokens,
      })
    },
  })
}

/**
 * One shadow's pair: a shadow missing from one end is the other's Animatable none, and an end with
 * fewer numbers than the other takes 0s for the missing lengths (CSS's default for an omitted blur
 * or spread). The start's are appended: matching is kind by kind in order, so where they go in its
 * text doesn't matter. The target's go after its last length (#1086), its text being the frames'.
 */
const shadowPair = (from: Option.Option<string>, to: Option.Option<string>): Pair => {
  const a = Option.getOrElse(from, () => Option.getOrElse(Option.flatMap(to, (t) => zeroOf(t, transparent)), () => "none"))
  const b = Option.getOrElse(to, () => Option.getOrElse(Option.flatMap(from, (f) => zeroOf(f, transparent)), () => "none"))
  const missing = numberCountOf(b) - numberCountOf(a)
  return [a + Str.repeat(Math.max(0, missing))(" 0px"), withZeroLengths(b, Math.max(0, -missing))]
}

/** One pair, `from` → `to` as given: matching shadow by shadow changed nothing. */
const isAsGiven =
  (from: Value, to: Value): Predicate.Predicate<ReadonlyArray<Pair>> =>
  (pairs) =>
    Arr.match(pairs, {
      onEmpty: () => false,
      onNonEmpty: ([[a, b], ...rest]) => Bool.and(rest.length === 0, Bool.and(a === from, b === to)),
    })

/**
 * A shadow list's pairs, shadow by shadow (#61): `None` unless both ends are strings and matching
 * them shadow by shadow changes anything (more than one shadow, or a start short of numbers).
 */
const shadows = (key: string, from: Value, to: Value): Option.Option<Prepared> =>
  pipe(
    Option.liftPredicate(key, isShadowKey),
    Option.flatMap(() => Option.all([Option.liftPredicate(from, Predicate.isString), Option.liftPredicate(to, Predicate.isString)])),
    Option.map(([a, b]) => {
      const as = shadowsOf(a)
      const bs = shadowsOf(b)
      return Arr.makeBy(Math.max(as.length, bs.length), (i) => shadowPair(Arr.get(as, i), Arr.get(bs, i)))
    }),
    Option.filter(Predicate.not(isAsGiven(from, to))),
    Option.map((pairs): Prepared => ({ pairs })),
  )

/** An end a template can come from, checked cheaply: a string other than an empty end or `auto`. */
const isTemplateEnd: Predicate.Predicate<Value> = (value) => Predicate.isString(value) && !isEmptyWord(value) && !isAuto(value)

/**
 * Whether any rule here can apply: an empty end facing a template, or a shadow key between two
 * strings. Checked first, allocating nothing, so a pair no rule applies to (`opacity` from `0`,
 * `pointer-events` to `none`) never reaches the `Option` chains below: their calls at stream
 * build, through library functions the frame path shares, cost Node's `animateValues` about 5%
 * per frame when it ran after other workloads (#61's bench). Per key, each leg: statements (#460).
 */
const mayApply = (key: string, from: Value, to: Value): boolean => {
  if (isEmptyEnd(from) && isTemplateEnd(to)) return true
  if (isEmptyEnd(to) && isTemplateEnd(from)) return true
  return isShadowKey(key) && Predicate.isString(from) && Predicate.isString(to)
}

/**
 * `key`'s pairs (#61): from or to its Animatable none when one end is empty, or shadow by shadow
 * for a shadow list. `None` when neither applies: the rule declines.
 */
const prepare = (key: string, from: Value, to: Value): Option.Option<Prepared> => {
  if (!mayApply(key, from, to)) return Option.none()
  return pipe(
    fromNone(key, from, to),
    Option.orElse(() => toNone(key, from, to)),
    Option.orElse(() => shadows(key, from, to)),
  )
}

// --- Two filter lists (#1085) --------------------------------------------------------------------

/** The filter functions taking an amount: a percentage reads as a number, and empty brackets as 1 (CSS's computed form). */
const AMOUNT_FUNCTIONS: ReadonlySet<string> = new Set(["brightness", "contrast", "grayscale", "invert", "opacity", "saturate", "sepia"])

/** Degrees in one of each angle unit, a bare number for a 0. */
const DEGREES: ReadonlyMap<string, number> = new Map([["", 1], ["deg", 1], ["grad", 0.9], ["rad", 180 / Math.PI], ["turn", 360]])

/** A number and its unit, the whole of an argument: `110%`, `0.5turn`, `4px`, `0`. Not `calc(…)`. */
const QUANTITY_RE = /^(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)([a-z%]*)$/i

/** Every number in a function, for its shape. */
const NUMBERS_RE = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi

/** Whitespace outside brackets: where a drop-shadow's colour and lengths part. */
const TOP_LEVEL_SPACE_RE = /\s+(?![^(]*\))/

/** A `var()`: `variableValues` resolves a Subject's own first, and core blends one as text, so the rule leaves a list holding one alone. */
const hasVariable: Predicate.Predicate<string> = Str.includes("var(")

/** A number and its unit alone: a drop-shadow's length, not its colour. */
const isQuantity: Predicate.Predicate<string> = (part) => QUANTITY_RE.test(part)

/** A filter function's name, in lower case. */
const nameOf = (fn: string): string => Str.toLowerCase(Str.trim(fn.slice(0, Math.max(0, fn.indexOf("(")))))

/** What a filter function's brackets hold, trimmed. */
const argsOf = (fn: string): string => Str.trim(fn.slice(fn.indexOf("(") + 1, fn.lastIndexOf(")")))

/** A `url()`, which no filter list blends through (CSS Filter Effects 1). */
const isUrl = (fn: string): boolean => nameOf(fn) === "url"

/** A filter's functions: `None` unless it's functions alone, none of them a `var()`. */
const functionListOf = (value: string): Option.Option<ReadonlyArray<string>> => {
  if (hasVariable(value)) return Option.none()
  if (Str.isNonEmpty(Str.trim(value.replace(FILTER_FUNCTION_RE, "")))) return Option.none()
  return Option.liftPredicate(filterFunctionsOf(value), Arr.isReadonlyArrayNonEmpty)
}

/** A filter with its numbers taken out: two of one shape are the same functions spelt alike, which blend number by number as written. */
const shapeOf = (value: string): string => Str.toLowerCase(value).replace(NUMBERS_RE, "#")

/** One list's names the other's first ones, with no `url()` in either: lists CSS blends. */
const namesAgree = (froms: ReadonlyArray<string>, tos: ReadonlyArray<string>): boolean => {
  if (Arr.some(froms, isUrl) || Arr.some(tos, isUrl)) return false
  return Arr.every(Arr.zip(froms, tos), ([a, b]) => nameOf(a) === nameOf(b))
}

/** An amount as a number: `110%` is `1.1`, and empty brackets `1`. */
const amountOf = (args: string): string => {
  if (Str.isEmpty(args)) return "1"
  if (Str.endsWith("%")(args)) return String(Number.parseFloat(args) / 100)
  return args
}

/** An angle in degrees: `0.5turn` is `180deg`, and empty brackets or a bare 0 `0deg`. One it can't read, a `calc()`, as written. */
const angleOf = (args: string): string => {
  if (Str.isEmpty(args)) return "0deg"
  const quantity = QUANTITY_RE.exec(args)
  if (Predicate.isNull(quantity)) return args
  const per = DEGREES.get(Str.toLowerCase(quantity[2]))
  if (Predicate.isUndefined(per)) return args
  return `${Number(quantity[1]) * per}deg`
}

/** A length, empty brackets or a bare 0 as `0px`. */
const lengthOf = (arg: string): string => {
  if (Str.isEmpty(arg) || arg === "0") return "0px"
  return arg
}

/** A drop-shadow's arguments with its colour first, as the browser writes them, a bare 0 as `0px`. */
const shadowArgsOf = (args: string): string => {
  const parts = Arr.filter(args.split(TOP_LEVEL_SPACE_RE), Str.isNonEmpty)
  return Arr.join(Arr.appendAll(Arr.filter(parts, Predicate.not(isQuantity)), Arr.map(Arr.filter(parts, isQuantity), lengthOf)), " ")
}

/**
 * One function in the browser's computed spelling (CSS Filter Effects 1), so two spellings of one
 * value blend as one: amounts as numbers, angles in degrees, empty brackets at their defaults, a
 * drop-shadow's colour first. Any other function (`url()`) as written.
 */
const spellingOf = (fn: string): string => {
  const name = nameOf(fn)
  const args = argsOf(fn)
  if (AMOUNT_FUNCTIONS.has(name)) return `${name}(${amountOf(args)})`
  if (name === "hue-rotate") return `${name}(${angleOf(args)})`
  if (name === "blur") return `${name}(${lengthOf(args)})`
  if (name === "drop-shadow") return `${name}(${shadowArgsOf(args)})`
  return fn
}

/** A drop-shadow with `missing` lengths more, each `0px`, after its own (its lengths come last once spelt). */
const withLengths = (fn: string, missing: number): string => `${fn.slice(0, -1)}${Str.repeat(Math.max(0, missing))(" 0px")})`

/** One function's pair: a drop-shadow short of a length takes `0px`, CSS's omitted blur. */
const functionPair = (a: string, b: string): readonly [string, string] => {
  if (nameOf(a) !== "drop-shadow") return [a, b]
  const missing = numberCountOf(b) - numberCountOf(a)
  return [withLengths(a, missing), withLengths(b, -missing)]
}

/** Two lists that can't blend: their names differ, or one holds a `url()`. */
const CANT_BLEND = "can't blend"

/** What two filter lists come to: a pair to blend by value, or `CANT_BLEND`. */
type ListPair = Pair | typeof CANT_BLEND

/**
 * Two filter lists' pair (#1085; CSS Filter Effects 1, "Interpolation of Filters"): each function
 * in one spelling, a drop-shadow short of a length taking `0px`, and the shorter list taking the
 * longer's other functions at their identity, so the pair blends function by function. `CANT_BLEND`
 * when one list's names aren't the other's first ones, or a list holds a `url()`. `None` when a
 * list isn't functions alone: the rule declines. (Lists of the same functions spelt alike never
 * reach it: `mayBlendLists` declines them.)
 */
const listPairOf = (from: string, to: string): Option.Option<ListPair> =>
  Option.flatMap(Option.all([functionListOf(from), functionListOf(to)]), ([froms, tos]): Option.Option<ListPair> => {
    if (!namesAgree(froms, tos)) return Option.some(CANT_BLEND)
    const as = Arr.map(froms, spellingOf)
    const bs = Arr.map(tos, spellingOf)
    const pairs = Arr.makeBy(Math.max(as.length, bs.length), (i) =>
      functionPair(
        Option.getOrElse(Arr.get(as, i), () => filterFunctionAtIdentity(bs[i])),
        Option.getOrElse(Arr.get(bs, i), () => filterFunctionAtIdentity(as[i])),
      ))
    return Option.some([Arr.join(Arr.map(pairs, ([a]) => a), " "), Arr.join(Arr.map(pairs, ([, b]) => b), " ")])
  })

/**
 * Whether the filter-list rule may apply: two strings of a filter key, neither an empty end, not the
 * same functions spelt alike. Allocation-free until the key's a filter's (#460).
 */
const mayBlendLists = (key: string, from: string, to: string): boolean =>
  from !== to && isFilterKey(key) && !isEmptyWord(from) && !isEmptyWord(to) && shapeOf(from) !== shapeOf(to)

/** How many pairs a registry keeps having warned of before it starts over, as its cache does (ADR-0026, decision 9). */
const WARNED_CAPACITY = 1024

/** The pairs each registry has warned can't blend, by its `resolve`: one warning per pair and registry, as core's own (ADR-0026, decision 9). */
// Module state (#460, Q7): a cache keyed by what it caches: each registry's warned pairs, held weakly by its `resolve`, bounded.
const warnedBy = new WeakMap<InterpolatorRegistry.ResolveByValue, Set<string>>()

/** The pairs `resolve`'s registry has warned of. */
const warnedOf = (resolve: InterpolatorRegistry.ResolveByValue): Set<string> => {
  const warned = warnedBy.get(resolve)
  if (Predicate.isNotUndefined(warned)) return warned
  const made = new Set<string>()
  warnedBy.set(resolve, made)
  return made
}

// --- The blends the rules hand back: on the per-frame path ---------------------------------------

/** One pair's blend, by value. */
type Blend = (t: number) => number | string

/** A hiding pair's blend: its start until the run's last Frame, then its target. Per frame: a statement `if`. */
const holdUntilDone =
  (from: Value, to: Value): InterpolatorRegistry.KeyBlend =>
  (_t, done) => {
    if (done) return to
    return from
  }

/** A pair that can't blend: its start at 0, then its target from the first frame past it (ADR-0024, decision 3). Per frame: a statement `if`. */
const switchAtStart =
  (from: Value, to: Value): InterpolatorRegistry.KeyBlend =>
  (t, done) => {
    if (done || t > 0) return to
    return from
  }

/**
 * One pair's blend that writes its target as given on the run's last Frame (#61): a pair from or to
 * its Animatable none rests at `"none"` itself, not its zero. Per frame: a statement `if`.
 */
const landOn =
  (blend: Blend, to: Value): InterpolatorRegistry.KeyBlend =>
  (t, done) => {
    if (done) return to
    return blend(t)
  }

/**
 * A shadow list's blend (#61): each shadow's blend, joined with `", "`, and its target as given on
 * the run's last Frame. Per frame: a counted loop building the string.
 */
const joinShadows =
  (blends: ReadonlyArray<Blend>, to: Value): InterpolatorRegistry.KeyBlend =>
  (t, done) => {
    if (done) return to
    let out = String(blends[0](t))
    for (let i = 1; i < blends.length; i++) out += ", " + String(blends[i](t))
    return out
  }

// --- The rules ------------------------------------------------------------------------------------

/** The keys whose turn to `none` or `hidden` waits for the run's last Frame (ADR-0024, decision 4). */
const VISIBILITY_KEYS: ReadonlySet<string> = new Set(["display", "visibility"])
const INVISIBLE: ReadonlySet<string> = new Set(["none", "hidden"])

/** A `none` or `hidden` value: what a `display` or `visibility` key turns to when it hides. */
const isInvisible: Predicate.Predicate<Value> = (value) => Predicate.isString(value) && INVISIBLE.has(Str.trim(value))

/** A pair that hides: from a visible value to `none` or `hidden`. */
const hides = (from: Value, to: Value): boolean => Bool.and(isInvisible(to), !isInvisible(from))

/** `display` and `visibility`, turning to `none` or `hidden`, show their start until the run's last Frame. */
export const visibility: InterpolatorRegistry.KeyRule = {
  name: "visibility",
  blend: (key, from, to) => {
    if (!VISIBILITY_KEYS.has(key)) return Option.none()
    if (!hides(from, to)) return Option.none()
    return Option.some(Effect.succeed(holdUntilDone(from, to)))
  },
}

/**
 * An empty end facing a complex value or a colour grows from, or goes back to, its Animatable none,
 * and a shadow list blends shadow by shadow; the run's last Frame writes the target as given.
 */
export const animatableNone: InterpolatorRegistry.KeyRule = {
  name: "animatable none",
  blend: (key, from, to, resolve) =>
    Option.map(prepare(key, from, to), (prepared) =>
      Effect.map(
        Effect.forEach(prepared.pairs, ([a, b]) => resolve(a, b)),
        (blends): InterpolatorRegistry.KeyBlend =>
          Bool.match(blends.length > 1, {
            onTrue: () => joinShadows(blends, to),
            onFalse: () => landOn(blends[0], to),
          }),
      )),
}

/**
 * Two filter lists that can't blend switch at the first frame, warning once per pair and registry, as
 * a pair core can't blend does (ADR-0024, decision 3; ADR-0026, decisions 4 and 9). The warning is
 * core's coded diagnostic (solid-next), naming both lists in its line as well as its annotations.
 */
const cantBlend = (key: string, from: string, to: string, resolve: InterpolatorRegistry.ResolveByValue): Effect.Effect<InterpolatorRegistry.KeyBlend> =>
  Effect.suspend(() => {
    const blend = switchAtStart(from, to)
    const warned = warnedOf(resolve)
    const pair = `${from}\n${to}`
    if (warned.has(pair)) return Effect.succeed(blend)
    if (warned.size >= WARNED_CAPACITY) warned.clear()
    warned.add(pair)
    return Diagnostic.report(
      "WARDIC_CANT_BLEND",
      `can't blend \`${from}\` into \`${to}\`: their functions differ, so it switches at the first frame. Give both the same functions, in order.`,
    ).pipe(Effect.annotateLogs({ key, from, to }), Effect.as(blend))
  })

/**
 * Two filter lists blend as CSS blends them (#1085): function by function, each in one spelling, a
 * list whose names start the other's taking the other's functions at their identity; the run's last
 * Frame writes the target as given. Lists whose names differ, or that hold a `url()`, switch at the
 * first frame with a warning. Asked after `animatableNone`, which takes an empty end.
 */
export const filterLists: InterpolatorRegistry.KeyRule = {
  name: "filter lists",
  blend: (key, from, to, resolve) => {
    if (!Predicate.isString(from) || !Predicate.isString(to)) return Option.none()
    if (!mayBlendLists(key, from, to)) return Option.none()
    return Option.map(listPairOf(from, to), (pair) => {
      if (pair === CANT_BLEND) return cantBlend(key, from, to, resolve)
      return Effect.map(resolve(pair[0], pair[1]), (blend) => landOn(blend, to))
    })
  },
}

/** The DOM's Key rules, in the order they're asked. */
export const keyRules: ReadonlyArray<InterpolatorRegistry.KeyRule> = [visibility, animatableNone, filterLists]
