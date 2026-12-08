/**
 * Live values in `style` (#130, ADR-0043): which of a user's `style` keys Wardic writes through the
 * flush gate, what each is now, and when one changes.
 *
 * A key is **routed** when its value is live (an `effect/reactivity` Atom, or an accessor: a signal,
 * a memo, `createTransform`'s), when it's a transform key (`x`, `scale`, `rotate`…), live or not
 * (decisions 2 and 4), or when it's a bare number on a length (`width: 200`), which the renderer
 * draws in px and a binding's own `style` would write as it is. A routed key is the key's `style` link, followed while no entry of the
 * Override stack sets it (decision 1), and Wardic writes it: the gate composes the transform keys
 * into `transform` with its own, and commits the rest once a frame. So the binding's `style` never
 * carries one. A user's own `transform` string applies while no transform key is set; with one,
 * the keys win (Motion's rule): the gate holds `transform`, so the binding never writes the string, and a
 * warning is logged once per element.
 *
 * The binding reads its user's style reactively in one place, its element's `style`, so that's
 * where `css` sees each new one. Following starts at mount, or at the first routed key after it
 * (`whenRouted`): from then on, a change of a routed key's value, a new source for it, or its
 * leaving the style, is told to the spine, which writes it while nothing else owns the key. An Atom is subscribed; an accessor gets its own
 * computation, one per key, so a change runs only that.
 *
 * Every DOM binding runs it, each giving its own reactivity as a {@link Reactivity.Reactivity} (#209).
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672 (PR3-Q1): solid's `live-style.ts`, the DOM's `style` prop, moved
// to dom for every DOM binding; the spine reads it through its LiveRoutes.
import type * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as LiveValue from "@wardic/core/LiveValue"
import type * as Values from "@wardic/core/Values"
import type * as OwnValues from "@wardic/core/unstable/OwnValues"
import * as Stops from "@wardic/core/unstable/Stops"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import type * as Effect from "effect/Effect"
import { constVoid } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Rec from "effect/Record"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as Config from "@wardic/core/unstable/Config"
import type * as Reactivity from "@wardic/core/unstable/Reactivity"
import type * as RetargetLegs from "@wardic/core/unstable/RetargetLegs"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"
import { LENGTH_KEY_SET } from "../internal/length-keys.ts"
import * as TransformKeys from "../internal/transform-keys.ts"

/**
 * A live value as a binding takes it: an accessor, such as a signal, a memo or another live value, or an
 * `effect/reactivity` Atom. An element's `style` follows it, and the `create*` live values take it.
 */
export type LiveSource<A> = Atom.Atom<A> | Reactivity.Accessor<A>

/** A `style` value: a plain value, or a live one ({@link LiveSource}), which the element follows. */
export type Live<A> = A | LiveSource<A>

/** A user's style as a binding hands it over: a record, CSS text, or none. */
type StyleInput = object | string | undefined

/** Whether a style value is live: an Atom, or an accessor. */
export const isLive = (value: unknown): value is LiveSource<unknown> => Bool.or(Atom.isAtom(value), Predicate.isFunction(value))

/** Where an accessor keeps the Atom it carries (#209 PR 3's Q2). */
const CARRIED = Symbol.for("@wardic/dom/carried")

/**
 * `accessor`, carrying `atom`: the Atom it reads, so a `style` that's given it follows the Atom
 * itself, set where the Atom is, rather than the accessor through Solid (#209 PR 3's Q2). On Solid
 * 2 an accessor's change shows at Solid's flush, after the gate's write: a value derived from a
 * ward's would paint a frame late. Both must give the same value.
 */
export const carry = <A>(accessor: Reactivity.Accessor<A>, atom: Atom.Atom<A>): Reactivity.Accessor<A> =>
  Object.defineProperty(accessor, CARRIED, { value: atom })

/**
 * `createFollowValue`'s transition, in seconds: a spring (with no `type`), a tween or an inertia, an
 * inertia's `timeConstant` in milliseconds, as a `transition`'s; and `skipInitialAnimation`, to make
 * the source's first change a jump. Motion's `FollowValueOptions`.
 */
// #441; an inertia's `timeConstant` in milliseconds, as a transition's (#435).
export type FollowValueOptions = (Exclude<LiveValue.FollowTransition, { readonly type: "inertia" }> | Config.WardicInertia) & LiveValue.FollowSkips

/** `options` as core's `LiveValue.follow` takes them: an inertia's `timeConstant` in seconds. */
export const followOptionsOf = (options: FollowValueOptions): LiveValue.FollowOptions =>
  Bool.match(options.type === "inertia", {
    onTrue: () =>
      ({
        ...options,
        ...UndefinedOr.match((options as Config.WardicInertia).timeConstant, { onUndefined: () => ({}), onDefined: (ms) => ({ timeConstant: ms / 1000 }) }),
      }) as LiveValue.FollowOptions,
    onFalse: () => options as LiveValue.FollowOptions,
  })

/**
 * A followed value, as an accessor: a number, or a string with its unit, as its source is. Its `jump`
 * puts it somewhere at once.
 */
// A Follow value (#441), carrying its Atom; `createSpring`'s since #257 item 7.
export interface FollowAccessor<A extends number | string = number> extends Reactivity.Accessor<A> {
  /**
   * Set it to `value` at once, not as motion (Motion's `MotionValue.jump`): its run ends there with
   * no velocity, and it rests there until its source next changes, then animates from there. A
   * `createVelocity` of it reads 0 across the jump. A string's number is read as the follow reads
   * its source's, and shown with the follow's unit. On a server, it does nothing.
   */
  // A method, bivariant: one implementation serves the number and the string overloads.
  jump(value: A): void
}

/** `createSpring`'s value: a spring's {@link FollowAccessor}. */
export type SpringAccessor<A extends number | string = number> = FollowAccessor<A>

/** The Atom of numbers each unit follow's Atom of strings shows ({@link withUnit}), for its `jump`. */
// Module state (#460, Q7): a cache held weakly by the object it's for, so it goes with it.
const UNIT_NUMBERS = new WeakMap<object, Atom.Atom<number>>()

/** A unit string's unit, as Motion's follower reads it (#441): what's left after its digits, `.` and `-`. */
export const unitOf = (value: string): string => value.replace(/[\d.-]/g, "")

/**
 * `numbers`, a follow of a unit string's numbers, shown with `unit` (#441, Motion's follower: the
 * unit its source started with, whatever a later one says). Its `jump` reaches `numbers`.
 */
export const withUnit =
  (unit: string) =>
  (numbers: Atom.Atom<number>): Atom.Atom<string> => {
    const strings = Atom.map(numbers, (n) => `${n}${unit}`)
    UNIT_NUMBERS.set(strings, numbers)
    return strings
  }

/** A value a follow reads: a number as it is, a string as `parseFloat` reads it, as Motion's follower does. */
export const numberOf = (value: number | string): number =>
  Bool.match(Predicate.isString(value), { onTrue: () => Number.parseFloat(value as string), onFalse: () => value as number })

/** `accessor`, carrying a follow's Atom, with `jump` run on `runtime`. */
export const followAccessorOf = <A extends number | string>(runtime: WardicServices.Runner<WardicServices.WardicServices>, accessor: Reactivity.Accessor<A>): FollowAccessor<A> => {
  const atom = atomOf(accessor) as Atom.Atom<A>
  // A follow's own Atom, by construction: the one kind `jump` takes (#618).
  const numbers = UndefinedOr.match(UNIT_NUMBERS.get(atom), { onUndefined: () => atom, onDefined: (n) => n }) as unknown as LiveValue.Followed
  return Object.assign(accessor, {
    jump: (value: A): void => {
      runtime.runSync(LiveValue.jump(numbers, numberOf(value)))
    },
  })
}

/** A server's follow: `read`, as it is now, and a `jump` that does nothing (ADR-0021). */
export const serverFollowOf = <A extends number | string>(read: Reactivity.Accessor<A>): FollowAccessor<A> => Object.assign(() => read(), { jump: constVoid })

/** The Atom a Live value is, or carries: `undefined` for a plain accessor or a plain value. Per key, per change: guards, no matcher. */
export const atomOf = (value: unknown): Atom.Atom<unknown> | undefined => {
  if (Atom.isAtom(value)) return value as Atom.Atom<unknown>
  if (Bool.not(Predicate.isFunction(value))) return undefined
  return (value as { readonly [CARRIED]?: Atom.Atom<unknown> })[CARRIED]
}

/**
 * `source` mapped through ranges by core (`LiveValue.transform`), for `createTransform` on an Atom: set
 * where `source` is, and, when `source` derives from a scroll, described so an element runs it as a
 * Timeline value (#240). Typed at `createTransform`'s overloads: numbers and strings through the
 * registry, any type through a `mixer`.
 */
export const rangesOf = (
  source: Atom.Atom<unknown>,
  input: ReadonlyArray<number>,
  output: ReadonlyArray<unknown>,
  options: LiveValue.TransformOptions<unknown> | undefined,
): Effect.Effect<Atom.Atom<unknown>, never, InterpolatorRegistry.InterpolatorRegistry> =>
  LiveValue.transform(source as Atom.Atom<number>, input, output as ReadonlyArray<number | string>, options as LiveValue.TransformOptions | undefined)

/** Whether `key` is one of the DOM's transform keys, composed into `transform` (`x`, `scale`, `rotate`, `transformPerspective`…). */
export const isTransformKey: (key: string) => boolean = TransformKeys.isTransformKey

/** A style value, read now: an Atom (or the one an accessor carries) through `registry`, an accessor untracked, anything else as it is. */
export const readLive = (value: unknown, registry: () => AtomRegistry.AtomRegistry, untrack: Reactivity.Reactivity["untrack"]): unknown => {
  const atom = atomOf(value)
  if (Predicate.isNotUndefined(atom)) return registry().get(atom)
  if (Predicate.isFunction(value)) return untrack(value as Reactivity.Accessor<unknown>)
  return value
}

/**
 * Whether a style's `key` is routed: its value is live, it's a transform key with a value, or a number on a
 * length. Wardic draws a routed key; any other is the app's own CSS.
 */
// #887 (ADR-0073, *Amendment (#887)*): `style={{ width: 200 }}` typechecks (#522), but Solid writes "200",
// which a browser drops, so nothing was drawn; the renderer writes "200px". #1111: exported, for Foldkit's
// Starting style, which projects the app's style with it, to leave the app's own keys out of `noscript`'s switch.
export const isRouted = (value: unknown, key: string): boolean =>
  Bool.and(Predicate.isNotNullish(value), Bool.or(Bool.or(isLive(value), isTransformKey(key)), Bool.and(Predicate.isNumber(value), LENGTH_KEY_SET.has(key))))

/** A user's style split: what its binding's `style` carries, and the routed keys' sources. */
export interface Split {
  /** The style without the routed keys. The user's own when nothing is routed. */
  readonly css: StyleInput
  /** Each routed key's value as given: an Atom, an accessor, a transform key's plain value, or a number on a length. */
  readonly routed: Readonly<Record<string, unknown>>
  /** Whether a `transform` string was dropped for the transform keys. */
  readonly droppedTransform: boolean
}

const NOTHING_ROUTED: Readonly<Record<string, unknown>> = {}
const NO_VALUES: Values.Values = {}
/** No style: nothing routed. */
const NO_STYLE: Split = { css: undefined, routed: NOTHING_ROUTED, droppedTransform: false }

/** A user's style, split into its binding's part and the routed keys (its text form read by its Environment's `ownValues`). */
export const split = (user: StyleInput, ownValues: OwnValues.Shape): Split => {
  if (Predicate.isUndefined(user)) return NO_STYLE
  const record = ownValues.recordOf(user)
  const routed = Rec.filter(record, isRouted)
  if (Rec.isEmptyRecord(routed)) return { css: user, routed: NOTHING_ROUTED, droppedTransform: false }
  const droppedTransform = Bool.and(Arr.some(Rec.keys(routed), isTransformKey), Predicate.isNotNullish(record["transform"]))
  // A `transform` string stays: the gate holds `transform` while a transform key is routed, so it's
  // left out of what its binding writes, and shows again once none is.
  const css = Rec.filter(record, (_, key) => Bool.not(Object.hasOwn(routed, key)))
  return { css, routed, droppedTransform }
}

/** The routed keys' values, read now: the numbers and strings among them, as a values map. */
export const valuesOf = (
  routed: Readonly<Record<string, unknown>>,
  registry: () => AtomRegistry.AtomRegistry,
  untrack: Reactivity.Reactivity["untrack"],
): Values.Values =>
  Bool.match(routed === NOTHING_ROUTED, {
    onTrue: () => NO_VALUES,
    onFalse: () => Stops.toValues(Rec.map(routed, (value) => readLive(value, registry, untrack))),
  })

/** What the spine hears while it follows. */
export interface Follower {
  /** A routed key's value changed, or its source did: `value` is its value now. */
  readonly change: (key: string, value: unknown) => void
  /** A routed key left the style. */
  readonly removed: (key: string) => void
}

/** An element's routed `style` keys, seen through its `style` and followed from mount. */
export interface LiveStyle {
  /** Sees the user's `style` (reconciling the routed keys), and gives the binding's part of it. Called where the binding reads it reactively. */
  readonly css: (user: StyleInput) => StyleInput
  /** The routed keys' values now, as a values map: the Starting style's. */
  readonly values: () => Values.Values
  /** Whether `key` is routed now. */
  readonly routes: (key: string) => boolean
  /** A routed key's value now, `None` when it isn't routed. */
  readonly valueOf: (key: string) => Option.Option<unknown>
  /** Whether a routed key's source is live, so a return to it follows it (decision 6). */
  readonly isLive: (key: string) => boolean
  /** The Atom a routed key's source is or carries, which may describe a Timeline value (#240); `undefined` for none. */
  readonly atomOf: (key: string) => Atom.Atom<unknown> | undefined
  /**
   * Its `willChange`'s turn-on, when its style gives it a `createWillChange` value (#443), as
   * `willChange` or `will-change`; `undefined` otherwise, at once for a style that routes nothing.
   */
  readonly willChange: () => (() => void) | undefined
  /**
   * Told the legs a Retarget starts: turns its element's will-change on (#443, Motion's
   * `addValueToWillChange`) when its style gives it a `createWillChange` value and one of `legs`
   * animates a transform key or another the compositor draws. A key already at its target starts no
   * leg (#448), and a layout animation runs none, so neither does. Per start: a lookup in its routed
   * keys, none for a style that routes nothing.
   */
  // #672 (PR4-Q1): the will-change decision is the DOM's, so the spine, in core, names none of it.
  readonly started: (legs: ReadonlyArray<RetargetLegs.Leg>) => void
  /** A style value read now, live or not. */
  readonly read: (value: unknown) => unknown
  /**
   * Follow, from the first routed key on: `setup` is called once, at once if a key is routed now,
   * else when one first is, and the follower it gives hears every change from then on, until
   * `stop`. Its first call is where the element's routed keys are first written. An element whose
   * `style` never routes a key never calls it.
   */
  readonly whenRouted: (setup: () => Follower) => void
  /** Stop following, and every watch with it. */
  readonly stop: () => void
}

/** What {@link createLiveStyle} reads. */
export interface LiveStyleOptions {
  /** The registry Atoms are read through: the provider's on a client, a fresh one on a server. */
  readonly registry: () => AtomRegistry.AtomRegistry
  /** Called once, the first time a `transform` string is dropped for the transform keys. */
  readonly onDroppedTransform?: (() => void) | undefined
  /** The binding's reactivity: accessors are read untracked, and watched, through it (#209). */
  readonly reactivity: Reactivity.Reactivity
  /** Its Environment's reads of its Subjects' own values (#672): a `style`'s text form read through them. */
  readonly ownValues: OwnValues.Shape
}

/** A {@link LiveStyle}'s state: one object per element, its methods on {@link Proto}. */
interface State extends LiveStyle {
  readonly registry: () => AtomRegistry.AtomRegistry
  readonly onDroppedTransform: (() => void) | undefined
  readonly reactivity: Reactivity.Reactivity
  readonly ownValues: OwnValues.Shape
  routed: Readonly<Record<string, unknown>>
  seen: StyleInput
  last: StyleInput
  warned: boolean
  follower: Follower | undefined
  // The follower's setup, until a key is first routed.
  pending: (() => Follower) | undefined
  // While following: each routed key's stop (an Atom's unsubscribe, an accessor's root disposal),
  // made at the first watch: most elements watch none.
  watching: Map<string, () => void> | undefined
}

/**
 * Watch `key`'s live source for `to`: an Atom, or the one an accessor carries, subscribed; any
 * other accessor in a computation of its own.
 */
const watch = (self: State, key: string, source: unknown, to: Follower): void => {
  if (Bool.not(isLive(source))) return
  if (Predicate.isUndefined(self.watching)) self.watching = new Map()
  const atom = atomOf(source)
  if (Predicate.isNotUndefined(atom)) {
    self.watching.set(key, self.registry().subscribe(atom, (value) => to.change(key, value)))
    return
  }
  self.watching.set(key, self.reactivity.watch(source as Reactivity.Accessor<unknown>, (value) => to.change(key, value)))
}

const unwatch = (self: State, key: string): void => {
  if (Predicate.isUndefined(self.watching)) return
  const stop = self.watching.get(key)
  if (Predicate.isUndefined(stop)) return
  self.watching.delete(key)
  stop()
}

/** Build the follower and watch every routed key. */
const start = (self: State, setup: () => Follower): void => {
  self.pending = undefined
  const to = setup()
  self.follower = to
  Arr.forEach(Rec.keys(self.routed), (key) => watch(self, key, self.routed[key], to))
}

/** The routed keys now `next`: what left is removed, what's new or changed is watched and told. */
const reconcile = (self: State, next: Readonly<Record<string, unknown>>): void => {
  const prev = self.routed
  // Nothing routed, as before: the usual style.
  if (next === prev) return
  self.routed = next
  // The first routed key: the follower's setup writes them all.
  if (Bool.and(Predicate.isNotUndefined(self.pending), Bool.not(Rec.isEmptyRecord(next)))) {
    start(self, UndefinedOr.getOrThrow(self.pending))
    return
  }
  const to = self.follower
  if (Predicate.isUndefined(to)) return
  Arr.forEach(Rec.keys(prev), (key) => {
    if (Object.hasOwn(next, key)) return
    unwatch(self, key)
    to.removed(key)
  })
  Arr.forEach(Rec.keys(next), (key) => {
    const source = next[key]
    if (Bool.and(Object.hasOwn(prev, key), prev[key] === source)) return
    unwatch(self, key)
    watch(self, key, source, to)
    to.change(key, readLive(source, self.registry, self.reactivity.untrack))
  })
}

const Proto: Omit<LiveStyle, never> & ThisType<State> = {
  started(legs) {
    const turnOn = this.willChange()
    if (Predicate.isUndefined(turnOn)) return
    if (Arr.some(legs, (leg) => Arr.some(Rec.keys(leg.to), turnsWillChangeOn))) turnOn()
  },
  css(user) {
    // The same style object as last time: the same answer (Solid may read `style` more than once).
    if (Bool.and(user === this.seen, Predicate.isNotUndefined(this.seen))) return this.last
    this.seen = user
    const parts = split(user, this.ownValues)
    if (Bool.and(parts.droppedTransform, Bool.not(this.warned))) {
      this.warned = true
      UndefinedOr.match(this.onDroppedTransform, { onUndefined: constVoid, onDefined: (warn) => warn() })
    }
    this.last = parts.css
    reconcile(this, parts.routed)
    return this.last
  },
  values() {
    return valuesOf(this.routed, this.registry, this.reactivity.untrack)
  },
  routes(key) {
    return Object.hasOwn(this.routed, key)
  },
  valueOf(key) {
    return Option.map(Option.liftPredicate(this.routed, (routed) => Object.hasOwn(routed, key)), (routed) => readLive(routed[key], this.registry, this.reactivity.untrack))
  },
  isLive(key) {
    return Bool.and(Object.hasOwn(this.routed, key), isLive(this.routed[key]))
  },
  atomOf(key) {
    return atomOf(this.routed[key])
  },
  willChange() {
    const routed = this.routed
    if (routed === NOTHING_ROUTED) return undefined
    if (Object.hasOwn(routed, "willChange")) return turnOnOf(routed["willChange"])
    if (Object.hasOwn(routed, "will-change")) return turnOnOf(routed["will-change"])
    return undefined
  },
  read(value) {
    return readLive(value, this.registry, this.reactivity.untrack)
  },
  whenRouted(setup) {
    if (Rec.isEmptyRecord(this.routed)) {
      this.pending = setup
      return
    }
    start(this, setup)
  },
  stop() {
    this.follower = undefined
    this.pending = undefined
    const watching = this.watching
    if (Predicate.isUndefined(watching)) return
    Arr.forEach(Arr.fromIterable(watching.keys()), (key) => unwatch(this, key))
  },
}

/**
 * An element's {@link LiveStyle}: one object, its methods shared, so an element that routes nothing
 * pays for little more than it. Creates computations for accessors while it follows; their roots
 * are its own. Call its methods on it (`live.read(v)`), not detached.
 */
export const createLiveStyle = (options: LiveStyleOptions): LiveStyle => {
  const state: Omit<State, keyof LiveStyle> = {
    registry: options.registry,
    onDroppedTransform: options.onDroppedTransform,
    reactivity: options.reactivity,
    ownValues: options.ownValues,
    routed: NOTHING_ROUTED,
    seen: undefined,
    last: undefined,
    warned: false,
    follower: undefined,
    pending: undefined,
    watching: undefined,
  }
  return Object.assign(Object.create(Proto), state)
}

/** A `createWillChange` value: `"auto"` until its element animates, then `"transform"`. */
// #443, Motion's `useWillChange`.
export type WillChange = "auto" | "transform"

/** Each `createWillChange` value's turn-on (#443), by its accessor and by the Atom it carries. */
// Module state (#460, Q7): a cache held weakly by the object it's for, so it goes with it.
const WILL_CHANGE = new WeakMap<object, () => void>()

/**
 * A `createWillChange` value (#443): its Atom, `"auto"`, held in `registry` until `onCleanup` runs,
 * as an accessor `wrap` makes. Its turn-on sets it to `"transform"`, once, for good, as Motion's
 * `WillChangeMotionValue` stays enabled. The accessor and its Atom are both marked, so a `style` that
 * routes either finds it.
 */
export const willChangeOf = (
  registry: AtomRegistry.AtomRegistry,
  onCleanup: (fn: () => void) => void,
  wrap: (atom: Atom.Atom<WillChange>) => Reactivity.Accessor<WillChange>,
): Reactivity.Accessor<WillChange> => {
  const atom = Atom.make<WillChange>("auto")
  onCleanup(registry.mount(atom))
  let on = false
  const turnOn = (): void => {
    if (on) return
    on = true
    registry.set(atom, "transform")
  }
  const accessor = wrap(atom)
  WILL_CHANGE.set(atom, turnOn)
  WILL_CHANGE.set(accessor, turnOn)
  return accessor
}

/** A style value's will-change turn-on (#443), when it's a `createWillChange` value; `undefined` for anything else. */
const turnOnOf = (value: unknown): (() => void) | undefined => WILL_CHANGE.get(value as object)

/**
 * The keys whose animation turns a will-change value on (#443, Motion's `addValueToWillChange`): the
 * transform keys, and the ones a browser can animate on its compositor (Motion's `acceleratedValues`).
 */
const ACCELERATED: ReadonlySet<string> = new Set(["transform", "opacity", "clipPath", "clip-path", "filter", "backgroundColor", "background-color"])

/** Whether animating `key` turns a will-change value on (#443). */
export const turnsWillChangeOn = (key: string): boolean => Bool.or(isTransformKey(key), ACCELERATED.has(key))

/** A server's registry, made on first need: an Atom read there gives the Atom's first value (ADR-0021). */
// Module state (#460, Q7): built once, on a server, where no provider's runtime runs.
let serverRegistry: AtomRegistry.AtomRegistry | undefined
export const serverRegistryOf = (): AtomRegistry.AtomRegistry => {
  if (Predicate.isUndefined(serverRegistry)) serverRegistry = AtomRegistry.make()
  return serverRegistry
}
