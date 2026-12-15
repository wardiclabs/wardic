/**
 * Runes: what a ward is made of. A rune says one thing about an animation, a fade, a lift, a spring,
 * and a ward joins its runes into the one config it reads. A rune is a description, and a ward is one
 * run of it on a Subject, as an Effect is to a Fiber.
 *
 * - **A rune is a value whose keys are its own fields:** `Rune.make(config)` reads as that config, and
 *   pipes (`fadesIn.pipe(Rune.join(lifts))`). A plain object written in place is a rune wherever one
 *   is taken.
 * - **Runes join as a monoid:** `join` is associative, and `empty` joins to nothing. A later rune wins
 *   a key; targets, `transition` and `followers` merge key by key; `variants` merge by name; every
 *   `ref` runs. A joined rune keeps its parts, and a key is read across them in order.
 * - **A key's value may change:** a function where a ward reads it as an accessor, or a getter, read
 *   when the key is read, through the binding's reactivity.
 * - **`followers`** (`{ stagger, delay, from, order }`), on a ward or inside one variant, is how it times
 *   its followers: a ward reads it into `transition`'s keys ({@link acrossConfig}).
 * - **Each Environment declares its own words** and how they join ({@link declare}); core's are
 *   {@link words}.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise. Each binding re-exports it.
 *
 * @module
 */
// ADR-0078 (#1124): decisions 2 to 8. PR 2's build (B1, B2, B4): a joined rune keeps its flattened
// parts, so the join is associative where a fold of merged objects isn't ({x}, "open", {y}); core's
// words' rules here, an Environment's in its declaration; `withApi`'s refusals throw in every build,
// as core has no development mode. `behaviour` came with the ward (3a, B3).
import * as Arr from "effect/Array"
import { identity } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as Option from "effect/Option"
import { type Pipeable, pipeArguments } from "effect/Pipeable"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as ReducerModule from "effect/Reducer"
import type * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import type { Covariant } from "effect/Types"
import { dual } from "../internal/dual.ts"
import type * as Config from "./Config.ts"
import * as Diagnostic from "./Diagnostic.ts"
import type * as Ward from "./Ward.ts"

// --- The data type -----------------------------------------------------------

const TypeId = "~@wardic/core/Rune"

/** What every made rune has beside its keys: `pipe`, inspection, and what its behaviours need (`R`). */
export interface Proto<out R> extends Pipeable, Inspectable.Inspectable {
  readonly [TypeId]: { readonly _R: Covariant<R> }
}

/**
 * A rune: its keys `A`, as a ward reads them, and `R`, what its behaviours need to run. Made by
 * {@link make}, or by the operations here; a plain object written in place is taken as a rune too.
 */
export type Rune<A extends object = object, R = never> = Readonly<A> & Proto<R>

declare const ApiTypeId: unique symbol

/** The mark, in a type alone, of a rune that carries an API ({@link withApi}): its members aren't its keys. */
export interface Carrying<Api> {
  readonly [ApiTypeId]: Api
}

/** A rune carrying the API `Api` ({@link withApi}). */
export type WithApi<A extends object, R, Api> = Rune<A, R> & Readonly<Api> & Carrying<Api>

/** A made rune's own members, beside its keys: `pipe` and the rest of its prototype, which a spread of it never copies. */
export type ProtoKey = keyof Proto<unknown>

/** The keys rune `X` gives a ward: a made rune's without `pipe` and the rest of its prototype, or its API. */
export type KeysOf<X> =
  X extends Carrying<infer Api> ? Omit<X, ProtoKey | keyof Api | typeof ApiTypeId> : X extends Proto<unknown> ? Omit<X, ProtoKey> : X

/** What rune `X`'s behaviours need: none for a plain object. */
export type RequirementsOf<X> = X extends Proto<infer R> ? R : never

/** Two runes' keys joined: each key either's, a key both give typed as either's. */
export type Joined<A, B> = {
  readonly [K in keyof A | keyof B]: K extends keyof B ? (K extends keyof A ? A[K] | B[K] : B[K]) : K extends keyof A ? A[K] : never
}

/** A list of runes' keys joined, in order ({@link Joined}): each rune's, where the list's length is known. */
export type JoinedAll<Runes extends ReadonlyArray<object>> = Runes extends readonly [infer First extends object, ...infer Rest extends ReadonlyArray<object>]
  ? Joined<KeysOf<First>, JoinedAll<Rest>>
  : Runes extends readonly [] ? {} : KeysOf<Runes[number]>

/** Where a joined rune keeps its parts: flattened, in the order they were joined. Not enumerable. */
const PARTS: unique symbol = Symbol.for("@wardic/core/Rune/parts")

/** The mark of a rune that carries an API ({@link withApi}). Not enumerable. */
const API: unique symbol = Symbol.for("@wardic/core/Rune/api")

const Proto = {
  [TypeId]: { _R: identity },
  ...Inspectable.BaseProto,
  toJSON(this: object) {
    return { _id: "Rune", ...this }
  },
  pipe() {
    return pipeArguments(this, arguments)
  },
}

/** A made rune of `descriptors`: its prototype {@link Proto}'s, frozen. */
const madeOf = (descriptors: PropertyDescriptorMap): Rune<object, unknown> => Object.freeze(Object.defineProperties(Object.create(Proto), descriptors))

/** Whether `u` is a made rune: by {@link make} or an operation here. A plain object isn't, though it's taken as a rune. */
export const isRune = (u: unknown): u is Rune<object, unknown> => Predicate.hasProperty(u, TypeId)

/**
 * A rune of `config`: its keys are the config's own fields, a getter's kept live, and it's frozen. A
 * rune made already is given back as it is.
 *
 * @example
 * const fadesIn = Rune.make({ initial: { opacity: 0 }, animate: { opacity: 1 } })
 * fadesIn.animate // { opacity: 1 }
 */
export const make = <A extends object>(config: A): Rune<KeysOf<A>, RequirementsOf<A>> => {
  if (isRune(config)) return config as unknown as Rune<KeysOf<A>, RequirementsOf<A>>
  return madeOf(Object.getOwnPropertyDescriptors(config)) as Rune<KeysOf<A>, RequirementsOf<A>>
}

// --- How a key reads and joins -------------------------------------------------

/**
 * How one key reads and joins across a ward's runes.
 *
 * - **`read`:** a function given as the key's value is an accessor, called where the key is read
 *   (`"accessor"`), or the value itself, a callback the ward calls (`"given"`).
 * - **`join`:** a later rune's value over what the runes before it gave, `undefined` meaning the
 *   later one gives nothing. Associative, so runes join the same however they're grouped.
 */
export interface Rule {
  readonly read: "accessor" | "given"
  readonly join: (earlier: unknown, later: unknown) => unknown
}

/** Words and how each reads and joins: core's ({@link words}), or an Environment's beside them ({@link declare}). */
export interface Words {
  readonly rules: ReadonlyMap<string, Rule>
  /** How a key these words don't name reads and joins. */
  readonly fallback: Rule
}

const laterOf = (_earlier: unknown, later: unknown): unknown => later

/** Two objects' keys, a later one's winning; anything else is the later value, `undefined` giving nothing. */
const mergeObjects = (earlier: unknown, later: unknown): unknown => {
  if (Predicate.isUndefined(later)) return earlier
  if (!Predicate.isObject(earlier)) return later
  if (!Predicate.isObject(later)) return later
  return { ...earlier, ...later }
}

/** A variant as its target: a function of `custom` called with it. */
const variantWith = (variant: unknown, custom: unknown): unknown => {
  if (Predicate.isFunction(variant)) return (variant as (custom: unknown) => unknown)(custom)
  return variant
}

/** Two variants as one function of `custom`: each resolved with it, their targets merged. */
const resolvedBoth =
  (earlier: unknown, later: unknown) =>
  (custom: unknown): unknown =>
    mergeObjects(variantWith(earlier, custom), variantWith(later, custom))

/**
 * One rune's variant over another's, under one name. Two targets merge their keys; with a function
 * of `custom` among them the two still join, as a function of it, each resolved with the `custom`
 * it's called with and their targets merged.
 */
const mergeVariant = (earlier: unknown, later: unknown): unknown => {
  if (Predicate.isUndefined(later)) return earlier
  if (Predicate.isUndefined(earlier)) return later
  if (Predicate.isFunction(earlier)) return resolvedBoth(earlier, later)
  if (Predicate.isFunction(later)) return resolvedBoth(earlier, later)
  return mergeObjects(earlier, later)
}

/** Two `variants` maps, name by name, each variant merged ({@link mergeVariant}). */
const mergeVariants = (earlier: unknown, later: unknown): unknown => {
  if (!Predicate.isObject(earlier)) return later
  if (!Predicate.isObject(later)) return later
  return { ...earlier, ...Rec.map(later as Readonly<Record<string, unknown>>, (variant, name) => mergeVariant((earlier as Readonly<Record<string, unknown>>)[name], variant)) }
}

/** An undoing a callback gave back, called where it is one. */
const undo = (undoing: unknown): void => {
  if (Predicate.isFunction(undoing)) (undoing as () => void)()
}

/**
 * Two callbacks of a Subject that both run, in order, each one's undoing in the reverse: a `ref`'s join. Each is
 * handed all the join's is, its Subject and whatever its Environment hands beside it.
 */
// A scene's `ref` is handed its Stage after its Subject (ADR-0077, decision 6).
const composeRefs = (earlier: unknown, later: unknown): unknown => {
  if (!Predicate.isFunction(earlier)) return later
  if (!Predicate.isFunction(later)) return earlier
  return (...handed: ReadonlyArray<unknown>): (() => void) => {
    const first = (earlier as (...handed: ReadonlyArray<unknown>) => unknown)(...handed)
    const second = (later as (...handed: ReadonlyArray<unknown>) => unknown)(...handed)
    return () => {
      undo(second)
      undo(first)
    }
  }
}

/** A key whose later rune's value wins, an accessor read where it's read. */
export const later: Rule = { read: "accessor", join: laterOf }

/** A key whose value is a callback, taken as it's given, a later rune's winning. */
export const given: Rule = { read: "given", join: laterOf }

/** A key whose two objects merge their keys, a later rune's winning a key; an accessor read where it's read. */
export const merges: Rule = { read: "accessor", join: mergeObjects }

/** A key whose `join` is `join`, an accessor read where it's read: an Environment's own words' way. */
export const joinsWith = (join: (earlier: unknown, later: unknown) => unknown, read: Rule["read"] = "accessor"): Rule => ({ read, join })

const variantsRule: Rule = { read: "accessor", join: mergeVariants }
const refRule: Rule = { read: "given", join: composeRefs }

/** Core's words that take a target: two merge their values. */
const TARGETS = ["initial", "animate", "exit", "whileHover", "whileTap", "whileFocus", "whileFocusWithin", "whileInView", "whileDrag"] as const

/** Core's words that take a target, each one's values two runes merge. */
export const targetKeys: ReadonlySet<string> = /*#__PURE__*/ new Set(TARGETS)

/** Core's words, each with its rule. */
// ADR-0075, decision 3.
const CORE_RULES: ReadonlyArray<readonly [string, Rule]> = [
  .../*#__PURE__*/ Arr.map(TARGETS, (key): readonly [string, Rule] => [key, merges]),
  ["transition", merges],
  ["followers", merges],
  ["variants", variantsRule],
  ["custom", later],
  ["inherit", later],
  ["enter", later],
  ["show", given],
  ["follow", given],
  ["ref", refRule],
]

/**
 * Core's words and how each joins. A key core doesn't name is an Environment's, which its own
 * declaration says how to join: read by core's words alone, the later rune's value wins it, and a
 * function given for it is taken as it is.
 */
export const words: Words = { rules: /*#__PURE__*/ new Map(CORE_RULES), fallback: given }

/**
 * An Environment's words: core's, with `own` beside them, and `fallback` for a key neither names.
 *
 * @example
 * const sceneWords = Rune.declare({ dragPlane: Rune.merges }, Rune.later)
 */
export const declare = (own: Readonly<Record<string, Rule>>, fallback: Rule): Words => ({
  rules: new Map([...CORE_RULES, ...Rec.toEntries(own)]),
  fallback,
})

/** `key`'s rule in `words`. */
const ruleOf = (words: Words, key: string): Rule => {
  const rule = words.rules.get(key)
  if (Predicate.isUndefined(rule)) return words.fallback
  return rule
}

/** Whether `words` take a function given for `key` as it is: a callback, not an accessor. */
export const isGiven = (words: Words, key: string): boolean => ruleOf(words, key).read === "given"

/** One rune's value for `key`, as a ward reads it: an accessor called, unless `words` take the key as given. */
const readOne = (words: Words, rune: object, key: string): unknown => {
  const value = (rune as Readonly<Record<string, unknown>>)[key]
  if (isGiven(words, key)) return value
  if (Predicate.isFunction(value)) return (value as () => unknown)()
  return value
}

/**
 * Whether `rune` gives `key`: one of its own enumerable keys, as a ward lists a rune's keys, so a member
 * of its prototype (`pipe`) or of an API it carries is none.
 */
// #1124's PR 4, the eighth speed pass: `propertyIsEnumerable` is a call into V8's runtime, asked of every part for
// every key read across them, and `Object.hasOwn` none, so it's asked first and the other only of an own key.
// Per Subject at mount (#540): statements.
const gives = (rune: object, key: string): boolean => {
  if (!Object.hasOwn(rune, key)) return false
  return Object.prototype.propertyIsEnumerable.call(rune, key)
}

/**
 * `key` across `runes`, read and joined by `words`: each rune that gives it, in order, a later one's
 * value joined over what came before. What a ward reads of a key its runes give.
 */
// Per read, each of a ward's keys at its make and at each Retarget (#1124's PR 4, the speed pass, F4).
// Per Subject at mount (#540): a loop.
export const across = (words: Words, runes: ReadonlyArray<object>, key: string): unknown => {
  const rule = ruleOf(words, key)
  const accessor = rule.read === "accessor"
  let value: unknown = undefined
  for (const rune of runes) {
    if (!gives(rune, key)) continue
    let next = (rune as Readonly<Record<string, unknown>>)[key]
    if (accessor) {
      if (Predicate.isFunction(next)) next = (next as () => unknown)()
    }
    if (Predicate.isUndefined(next)) continue
    value = rule.join(value, next)
  }
  return value
}

/**
 * The keys `runes` give a ward, read once: each one's own, as {@link across} finds them. A part's keys are its
 * own as it's made, each value read live (an accessor's, a getter's, a store's): what a ward that holds its
 * runes reads a key by, reading none that none of them gives.
 */
// #1124's PR 4, the speed pass (F4, Q20): a ward's key set, read once a list of its parts, a binding's config of
// the same list sharing it, at its make.
// Per Subject at mount (#540): a loop.
export const keysGiven = (runes: ReadonlyArray<object>): ReadonlySet<string> => {
  const known = KEYS_GIVEN.get(runes)
  if (Predicate.isNotUndefined(known)) return known
  const keys = new Set<string>()
  for (const rune of runes) {
    for (const key of Object.keys(rune)) keys.add(key)
  }
  KEYS_GIVEN.set(runes, keys)
  return keys
}

/** The keys each list of runes gives, read once a list. */
// Module state (#460, Q7): a cache keyed by the list it's read of, held weakly.
const KEYS_GIVEN = new WeakMap<ReadonlyArray<object>, ReadonlySet<string>>()

/** Whether `keys`, those runes give ({@link keysGiven}), give a config's `key`: `transition` given by `followers` too ({@link acrossConfig}). */
export const configGives = (keys: ReadonlySet<string>, key: string): boolean => {
  if (keys.has(key)) return true
  if (key !== "transition") return false
  return keys.has("followers")
}

/** `rune`'s value for `key` as a ward reads it by `words`: a joined rune's across its parts. */
export const read = (words: Words, rune: object, key: string): unknown => {
  if (isJoined(rune)) return across(words, partsOf(rune), key)
  if (!gives(rune, key)) return undefined
  return readOne(words, rune, key)
}

// --- Followers' timing ----------------------------------------------------------

/** How a leader times its followers: `followers` on a ward, or inside one of its variants. */
export interface Followers {
  /** Seconds between one follower's start and the next's (`staggerChildren`). */
  readonly stagger?: number | undefined
  /** Seconds before the first follower starts, or a `stagger()` function for each one's whole delay (`delayChildren`). */
  readonly delay?: Config.WardicVariantTransition["delayChildren"] | undefined
  /** Which follower starts first: `"last"` runs them back to front (`staggerDirection: -1`). */
  readonly from?: "first" | "last" | undefined
  /** Who goes first (`when`): the leader, its followers, or all together (the default). */
  readonly order?: "together" | "leader-first" | "followers-first" | undefined
}

/** `followers`' timing as the transition keys a ward's orchestration reads. */
// #1124's 3b review (a1): the hooks' translation (`@wardic/solid`'s hooks/rune.ts), core's since, which they read through.
export const timingOf = (followers: Followers): Readonly<Record<string, unknown>> => {
  const timing: Record<string, unknown> = {}
  if (Predicate.isNotUndefined(followers.stagger)) timing.staggerChildren = followers.stagger
  if (Predicate.isNotUndefined(followers.delay)) timing.delayChildren = followers.delay
  if (followers.from === "last") timing.staggerDirection = -1
  if (followers.order === "leader-first") timing.when = "beforeChildren"
  if (followers.order === "followers-first") timing.when = "afterChildren"
  return timing
}

/** `transition` with `followers`' timing under its own keys: its own win a key both give. */
export const withTiming = (transition: unknown, followers: unknown): unknown => {
  if (!Predicate.isObject(followers)) return transition
  if (Predicate.isObject(transition)) return { ...timingOf(followers as Followers), ...transition }
  return timingOf(followers as Followers)
}

/** Whether a variant carries `followers` of its own. */
const carriesTiming = (variant: unknown): boolean => {
  if (!Predicate.isObject(variant)) return false
  return "followers" in variant
}

/** A variant without its `followers`, their timing in its `transition`. */
const variantWithTiming = (variant: unknown): unknown => {
  if (!Predicate.isObject(variant)) return variant
  if (!("followers" in variant)) return variant
  const { followers, transition, ...target } = variant as Readonly<Record<string, unknown>>
  return { ...target, transition: withTiming(transition, followers) }
}

/** Whether any variant in `variants` carries `followers` of its own. */
export const anyTiming = (variants: unknown): boolean => {
  if (!Predicate.isObject(variants)) return false
  return Rec.some(variants as Readonly<Record<string, unknown>>, carriesTiming)
}

/** `variants` with each one's `followers` read into its `transition`: as they are, where none carries any. */
export const variantsWithTiming = (variants: unknown): unknown => {
  if (!anyTiming(variants)) return variants
  return Rec.map(variants as Readonly<Record<string, unknown>>, variantWithTiming)
}

/**
 * `key` across `runes` as a ward's config reads it: {@link across}, with `followers` read into `transition`,
 * and each variant's own into its own.
 */
export const acrossConfig = (words: Words, runes: ReadonlyArray<object>, key: string): unknown => {
  if (key === "transition") return withTiming(across(words, runes, "transition"), across(words, runes, "followers"))
  if (key === "variants") return variantsWithTiming(across(words, runes, "variants"))
  return across(words, runes, key)
}

// --- Joining -----------------------------------------------------------------

/** Whether `rune` is a joined rune, which keeps its parts. */
export const isJoined = (rune: object): boolean => PARTS in rune

/** The runes `rune` is made of, in order: a joined rune's parts, flattened, else itself. */
export const partsOf = (rune: object): ReadonlyArray<object> => {
  const parts = (rune as { readonly [PARTS]?: ReadonlyArray<object> })[PARTS]
  if (Predicate.isUndefined(parts)) return [rune]
  return parts
}

/** `rune`'s own keys a ward reads: the enumerable ones, an API's members and the parts left out. */
const keysOf = (rune: object): ReadonlyArray<string> => Object.keys(rune)

/** A joined rune of `parts`: each key a getter that reads it across them by core's {@link words}, and the parts kept. */
const joinedOf = (parts: ReadonlyArray<object>): Rune<object, unknown> => {
  const descriptors: PropertyDescriptorMap = Rec.fromIterableWith(Arr.dedupe(Arr.flatMap(parts, keysOf)), (key): [string, PropertyDescriptor] => [
    key,
    { enumerable: true, get: () => across(words, parts, key) },
  ])
  descriptors[PARTS] = { value: parts }
  return madeOf(descriptors)
}

/**
 * Two runes as one: `that`'s parts after `self`'s, so `that` wins a key both give, and their targets,
 * `transition` and `variants` merge key by key.
 *
 * @example
 * const card = fadesIn.pipe(Rune.join(lifts))
 */
export const join: {
  <B extends object>(that: B): <A extends object>(self: A) => Rune<Joined<KeysOf<A>, KeysOf<B>>, RequirementsOf<A> | RequirementsOf<B>>
  <A extends object, B extends object>(self: A, that: B): Rune<Joined<KeysOf<A>, KeysOf<B>>, RequirementsOf<A> | RequirementsOf<B>>
} = /*#__PURE__*/ dual(2, (self: object, that: object): Rune<object, unknown> => joinedOf([...partsOf(self), ...partsOf(that)]))

/** The rune that joins to nothing: `join(empty, rune)` reads as `rune`. */
export const empty: Rune = /*#__PURE__*/ joinedOf([]) as Rune

/** `runes` as one, in their order. */
const joinedAll = (runes: Iterable<object>): Rune<object, unknown> => joinedOf(Arr.flatMap(Arr.fromIterable(runes), partsOf))

/**
 * `runes` as one, in order: a later one winning a key ({@link join}).
 *
 * @example
 * const card = Rune.joinAll([fadesIn, lifts, springy])
 */
export const joinAll = <const Runes extends ReadonlyArray<object>>(runes: Runes): Rune<JoinedAll<Runes>, RequirementsOf<Runes[number]>> =>
  joinedAll(runes) as Rune<JoinedAll<Runes>, RequirementsOf<Runes[number]>>

/**
 * `runes` as one a ward is made of, and nothing else: their parts, flattened, in order, with none of their keys
 * a field of its own. A ward reads each key across them as {@link joinAll}'s would; nothing else reads it. A
 * binding's form, which hands a ward its runes as they're given with no getter made for each key.
 */
// #1124's PR 4, the speed pass (F2): the hooks' ward. A joined rune's getters, one a key on a frozen object,
// were made for each ward and never read.
export const partsOnly = (runes: ReadonlyArray<object>): object => ({ [PARTS]: Arr.flatMap(runes, partsOf) })

/** The join as Effect's `Reducer`: {@link join}, starting from {@link empty}. A rune of the keys it's given. */
// `ReducerModule`: the module's own name is this export's, as `Ordering.Reducer`'s is effect's.
export const Reducer: ReducerModule.Reducer<object> = /*#__PURE__*/ ReducerModule.make<object>((self, that) => join(self, that), empty, joinedAll)

// --- The first utilities -------------------------------------------------------

/**
 * `self` with `t` laid over its `transition`, key by key.
 *
 * @example
 * const softRise = risesIn.pipe(Rune.transition({ type: "spring", bounce: 0 }))
 */
export const transition: {
  <T extends object>(t: T): <A extends object>(self: A) => Rune<Joined<KeysOf<A>, { readonly transition: T }>, RequirementsOf<A>>
  <A extends object, T extends object>(self: A, t: T): Rune<Joined<KeysOf<A>, { readonly transition: T }>, RequirementsOf<A>>
} = /*#__PURE__*/ dual(2, (self: object, t: object): Rune<object, unknown> => join(self, { transition: t }))

/** The target keys a rune's targets can be named from ({@link named}). */
export type Names = { readonly [K in (typeof TARGETS)[number]]?: string }

/** `A` with the targets `N` names moved under those names in its `variants`. */
export type Named<A, N> = Omit<A, keyof N> & {
  readonly variants: { readonly [K in keyof N as N[K] & string]: K extends keyof A ? A[K] : never }
}

/** `part`'s own keys but those `names` names, as they're written: a getter's kept live. */
const keptBy = (part: object, names: Names): PropertyDescriptorMap =>
  Rec.filter(Object.getOwnPropertyDescriptors(part), (descriptor, key) => {
    if (descriptor.enumerable !== true) return false
    return !(key in names)
  })

/** One part of a rune, the keys `names` names left out: as it is where it gives none of them, so a binding's own rune keeps its place. */
const withoutNamed =
  (names: Names) =>
  (part: object): object => {
    if (!Arr.some(Object.keys(names), (key) => gives(part, key))) return part
    return madeOf(keptBy(part, names))
  }

/** The variants `names` makes of `self`'s targets: each named target, read across its parts, under its name, when it's read. */
const variantsOf = (self: object, names: Names): object =>
  Object.defineProperties(
    {},
    Rec.fromIterableWith(Rec.toEntries(names as Readonly<Record<string, string>>), ([key, name]): [string, PropertyDescriptor] => [
      name,
      { enumerable: true, get: () => read(words, self, key) },
    ]),
  )

/**
 * `self`'s targets moved under a leader's variant names, for a ward that follows it: `{ initial: "closed",
 * animate: "open" }` makes its `initial` the variant `closed` and its `animate` the variant `open`. Its
 * other keys, and its own `variants`, stay.
 *
 * @example
 * const risesWithMenu = risesIn.pipe(Rune.named({ initial: "closed", animate: "open" }))
 * // → { variants: { closed: { opacity: 0, y: 12 }, open: { opacity: 1, y: 0 } } }
 */
export const named: {
  <const N extends Names>(names: N): <A extends object>(self: A) => Rune<Named<KeysOf<A>, N>, RequirementsOf<A>>
  <A extends object, const N extends Names>(self: A, names: N): Rune<Named<KeysOf<A>, N>, RequirementsOf<A>>
} = /*#__PURE__*/ dual(
  2,
  (self: object, names: Names): Rune<object, unknown> => joinedOf([...Arr.map(partsOf(self), withoutNamed(names)), make({ variants: variantsOf(self, names) })]),
)

// --- A rune that carries an API --------------------------------------------------

/** Whether `rune` carries an API ({@link withApi}). */
export const hasApi = (rune: object): boolean => API in rune

const refusedWith = (message: string): Error => new Error(Diagnostic.line("WARDIC_RUNE_WITH_INVALID", `Rune.withApi(rune, api): ${message}`))

/** `rune` given `api`, refused: one that carries an API already, a member named `pipe`, or one named like one of its keys. */
const refuse = (rune: object, api: object): void => {
  if (hasApi(rune)) throw refusedWith("this rune already carries an API. Give its rune as it was written, with one API that has every member.")
  if ("pipe" in api) throw refusedWith('"pipe" is a rune\'s own member: give the API member another name.')
  const clash = Arr.findFirst(Object.keys(api), (key) => gives(rune, key))
  if (Option.isSome(clash)) throw refusedWith(`"${clash.value}" is one of its rune's keys, and the API's would hide it from the ward. Give the API member another name.`)
}

/** An API a rune can carry: any members but `pipe`, the rune's own. */
export type ApiShape = object & { readonly pipe?: never }

/** What an API member named like one of a rune's keys `K` is told where the rune is given it: none can be. */
export type NoClash<K, Api> = { readonly [Name in keyof Api & keyof K]: never }

/** An API member as a rune carries it: hidden from a ward and a spread, and read-only. */
const hidden = (member: PropertyDescriptor): PropertyDescriptor => {
  if ("value" in member) return { ...member, enumerable: false, configurable: false, writable: false }
  return { ...member, enumerable: false, configurable: false }
}

/**
 * `self` carrying `api`: one value that's a rune where a ward is given it, and an API where an app calls
 * it. The API's members are hidden from a ward and from a spread, and read-only. Refused: a member named
 * like one of the rune's keys, which it would hide from the ward, one named `pipe`, and a second API. Any
 * other operation gives a rune without the API, so `withApi` goes last.
 *
 * @example
 * const carousel = Rune.make({ get animate() { return { x: `${-index() * 100}%` } } })
 *   .pipe(Rune.withApi({ index, next, prev }))
 */
export const withApi: {
  <Api extends ApiShape>(api: Api): <A extends object>(self: A) => WithApi<KeysOf<A>, RequirementsOf<A>, Api>
  <A extends object, Api extends ApiShape>(self: A, api: Api & NoClash<KeysOf<A>, Api>): WithApi<KeysOf<A>, RequirementsOf<A>, Api>
} = /*#__PURE__*/ dual(2, (self: object, api: object): Rune<object, unknown> => {
  refuse(self, api)
  return madeOf({
    ...Object.getOwnPropertyDescriptors(self),
    ...Rec.map(Object.getOwnPropertyDescriptors(api), hidden),
    [API]: { value: true },
  })
})

// --- A behaviour ---------------------------------------------------------------------

/** Where a behaviour rune keeps its function: read by a ward as it's made. Not enumerable. */
const BEHAVIOUR: unique symbol = Symbol.for("@wardic/core/Rune/behaviour")

/**
 * A rune that needs its ward: `f` is run once for each ward it's given to, as the ward is made, in the
 * ward's Scope, handed the ward itself, and the rune it returns fills its place among the ward's runes, so
 * a later rune still wins a key. One that returns at once is in the ward's first frame; one that waits,
 * later, its keys starting from `initial` meanwhile. Its `R` is the ward's to be given. None runs on a server.
 *
 * Its ward is typed by what its Environment takes (`T`): one that names it, or types its ward, reads the
 * gestures that Environment gives.
 *
 * @example
 * const fromTheme = Rune.behaviour(Effect.fnUntraced(function* (ward) {
 *   const theme = yield* Theme
 *   yield* Ward.listen(ward, "settled", () => theme.landed())
 *   return Rune.make({ animate: { x: theme.offset }, transition: theme.transition })
 * }))
 */
// ADR-0075 decision 6, ADR-0078 decision 6.
export const behaviour = <T extends Ward.Takes = Ward.Base, R = never>(f: (ward: Ward.Ward<T>) => Effect.Effect<object, never, Scope.Scope | R>): Rune<object, Exclude<R, Scope.Scope>> =>
  madeOf({ [BEHAVIOUR]: { value: f } }) as Rune<object, Exclude<R, Scope.Scope>>

/** A behaviour rune's function, where `part` is one ({@link behaviour}): what a ward runs as it's made. */
export const behaviourOf = (part: object): ((ward: Ward.Ward) => Effect.Effect<object, never, Scope.Scope>) | undefined =>
  (part as { readonly [BEHAVIOUR]?: (ward: Ward.Ward) => Effect.Effect<object, never, Scope.Scope> })[BEHAVIOUR]
