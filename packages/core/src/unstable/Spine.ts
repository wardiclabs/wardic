/**
 * The motion spine's Retarget (ADR-0005), on every binding: what a Subject does from its mount on
 * when its target changes. A binding mounts the Subject, resolves its Override stack reactively
 * ({@link resolutionOf}), and calls {@link SubjectSpine.retarget} on each change, read where its
 * reactivity doesn't track; everything a Retarget does is here:
 *
 *   end the running legs -> carry the keys no entry sets back to their Base values (ADR-0022) ->
 *   start each key from its Snapshot (ADR-0024) -> take over an Appear animation (ADR-0044) ->
 *   build the legs (`RetargetLegs`) and run each into the gate -> `gate.write`.
 *
 * With it, the helpers both bindings' Wards share: the Starting values, the Base values' start links,
 * the sink wrappers, and what a server render reads.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `spine.ts`, moved for every binding's Subjects to run it
// from core, Foldkit's among them; with it, the Batch hold's slot (Q14).
import * as BaseValue from "../BaseValue.ts"
import type * as DefaultTransition from "../DefaultTransition.ts"
import * as Frame from "../Frame.ts"
import type * as FrameLoop from "../FrameLoop.ts"
import * as InterpolatorRegistry from "../InterpolatorRegistry.ts"
import * as Machine from "../Machine.ts"
import * as Override from "../Override.ts"
import type * as ReducedMotion from "../ReducedMotion.ts"
import * as Supersede from "../Supersede.ts"
import * as UnitScale from "../UnitScale.ts"
import * as Values from "../Values.ts"
import * as Report from "./Report.ts"
import type * as MeasuredPairs from "./MeasuredPairs.ts"
import type * as OwnValues from "./OwnValues.ts"
import type * as VariableValues from "./VariableValues.ts"
import * as DiscretePairs from "./DiscretePairs.ts"
import type * as Stops from "./Stops.ts"
import type * as Subject from "./Subject.ts"
import type * as FlushGate from "./FlushGate.ts"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Equivalence from "effect/Equivalence"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { constFalse, constTrue, constUndefined, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Match from "effect/Match"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as UndefinedOr from "effect/UndefinedOr"
import * as AppearHandoff from "./AppearHandoff.ts"
import type * as Config from "./Config.ts"
import * as AnimationControls from "./AnimationControls.ts"
import * as FrameTime from "./FrameTime.ts"
import * as PresenceRecord from "./PresenceRecord.ts"
import type * as Reactivity from "./Reactivity.ts"
import * as RetargetLegs from "./RetargetLegs.ts"
import type * as WardicServices from "./WardicServices.ts"
import * as Timelines from "./Timelines.ts"
import * as VariantTree from "./VariantTree.ts"
import * as VariantTarget from "./VariantTarget.ts"

// #672: declared here, as core's `Microtask.ts` declares it, since core builds with no DOM in its lib.
declare const queueMicrotask: (callback: () => void) => void

export { NO_VARIANT_STATE, resolveTarget, type Target, transitionOfTarget, type VariantState } from "./VariantTarget.ts"

/** What a Subject's exit is resolved from (#277): its last config, kept current while it's alive. */
export interface ExitConfig {
  readonly exit: Config.WardicVariant | Config.WardicVariantLabels | undefined
  readonly variants: Config.WardicVariants | undefined
  readonly custom: unknown
  /** Its `transition`, or the one it inherits. */
  readonly transition: Config.WardicTransition | undefined
}

/** No exit: a Subject outside a presence never resolves one. */
export const NO_EXIT_CONFIG: ExitConfig = { exit: undefined, variants: undefined, custom: undefined, transition: undefined }

/** A record's place in the variant tree (#290), from its config at setup. */
export const presenceTreeOf = (c: Config.SpineConfig): PresenceRecord.PresenceTree => ({
  joins: VariantTree.isVariantChild(c),
  provides: VariantTree.changesContext(c),
  twin: Predicate.isNotUndefined(c.layoutId),
})

/**
 * A Subject's ref that tells its presence it was made (#286, ADR-0048): its `key`, read once, and
 * whether it's a twin. With no presence, `set` itself: nothing is made per Subject.
 */
export const madeWith = <E extends Subject.Subject>(presence: PresenceRecord.PresenceContextValue<E> | undefined, set: (subject: E) => void, c: Config.SpineConfig): ((subject: E) => void) => {
  if (Predicate.isUndefined(presence)) return set
  const key = c.key
  const twin = Predicate.isNotUndefined(c.layoutId)
  return (subject) => {
    PresenceRecord.presenceMade(presence, subject, key, twin)
    set(subject)
  }
}

/** A Subject's {@link ExitConfig} from its config now. */
export const exitConfigOf = (c: Config.SpineConfig, parent: VariantTree.WardicVariantContextValue | undefined): ExitConfig => ({
  exit: c.exit,
  variants: c.variants,
  custom: c.custom,
  transition: VariantTree.ownOrInherited(c.transition, parent),
})

/** An exit resolved (#277): its values, and the transition it runs on. */
export type ExitTarget = PresenceRecord.PresenceExit

/**
 * Resolve a Subject's exit as it leaves (#277): with its `<AnimatePresence custom>` when that's
 * given (Motion's: the leaving Subject's own props can't change any more), else its own `custom`; on
 * its own transition, else the Subject's.
 */
export const exitTargetOf = (config: ExitConfig, presenceCustom: unknown, state: VariantTarget.VariantState, inherited: Config.WardicVariantLabels | undefined): ExitTarget => {
  const custom = UndefinedOr.match(presenceCustom, { onUndefined: () => config.custom, onDefined: identity })
  // Its own `exit` wins; a Variant child with none exits on the name its provider hands down (#290).
  const entry: VariantTarget.Entry = UndefinedOr.match(config.exit, { onDefined: identity, onUndefined: (): VariantTarget.Entry => inherited })
  const name = UndefinedOr.match(VariantTree.nameOf(config.exit), { onDefined: identity, onUndefined: () => inherited })
  if (Arr.isArray(entry)) {
    // A list (#297): merged, and each name's own keys on its own transition.
    const targets = VariantTarget.resolveTargets(entry, config.variants, custom, state)
    const merged = VariantTarget.mergedOf(targets)
    // One of its names' resolvers threw (#979, Q3): it leaves without the whole exit, as with one name.
    if (Option.isSome(merged.failure)) return { values: {}, transition: config.transition, name, keyframes: undefined, failure: merged.failure }
    return {
      values: merged.values,
      transition: VariantTarget.transitionOfTarget(merged.transition, config.transition),
      name,
      groups: exitGroupsOf(targets, config.transition),
      keyframes: merged.keyframes,
      failure: merged.failure,
    }
  }
  const target = VariantTarget.resolveTarget(entry, config.variants, custom, state)
  return { values: target.values, transition: VariantTarget.transitionOfTarget(target.transition, config.transition), name, keyframes: target.keyframes, failure: target.failure }
}

/** A list's exit groups (#297): each name, with the keys it's the last to set, on its own transition else `wardTransition`. */
const exitGroupsOf = (targets: ReadonlyArray<VariantTarget.NamedTarget>, wardTransition: Config.WardicTransition | undefined): ReadonlyArray<PresenceRecord.ExitGroup> =>
  Arr.map(targets, (target, i) => ({
    name: target.name as string,
    values: Rec.filter(target.values, (_, key) => Bool.not(Arr.some(Arr.drop(targets, i + 1), (later) => Object.hasOwn(later.values, key)))),
    transition: VariantTarget.transitionOfTarget(target.transition, wardTransition),
  }))

/** A config given as a value or as an accessor, as an accessor. A config is always an object, so a function is the accessor. */
export const accessorOf = <A extends object>(config: A | Reactivity.Accessor<A>): Reactivity.Accessor<A> =>
  Bool.match(Predicate.isFunction(config), { onTrue: () => config as Reactivity.Accessor<A>, onFalse: () => () => config as A })

/**
 * `transition` with a stagger delay folded into its own and its entries' (ADR-0007, #301), reused
 * while its fields are (#66).
 */
const staggeredOf = (
  transition: Config.WardicTransition | undefined,
  extra: number,
  reuse: (transition: Config.WardicTransition) => Config.WardicTransition,
): Config.WardicTransition | undefined => UndefinedOr.map(RetargetLegs.delayedBy(transition, extra), reuse)

/**
 * A Retarget's keys by the entry that drives each (#291), when an active entry (the base's included)
 * has its own transition: the highest active entry that sets it, and the base for a key none sets (a
 * return). `undefined` when none has: one transition for every key.
 */
const keysByLayerOf = (
  t: Values.Values,
  layers: ReadonlyArray<OverrideEntry>,
  extraDelay: ((name: string | undefined) => number) | undefined,
  extra: number,
  listed: boolean,
  shut: ReadonlyArray<boolean> | undefined,
): ReadonlyArray<ReadonlySet<string>> | undefined => {
  // Per Retarget (#460): statements.
  if (!Arr.some(layers, hasOwnTransition) && !delaysDiffer(layers, extraDelay, extra) && !anyShutOf(shut)) return undefined
  // A list's returns in a group of their own, after its entries' (#297).
  let returnsAt = 0
  if (listed) returnsAt = layers.length
  const groups = Arr.makeBy(Math.max(layers.length, returnsAt + 1), () => new Set<string>())
  Arr.forEach(Rec.keys(t), (key) => {
    // A key only a Transition end sets (#428) is in its entry's group too, as the entry's own.
    const at = Option.getOrElse(Arr.findLastIndex(layers, (layer) => Bool.and(layer.active, Bool.or(Object.hasOwn(layer.values, key), Object.hasOwn(layer.ends, key)))), () => returnsAt)
    UndefinedOr.map(groups[at], (group) => group.add(key))
  })
  return groups
}

/**
 * The transition `key` animates on in a Retarget: its group's (#277, #297), else the Retarget's one,
 * with no stagger (#448 reads its fields, not its delay).
 */
const keyTransitionOf = (
  resolution: Resolution,
  groups: ReadonlyArray<ReadonlySet<string>> | undefined,
  key: string,
  transition: Config.WardicTransition | undefined,
  wardTransition: Config.WardicTransition | undefined,
): Config.WardicTransition | undefined => {
  if (Predicate.isUndefined(groups)) return transition
  return groupTransitionOf(resolution, groups, Option.getOrElse(Arr.findFirstIndex(groups, (group) => group.has(key)), () => -1), transition, wardTransition, undefined, identity)
}

/** A key's velocity in the Snapshot, 0 with none (#448). Per key, per Retarget: a guard. */
const velocityOf = (snapshot: { readonly velocities: Readonly<Record<string, number>> }, key: string): number => {
  const velocity = snapshot.velocities[key]
  if (Predicate.isUndefined(velocity)) return 0
  return velocity
}

/** `t`'s keys in the `i`th group, or all of them when there are no groups. */
const pickKeys = (t: Values.Values, groups: ReadonlyArray<ReadonlySet<string>> | undefined, i: number): Values.Values => {
  if (Predicate.isUndefined(groups)) return t
  const group = groups[i]
  if (Predicate.isUndefined(group)) return {}
  return Rec.filter(t, (_, key) => group.has(key))
}

/** A transition's `delay`, 0 without one. */
export const delayOf = (transition: Config.WardicTransition | undefined): number =>
  UndefinedOr.match(transition, { onUndefined: () => 0, onDefined: ({ delay = 0 }) => delay })

/** No keys: what a drag moves on a projected Subject, or one with no drag. */
const NO_KEYS: ReadonlyArray<string> = []

/** The keys a drag of `axis` moves directly. Built once, at module load. */
const dragMovesOf: (axis: boolean | "x" | "y") => ReadonlyArray<string> = Match.type<boolean | "x" | "y">().pipe(
  Match.when("x", (): ReadonlyArray<string> => ["x"]),
  Match.when("y", (): ReadonlyArray<string> => ["y"]),
  Match.orElse((): ReadonlyArray<string> => ["x", "y"]),
)

/** Whether a start link's value takes its target's shape: both numbers, or both strings. */
const isSameKind = (value: number | string, like: number | string): boolean => Predicate.isNumber(value) === Predicate.isNumber(like)

/** The keys a drag direct-sets (ADR-0004). */
// `translateX` and `translateY` are the DOM's own keys since #1002 (ADR-0073, *Amendment (#1002)*, Q6): they
// stay here, plumbing, as the DOM's aliases of `x` and `y` that a drag holds back too.
const TRANSLATE_KEYS: ReadonlySet<string> = new Set(["x", "y", "translateX", "translateY"])
const TRANSLATE_KEY_LIST: ReadonlyArray<string> = Arr.fromIterable(TRANSLATE_KEYS)

/** Whether a value map has any key. */
const hasKeys: Predicate.Predicate<Values.Values> = Predicate.not(Rec.isEmptyRecord)

/**
 * Whether two transitions have the same keys, each holding the same value (`===`), an entry the
 * same fields (#301: a stagger makes each entry anew).
 */
const sameFields = (a: object, b: object): boolean => {
  const ra = a as Readonly<Record<string, unknown>>
  const rb = b as Readonly<Record<string, unknown>>
  const keys = Rec.keys(ra)
  if (keys.length !== Rec.keys(rb).length) return false
  return Arr.every(keys, (key) => {
    if (Bool.not(key in rb)) return false
    return sameField(ra[key], rb[key])
  })
}

/** Whether two fields are the same: `===`, or two entries with the same fields (#301). */
const sameField = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (Bool.and(Predicate.isObject(a), Predicate.isObject(b))) return sameFields(a as object, b as object)
  return false
}

/** The Override stack resolved: a Retarget's input. */
export interface Resolution {
  /** Each key's value from the highest active entry. */
  readonly resolved: Values.Values
  /** The base entry, the first link of a key's Base value (ADR-0022). */
  readonly base: Values.Values
  /** Whether a drag holds the translate keys (ADR-0004's strip). */
  readonly dragging: boolean
  /** The variant name (or list, #297) the base entry resolved: its own `animate`'s, else the one it inherits; none for a values map. */
  readonly variant: Config.WardicVariantLabels | undefined
  /** The entries it was resolved with (#257): a landing's gestures are the ones its Retarget started with. */
  readonly active: Active
  /** The base target's own transition (#277): the keys the base entry drives animate on it. */
  readonly transition: Config.WardicVariantTransition | undefined
  /**
   * The Override stack's entries (#291): the base, then each gesture's, lowest first. A Retarget runs
   * each key on the own transition of the highest active entry that sets it.
   */
  readonly layers: ReadonlyArray<OverrideEntry>
  /** The names its active gesture layers resolved (#291): its own `while*` names, else those it took. */
  readonly names: VariantTree.GestureNames
  /**
   * Which gesture layers are on and set values or a Transition end (#470); a named one is in `names`.
   * One turning on or off is a new target, whatever it resolves, as a Motion type turning active
   * animates (`animation-state.ts`).
   */
  readonly layersOn: VariantTree.GestureStates
  /** Its entries' **Transition ends** (#428), when any active one has one. */
  readonly ends: Ends | undefined
  /** Each key's **Keyframes**, as the entry that drives it gives them (#429), when any active entry has some. */
  readonly keyframes: KeyframesNow | undefined
  /**
   * The **Controls change** in effect (#433): its own controls' latest, else the one its provider is
   * in, for a Variant child. A new one is a Retarget, whatever it resolves to.
   */
  readonly change: AnimationControls.ControlsChange | undefined
}

/**
 * A key's **Keyframes** as a Retarget resolves them (#429): their stops, and the entry that drives the
 * key, by its place in the Override stack and the variant name it resolved. Two are the same when all
 * three are, Motion's rule for when Keyframes play again (`animation-state.ts`): an equal list, stop by
 * stop, that a re-render makes runs on, where new stops, another entry driving the key (a hover over it
 * ending) or a new name for its entry (`variantDidChange`) plays them again from their first stop.
 */
export interface KeyframesAt {
  readonly stops: Stops.Stops
  readonly layer: number
  readonly name: string | undefined
}

/** Each key's {@link KeyframesAt}. */
export type KeyframesNow = Readonly<Record<string, KeyframesAt>>

/**
 * A resolution's **Transition ends** (#428): each key only an entry's Transition end sets, with the
 * entry that drives it (the highest active one that sets it, as for any key), and each entry's end
 * values for the keys it drives, a key it also animates among them.
 */
export interface Ends {
  readonly endOnly: ReadonlyMap<string, number>
  readonly byLayer: ReadonlyArray<Values.Values | undefined>
}

/**
 * One entry of the Override stack (#291): whether it's on, its values, its target's own transition,
 * and the variant name it resolved (#297), `undefined` for a values map. A list of names is an entry
 * a name, in order.
 */
export interface OverrideEntry {
  readonly active: boolean
  readonly values: Values.Values
  readonly transition: Config.WardicVariantTransition | undefined
  readonly name: string | undefined
  /** Its target's **Transition end** (#428): its keys are the entry's, set once its animated keys land. */
  readonly ends: Values.Values
  /** Its target's **Keyframes** (#429): each such key's stops, its value in `values` their last. */
  readonly keyframes: VariantTarget.Keyframes | undefined
  /** Its target's resolver that threw, and its variant's name (#979): it has none of that target's values. */
  readonly failure: Option.Option<VariantTarget.VariantFailure>
}

/** A gesture layer that's off: nothing is resolved for it. */
const OFF: OverrideEntry = { active: false, values: {}, transition: undefined, name: undefined, ends: {}, keyframes: undefined, failure: VariantTarget.NO_FAILURE }

/**
 * A gesture layer (#291), while it's on (its own, or its provider's): its own `while*` (a target, or
 * a variant name), else the label its provider hands down. Off, or with neither, nothing is resolved.
 * Whether it set values or a Transition end (#470).
 */
const gestureLayersInto = (
  layers: Array<OverrideEntry>,
  own: VariantTarget.Entry,
  on: boolean,
  label: Config.WardicVariantLabels | undefined,
  variants: Config.WardicVariants | undefined,
  custom: unknown,
  state: VariantTarget.VariantState,
): boolean => {
  if (Bool.not(on)) {
    layers.push(OFF)
    return false
  }
  const entry = UndefinedOr.match(own, { onDefined: identity, onUndefined: (): VariantTarget.Entry => label })
  if (Predicate.isUndefined(entry)) {
    layers.push(OFF)
    return false
  }
  // A list is an entry a name, in order (#297): the last name that sets a key drives it.
  if (Arr.isArray(entry)) {
    let sets = false
    Arr.forEach(VariantTarget.resolveTargets(entry, variants, custom, state), (target) => {
      const layer = namedLayerOf(target)
      layers.push(layer)
      if (setsValues(layer)) sets = true
    })
    return sets
  }
  const layer = layerOf(VariantTarget.resolveTarget(entry, variants, custom, state), labelOrUndefined(entry))
  layers.push(layer)
  return setsValues(layer)
}

/**
 * Whether a gesture layer sets values or a Transition end (#470). A values map with none sets
 * nothing; a name that resolves none is told by its name (`names`), as Motion animates it.
 */
const setsValues = (layer: OverrideEntry): boolean => {
  if (hasKeys(layer.values)) return true
  return hasKeys(layer.ends)
}

/** A single entry's name: itself, if a name; `undefined` for a values map. */
const labelOrUndefined = (entry: VariantTarget.Entry): string | undefined => Bool.match(Predicate.isString(entry), { onTrue: () => entry as string, onFalse: constUndefined })

/** Each gesture on: the Subject's own, or its provider's too when it has one handing any down. */
const gesturesOnOf = (active: Active, above: VariantTree.GestureHandDown): VariantTree.GestureStates => {
  if (above === VariantTree.NO_HAND_DOWN) return active
  return VariantTree.gesturesOn(active, above.on)
}

/**
 * The name each gesture layer resolves while it's on (#291): its own `while*`, if a name, else the
 * label it took. With none on, the shared empty one: nothing made.
 */
const activeNamesFor = (c: Config.SpineConfig, on: VariantTree.GestureStates, labels: VariantTree.GestureNames): VariantTree.GestureNames => {
  if (Bool.not(anyOn(on))) return VariantTree.NO_GESTURE_NAMES
  return VariantTree.activeNamesOf(VariantTree.handDownOf(c, on, { on: VariantTree.NO_GESTURE_STATES, names: labels }))
}

/** Whether any gesture is on: per Retarget, so no closure. */
const anyOn = (on: VariantTree.GestureStates): boolean => on.inView || on.focusedWithin || on.focused || on.hovered || on.pressed || on.dragged

/**
 * Whether an active entry's name delays its keys otherwise than the first entry's (#297): a Variant
 * child's names each take their own stagger slot. Never for a Subject that joins none, nor for one
 * entry.
 */
const delaysDiffer = (layers: ReadonlyArray<OverrideEntry>, extraDelay: ((name: string | undefined) => number) | undefined, extra: number): boolean => {
  if (Bool.or(Predicate.isUndefined(extraDelay), layers.length < 2)) return false
  return Arr.some(layers, (layer) => Bool.and(layer.active, extraOf(extraDelay, layer) !== extra))
}

/** An entry's stagger delay (ADR-0007, #297): its name's, for a Variant child; 0 for any other Subject. */
const extraOf = (extraDelay: ((name: string | undefined) => number) | undefined, layer: OverrideEntry | undefined): number => {
  if (Predicate.isUndefined(extraDelay)) return 0
  if (Predicate.isUndefined(layer)) return extraDelay(undefined)
  return extraDelay(layer.name)
}

/**
 * The transition a key group runs on (#291, #297): unsplit, the base's (`transition`, its delay
 * folded in); split, its entry's own, else the Subject's, at its name's delay. A list's first
 * group carries its returns too, which run on the Subject's transition, as a list's base has no one
 * transition of its own.
 */
const groupTransitionOf = (
  resolution: Resolution,
  groups: ReadonlyArray<ReadonlySet<string>> | undefined,
  i: number,
  transition: Config.WardicTransition | undefined,
  wardTransition: Config.WardicTransition | undefined,
  extraDelay: ((name: string | undefined) => number) | undefined,
  reuse: (transition: Config.WardicTransition) => Config.WardicTransition,
): Config.WardicTransition | undefined => {
  if (Predicate.isUndefined(groups)) return transition
  if (Bool.and(i === 0, Bool.not(Arr.isArray(resolution.variant)))) return transition
  const layer = resolution.layers[i]
  // A list's returns: the Subject's, at its whole orchestration's delay.
  if (Predicate.isUndefined(layer)) return staggeredOf(wardTransition, extraOf(extraDelay, undefined), reuse)
  return staggeredOf(VariantTarget.transitionOfTarget(layer.transition, wardTransition), extraOf(extraDelay, layer), reuse)
}

/** No names. */
const NO_NAMES: ReadonlyArray<string> = []

/** No legs. */
const NO_LEGS: ReadonlyArray<RetargetLegs.Leg> = []

/**
 * Where a Retarget's legs land (#257, #325): what each running leg's frames and end are told to.
 * The last Retarget's, which every running leg counts toward, the ones it carried included.
 */
export interface Landing {
  /** A leg drew a frame: its last, when `done`. */
  readonly report: (done: boolean) => void
  /** A leg settled. */
  readonly settled: () => void
  /** A leg failed (#257 item 4). */
  readonly failed: (cause: Cause.Cause<unknown>) => void
}

/**
 * A gated Retarget's landing (ADR-0007 `when`, #325): the legs it carries report the Subject
 * unsettled, as it still owes an animation, and land nothing; the Retarget once the gate opens
 * counts them.
 */
const gatedLandingOf = (onFrame: ((done: boolean) => void) | undefined): Landing => ({
  report: () => {
    if (Predicate.isNotUndefined(onFrame)) onFrame(false)
  },
  settled: constVoid,
  failed: constVoid,
})

/**
 * A running leg (#325): the keys it draws, each with the target its Retarget resolved, and the
 * landing its frames and end count toward. It's its machines' run options, with its own token
 * (#200): a later Retarget that resolves a key to the same target leaves the leg that key, every
 * other key is given up, and a leg left with none is ended.
 */
export interface Running extends Machine.RunOptions {
  readonly supersede: Supersede.Supersede
  /** It picks an Appear animation up where it has got, on the frame timeline (#1026): a Handoff's first legs. */
  readonly onFrameTimeline: boolean
  /** Each key it animates, with the target its Retarget gave it. */
  readonly targets: Values.Values
  /** The resolution of the Retarget that started it: a `when` gate holds that change's legs. */
  readonly resolution: Resolution
  /** How many of its keys it still draws. */
  count: number
  /** A frame's values for the keys it still draws: the frame's own while it draws all of them. */
  values: (value: Values.Values) => Values.Values
  /** It drew its last frame: its keys landed. */
  done: boolean
  /** It gave up a key in this Retarget: what it still draws is worked out at the Retarget's end. */
  losing: boolean
  fiber: Fiber.Fiber<void> | undefined
  /** The landing it counts toward: its Retarget's, then the one of each Retarget that carried it. */
  landing: Landing
  /** A list's names its end is told to (#297), for the Retarget it counts toward. */
  names: ((end: unknown) => void) | undefined
  /** Its kind (#464): a Blend leg's keys' velocities are its frames', a Snap's none, the rest write their own. */
  readonly kind: RetargetLegs.Leg["_tag"]
  /** The frames it has drawn (#464). */
  frames: number
  /** When it drew its last frame, on {@link FrameTime.frameNow}'s clock; -Infinity before its first (#464). */
  lastAt: number
  /**
   * A Blend leg's last frame's values, and the ones before them (the Snapshot's, before its first) (#464):
   * two records of its own, swapped each frame (`keepFrame`).
   */
  last: Values.Values | undefined
  before: Values.Values | undefined
  /** The time, in ms, its last frame's step covered: its run's dt then, which a Blend's change is over (#865). */
  lastStep: number
  /**
   * A Numbers leg's last Frame (#663): its keys' velocities are read from it when one is asked for, as
   * a Blend leg's are from its frames, by index from a spring's. None before its first frame.
   */
  physics: Frame.MultiPhysics | undefined
}

/** No running legs. */
export const NO_RUNNING: ReadonlyArray<Running> = []

/**
 * The keys a leave moves under reduced motion (#1108): its legs', and those the running legs it carries
 * still draw, which its held snaps wait for. Not a key such a leg gave up, which a held snap may own now,
 * nor one only a Transition end sets: that end waits for them in turn.
 */
const heldMovingKeysOf = (legs: ReadonlyArray<RetargetLegs.Leg>, carried: ReadonlyArray<Running> | undefined, owners: Owners): ReadonlyArray<string> => {
  const keys = Arr.flatMap(legs, (leg) => Rec.keys(leg.to))
  if (Predicate.isUndefined(carried)) return keys
  const drawn = Arr.flatMap(carried, (running) => Arr.filter(Rec.keys(running.targets), (key) => owners.get(key) === running))
  return [...keys, ...drawn]
}

/**
 * An entry's Transition end waiting for its keys to land (#428, #508): no fiber of its own. Its `running`
 * holds the keys only it sets, counts toward its landing and is given up as any leg's; the landing of
 * its keys' last leg makes it due, and it's written at the next flush.
 */
interface PendingEnd {
  readonly running: Running
  /** The keys its entry animates, each held by the leg drawing it. */
  readonly animated: ReadonlyArray<string>
  /** Its Transition end, the keys it also animates among them. */
  readonly writes: Values.Values
  /**
   * An end that owns no key, its values all keys its entry animates: the leg drawing each of
   * `animated` as it was made. Nothing gives such an end up, so a key's leg given up or replaced
   * before it lands, the target interrupted, drops it (ADR-0057 Q1). Undefined for one that owns keys,
   * which an interrupt gives up.
   */
  readonly legs: ReadonlyArray<Running | undefined> | undefined
  state: "waiting" | "due" | "written" | "dropped"
}

/** A Subject's waiting Transition ends (#508). */
interface WaitingEnds {
  /** An entry's end, waiting for its keys, or due already when they've landed. */
  readonly add: (end: PendingEnd) => void
  /** A leg landed: each end whose keys now all have is due, written at the next flush. */
  readonly land: () => void
  /** The end `running` is, dropped, whether it waits or is due: given up, stopped or ended. */
  readonly drop: (running: Running) => void
  /** The Subject is gone: none is written. */
  readonly dispose: () => void
}

/**
 * The waiting Transition ends of Subject `id` (#508): made at its first end, so a Subject with none,
 * nearly every one, pays nothing for them. `owners` holds the leg drawing each key.
 */
const waitingEndsOf = (owners: Owners, snapshot: Snapshot, gate: FlushGate.Shape, id: string, recordFrame: (value: Values.Values) => void): WaitingEnds => {
  const pending: Array<PendingEnd> = []
  let disposed = false
  /** Whether `key`'s leg has landed: it drew its last frame, or none draws it. */
  const keyLanded = (key: string): boolean => ownerLanded(owners.get(key))
  /** `end` off the list. */
  const remove = (end: PendingEnd): void => {
    const at = pending.indexOf(end)
    if (at >= 0) pending.splice(at, 1)
  }
  /**
   * An end written, at the flush after its keys landed: the frame its leg's write would have drawn in,
   * and Motion's (`frame.update` once its animations resolve). It counts toward its landing as that leg
   * did, so the landing's settle, told after the next flush, sees it (ADR-0057 Q4).
   */
  const write = (end: PendingEnd): void => {
    if (Bool.or(disposed, end.state !== "due")) return
    end.state = "written"
    remove(end)
    const running = end.running
    const value = running.values(end.writes)
    snapshot.values = { ...snapshot.values, ...value }
    gate.write(id, value)
    recordFrame(value)
    drew(running, true, snapshot.now())
    running.landing.settled()
    const tell = running.names
    if (Predicate.isNotUndefined(tell)) tell(undefined)
    // Its keys have landed now: an end waiting on them is due (#1108, a leave's held keys, which an
    // entry's Transition end may wait for).
    land()
  }
  /** Whether a key-less end's target was interrupted: a leg it waits for given up or replaced before it landed. */
  const interrupted = (end: PendingEnd): boolean => {
    const legs = end.legs
    if (Predicate.isUndefined(legs)) return false
    return Arr.some(end.animated, (key, i) => {
      const leg = legs[i]
      if (Predicate.isUndefined(leg)) return false
      if (leg.done) return false
      return owners.get(key) !== leg
    })
  }
  /** An end due once every key it waits for has landed, written at the next flush; dropped when its target was interrupted. */
  const landOne = (end: PendingEnd): void => {
    if (end.state !== "waiting") return
    if (interrupted(end)) {
      end.state = "dropped"
      return
    }
    if (Bool.not(Arr.every(end.animated, keyLanded))) return
    end.state = "due"
    gate.afterFlush(() => write(end))
  }
  const dropped = (end: PendingEnd): boolean => end.state === "dropped"
  const land = (): void => {
    Arr.forEach(pending, landOne)
    if (Arr.some(pending, dropped)) {
      const kept = Arr.filter(pending, Predicate.not(dropped))
      pending.length = 0
      pending.push(...kept)
    }
  }
  return {
    add: (end) => {
      pending.push(end)
      land()
    },
    land,
    drop: (running) =>
      Option.match(Arr.findFirst(pending, (end) => end.running === running), {
        onNone: constVoid,
        onSome: (end) => {
          end.state = "dropped"
          remove(end)
        },
      }),
    dispose: () => {
      disposed = true
      pending.length = 0
    },
  }
}

/** A leg's last frame lands the Transition ends waiting on it (#508); a Subject with none has nothing to ask. */
const landEndsOf = (waiting: WaitingEnds | undefined): void => {
  if (Predicate.isNotUndefined(waiting)) waiting.land()
}

/** No values: what a spine's Retarget keys are before its first. */
export const NO_VALUES: Values.Values = {}

/**
 * Whether a change's starts, targets or Keyframes stops hold a Variable value, or a value its
 * Environment can't read yet: only then can the Subject's Key rule, its Variable values, take a pair,
 * so only then is a leg's machine built under it. It declines every other pair.
 */
// #542; #55's rule; #1106, a value the Environment can't read yet.
export const holdsVariable = (variables: VariableValues.Shape, from: Values.Values, to: Values.Values, stops: RetargetLegs.StopsByKey | undefined): boolean => {
  // Per Retarget (#460): statements, Effect's calls data-first; the Environment's checks, built once.
  const isValue = variables.isValue
  if (Rec.some(from, isValue)) return true
  if (Rec.some(to, isValue)) return true
  // #1106: a start read off the Subject as often as a target, so both.
  const isUnread = variables.isUnread
  if (Predicate.isNotUndefined(isUnread)) {
    if (Rec.some(from, isUnread)) return true
    if (Rec.some(to, isUnread)) return true
  }
  if (Predicate.isUndefined(stops)) return false
  return Rec.some(stops, stopsCheckOf(variables))
}

/** Each Environment's check of a key's Keyframes stops for a value its rule takes (#55, #1106), built at its first. */
// Module state (#460, Q7): one check per Environment's Variable values (#672), held weakly by them.
const stopsChecks = new WeakMap<VariableValues.Shape, (stops: ReadonlyArray<number | string>) => boolean>()

/** Whether `variables`' rule takes a pair with `value` at an end: a Variable value, or one its Environment can't read yet. */
// Composed once an Environment (effect-first.md, compose once): the second check only for a value the first declines.
const takenBy = (variables: VariableValues.Shape): Predicate.Predicate<unknown> => {
  const isUnread = variables.isUnread
  if (Predicate.isUndefined(isUnread)) return variables.isValue
  return Predicate.or(variables.isValue, isUnread)
}

/** `variables`' check of a key's Keyframes stops: built once an Environment. */
const stopsCheckOf = (variables: VariableValues.Shape): ((stops: ReadonlyArray<number | string>) => boolean) => {
  const kept = stopsChecks.get(variables)
  if (Predicate.isNotUndefined(kept)) return kept
  const taken = takenBy(variables)
  const check = (stops: ReadonlyArray<number | string>): boolean => Arr.some(stops, taken)
  stopsChecks.set(variables, check)
  return check
}

/** A Path's turn (#438, ADR-0065): the reserved key its Environment's renderer adds onto the Subject's turn. */
const PATH_ROTATION = "pathRotation"

/** The turn back at 0, written once no leg draws it (#460). */
const TURNED_BACK: Values.Values = { [PATH_ROTATION]: 0 }

/**
 * Each key's Leg (#325): the one that draws it, or the last one that did, landed; `undefined` once
 * none does. A key's entry is cleared in place, never deleted: a Retarget that gives up and restarts
 * every key would otherwise leave the Map a hole a key each time, and rehash it.
 */
export type Owners = Map<string, Running | undefined>

/**
 * A leg over the keys of `to` (#325), counting toward `landing`: the spine gives it the keys. A Handoff's
 * leg is `onFrameTimeline` (#1026).
 */
export const runningOf = (to: Values.Values, resolution: Resolution, landing: Landing, kind: RetargetLegs.Leg["_tag"], onFrameTimeline = false): Running => ({
  supersede: Supersede.make(),
  onFrameTimeline,
  targets: to,
  resolution,
  count: 0,
  values: identity,
  done: false,
  losing: false,
  fiber: undefined,
  landing,
  names: undefined,
  kind,
  frames: 0,
  // Doubles from the start (#464): a field made an integer turns every leg's shape when its first double
  // comes, and a read of each leg made before goes the slow way (the bench's unmount, +6%).
  lastAt: Number.NEGATIVE_INFINITY,
  last: undefined,
  before: undefined,
  lastStep: Number.NEGATIVE_INFINITY,
  physics: undefined,
})

/**
 * A Blend leg's velocity for `key` (#464, Motion's `getVelocity`): its last two frames' change over the
 * time its last step covered (#865), at most `MAX_VELOCITY_DELTA`; none for a string, nor for a Snap, a
 * leg that landed on its first frame (a `set`, a `duration: 0`).
 */
const blendVelocityOf = (running: Running, key: string): number => {
  if (Bool.and(running.done, running.frames < 2)) return 0
  // Per key, per Retarget: guards, nothing made.
  const lastValues = running.last
  const beforeValues = running.before
  if (Predicate.isUndefined(lastValues)) return 0
  if (Predicate.isUndefined(beforeValues)) return 0
  const last = lastValues[key]
  const before = beforeValues[key]
  if (Bool.not(Predicate.isNumber(last))) return 0
  if (Bool.not(Predicate.isNumber(before))) return 0
  // The step's own time (#865): two frames' stamps are when their ticks were delivered, and a tick
  // delivered late stretches the gap but not the step.
  const apart = Math.min(running.lastStep, FrameTime.MAX_VELOCITY_DELTA)
  if (apart <= 0) return 0
  return (((last as number) - (before as number)) * 1000) / apart
}

/**
 * A Blend leg's last two frames' values, kept for its velocity (#464): two records of its own, swapped each
 * frame, the frame's values copied into the newer, since its Frame is its run's, rewritten each tick. Before
 * its first frame, the Snapshot's values are its older. A leg that lands on its first frame keeps none: its
 * velocity is 0.
 */
// #895: per frame, plain calls; its two records made at its first frame, nothing after.
const keepFrame = (running: Running, frame: Frame.Frame<Values.Values>, snapshotValues: Values.Values): void => {
  const older = running.last
  if (Predicate.isUndefined(older)) {
    if (frame.done) return
    running.before = { ...snapshotValues }
    running.last = { ...frame.value }
    return
  }
  // Set with `last` at its first frame: present by construction.
  const newer = UndefinedOr.getOrThrow(running.before)
  Object.assign(newer, frame.value)
  running.before = older
  running.last = newer
}

/** A leg's frame drawn (#325) at `now`: its last lands the keys it draws. Per frame: plain calls. */
const drew = (running: Running, done: boolean, now: number): void => {
  if (done) running.done = true
  running.frames++
  running.lastAt = now
  running.landing.report(done)
}

/**
 * A frame's values for `kept` alone (#325): a leg a later Retarget took keys from draws only the
 * rest. Built once, when it gives them up; each frame copies into the one object it returns.
 */
const keepingOnly = <A,>(kept: ReadonlyArray<string>): ((value: Readonly<Record<string, A>>) => Readonly<Record<string, A>>) => {
  const out: Record<string, A> = {}
  let frame: Readonly<Record<string, A>> = out
  const copy = (key: string): void => {
    out[key] = frame[key] as A
  }
  return (value) => {
    frame = value
    Arr.forEach(kept, copy)
    return out
  }
}

/**
 * Where `axis` rests when `target` leaves it out (#574): a leg drawing it though its own Retarget
 * didn't resolve it, a Path's whose target left it out too (#438) or an Imperative animation's (#433,
 * whose legs resolve nothing), was taking it somewhere, and it rests there. `undefined` with none in
 * flight.
 */
const restOf = (owners: Owners, target: Values.Values, axis: "x" | "y"): number | string | undefined => {
  if (Object.hasOwn(target, axis)) return undefined
  const owner = owners.get(axis)
  if (Predicate.isUndefined(owner)) return undefined
  if (owner.done) return undefined
  if (Object.hasOwn(owner.resolution.resolved, axis)) return undefined
  return owner.targets[axis]
}

/**
 * Where a Path's axes that `target` leaves out rest (#574), read before their legs give them up: a
 * new Path ends them there, so a toss caught mid-air curves back to its line. `undefined` for none:
 * every Subject's Retarget asks, nearly always with no Path in flight, so guards, nothing built.
 */
export const restsOf = (owners: Owners, target: Values.Values): Values.Values | undefined => {
  const x = restOf(owners, target, "x")
  const y = restOf(owners, target, "y")
  if (Bool.and(Predicate.isUndefined(x), Predicate.isUndefined(y))) return undefined
  if (Predicate.isUndefined(x)) return { y: UndefinedOr.getOrThrow(y) }
  if (Predicate.isUndefined(y)) return { x }
  return { x, y }
}

/** The groups of the keys a carried leg draws (#297, #325): the first alone when the keys aren't split. */
const groupsOfLeg = (running: Running, groups: ReadonlyArray<ReadonlySet<string>> | undefined, owners: Owners): ReadonlyArray<number> => {
  if (Predicate.isUndefined(groups)) return [0]
  const keys = Arr.filter(Rec.keys(running.targets), (key) => owners.get(key) === running)
  return Arr.filter(Arr.makeBy(groups.length, identity), (g) => Arr.some(keys, (key) => UndefinedOr.match(groups[g], { onUndefined: constFalse, onDefined: (group) => group.has(key) })))
}

/** Each entry's gate shut now (#297's PR 2): a named one whose `when` holds its keys back. */
const shutOf = (layers: ReadonlyArray<OverrideEntry>, byName: VariantTree.NameOrchestration | undefined): ReadonlyArray<boolean> | undefined => {
  if (Predicate.isUndefined(byName)) return undefined
  return Arr.map(layers, (layer) => {
    const name = layer.name
    if (Predicate.isUndefined(name)) return false
    return Bool.not(byName.mayStart(name))
  })
}

/** Whether any entry's gate is shut (#297's PR 2): none without a list. */
const anyShutOf = (shut: ReadonlyArray<boolean> | undefined): boolean => {
  if (Predicate.isUndefined(shut)) return false
  return Arr.some(shut, identity)
}

/** A split Retarget's legs, each key group's (#291, #297), and the group each leg animates. */
interface SplitLegs {
  readonly legs: ReadonlyArray<RetargetLegs.Leg>
  readonly tags: ReadonlyArray<number>
}

/**
 * A split Retarget's legs (#291, #297): each key group on its transition, over the keys that start a
 * leg (`t`, #325). A group with none of them makes no leg: a list's settles at once as Motion's empty
 * variant does, unless keys it drives stay running. A list's returns' Live values follow with its
 * returns' group, last; any other's with the first group.
 */
const splitLegsOf = (
  t: Values.Values,
  from: Values.Values,
  groups: ReadonlyArray<ReadonlySet<string>>,
  resolution: Resolution,
  listed: boolean,
  transition: Config.WardicTransition | undefined,
  wardTransition: Config.WardicTransition | undefined,
  extraDelay: ((name: string | undefined) => number) | undefined,
  reuse: (transition: Config.WardicTransition) => Config.WardicTransition,
  reduce: boolean,
  skipped: boolean,
  positionalKeys: ReducedMotion.PositionalKeys["Service"],
  defaultTransition: DefaultTransition.DefaultTransition["Service"],
  velocities: RetargetLegs.Velocities,
  follow: RetargetLegs.Follows | undefined,
  stops: RetargetLegs.StopsByKey | undefined,
  measured: RetargetLegs.MeasuredPairs | undefined,
  current: Values.Values,
  rests: Values.Values | undefined,
  unitScale: UnitScale.Rule,
): SplitLegs => {
  let returnsAt = 0
  if (listed) returnsAt = resolution.layers.length
  const legs: Array<RetargetLegs.Leg> = []
  const tags: Array<number> = []
  Arr.forEach(groups, (_, i) => {
    // A group whose keys all stay starts none (#325), as one that drives no key.
    const picked = pickKeys(t, groups, i)
    if (Rec.isEmptyRecord(picked)) return
    let followed: RetargetLegs.Follows | undefined
    if (i === returnsAt) followed = follow
    const groupLegs = RetargetLegs.legsOf(from, picked, groupTransitionOf(resolution, groups, i, transition, wardTransition, extraDelay, reuse), reduce, skipped, positionalKeys, defaultTransition, velocities, followed, stops, measured, current, rests, unitScale)
    Arr.forEach(groupLegs, (built) => {
      legs.push(built)
      tags.push(i)
    })
  })
  return { legs, tags }
}

/** What a list's names make of a Retarget (#297): their settles told, and each shut one's legs' gate. */
interface Listing {
  readonly names: NameSettles | undefined
  readonly legGates: ReadonlyArray<string | undefined> | undefined
}

/** What {@link listingOf} reads of a Retarget. */
interface ListingOf {
  readonly listed: boolean
  readonly told: ToldNames | undefined
  readonly byName: VariantTree.NameOrchestration | undefined
  readonly resolution: Resolution
  readonly groups: ReadonlyArray<ReadonlySet<string>> | undefined
  readonly legGroups: ReadonlyArray<number> | undefined
  readonly legCount: number
  /** For each running leg it carries (#325), the groups of the keys it draws. */
  readonly carriedGroups: ReadonlyArray<ReadonlyArray<number>>
  readonly shut: ReadonlyArray<boolean> | undefined
  /** Write a shut group's keys where they start. */
  readonly hold: (group: number) => void
  readonly afterFlush: (fn: () => void) => void
  readonly config: Config.SpineConfig
}

/**
 * A list's names at a Retarget (#297): told settled as the legs of the keys each drives settle, to
 * the binding's callbacks (Solid 1's, PR 1) and to its orchestration (PR 2), told moving now; and each
 * shut name's legs waiting on its gate (PR 2), its keys held where they start, so another name's first
 * commit, which hands the Subject's style back (ADR-0034), doesn't drop them to their own value.
 */
const listingOf = (of: ListingOf): Listing => {
  const { listed, told, byName, resolution, groups, legGroups, legCount, carriedGroups, shut, config } = of
  const listNames = Bool.match(listed, { onTrue: () => resolution.variant as ReadonlyArray<string>, onFalse: () => NO_NAMES })
  const orchestrated = Bool.and(listed, Predicate.isNotUndefined(byName))
  const toldNames = UndefinedOr.match(told, { onUndefined: () => NO_NAMES, onDefined: (list) => list.names })
  let names: NameSettles | undefined
  if (Bool.or(orchestrated, Predicate.isNotUndefined(told))) {
    if (orchestrated) (byName as VariantTree.NameOrchestration).moving(listNames)
    names = nameSettlesOf(Arr.dedupe([...listNames, ...toldNames]), resolution, groups, legGroups, legCount, carriedGroups, (settled) =>
      of.afterFlush(() => {
        UndefinedOr.map(told, (list) => {
          const mine = Arr.filter(settled, (name) => Arr.contains(list.names, name))
          if (mine.length > 0) list.tell(mine, config)
        })
        if (orchestrated) (byName as VariantTree.NameOrchestration).settled(Arr.filter(settled, (name) => Arr.contains(listNames, name)))
      }))
  }
  let legGates: ReadonlyArray<string | undefined> | undefined
  if (Bool.and(anyShutOf(shut), Predicate.isNotUndefined(legGroups))) {
    const closed = shut as ReadonlyArray<boolean>
    legGates = Arr.map(legGroups as ReadonlyArray<number>, (g) => gateNameOf(resolution.layers, closed, g))
    Arr.forEach(closed, (isShut, g) => {
      if (isShut) of.hold(g)
    })
  }
  return { names, legGates }
}

/** The name a leg of key group `g` waits for, if its entry's gate is shut (#297's PR 2): a list's returns wait for none. */
const gateNameOf = (layers: ReadonlyArray<OverrideEntry>, shut: ReadonlyArray<boolean>, g: number): string | undefined => {
  if (shut[g] !== true) return undefined
  return UndefinedOr.match(layers[g], { onUndefined: constUndefined, onDefined: (layer) => layer.name })
}

/** A gate's wait (#297's PR 2): done once `open()` says so, read each tick. */
const gateWaitOf = (open: () => boolean): Machine.Machine<Frame.Frame<undefined>> =>
  Machine.make({ settles: true, span: GATE_SPAN, start: () => () => ({ value: undefined, done: open() }) })

const GATE_SPAN = { name: "wardic.spine.whenGate", attributes: {} }

/** Nothing drawn while a gate is waited on. */
const NO_SINK = (): undefined => undefined

/** Whether a key's leg has landed (#428): its owner's done, or it has none. A guard: asked at each leg's landing while a Transition end waits (#508). */
const ownerLanded = (owner: Running | undefined): boolean => {
  if (Predicate.isUndefined(owner)) return true
  return owner.done
}

/** Whether `runtime` keeps a Debug log: read once a runtime, so a log no level keeps forks nothing (#618). */
// Module state (#460, Q7): each runtime's answer, held weakly by the runtime.
const logsDebug = new WeakMap<WardicServices.Runner<WardicServices.WardicServices>, boolean>()
const logsDebugOn = (runtime: WardicServices.Runner<WardicServices.WardicServices>): boolean => {
  const known = logsDebug.get(runtime)
  if (Predicate.isNotUndefined(known)) return known
  const on = runtime.runSync(Report.debugKept)
  logsDebug.set(runtime, on)
  return on
}

/**
 * No key taken by an Imperative animation (#433): every spine's until its first, shared, so a Subject
 * none animates holds no map of its own (#460). Never written: a spine sets keys in a map of its own,
 * and deletes only from one that has some.
 */
// Module state (#460, Q7): a constant: an empty map every spine shares until its first, which none writes.
const NONE_TAKEN: Map<string, TakenNote> = new Map()

/**
 * A key taken before its spine's first Retarget: noted at that Retarget with its target for the key, so the
 * animation keeps it until that target changes, as one taken after it does.
 */
// #1128 (ADR-0061, *Amendment (#1128)*, Q6): an animation a ward takes over as it mounts, before its first Retarget.
export const NOTED_AT_RETARGET: unique symbol = Symbol()

/** What a key an Imperative animation took is noted with: the Override stack's target for it as it was taken. */
export type TakenNote = number | string | undefined | typeof NOTED_AT_RETARGET

/**
 * A leg that waits for its name's gate first (#297's PR 2), as Motion runs a variant's `when` per
 * name: started once the gate opens, on the same token, so a later Retarget ends the wait as it ends
 * a leg. Without a name, the leg as it is.
 */
const gatedBy = <R,>(
  name: string | undefined,
  byName: VariantTree.NameOrchestration | undefined,
  options: Machine.RunOptions,
  program: Effect.Effect<unknown, never, R>,
): Effect.Effect<unknown, never, R | FrameLoop.FrameLoop> => {
  if (Bool.or(Predicate.isUndefined(name), Predicate.isUndefined(byName))) return program
  const orchestration = byName as VariantTree.NameOrchestration
  const gated = name as string
  return gateWaitOf(() => orchestration.mayStart(gated)).pipe(
    Machine.run(NO_SINK, options),
    Effect.flatMap((end) => Bool.match(Supersede.isSuperseded(end), { onTrue: () => Effect.succeed(end as unknown), onFalse: () => program })),
  )
}

/** Whether an entry is on with its own transition: hoisted, as it's asked per Retarget. */
const hasOwnTransition = (layer: OverrideEntry): boolean => Bool.and(layer.active, Predicate.isNotUndefined(layer.transition))

/** A target as an active entry, with the name it resolved. */
const layerOf = (target: VariantTarget.Target, name: string | undefined): OverrideEntry => ({
  active: true,
  values: target.values,
  transition: target.transition,
  name,
  ends: endsOfTarget(target),
  keyframes: target.keyframes,
  failure: target.failure,
})

/** A list's target as an active entry (#297). */
const namedLayerOf = (target: VariantTarget.NamedTarget): OverrideEntry => layerOf(target, target.name)

/** A target's Transition end as an entry's (#428): none shared, so the common case allocates nothing. Per entry, per Retarget (#460): a guard. */
const endsOfTarget = (target: VariantTarget.Target): Values.Values => {
  if (Predicate.isUndefined(target.transitionEnd)) return NO_VALUES
  return target.transitionEnd
}

/** Whether an entry is on with a Transition end (#428). */
const hasEnds = (layer: OverrideEntry): boolean => Bool.and(layer.active, layer.ends !== NO_VALUES)

/** The highest active entry that sets `key`, in its values or its Transition end (#428). */
const driverOf = (layers: ReadonlyArray<OverrideEntry>, key: string): number =>
  Option.getOrElse(Arr.findLastIndex(layers, (layer) => Bool.and(layer.active, Bool.or(Object.hasOwn(layer.values, key), Object.hasOwn(layer.ends, key)))), () => -1)

/**
 * The Override stack resolved (#428): `Override.resolve` as before when no active entry has a
 * Transition end; else over each entry's values and Transition end, its values winning a key both set, so
 * a key only an end sets is the entry's (Motion's `{ ...target, ...transitionEnd }`), and the ends
 * each entry drives.
 */
const resolvedOf = (layers: ReadonlyArray<OverrideEntry>): Resolved => {
  if (!Arr.some(layers, hasEnds)) {
    const resolved = Override.resolve(layers)
    return { resolved, ends: undefined, keyframes: keyframesNowOf(layers, resolved) }
  }
  const merged = Arr.map(layers, (layer): OverrideEntry => Bool.match(hasEnds(layer), { onTrue: () => ({ ...layer, values: { ...layer.ends, ...layer.values } }), onFalse: () => layer }))
  const resolved = Override.resolve(merged)
  const endOnly = new Map<string, number>()
  const byLayer: Array<Record<string, number | string> | undefined> = Arr.makeBy(layers.length, constUndefined)
  Arr.forEach(Rec.keys(resolved), (key) => {
    const at = driverOf(layers, key)
    const layer = layers[at]
    if (Bool.or(Predicate.isUndefined(layer), Bool.not(Object.hasOwn((layer as OverrideEntry).ends, key)))) return
    const driving = layer as OverrideEntry
    if (Bool.not(Object.hasOwn(driving.values, key))) endOnly.set(key, at)
    const into = UndefinedOr.match(byLayer[at], { onUndefined: (): Record<string, number | string> => ({}), onDefined: identity })
    into[key] = driving.ends[key] as number | string
    byLayer[at] = into
  })
  return { resolved, ends: { endOnly, byLayer }, keyframes: keyframesNowOf(layers, resolved) }
}

/** The Override stack resolved: each key's value, its entries' Transition ends (#428) and Keyframes (#429). */
interface Resolved {
  readonly resolved: Values.Values
  readonly ends: Ends | undefined
  readonly keyframes: KeyframesNow | undefined
}

/** Whether an entry is on with Keyframes (#429). Per entry, per Retarget (#452): guards, nothing built. */
const hasKeyframes = (layer: OverrideEntry): boolean => {
  if (Predicate.isUndefined(layer.keyframes)) return false
  return layer.active
}

/**
 * Each resolved key's Keyframes (#429): the stops of the entry that drives it, when that entry gives
 * it Keyframes. `undefined`, with nothing made, when no active entry has any: every Subject's common
 * case.
 */
const keyframesNowOf = (layers: ReadonlyArray<OverrideEntry>, resolved: Values.Values): KeyframesNow | undefined => {
  if (!Arr.some(layers, hasKeyframes)) return undefined
  const now: Record<string, KeyframesAt> = {}
  Arr.forEach(Rec.keys(resolved), (key) => {
    const at = driverOf(layers, key)
    const layer = layers[at]
    if (Predicate.isUndefined(layer)) return
    const stops = UndefinedOr.map((layer as OverrideEntry).keyframes, (byKey) => byKey[key])
    if (Bool.or(Predicate.isUndefined(stops), Bool.not(Object.hasOwn((layer as OverrideEntry).values, key)))) return
    now[key] = { stops: stops as Stops.Stops, layer: at, name: (layer as OverrideEntry).name }
  })
  return Bool.match(Rec.isEmptyRecord(now), { onTrue: constUndefined, onFalse: (): KeyframesNow => now })
}

/** Two values maps with the same keys, each holding the same value. Built once, at module load. */
const sameValues: Equivalence.Equivalence<Values.Values> = Rec.makeEquivalence(Equivalence.strictEqual<number | string>())

/**
 * Whether two resolutions are the same target (#209, #470): the same values for the same keys, in
 * the base entry and resolved, the same drag, the same variant name, Keyframes and Transition ends,
 * and the same gesture layers on, with the same names. Motion's rule: a config that resolves to the
 * same values doesn't animate (a `transition` change applies from the next change), and a new
 * variant name does, even to the same values, as a gesture turning on or off does. Both bindings'
 * target memos compare with it, so a `style`, `transition` or callback change doesn't Retarget.
 */
export const sameResolution = (a: Resolution, b: Resolution): boolean =>
  a.dragging === b.dragging && VariantTarget.sameLabels(a.variant, b.variant) && a.change === b.change && sameValues(a.resolved, b.resolved) && sameValues(a.base, b.base) &&
  sameKeyframesNow(a.keyframes, b.keyframes) && sameLayersOn(a.layersOn, b.layersOn) && sameNamesOn(a.names, b.names) && sameEnds(a.ends, b.ends)

/** Two resolutions' gesture layers on that set values (#470): none on both, the common case, at once. */
const sameLayersOn = (a: VariantTree.GestureStates, b: VariantTree.GestureStates): boolean => {
  if (a === b) return true
  return a.inView === b.inView && a.focusedWithin === b.focusedWithin && a.focused === b.focused && a.hovered === b.hovered && a.pressed === b.pressed && a.dragged === b.dragged
}

/** Two resolutions' active gesture names (#470): a named entry turning on or off, or a new name. None on both, the common case, at once. */
const sameNamesOn = (a: VariantTree.GestureNames, b: VariantTree.GestureNames): boolean => {
  if (a === b) return true
  return VariantTree.sameGestureNames(a, b)
}

/**
 * Two resolutions' Transition ends the same (#470), entry by entry: a key an entry both animates and
 * ends resolves to its value, so its end is compared here. `undefined` on both, the common case, at once.
 */
const sameEnds = (a: Ends | undefined, b: Ends | undefined): boolean => {
  if (a === b) return true
  if (Predicate.isUndefined(a)) return false
  if (Predicate.isUndefined(b)) return false
  const y = b.byLayer
  if (a.byLayer.length !== y.length) return false
  return Arr.every(a.byLayer, (ends, i) => sameEndsAt(ends, y[i]))
}

/** The value `key`'s Transition end sets it to in `ends` (#470): its driving entry's, the one entry that ends it. */
const endFor = (ends: Ends | undefined, key: string): number | string | undefined => {
  if (Predicate.isUndefined(ends)) return undefined
  return Option.match(Arr.findFirst(ends.byLayer, (values) => endsKey(values, key)), { onNone: constUndefined, onSome: (values) => (values as Values.Values)[key] })
}

/** Whether an entry's Transition end sets `key`. */
const endsKey = (values: Values.Values | undefined, key: string): boolean => {
  if (Predicate.isUndefined(values)) return false
  return Object.hasOwn(values, key)
}

/**
 * Whether `key`'s Transition end changed since the last Retarget (#470): Motion compares a target's
 * `transitionEnd` with its values, so a new end animates its key again. None on either, the common
 * case, at once.
 */
const endMoved = (last: Resolution | undefined, now: Resolution, key: string): boolean => {
  if (Predicate.isUndefined(last)) return false
  if (last.ends === now.ends) return false
  return endFor(last.ends, key) !== endFor(now.ends, key)
}

/** An entry's Transition end the same in two resolutions (#470): none on both, or the same values. */
const sameEndsAt = (a: Values.Values | undefined, b: Values.Values | undefined): boolean => {
  if (a === b) return true
  if (Predicate.isUndefined(a)) return false
  if (Predicate.isUndefined(b)) return false
  return sameValues(a, b)
}

/** Two lists of stops equal stop by stop (#429, Motion's `shallowCompare`). */
const sameStops = (a: Stops.Stops, b: Stops.Stops): boolean => {
  if (a === b) return true
  if (a.length !== b.length) return false
  return Arr.every(a, (stop, i) => stop === b[i])
}

/**
 * Whether a start that can't take its target's shape stays as it is (#430): it makes a Measured pair
 * with it, so its leg measures both ends rather than starting at the target.
 */
const keepsStart = (pairs: MeasuredPairs.Shape, key: string, start: number | string | undefined, target: number | string): boolean => {
  if (Predicate.isUndefined(start)) return false
  return pairs.needs(key, start, target)
}

/** The keys that may be Measured pairs (#430): those found, and each Keyframes key, its start now its first stop. */
const measuringOf = (found: ReadonlyArray<string> | undefined, keyframes: KeyframesNow | undefined): ReadonlyArray<string> =>
  Arr.appendAll(UndefinedOr.match(found, { onUndefined: (): ReadonlyArray<string> => [], onDefined: identity }), UndefinedOr.match(keyframes, { onUndefined: (): ReadonlyArray<string> => [], onDefined: Rec.keys }))

/**
 * A Retarget's Measured pairs (#430): each of `keys` whose start and target are one, asked of the
 * end-of-task batch with the values the Subject draws now, but a key with Keyframes of more than two
 * stops (`many`, #460). `undefined` with none. When the batch can't take them, they switch, as pairs
 * it couldn't read do, reported on `runtime` with the Subject's `id`.
 */
export const measuredOf = (measured: MeasuredPairs.Shape, subject: Subject.Subject, keys: ReadonlyArray<string>, from: Values.Values, to: Values.Values, values: Values.Values, many: RetargetLegs.StopsByKey | undefined, runtime: Pick<WardicServices.Runner<never>, "runFork">, id: string): RetargetLegs.MeasuredPairs | undefined => {
  const pairs: Record<string, { readonly from: number | string; readonly to: number | string }> = {}
  Arr.forEach(keys, (key) => {
    if (RetargetLegs.hasManyStops(many, key)) return
    const start = from[key]
    const target = to[key]
    if (Bool.or(Predicate.isUndefined(start), Predicate.isUndefined(target))) return
    if (measured.needs(key, start as number | string, target as number | string)) pairs[key] = { from: start as number | string, to: target as number | string }
  })
  if (Rec.isEmptyRecord(pairs)) return undefined
  // Its report made only for pairs asked, not once a Subject (#979, row 8): nearly every Retarget asks none.
  return measured.measure(subject, pairs, values, pairsFailedOn("wardic.spine: a Retarget's Measured pairs failed", runtime, { id }))
}

/** How Measured pairs the batch couldn't take are reported under `message`, on `runtime`, each time (#979, row 8). */
const pairsFailedOn =
  (message: string, runtime: Pick<WardicServices.Runner<never>, "runFork">, annotations: Readonly<Record<string, unknown>>) =>
  (defect: unknown): void => {
    runtime.runFork(Effect.annotateLogs(Report.failure(message, Cause.die(defect)), annotations))
  }

/** How an exit's Measured pairs the batch couldn't take (its Transform template threw) are reported, on `runtime`. */
export const exitMeasuredFailedOn = (runtime: Pick<WardicServices.Runner<never>, "runFork">): ((defect: unknown) => void) =>
  pairsFailedOn("wardic.presence: an exit's Measured pairs failed", runtime, {})

/** A key's Keyframes in `keyframes` (#429): per key, per Retarget, so a guard, nothing made. */
const keyframesAtOf = (keyframes: KeyframesNow | undefined, key: string): KeyframesAt | undefined => {
  if (Predicate.isUndefined(keyframes)) return undefined
  return keyframes[key]
}

/** Whether a key's Keyframes are the same (#429, {@link KeyframesAt}): its stops, its entry and that entry's name. */
export const sameKeyframesAt = (a: KeyframesAt | undefined, b: KeyframesAt | undefined): boolean => {
  // Per key, per Retarget (#452): guards, the common case (neither) first.
  if (a === b) return true
  if (Predicate.isUndefined(a)) return false
  if (Predicate.isUndefined(b)) return false
  return Bool.and(Bool.and(a.layer === b.layer, a.name === b.name), sameStops(a.stops, b.stops))
}

/** Whether two resolutions' Keyframes are the same, key by key (#429): `undefined` on both, the common case, at once. */
const sameKeyframesNow = (a: KeyframesNow | undefined, b: KeyframesNow | undefined): boolean => {
  if (Bool.or(Predicate.isUndefined(a), Predicate.isUndefined(b))) return a === b
  const x = a as KeyframesNow
  const y = b as KeyframesNow
  const keys = Rec.keys(x)
  if (keys.length !== Rec.keys(y).length) return false
  return Arr.every(keys, (key) => sameKeyframesAt(x[key], y[key]))
}

/** Whether `resolution` is `last` with only its `dragging` handed back (#340). */
const handsBackOnly = (resolution: Resolution, last: Resolution | undefined): boolean =>
  UndefinedOr.match(last, { onUndefined: () => false, onDefined: (l) => sameResolution({ ...resolution, dragging: l.dragging }, l) })

/** Motion's `definition` of an animation (#257): a variant name, or its target values. */
export type AnimationDefinition = Config.WardicVariantLabels | Values.Values

/**
 * A Retarget's `definition`, as Motion's `onAnimationStart` / `onAnimationComplete` hand it over
 * (#257): the variant name its base entry resolved, when that name differs from the last started
 * Retarget's (`previous`), else the target's values. Motion's definition is per animation type: a
 * new `animate` variant animates as its name, and a gesture turning on or off as values (its own,
 * or the keys it leaves falling back), so a variant's name is only told when the variant changed.
 */
export const definitionOf = (resolution: Resolution, previous: Resolution | undefined): AnimationDefinition => {
  const name = resolution.variant
  // A list is told as a list (#297): a change name by name, as Motion's `checkVariantsDidChange`.
  if (Bool.and(Predicate.isNotUndefined(name), Bool.not(VariantTarget.sameLabels(name, UndefinedOr.map(previous, (p) => p.variant))))) return name as Config.WardicVariantLabels
  // A gesture's name that just came on (#291), the highest first, as Motion's names its type's.
  const before = UndefinedOr.match(previous, { onUndefined: () => VariantTree.NO_GESTURE_NAMES, onDefined: (p) => p.names })
  const started = Arr.findFirst(GESTURES_DOWN, (layer) =>
    Bool.and(Predicate.isNotUndefined(resolution.names[layer]), Bool.not(VariantTarget.sameLabels(resolution.names[layer], before[layer]))))
  return Option.match(started, { onNone: (): AnimationDefinition => resolution.resolved, onSome: (layer) => resolution.names[layer] as Config.WardicVariantLabels })
}

/** The gesture layers, highest first. */
const GESTURES_DOWN: ReadonlyArray<VariantTree.GestureLayer> = Arr.reverse(VariantTree.GESTURE_LAYERS)

/**
 * What a Retarget tells its binding (#257): that it started, and that its last leg settled. Each is
 * handed the Retarget's resolution, the variant name the last started Retarget resolved before it
 * (for {@link definitionOf}), and the config it read.
 */
export interface AnimationHooks {
  /** A Retarget started its legs (the `when` gate let it); with no leg, it settles at once. */
  readonly started: (resolution: Resolution, previous: Resolution | undefined, config: Config.SpineConfig) => void
  /** That Retarget's last leg settled: not for one the next Retarget superseded, nor one a leg's failure cut off. */
  readonly settled: (resolution: Resolution, previous: Resolution | undefined, config: Config.SpineConfig) => void
  /**
   * A leg of that Retarget failed (#257 item 4): it can't land. Told once a Retarget, at once (a
   * leg that fails before it writes leaves no flush to wait for), and never before `started`; the
   * failure is logged and reported apart (ADR-0030).
   */
  readonly failed?: ((resolution: Resolution, error: unknown) => void) | undefined
  /**
   * Names of a list that settled (#297): a binding told each name's end on its own (Solid 1's
   * callbacks, Motion's `animateVariant` a name) has it, called as the legs of the keys each drives
   * settle; one with none hears the list's end through `settled` alone.
   */
  readonly namesSettled?: ((names: ReadonlyArray<string>, config: Config.SpineConfig) => void) | undefined
}

/** A list a Retarget tells settled name by name (#297): its names, and what it tells. */
interface ToldNames {
  readonly names: ReadonlyArray<string>
  readonly tell: (names: ReadonlyArray<string>, config: Config.SpineConfig) => void
}

/** Whether a resolution resolved a list (#297): its base, or an active gesture's. Cheap for the common case. */
const hasList = (resolution: Resolution): boolean => {
  if (Arr.isArray(resolution.variant)) return true
  if (resolution.names === VariantTree.NO_GESTURE_NAMES) return false
  return Arr.some(VariantTree.GESTURE_LAYERS, (layer) => Arr.isArray(resolution.names[layer]))
}

/** The list a Retarget tells settled name by name (#297): when its binding is told so, and its definition is a list. */
const namesToldOf = (animation: AnimationHooks | undefined, resolution: Resolution, previous: Resolution | undefined): ToldNames | undefined => {
  if (Predicate.isUndefined(animation)) return undefined
  const tell = animation.namesSettled
  if (Predicate.isUndefined(tell)) return undefined
  if (Bool.not(hasList(resolution))) return undefined
  const definition = definitionOf(resolution, previous)
  if (Bool.not(Arr.isArray(definition))) return undefined
  return { names: definition as ReadonlyArray<string>, tell }
}

/**
 * A list's names told settled one by one (#297): what each leg's end is told to, legs started in the
 * Retarget's order, and each running leg it carries (#325), by its place in `carriedGroups`.
 */
interface NameSettles {
  readonly leg: () => (end: unknown) => void
  readonly carried: (i: number) => (end: unknown) => void
}

/**
 * A list's names, each told settled with the last leg of the keys it drives (#297): its entry's group,
 * or every leg's when the keys aren't split, the running legs the Retarget carries among them (#325).
 * A name that drives none is told at once.
 */
const nameSettlesOf = (
  names: ReadonlyArray<string>,
  resolution: Resolution,
  groups: ReadonlyArray<ReadonlySet<string>> | undefined,
  legGroups: ReadonlyArray<number> | undefined,
  legCount: number,
  carriedGroups: ReadonlyArray<ReadonlyArray<number>>,
  tell: (names: ReadonlyArray<string>) => void,
): NameSettles => {
  const groupOf = (name: string): number => {
    if (Predicate.isUndefined(groups)) return 0
    return Option.getOrElse(Arr.findFirstIndex(resolution.layers, (layer) => layer.name === name), () => 0)
  }
  // The legs still running in each group.
  const left = new Map<number, number>()
  const add = (g: number): void => {
    left.set(g, Option.getOrElse(Option.fromUndefinedOr(left.get(g)), () => 0) + 1)
  }
  UndefinedOr.match(legGroups, {
    onUndefined: () => {
      if (legCount > 0) left.set(0, legCount)
    },
    onDefined: (tags) => Arr.forEach(tags, add),
  })
  Arr.forEach(carriedGroups, (gs) => Arr.forEach(gs, add))
  const running = (name: string): boolean => left.has(groupOf(name))
  let pending = Arr.filter(names, running)
  const idle = Arr.filter(names, (name) => Bool.not(running(name)))
  if (idle.length > 0) tell(idle)
  // A leg in group `g` ended: the names of that group are told once its last has.
  const endIn = (g: number): void => {
    const n = Option.getOrElse(Option.fromUndefinedOr(left.get(g)), () => 1) - 1
    if (n > 0) {
      left.set(g, n)
      return
    }
    left.delete(g)
    const done = Arr.filter(pending, (name) => groupOf(name) === g)
    pending = Arr.filter(pending, (name) => groupOf(name) !== g)
    if (done.length > 0) tell(done)
  }
  let next = 0
  return {
    leg: () => {
      const g = UndefinedOr.match(legGroups, { onUndefined: () => 0, onDefined: (tags) => Option.getOrElse(Option.fromUndefinedOr(tags[next]), () => 0) })
      next++
      return (end) => {
        // A Superseded leg (#200) settles nothing: the next Retarget's tells.
        if (Supersede.isSuperseded(end)) return
        endIn(g)
      }
    },
    carried: (i) => (end) => {
      if (Supersede.isSuperseded(end)) return
      Arr.forEach(UndefinedOr.match(carriedGroups[i], { onUndefined: (): ReadonlyArray<number> => [], onDefined: identity }), endIn)
    },
  }
}

/**
 * Solid 1's animation callbacks (#257, Motion's props): each Retarget's start and settle told to the
 * config's `onAnimationStart` / `onAnimationComplete`, with its `definition`, as the Retarget read
 * the config. A callback that throws is reported at the first of a run of throws, its next clean call
 * ending the run, and the Subject animates on. The Solid 2 binding's config has neither: it hands the
 * same facts over as async values.
 */
export const animationCallbacks = (runtime: WardicServices.Runner<WardicServices.WardicServices>, id: string): AnimationHooks => {
  // #979 group I, row 25 (ADR-0074 decision 3): a run is one callback's throws at its consecutive calls,
  // each name of a list one call, so a clean name ends it. Two lets, nothing more made per Subject.
  let startFailing = false
  let completeFailing = false
  // Per Retarget, per Subject: the callback looked up first, and nothing made without one. Whether it threw,
  // reported at a run's first throw (`failing` says one is on).
  const tell = (
    name: "onAnimationStart" | "onAnimationComplete",
    callback: (definition: Config.WardicAnimationDefinition) => void,
    definition: Config.WardicAnimationDefinition,
    failing: boolean,
  ): boolean => {
    try {
      callback(definition)
      return false
    } catch (defect) {
      if (!failing) runtime.runFork(Report.callbackFailed(`wardic.spine: ${name} failed`, Cause.die(defect)).pipe(Effect.annotateLogs({ id })))
      return true
    }
  }
  return {
    // A list starts as each of its names, in order (#297, Motion's `animateVisualElement` a name).
    started: (resolution, previous, config) => {
      const callback = config.onAnimationStart
      if (Predicate.isUndefined(callback)) return
      const definition = definitionOf(resolution, previous)
      if (Arr.isArray(definition)) {
        Arr.forEach(definition as ReadonlyArray<string>, (name) => {
          startFailing = tell("onAnimationStart", callback, name, startFailing)
        })
        return
      }
      startFailing = tell("onAnimationStart", callback, definition, startFailing)
    },
    // A list's names were each told as they settled (`namesSettled`).
    settled: (resolution, previous, config) => {
      const callback = config.onAnimationComplete
      if (Predicate.isUndefined(callback)) return
      const definition = definitionOf(resolution, previous)
      if (Arr.isArray(definition)) return
      completeFailing = tell("onAnimationComplete", callback, definition, completeFailing)
    },
    namesSettled: (names, config) => {
      const callback = config.onAnimationComplete
      if (Predicate.isUndefined(callback)) return
      Arr.forEach(names, (name) => {
        completeFailing = tell("onAnimationComplete", callback, name, completeFailing)
      })
    },
  }
}

/** Which entries of the Override stack are active now, as the binding reads them. */
export interface Active {
  /** In view (#273): `whileInView` applies. */
  readonly inView: boolean
  /** A focus on it or inside it, as the Environment shows it: `whileFocusWithin` applies. */
  // #1110.
  readonly focusedWithin: boolean
  /** Focused, as the Environment shows it (`:focus-visible`, #273): `whileFocus` applies. */
  readonly focused: boolean
  readonly hovered: boolean
  readonly pressed: boolean
  /** A drag, or a **Keyboard reorder**'s lift (ADR-0037): `whileDrag` applies. */
  readonly dragged: boolean
  /** A drag: the translate keys are the drag's (ADR-0004). */
  readonly dragging: boolean
}

/** The variant name a Subject animates to: its own `animate`'s, else the one its provider hands down. */
const variantOf = (animate: Config.SpineConfig["animate"], parent: VariantTree.WardicVariantContextValue | undefined): Config.WardicVariantLabels | undefined => {
  if (Predicate.isNotUndefined(animate)) return VariantTree.nameOf(animate)
  if (Predicate.isUndefined(parent)) return undefined
  return parent.variant()
}

/** The base target (ADR-0007): its own `animate`'s, else the inherited name's, else the seeded `initial`. */
const baseTargetOf = (
  own: VariantTarget.Entry | undefined,
  variant: Config.WardicVariantLabels | undefined,
  variants: Config.WardicVariants | undefined,
  custom: unknown,
  state: VariantTarget.VariantState,
  initialLink: Values.Values,
): VariantTarget.Target => {
  if (Predicate.isNotUndefined(own)) return VariantTarget.resolveTarget(own, variants, custom, state)
  if (Predicate.isNotUndefined(variant)) return VariantTarget.resolveTarget(variant, variants, custom, state)
  return { values: initialLink, transition: undefined, transitionEnd: undefined, keyframes: undefined, failure: VariantTarget.NO_FAILURE }
}

/**
 * The Override stack resolved (ascending priority, Motion's `variantPriorityOrder`): base (animate, or
 * initial when no animate) -> whileInView -> whileFocusWithin -> whileFocus -> whileHover -> whileTap ->
 * whileDrag: Wardic's own focus within just under focus. `Override.resolve` picks the last active entry per key. Pure:
 * a binding computes it in a memo, so a config change, an inherited variant name's
 * (`parent.variant()`, read only when there's no `animate`) or an entry's drives a Retarget.
 */
export const resolutionOf = (
  c: Config.SpineConfig,
  parent: VariantTree.WardicVariantContextValue | undefined,
  initialLink: Values.Values,
  active: Active,
  state: VariantTarget.VariantState,
  own?: AnimationControls.ControlsChange | undefined,
): Resolution => {
  // The Controls change in effect (#433): its own controls', else its provider's, read here so a new one Retargets.
  const change = changeIn(own, parent)
  // Each key read once (#460, compose once): a binding's config can be a view that works a key out at
  // each read, a key several of a ward's parts give merged at each (probe: hooks-first), and this
  // read `animate` up to four times, and `custom` once for the base and once for each gesture.
  const variants = c.variants
  // Base target resolution priority (ADR-0007):
  //   (1) local `animate` (a Values map or a variant name) — overrides any
  //       inherited variant entirely;
  //   (2) else an INHERITED variant name from the parent context, resolved
  //       against THIS child's OWN `variants` (a child's "open" != its
  //       sibling's "open"); read parent.variant() here so a parent flip
  //       recomputes the memo and retargets;
  //   (3) else the SSR-seeded `initial`.
  // Per Retarget, per Subject (#460, compose once): statements.
  const animate = c.animate
  const variant = variantOf(animate, parent)
  // Read after `animate`, as it was: a key still loading throws at the first of them read.
  const custom = c.custom
  // A list of names (#297, Motion's `VariantLabels`): a base entry a name, in order, so the last name
  // that sets a key drives it. A single name or a values map takes the path below, as before.
  if (Arr.isArray(animate) || (Predicate.isUndefined(animate) && Arr.isArray(variant))) {
    const targets = VariantTarget.resolveTargets(variant as ReadonlyArray<string>, variants, custom, state)
    const merged = VariantTarget.mergedOf(targets)
    const listLayers: Array<OverrideEntry> = Arr.map(targets, namedLayerOf)
    return withGestures(c, variants, custom, parent, listLayers, merged.values, variant, active, merged.transition, state, change)
  }
  // A dynamic variant resolves with this Subject's own `custom` (#277), as Motion's each child's.
  // Animation controls never reach here: its binding reads them once, each change its entry (#433).
  const target = baseTargetOf(animate as VariantTarget.Entry | undefined, variant, variants, custom, state, initialLink)
  const base = target.values
  const baseLayer: OverrideEntry = layerOf(target, variant as string | undefined)
  // A Variant child's gestures are on while its provider's are (#291, Motion's `setActive`), each on
  // its own `while*`, else the label the provider hands down. With no provider, its own: nothing made.
  // The common case: nothing handed down and no gesture on. The base entry alone, and nothing else
  // made or called, at every Subject's mount and Retarget.
  if (VariantTree.handDownFrom(parent) === VariantTree.NO_HAND_DOWN && !anyOn(active)) {
    const alone: ReadonlyArray<OverrideEntry> = [baseLayer]
    const { resolved, ends, keyframes } = resolvedOf(alone)
    return { resolved, base, dragging: active.dragging, variant, active, transition: target.transition, layers: alone, names: VariantTree.NO_GESTURE_NAMES, layersOn: VariantTree.NO_GESTURE_STATES, ends, keyframes, change }
  }
  return withGestures(c, variants, custom, parent, [baseLayer], base, variant, active, target.transition, state, change)
}

/** The **Controls change** in effect for a Subject (#433): its own, else its provider's; per Retarget, a guard. */
const changeIn = (own: AnimationControls.ControlsChange | undefined, parent: VariantTree.WardicVariantContextValue | undefined): AnimationControls.ControlsChange | undefined => {
  if (Predicate.isNotUndefined(own)) return own
  if (Predicate.isUndefined(parent)) return undefined
  const inherited = parent.change
  if (Predicate.isUndefined(inherited)) return undefined
  return inherited()
}

/**
 * `resolution` run on its Controls change's override (#433, Motion's `transitionOverride`): its base
 * entries' own transitions beaten by it, its gestures' kept. The first Retarget for the change only.
 */
const overriddenOf = (resolution: Resolution, override: Config.WardicTransition): Resolution => {
  const variant = resolution.variant
  let base = 1
  if (Arr.isArray(variant)) base = variant.length
  return {
    ...resolution,
    transition: override as Config.WardicVariantTransition,
    layers: Arr.map(resolution.layers, (layer, i) => Bool.match(i < base, { onTrue: (): OverrideEntry => ({ ...layer, transition: override as Config.WardicVariantTransition }), onFalse: () => layer })),
  }
}

/**
 * A resolution from its base entries (one, or one a name of a list, #297) and its gesture layers on
 * top (#291), each gesture's an entry a name too: the Override stack resolved, and the names its
 * active gestures resolved. `variants` and `custom` are `c`'s, read once by the caller.
 */
const withGestures = (
  c: Config.SpineConfig,
  variants: Config.SpineConfig["variants"],
  custom: Config.SpineConfig["custom"],
  parent: VariantTree.WardicVariantContextValue | undefined,
  layers: Array<OverrideEntry>,
  base: Values.Values,
  variant: Config.WardicVariantLabels | undefined,
  active: Active,
  transition: Config.WardicVariantTransition | undefined,
  state: VariantTarget.VariantState,
  change: AnimationControls.ControlsChange | undefined,
): Resolution => {
  const above = VariantTree.handDownFrom(parent)
  if (Bool.and(above === VariantTree.NO_HAND_DOWN, Bool.not(anyOn(active)))) {
    const { resolved, ends, keyframes } = resolvedOf(layers)
    return { resolved, base, dragging: active.dragging, variant, active, transition, layers, names: VariantTree.NO_GESTURE_NAMES, layersOn: VariantTree.NO_GESTURE_STATES, ends, keyframes, change }
  }
  const on = gesturesOnOf(active, above)
  const labels = above.names
  // In Motion's priority, lowest first: a literal's fields are evaluated in order.
  const layersOn: VariantTree.GestureStates = {
    inView: gestureLayersInto(layers, c.whileInView, on.inView, labels.inView, variants, custom, state),
    focusedWithin: gestureLayersInto(layers, c.whileFocusWithin, on.focusedWithin, labels.focusedWithin, variants, custom, state),
    focused: gestureLayersInto(layers, c.whileFocus, on.focused, labels.focused, variants, custom, state),
    hovered: gestureLayersInto(layers, c.whileHover, on.hovered, labels.hovered, variants, custom, state),
    pressed: gestureLayersInto(layers, c.whileTap, on.pressed, labels.pressed, variants, custom, state),
    // whileDrag sits ABOVE tap (highest priority) — driven by the spring,
    // NOT stripped, so e.g. `scale: 1.1` animates while held and returns
    // after release.
    dragged: gestureLayersInto(layers, c.whileDrag, on.dragged, labels.dragged, variants, custom, state),
  }
  const { resolved, ends, keyframes } = resolvedOf(layers)
  const names = activeNamesFor(c, on, labels)
  return { resolved, base, dragging: active.dragging, variant, active, transition, layers, names, layersOn, ends, keyframes, change }
}

/** The values a Subject starts from, read once at setup (ADR-0003, #134). */
export interface Start {
  /** Its Starting style's values: its `initial` (own or inherited, #50), or its `animate` when it starts there. */
  readonly initialValues: Values.Values
  /** Its `initial` link in the Base-value chain and its fallback base entry: none when it started at `animate`. */
  readonly initialLink: Values.Values
  /** When it started at `animate`, those values, which come after `style` (Motion's `baseTarget`, ADR-0022). */
  readonly startedLink: Values.Values
  /**
   * Whether its mount tells nothing (#448, Motion's `animation-state.ts`): it starts at its `animate`
   * (`initial={false}`, or an `<AnimatePresence initial={false}>`'s first render), or its `initial` is
   * the same name, list or values map as its `animate`, each its own or inherited. Its first Retarget,
   * landing with nothing to animate, is told to no one.
   */
  readonly quiet: boolean
  /** The first of its variants whose resolver threw as it was set up (#979): that entry gave no values. */
  readonly failure: Option.Option<VariantTarget.VariantFailure>
}

/**
 * A Subject's {@link Start}, from its config read once and the context it inherits from. With
 * `initial={false}` (its own, inherited, or an `<AnimatePresence initial={false}>`'s first render)
 * it starts at its `animate`, and nothing animates at mount (#134).
 */
export const startOf = (
  config: Config.SpineConfig,
  parent: VariantTree.WardicVariantContextValue | undefined,
  presenceBlocks: boolean,
  untrack: Reactivity.Reactivity["untrack"],
): Start => {
  const startedAtAnimate = VariantTree.startsAtAnimate(config, parent, presenceBlocks)
  // Its variants resolved once (#277), what a resolver among them threw beside them (#979): one value
  // for a Subject with no variants, so its start makes nothing more (bench:solid's mount).
  const variants = VariantTarget.startingVariantsOf(config.variants, config.custom)
  const initialValues = VariantTree.startingValuesFrom(config, parent, presenceBlocks, untrack, variants.variants)
  return {
    quiet: VariantTree.startsQuiet(config, parent, presenceBlocks, untrack),
    initialValues,
    initialLink: Bool.match(startedAtAnimate, { onTrue: () => ({}), onFalse: () => initialValues }),
    startedLink: Bool.match(startedAtAnimate, { onTrue: () => initialValues, onFalse: () => ({}) }),
    failure: variants.failure,
  }
}

/** How a variant's failure is reported under `message`, on a runtime: at Error, its cause what the resolver threw, annotated with the variant's name. */
const failedOn =
  (message: string) =>
  (runtime: Pick<WardicServices.Runner<never>, "runFork">) =>
  (failure: VariantTarget.VariantFailure): void => {
    runtime.runFork(Effect.annotateLogs(Report.callbackFailed(message, Cause.die(failure.defect)), { variant: failure.name }))
  }

/** How a Subject's variant that throws is reported, on its runtime. */
const variantFailedOn = failedOn("wardic.ward: a variant failed")

/** How an exit whose resolver throws is reported, on `runtime`, each time a Subject leaves: its Subject leaves without it (#979). */
export const exitVariantFailedOn: (runtime: Pick<WardicServices.Runner<never>, "runFork">) => (failure: VariantTarget.VariantFailure) => void = failedOn(
  "wardic.presence: an exit variant failed",
)

/** A Subject's variant failure reported on Effect's default runtime: a server render's, which holds no app reporters (#979). */
export const variantFailedOnServer: (failure: VariantTarget.VariantFailure) => void = /*#__PURE__*/ variantFailedOn(VariantTree.ON_SERVER)

/** The first of a list of entries' failures: built once, as it's asked per Retarget (#460, compose once). */
const firstFailureOf = Arr.findFirst<OverrideEntry, VariantTarget.VariantFailure>((layer) => layer.failure)

/** The first of a resolution's entries' resolvers that threw, and its variant's name (#979). */
export const failureOf = (resolution: Resolution): Option.Option<VariantTarget.VariantFailure> => firstFailureOf(resolution.layers)

/**
 * A Subject's dynamic variants that throw: its last good resolution, and each variant failing now with
 * the places that saw it fail. One a Subject, made by its binding with `report` on its runtime, and
 * read through {@link keptOf}, {@link reportStart} and {@link orchestrationOf}: each variant is
 * reported once, until it resolves again.
 */
export interface VariantFailures extends VariantTree.DelayFailures {
  /** Its last resolution with no failure: what {@link keptOf} gives while one carries a failure. */
  last: Resolution | undefined
  /** Each failing variant, by name, and where it was seen; made at the first failure: most Subjects never have one. */
  failing: Map<string, number> | undefined
  /** The runtime its failures are reported on, at Error. */
  readonly runtime: Pick<WardicServices.Runner<never>, "runFork">
}

/** A Subject's {@link VariantFailures}, none failing yet, reported on `runtime`. */
// #979 (bench:solid's mount): one plain object a Subject, read by the functions below, not closures, and
// holding its runtime: its report is made only at a failure. A report made once a runtime and found in a
// WeakMap cost Solid 1's mount 6% (the lookup, a Subject).
export const variantFailuresOf = (runtime: Pick<WardicServices.Runner<never>, "runFork">): VariantFailures => ({ last: undefined, failing: undefined, delayFailing: false, runtime })

/** Where a variant's failure was seen, until each resolves it again: its Subject's resolutions, and its orchestration. */
const RESOLVING = 1
const ORCHESTRATING = 2

// #979 (ADR-0074; Q6 and its review): a resolver's throw is its Subject's alone. Each variant, by name,
// is reported as it starts failing and fails until every place that saw it fail resolves it again, so
// a throw its resolutions and its orchestration both see is reported once. Setup resolves with no
// values, as orchestration does, so a setup failure counts for both: a resolver that throws only with
// no values isn't reported again at the first change its orchestration reads.
const failedAt = (failures: VariantFailures, failure: VariantTarget.VariantFailure, at: number): void => {
  const name = UndefinedOr.match(failure.name, { onDefined: identity, onUndefined: () => "" })
  if (Predicate.isUndefined(failures.failing)) failures.failing = new Map()
  const before = failures.failing.get(name)
  if (Predicate.isUndefined(before)) {
    failures.failing.set(name, at)
    variantFailedOn(failures.runtime)(failure)
    return
  }
  failures.failing.set(name, before | at)
}

const resolvedAt = (failing: Map<string, number>, name: string | undefined, at: number): void => {
  if (Predicate.isUndefined(name)) return
  const before = failing.get(name)
  if (Predicate.isUndefined(before)) return
  const after = before & ~at
  if (after === 0) {
    failing.delete(name)
    return
  }
  failing.set(name, after)
}

/** `next`, else, while it carries a failure, the Subject's last good resolution: it keeps its target. */
// Per Retarget, per Subject (#460, compose once): statements; nothing done while nothing fails.
export const keptOf = (failures: VariantFailures, next: Resolution): Resolution => {
  const failure = failureOf(next)
  if (Option.isSome(failure)) {
    failedAt(failures, failure.value, RESOLVING)
    // The first one has no last good one: its failed entry resolved to nothing.
    const last = failures.last
    if (Predicate.isUndefined(last)) return next
    return last
  }
  failures.last = next
  const failing = failures.failing
  if (Predicate.isUndefined(failing) || failing.size === 0) return next
  Arr.forEach(next.layers, (layer) => resolvedAt(failing, layer.name, RESOLVING))
  return next
}

/** A start's failure, setup's or a re-entry's fresh start's: setup resolves as orchestration does, so it stands for both until each resolves the variant again. */
export const reportStart = (failures: VariantFailures, start: Start): void => {
  if (Option.isSome(start.failure)) failedAt(failures, start.failure.value, RESOLVING | ORCHESTRATING)
}

/** What a Subject's orchestration resolves, told to its failures: made by a variant node that orchestrates. */
export const orchestrationOf =
  (failures: VariantFailures): VariantTarget.Orchestrated =>
  (entry, failure) => {
    if (Option.isSome(failure)) {
      failedAt(failures, failure.value, ORCHESTRATING)
      return
    }
    const failing = failures.failing
    if (Predicate.isUndefined(failing) || failing.size === 0) return
    Arr.forEach(Arr.ensure(entry), (name) => resolvedAt(failing, name, ORCHESTRATING))
  }

/**
 * The Snapshot: each key's last emitted value, a number or a string, and the numeric velocities.
 * A Retarget starts each key from where it is, with its velocity carried across the seam (ADR-0005,
 * ADR-0024). Plain, not reactive; a drag writes its `x`/`y` into it too (ADR-0004).
 */
export interface Snapshot {
  values: Values.Values
  /**
   * Each numeric key's velocity (#464, Motion's): a spring's own, a drag's pointer's, or, for a key a
   * leg let go, the one its last two frames gave it. Read through the spine, which takes a running
   * leg's and reads one drawn more than `MAX_VELOCITY_DELTA` ago as 0.
   */
  velocities: Record<string, number>
  /**
   * When each key's velocity here was last drawn, on {@link FrameTime.frameNow}'s clock (#464): the last frame of
   * the leg that let it go, or a drag's or a presence seed's setting.
   */
  drawnAt: Record<string, number>
  /** The leg drawing each key, its spine's (#464): a running leg's velocity is read from it. None before its spine runs. */
  owners: ReadonlyMap<string, Running | undefined> | undefined
  /** The time now, its provider's Clock's once its spine runs (#460, Q7), {@link FrameTime.frameNow} before. */
  now: () => number
  /**
   * Every numeric key's velocity now (#663), given the Snapshot: {@link velocitiesNowOf}, one function
   * every Snapshot shares. A resolver and Animation controls read these: `velocities` doesn't hold a
   * spring leg's. A method, so a Snapshot is a resolver's `VariantState`.
   */
  velocitiesNow(snapshot: Snapshot): Readonly<Record<string, number>>
}

/** A Snapshot seeded from the Starting values, velocities 0, so frame 1 flows out of the seed (no snap). */
export const snapshotOf = (start: Start): Snapshot => emptySnapshotOf({ ...start.initialValues })

/** A Snapshot of `values`, nothing moving: read as it is until a spine reads it. */
export const emptySnapshotOf = (values: Values.Values): Snapshot => ({ values, velocities: {}, drawnAt: {}, owners: undefined, now: FrameTime.frameNow, velocitiesNow: velocitiesNowOf })

// --- Velocities (#464) ---------------------------------------------------------------------------

/** A leg's velocity for `key`: a Blend leg's from its frames, a Snap's none, a spring's or a follow's as it wrote it. */
const legVelocityOf = (snapshot: Snapshot, running: Running, key: string): number => {
  if (running.kind === "Blend") return blendVelocityOf(running, key)
  if (running.kind === "Snap") return 0
  if (running.kind === "Numbers") return numbersVelocityOf(snapshot, running, key)
  return velocityOf(snapshot, key)
}

/**
 * A Numbers leg's velocity for `key` (#663): its last Frame's, as it drew it, by index from a spring's
 * (whose velocity record it doesn't write), from the record of an inertia's; the Snapshot's before its
 * first frame, or for a key its Frame doesn't have. Per key, per Retarget: guards.
 */
const numbersVelocityOf = (snapshot: Snapshot, running: Running, key: string): number => {
  const last = running.physics
  if (Predicate.isUndefined(last)) return velocityOf(snapshot, key)
  if (Frame.isSpringValues(last)) {
    const at = last.keys.indexOf(key)
    if (at < 0) return velocityOf(snapshot, key)
    return UndefinedOr.getOrThrow(last.velocities[at])
  }
  const velocity = last.velocity[key]
  if (Predicate.isUndefined(velocity)) return velocityOf(snapshot, key)
  return velocity
}

/**
 * `key`'s velocity at `now` (#464, Motion's `getVelocity`): the leg drawing it, once it has drawn a
 * frame, else what the Snapshot holds for it (the last leg to let it go left it, a drag or a seed set
 * it), whichever drew it last; 0 once nothing has moved it for `MAX_VELOCITY_DELTA`. Read only for a
 * key a spring or a follow starts, or one a leg lets go: guards, nothing made.
 */
export const velocityAt = (snapshot: Snapshot, owner: Running | undefined, key: string, now: number): number => {
  const at = snapshot.drawnAt[key]
  // Guards, not `Bool.and`, which reads both sides: a leg that hasn't drawn yet stands for nothing.
  if (Predicate.isNotUndefined(owner)) {
    if (owner.frames > 0) {
      if (Predicate.isUndefined(at) || owner.lastAt >= (at as number)) {
        if (now - owner.lastAt > FrameTime.MAX_VELOCITY_DELTA) return 0
        return legVelocityOf(snapshot, owner, key)
      }
    }
  }
  if (Predicate.isUndefined(at)) return 0
  if (now - at > FrameTime.MAX_VELOCITY_DELTA) return 0
  return velocityOf(snapshot, key)
}

/**
 * `running` lets `key` go, having drawn it (#464): the velocity it gives the key now (0 once it's drawn
 * nothing for 30 ms) and its last frame's time stay on the Snapshot, as numbers. Keeping the leg itself
 * kept its Retarget's closures alive until the unmount, which paid for them. A string carries none.
 */
const letGo = (snapshot: Snapshot, key: string, running: Running): void => {
  if (running.frames === 0) return
  if (!Predicate.isNumber(snapshot.values[key])) return
  snapshot.velocities[key] = velocityAt(snapshot, running, key, snapshot.now())
  snapshot.drawnAt[key] = running.lastAt
}

/** Every numeric key's velocity now (#464): a presence's exit and takeover read it (#286). */
export const velocitiesNowOf = (snapshot: Snapshot): Readonly<Record<string, number>> => {
  const now = snapshot.now()
  const owners = snapshot.owners
  return Rec.map(Rec.filter(snapshot.values, Predicate.isNumber), (_, key) =>
    velocityAt(snapshot, UndefinedOr.match(owners, { onUndefined: constUndefined, onDefined: (map) => map.get(key) }), key, now))
}

/**
 * The transition a Retarget runs on (#66): the Subject's last one when the new one has the same
 * fields, so core's decode cache hits when the object is rebuilt with the same values (a staggered
 * child's, ADR-0007, or one Solid rebuilds as it reads a signal). One per Subject.
 */
export const makeReuse = (): ((transition: Config.WardicTransition) => Config.WardicTransition) => {
  let lastTransition: Config.WardicTransition | undefined
  // Per Retarget (#460, compose once): statements.
  return (transition) => {
    if (Predicate.isNotUndefined(lastTransition) && sameFields(lastTransition, transition)) return lastTransition
    lastTransition = transition
    return transition
  }
}

/**
 * A mounted Subject's Base-value links (ADR-0022), as its binding reads them: its Own value per key,
 * the links for a key's start coerced to the shape of its target (`like`), and that start.
 */
// #672: the spine names what it calls; the binding's `startLinksOf` (`element-setup.ts`) makes them.
export interface StartLinks {
  readonly ownValue: BaseValue.ValueLookup
  readonly linksFor: (like: number | string) => Pick<BaseValue.BaseSources, "style" | "own">
  readonly startLinkOf: (key: string, like: number | string) => Option.Option<BaseValue.BaseValue>
  /**
   * Whether `key`'s Own value is read back from the Subject: one that isn't is the key's identity whatever the
   * Subject shows, as several keys drawn as one value are. With none, every key's is.
   */
  // #1153 (ADR-0061, *Amendment (#1153)*, Q10): what a Ward mounting takes from earlier animations of its Subject.
  readonly readsBack?: ((key: string) => boolean) | undefined
}

/**
 * `links` with each key's Own value read once, before a ward first moves it: what a key a gesture moved
 * returns to once no entry sets it, as Motion's base value is. For an Environment whose Subject's value
 * read again is where the ward left it, so a gesture would have nothing to return to.
 */
// The Stage's ward's (`@wardic/solid`'s `stage-ward.tsx`, ADR-0022's Own value), shared with core's ward over
// `@wardic/object` (#1124's 3a).
export const heldOnce = (links: StartLinks, ownValues: OwnValues.Shape): StartLinks => {
  const first = new Map<string, Option.Option<number | string>>()
  const ownValue = (key: string): Option.Option<number | string> => {
    const known = first.get(key)
    if (Predicate.isNotUndefined(known)) return known
    const read = links.ownValue(key)
    first.set(key, read)
    return read
  }
  const linksFor = (like: number | string): ReturnType<StartLinks["linksFor"]> => ({
    style: links.linksFor(like).style,
    own: (key) => Option.flatMap(ownValue(key), (raw) => ownValues.valueLike(raw, like)),
  })
  return { ownValue, linksFor, startLinkOf: (key, like) => BaseValue.start(key, linksFor(like)), readsBack: links.readsBack }
}

/**
 * A Subject's presence record (ADR-0007 exit): seeded with its Starting values, so an exit that
 * fires before any frame still has a `from`, and its `exit` ref, which the ward keeps current. An exit key with no value starts
 * from its Base value's start links (ADR-0022), read from the Subject kept at the exit.
 */
export const presenceRecordOf = <E extends Subject.Subject>(
  subject: E,
  start: Start,
  exitOf: (custom: unknown, inherited: Config.WardicVariantLabels | undefined) => ExitTarget,
  links: StartLinks,
  tree: PresenceRecord.PresenceTree,
  snapshot: Snapshot,
  reducedMotion: () => boolean,
  skipAnimations: () => boolean,
  diagnostics?: SpineDiagnostics | undefined,
): PresenceRecord.PresenceRecord<E> => ({
  subject,
  snapshot: { current: { ...start.initialValues } },
  exitOf,
  tree,
  startOf: (key, like) => Option.getOrUndefined(Option.map(links.startLinkOf(key, like), (s) => s.value)),
  // Its spine's, read when a child back under its key takes over from it (#286): its running legs' too (#464).
  velocities: () => velocitiesNowOf(snapshot),
  // Its own, under its nearest WardicConfig (#434): its exit honours it, not the presence's.
  reducedMotion,
  // Its nearest WardicConfig's (#468): an exit is skipped as its Subject's animations are.
  skipAnimations,
  // Development's teller of a key's Discrete pair (#1107), for its exit's legs, built outside the spine.
  discretePairs: UndefinedOr.match(diagnostics, { onUndefined: constUndefined, onDefined: (given) => given.discretePairs }),
})

/**
 * Merge an emitted frame's value-map into a presence record's snapshot (nothing without one). It
 * mirrors what the gate accumulates, so an exit departs from the Subject's actual resting value-map.
 */
export const recordFrameOf = (presence: PresenceRecord.PresenceRecord | undefined): ((value: Values.Values) => void) => (value) => {
  if (Predicate.isNotUndefined(presence)) Object.assign(presence.snapshot.current, value)
}

/** Tell a Subject's Live routes the legs a Retarget starts ({@link LiveRoutes.started}): nothing for a Subject with none. */
export const tellStarted = (live: LiveRoutes | undefined, legs: ReadonlyArray<RetargetLegs.Leg>): void => {
  if (Predicate.isUndefined(live)) return
  live.started(legs)
}

// A Batch member's hold's slot (#665, #746; #672's Q14: the spine's, so it reads no Batch code).
/** What a Batch member's hold reads of what its Subject's spine hands over (#746). */
export type HoldHost = Pick<SpineHost, "subject" | "gate" | "id" | "snapshot" | "owners" | "giveUp" | "keepTheRest" | "driven" | "returning">

/**
 * A Batch member's Subject's hold on the groups it takes from its Batch: its transform, or its opacity,
 * taken as a leg on a key of it starts or a drag moves it, and given back as its last leg on it ends, or
 * at its Batch's next change of it.
 */
export interface MemberHold {
  /**
   * A Retarget's target `t` against the Batch (Q53): a group a key of it moves (its target other than
   * what's drawn) is taken; a key it'd leave where the Batch draws it stays the Batch's, out of `t`. A
   * drag holding `x`/`y` takes the transform.
   */
  readonly retarget: (t: Record<string, unknown>, dragged: boolean) => void
  /** A leg landed: each group no leg runs on any more goes back to the Batch (Q54), from where it is. */
  readonly settle: () => void
  /** Its drag reads or writes `x`/`y` (`true`): it takes the transform; or hands them back (`false`). */
  readonly drag: (on: boolean) => void
  /** Its Subject unmounted: every group back to the Batch. */
  readonly dispose: () => void
}

/** How a spine finds its Subject a Batch member's, and makes its hold. */
export interface MemberHolds {
  readonly isMember: (subject: Subject.Subject) => boolean
  readonly make: (host: HoldHost) => MemberHold
}

// Module state (#460, Q7): set once a Batch is made, so a spine can make a hold; none until then.
let holds: MemberHolds | undefined

/** What a spine makes its member hold with: `undefined` while no Batch has been made. */
export const memberHoldsNow = (): MemberHolds | undefined => holds

/**
 * Holds made from now on, through `holds` (`createBatch`, as it's called, gives a Batch's): a Batch's
 * members can be Wards' Subjects. The first one given stays.
 */
export const provideMemberHolds = (given: MemberHolds): void => {
  if (Predicate.isNotUndefined(holds)) return
  holds = given
}

/**
 * Each draggable Subject's spine's drag hook (#665's PR 4): told `true` as its drag reads where the
 * Subject rests or writes `x`/`y`, and `false` as it hands them back. A Batch member's takes its
 * transform from its Batch then, and gives it back.
 */
// Module state (#460, Q7): held weakly by the Subject, so it goes with it.
const DRAG_HOOKS = new WeakMap<Subject.Subject, (on: boolean) => void>()

/** `subject`'s drag hook told `on`, when its spine has one: its binding's drag start and end, and a drag's claim. */
export const tellDrag = (subject: Subject.Subject, on: boolean): void => {
  UndefinedOr.map(DRAG_HOOKS.get(subject), (tell) => tell(on))
}

/**
 * What a spine calls of its Subject's Live values routed through its binding's props (#130, ADR-0043):
 * the routed keys' values now, and each one's change and removal as they come; and the legs each
 * Retarget starts, which its binding's routes may act on (`@wardic/dom`'s readies its Subject for them, #443).
 */
// #672 (PR3-Q1): the spine names what it calls, so it reads no `style` code; dom's LiveStyle meets it.
export interface LiveRoutes {
  readonly values: () => Values.Values
  readonly routes: (key: string) => boolean
  readonly valueOf: (key: string) => Option.Option<unknown>
  readonly isLive: (key: string) => boolean
  readonly atomOf: (key: string) => Atom.Atom<unknown> | undefined
  readonly started: (legs: ReadonlyArray<RetargetLegs.Leg>) => void
  readonly whenRouted: (setup: () => LiveFollower) => void
  readonly stop: () => void
}

/** What a spine follows its routed keys with: each one's change, and its removal. */
export interface LiveFollower {
  readonly change: (key: string, value: unknown) => void
  readonly removed: (key: string) => void
}

/**
 * What a spine calls of its Subject's drag: a new target for `x` or `y` takes over a free drag's
 * release in flight (#340). Its binding's drag track gives it.
 */
// #672 (Q15): the spine names what it calls, so it reads no drag code.
export interface SpineDrag {
  readonly takeRelease: (retargeted: { readonly x: boolean; readonly y: boolean }) => boolean
}

/** What {@link makeSubjectSpine} reads. */
export interface SubjectSpineOptions {
  /** The provider runtime the legs fork on. */
  readonly runtime: WardicServices.Runner<WardicServices.WardicServices>
  /** The provider-owned flush gate (ADR-0006). */
  readonly gate: FlushGate.Shape
  /** The Subject's gate id. */
  readonly id: string
  /** The mounted Subject. */
  readonly subject: Subject.Subject
  /** Its tag, for a Handoff's check (its Environment routes some keys by it): `undefined` when it isn't known. */
  readonly tag: string | undefined
  /** Its config now, read where the binding doesn't track. */
  readonly config: () => Config.SpineConfig
  /** The variant context it inherits names and its default transition from (`variant-tree.ts`). */
  readonly parent: VariantTree.WardicVariantContextValue | undefined
  /** Whether a Retarget may start now (ADR-0007 `when`); omitted, always. */
  readonly canStart: (() => boolean) | undefined
  /** Its stagger delay in seconds, read at each Retarget (ADR-0007); omitted, none. */
  readonly extraDelay: ((name: string | undefined) => number) | undefined
  /** Told every frame whether it has settled (ADR-0007 orchestration). */
  readonly onFrame: ((done: boolean) => void) | undefined
  /** Whether reduced motion applies (ADR-0029), read at each Retarget. */
  readonly reducedMotion: () => boolean
  /**
   * Whether a Retarget is the Subject's leave, read at each: its target is where it goes as it leaves,
   * and it's gone once it lands. Under reduced motion, a leave's Positional keys hold where they are,
   * and land as its other keys land. A Variant child leaves too while the parent whose names it takes
   * says it's leaving. Omitted, it leaves only with that parent.
   */
  // ADR-0029 *Amendment (#1108)*: a hook ward's `show`, a list's row and a Stage's leave.
  readonly leaving?: (() => boolean) | undefined
  /**
   * Whether its animations are skipped (#468, its nearest `WardicConfig`'s `skipAnimations`), read at
   * each Retarget and each Imperative animation: every key lands at its end on the next tick. Omitted, never.
   */
  readonly skipAnimations?: (() => boolean) | undefined
  /** Which keys reduced motion Snaps (ADR-0036). */
  readonly positionalKeys: ReducedMotion.PositionalKeys["Service"]
  /** What a key with no transition of its own runs on (ADR-0051). */
  readonly defaultTransition: DefaultTransition.DefaultTransition["Service"]
  /** The Environment's reads of its Subjects' own values (#672), read once by its provider. */
  readonly ownValues: OwnValues.Shape
  /** The Environment's Measured pairs (#430, #672), read once by its provider. */
  readonly measuredPairs: MeasuredPairs.Shape
  /** The Environment's Variable values (#55, #672), read once by its provider. */
  readonly variableValues: VariableValues.Shape
  readonly start: Start
  readonly snapshot: Snapshot
  readonly reuse: (transition: Config.WardicTransition) => Config.WardicTransition
  readonly links: StartLinks
  /** The user's style now, read untracked: a key's `style` link (ADR-0022). */
  readonly styleNow: (() => object | string | undefined) | undefined
  /** Its routed `style` keys (#130, ADR-0043). */
  readonly live: LiveRoutes | undefined
  /**
   * Every Feature its provider has built so far, whichever section asked: where its Timeline values
   * are found (#240), once a `createScroll` has brought the `scroll` Feature. Omitted, it has none.
   */
  readonly builtFeatures?: (() => Context.Context<never>) | undefined
  /** Its presence record, under an `<AnimatePresence>`. */
  readonly presence: PresenceRecord.PresenceRecord | undefined
  /**
   * Whether a projection node owns its translate keys (ADR-0016): its drag drives its layout node. Read
   * where it's used, as a track that waits for `drag` may drive a node that came with it (#551, #582).
   * Omitted, none does.
   */
  readonly projected?: (() => boolean) | undefined
  /** Its drag axis, read where it's used: `undefined` without a drag (ADR-0004). Omitted, it has none. */
  readonly dragAxis?: (() => boolean | "x" | "y" | undefined) | undefined
  /**
   * Its drag track, read where it's used, whose release a Retarget may take `x`/`y` from (#340). Omitted,
   * or none yet, the drag holds them while `dragging`.
   */
  readonly drag?: (() => SpineDrag | undefined) | undefined
  /** Its Appear animation, while hydrating (#48, ADR-0044 decision 6). */
  readonly handoff: AppearHandoff.Handoff | undefined
  /** Told each Retarget's start and settle (#257); omitted, nothing is told. */
  readonly animation?: AnimationHooks | undefined
  /**
   * A list's names orchestrated each on their own (#297's PR 2): a name's keys start once its gate
   * opens, and its starts and settles are told. Omitted for a Subject that joins nothing and
   * provides nothing.
   */
  readonly byName?: VariantTree.NameOrchestration | undefined
  /**
   * Development's diagnostics (#746, ADR-0067 *Amendment (#746)*, decision 6): each binding gives
   * its own under its development flag alone, so a production build ships none of their
   * code. The spine names no flag, as core, where the lift takes it (#672), has none. Omitted, nothing
   * is noted.
   */
  readonly diagnostics?: SpineDiagnostics | undefined
}

/**
 * What a Subject's spine takes of its Environment's own, which core's ward passes through unread: each
 * Environment's setup gives it. What changes after the spine is made, its drag's, is a function, read
 * where it's used.
 */
// #1124's 3b (3b's grill Q4): the options ADR-0078 decision 13 puts behind the attach.
export type SubjectExtras = Partial<Pick<SubjectSpineOptions, "tag" | "styleNow" | "live" | "builtFeatures" | "projected" | "dragAxis" | "drag" | "handoff">>

/** What notes, in development, what an app may want to know but that changes nothing it draws (#746). */
export interface SpineDiagnostics {
  /** Note, once, a Handoff whose Appear animation the server sampled from another mount animation than the client's. */
  readonly checkHandoff: (runtime: WardicServices.Runner<WardicServices.WardicServices>, id: string, handoff: AppearHandoff.Handoff, mount: AppearHandoff.MountAnimation) => void
  /** The log of a Retarget that started a key from its Base value, or returned one: run by the Retarget at its first leg. */
  readonly baseLog: (id: string, started: Record<string, string>, returns: ReadonlyArray<readonly [string, BaseValue.BaseSource]>) => Effect.Effect<void>
  /** Told of a key's Discrete pair one end of which a kind reads on its own, as each leg is built (`DiscretePairs`). */
  // #1107.
  readonly discretePairs?: DiscretePairs.Tell | undefined
}

/** A step that provides an Effect a service it reads, its type kept. */
type ProvidingStep = <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>

/** The step giving each leg development's teller of a key's Discrete pair, where `diagnostics` holds one: built once a spine. */
// #1107 (compose once, #460).
const tellingDiscreteOf = (diagnostics: SpineDiagnostics | undefined): ProvidingStep | undefined => {
  if (Predicate.isUndefined(diagnostics)) return undefined
  const tell = diagnostics.discretePairs
  if (Predicate.isUndefined(tell)) return undefined
  return Effect.provideService(DiscretePairs.DiscretePairs, tell)
}

/** Tell `timelineKeys` that each of `values`' keys is taken from its Live value (#240). */
const takeEach = (timelineKeys: Timelines.TimelineKeys, values: Values.Values): void => {
  Arr.forEach(Rec.keys(values), (key) => timelineKeys.taken(key))
}

/** What the follower reads of the Subject's Override stack and drag, untracked. */
export interface FollowNow {
  readonly resolved: () => Values.Values
  readonly dragging: () => boolean
}

/** What an **Imperative animation** tells of its legs on one Subject (#433). */
export interface ImperativeHooks {
  /**
   * Every leg it started on the Subject landed, told after the gate's flush of their last frames:
   * `landed` false when a key of it was taken by a later animation, which it then never lands (#951).
   */
  readonly settled: (landed: boolean) => void
  /** A leg failed, reported already (ADR-0030). */
  readonly failed: (cause: Cause.Cause<unknown>) => void
}

/** An **Imperative animation** on one Subject (#433): its legs, built at the call, run through its Playhead. */
export interface ImperativeTrack {
  /**
   * Run every leg from the Playhead's time: those running end first, so a seek starts them again there,
   * and its keys are taken back from whatever draws them now.
   */
  readonly run: () => void
  /** End every leg where it is: its keys stay there, the animation's. */
  readonly stop: () => void
  /** End every leg, and put its keys back where it started them. */
  readonly cancel: () => void
  /** How long its longest leg runs, in seconds (`Machine.durationOf`, Motion's `duration`). */
  readonly duration: () => number
}

/**
 * What a Subject's spine hands over (#746, ADR-0067 *Amendment (#746)*): its state and its leg
 * machinery, read live, for the two that work on it from outside, `imperative.ts`, which builds an
 * **Imperative animation**'s track, and `member-hold.ts`, a Batch member's hold. An app with neither
 * ships neither's code. Made at the first call, once a spine.
 */
export interface SpineHost {
  /** The resolution of the last Retarget, whose targets a taken key is noted with. */
  readonly lastResolution: () => Resolution | undefined
  /** The Subject's values, velocities and owners. */
  readonly snapshot: Snapshot
  /** Each key's running leg. */
  readonly owners: Owners
  /** Start a take: velocities read from now, and the map the keys an Imperative animation takes go in. */
  readonly taking: () => Map<string, TakenNote>
  /** The keys a Retarget returns, which a take stops returning. */
  readonly returning: () => Map<string, BaseValue.BaseSource>
  /** The keys a Retarget drove, each with its last target value. */
  readonly driven: Map<string, number | string>
  /** Its Timeline values, told of each key a take draws (#240). */
  readonly timelineKeys: () => Timelines.TimelineKeys | undefined
  /** Take `key` from `running`. */
  readonly giveUp: (key: string, running: Running) => void
  /** Its `initial` values: a key without one is owned when it's first drawn. */
  readonly initialValues: Values.Values
  /** Own `key` on the Subject (its style's value gives way). */
  readonly ownValue: (key: string) => void
  /** Start `key` where it's drawn, noting what it starts from in `started`. */
  readonly startKey: (key: string, like: number | string, started: Record<string, string>) => void
  /** Keep every key no leg takes where it's drawn. */
  readonly keepTheRest: () => void
  /** Whether reduced motion applies now. */
  readonly reducedMotion: () => boolean
  /** Whether its animations are skipped now (#468). */
  readonly skipAnimations: () => boolean
  readonly subject: Subject.Subject
  readonly positionalKeys: ReducedMotion.PositionalKeys["Service"]
  readonly defaultTransition: DefaultTransition.DefaultTransition["Service"]
  /** The Environment's unit scale, its legs' rest thresholds' for `x`, `y` and `z` (ADR-0069 decision 8). */
  readonly unitScale: UnitScale.Rule
  /** Each key's velocity, as of the take. */
  readonly readVelocity: RetargetLegs.Velocities
  readonly gate: FlushGate.Shape
  /** A leg's keys drawn by none. */
  readonly forget: (running: Running) => void
  /** End a leg where it is. */
  readonly endLeg: (running: Running) => void
  /** Its routed `style` keys (#130), told the legs each Retarget starts. */
  readonly live: LiveRoutes | undefined
  /** A leg's keys owned by it. */
  readonly own: (running: Running) => void
  /** A leg's program: its machine's run into the gate. */
  readonly legProgram: (leg: RetargetLegs.Leg, running: Running, variables: boolean) => Effect.Effect<unknown, never, WardicServices.WardicServices>
  /** What a leg's end is told: it settles its landing, or reports its failure. */
  readonly legEnded: (running: Running) => (exit: Exit.Exit<unknown>) => Effect.Effect<void>
  /** A Path's turn back to 0 once no leg draws it (#460, ADR-0065 decision 3). */
  readonly turnBack: () => void
  /** Its gate id. */
  readonly id: string
  /** Record a value written, for its presence record. */
  readonly recordFrame: (value: Values.Values) => void
  readonly runtime: WardicServices.Runner<WardicServices.WardicServices>
  /** Its Variable values' Key rule (#55): a blend's are built with it. */
  readonly subjectRules: ReadonlyArray<InterpolatorRegistry.KeyRule>
  /** The Environment's Measured pairs (#430, #672). */
  readonly measuredPairs: MeasuredPairs.Shape
  /** The Environment's Variable values (#55, #672). */
  readonly variableValues: VariableValues.Shape
}

/** A mounted Subject's spine. */
export interface SubjectSpine {
  /** A Retarget toward `resolution`: called by the binding on each change of its target, untracked. */
  readonly retarget: (resolution: Resolution) => void
  /** Follow the Subject's Live values in `style` (#130), from its first routed key on. */
  readonly follow: (now: FollowNow) => void
  /** The Subject's teardown: following stops, and the legs end. */
  readonly dispose: () => void
  /**
   * Start where a leaver is drawn (#286, ADR-0048), before the first Retarget: each key's value and
   * velocity, drawn now. A key no entry sets returns to its Base value from there, as one a Retarget
   * drove does.
   */
  readonly seed: (from: PresenceRecord.PresenceSeed) => void
  /**
   * What the spine hands over (#746): to an **Imperative animation** of the Subject (#433), whose track
   * `imperative.ts` builds over it, and to a Batch member's hold (#665). Made at the first call, once.
   */
  readonly host: () => SpineHost
  /** End every running leg where it is (#433, **Animation controls**' `stop`): its keys stay there, until the next Retarget. */
  readonly stop: () => void
  /** Its Snapshot: each key's value as it last drew it. */
  // #1152 (ADR-0061, *Amendment (#1152)*): where a Ward leaving its Subject leaves it, read without making its `host`.
  readonly snapshot: Snapshot
  /** Whether its Subject's Own value for `key` is read back from it: its links' {@link StartLinks.readsBack}, none where every key's is. */
  // #1153 (ADR-0061, *Amendment (#1153)*, Q10): read without making its `host`.
  readonly readsBack: ((key: string) => boolean) | undefined
}

/** Each runtime's unit scale, read once: a mount reads a WeakMap, not a run of its own. */
// Module state (#460, Q7): held weakly by the runtime, so it goes with it.
const UNIT_SCALES = new WeakMap<object, UnitScale.Rule>()

/** `runtime`'s Environment's `UnitScale`, read at its first ask. */
export const unitScaleOf = (runtime: WardicServices.Runner<WardicServices.WardicServices>): UnitScale.Rule => {
  const known = UNIT_SCALES.get(runtime)
  if (Predicate.isNotUndefined(known)) return known
  const read = runtime.runSync(UnitScale.UnitScale)
  UNIT_SCALES.set(runtime, read)
  return read
}

/** `given`, else `none`: an option's read, or the one its absence means. */
// #1124's PR 4, the speed pass (F1).
// Per Subject at mount (#540): statements.
const givenOr = <A>(given: A | undefined, none: A): A => {
  if (Predicate.isUndefined(given)) return none
  return given
}

/**
 * `value` as one of a spine's reads that never changes (`projected`, `dragAxis`, `drag`), fixed as its
 * Subject is made: one made once for none, `true` and `false`.
 */
// Per Subject at mount (#540): statements.
export const fixedRead = <A>(value: A): (() => A) => {
  if (Predicate.isUndefined(value)) return constUndefined as () => A
  if (value === true) return constTrue as () => A
  if (value === false) return constFalse as () => A
  return () => value
}

/**
 * A mounted Subject's spine: its Retarget, the returns to its Base values, the follower of its
 * Live values, and its legs' lifetime. Every leg is a fiber of its provider's runtime, and joins
 * its Retarget's token: a Retarget ends the token before it starts its own legs, and {@link
 * SubjectSpine.dispose} ends every leg's (#542). Both end the legs in the calling task: each leg's
 * run leaves the loop at once, and its fiber ends Superseded, inline (ADR-0027, decision 5,
 * *Amendment (#200)*). A leg the token didn't reach is interrupted (`endLeg`). The runtime's own
 * fiber Scope interrupts what's left when the provider ends.
 */
export const makeSubjectSpine = (options: SubjectSpineOptions): SubjectSpine => {
  const { animation, byName, canStart, config, defaultTransition, diagnostics, extraDelay, gate, id, leaving, links, live, measuredPairs, onFrame, ownValues, parent, positionalKeys, presence, runtime, snapshot, start, styleNow, subject, tag, variableValues } = options
  // The Environment's unit scale (ADR-0069 decision 8, #883): read from the runtime the spine already holds,
  // so no binding passes it; 1, Motion's own, unless the Environment's Layers give another.
  const unitScale = unitScaleOf(runtime)
  const { initialLink, initialValues, startedLink } = start
  const { linksFor, ownValue, startLinkOf } = links
  let handoff = options.handoff
  // Its mount tells nothing when it starts at its `animate` (#448): on until its first Retarget.
  let quiet = start.quiet
  // Its Variable values (#55, ADR-0035 *Amendment (#55)*): the Key rule bound to this Subject,
  // added to each leg it starts, so a `var()` end blends what it resolves to here.
  const subjectRules = [variableValues.values(subject)]
  // Development's teller of a key's Discrete pair (#1107), given to each leg it builds: none, in production.
  const tellingDiscrete = tellingDiscreteOf(diagnostics)
  const recordFrame = recordFrameOf(presence)
  // Whether its animations are skipped (#468): never, with nothing given.
  const skipAnimations = UndefinedOr.match(options.skipAnimations, { onUndefined: () => constFalse, onDefined: identity })
  // Whether a Retarget is a leave (#1108): its own word, or its variant parent's.
  const leavingNow = VariantTree.leavingWith(leaving, parent)
  // Its drag's reads, where it drags: none where its Environment gives none (#551, #582).
  const projected = givenOr(options.projected, constFalse)
  const dragAxis = givenOr(options.dragAxis, constUndefined)
  const dragTrack = givenOr(options.drag, constUndefined)

  // A routed key a return handed back: written by the follower from now on (#130). Set by
  // `follow`; a return settles a tick after it runs at the earliest.
  let handBack: (key: string) => void = constVoid

  // Its Timeline values (#240, ADR-0043 *Amendment (#240)*): the `scroll` Feature's, made at the first
  // write of a Live value once the provider has built it, and told of every key the follower writes
  // and every key anything else takes. `featuresSeen` is the built Features last looked in.
  let timelineKeys: Timelines.TimelineKeys | undefined
  let featuresSeen: Context.Context<never> | undefined
  /** Its Timeline values, made once they're there. Per write of a Live value: statements. */
  const timelineKeysNow = (routes: LiveRoutes): Timelines.TimelineKeys | undefined => {
    if (Predicate.isNotUndefined(timelineKeys)) return timelineKeys
    if (Predicate.isUndefined(options.builtFeatures)) return undefined
    const services = options.builtFeatures()
    if (services === featuresSeen) return undefined
    featuresSeen = services
    const timelines = Context.getOrUndefined(services as Context.Context<Timelines.Timelines>, Timelines.Timelines)
    if (Predicate.isUndefined(timelines)) return undefined
    timelineKeys = timelines.keysOf({ runtime, gate, id, subject, live: routes })
    return timelineKeys
  }

  // The keys a Retarget drove, each with its last target value (its shape), and the
  // ones returning to their Base value until that return settles (ADR-0022). Both are
  // the spine's: a Retarget mid-return carries them again, so a return is never
  // frozen half-way, and a key that settled has left them, so a Retarget of the same
  // target (a `when` gate reopening, ADR-0007) leaves it be. On a drag Subject, the keys
  // the drag moves leave the return while it runs, so they stay where it dropped them (C9)
  // until an entry sets them again; a projected Subject's drag moves none, its projection
  // target does (ADR-0016), and its own translate returns as any key does (#363).
  const driven = new Map<string, number | string>()
  let returning = new Map<string, BaseValue.BaseSource>()
  // Read as a drag holds them: a track that waits for `drag` (#551) may drive a layout node that arrived
  // with it (#582).
  const dragMoves = (): ReadonlyArray<string> => {
    if (projected()) return NO_KEYS
    return UndefinedOr.match(dragAxis(), { onUndefined: () => NO_KEYS, onDefined: dragMovesOf })
  }

  // A Retarget's returns have settled (ADR-0022, D4). A key back at its `style` value is
  // handed back to the Subject's style, so a later style change shows at rest and the
  // next gesture starts from it; any other key rests at its Base value where the gate drew
  // it, and leaves the target. A key a later Retarget took over is left alone. A routed key (#130) stays
  // in the gate, handed to the follower, which writes its value from now on.
  const settleReturns = (returns: ReadonlyArray<readonly [string, BaseValue.BaseSource]>): void => {
    // The returns still this Retarget's: a later one took over the rest.
    const settled = Arr.filter(returns, ([key, source]) => returning.get(key) === source)
    Arr.forEach(settled, ([key]) => {
      returning.delete(key)
      driven.delete(key)
      owners.set(key, undefined)
    })
    const toStyle = Arr.map(Arr.filter(settled, ([, source]) => source === "style"), ([key]) => key)
    const routedNow = (key: string): boolean => UndefinedOr.match(live, { onUndefined: constFalse, onDefined: (routes) => routes.routes(key) })
    Arr.forEach(Arr.filter(toStyle, routedNow), (key) => handBack(key))
    const handedBack = Arr.filter(toStyle, Predicate.not(routedNow))
    if (Arr.isReadonlyArrayEmpty(handedBack)) return
    // The gate writes the user's current value back, as the Subject's `style` would
    // (ADR-0034). A key gone from the user's style by now is cleared, not restored stale.
    const restore = UndefinedOr.map(styleNow, (now) => {
      const style = now()
      return Object.fromEntries(
        Arr.map(handedBack, (key) => [key, Option.match(ownValues.styleValueOf(style, key), { onNone: () => "", onSome: (value) => String(value) })]),
      ) as Record<string, string>
    })
    gate.release(id, handedBack, restore)
    Arr.forEach(handedBack, (key) => {
      delete snapshot.values[key]
      delete snapshot.velocities[key]
      if (Predicate.isNotUndefined(presence)) delete presence.snapshot.current[key]
    })
  }

  // Each key's leg (#325, Motion's per-key rule): the running leg that draws it, or the last one that
  // did, landed. A Retarget leaves a key its running leg when it resolves it to the same target, starts
  // none for a key whose last leg landed there, and starts every other key afresh. Each leg has its
  // own token (#200, ADR-0027 *Amendment (#200)*), ended once it has no key left: Superseded, not
  // interrupted, so off the loop at once and its fiber ended normally, at about a sixth of an
  // interrupt's cost.
  const owners: Owners = new Map()
  // The keys an Imperative animation took (#433), each with the target the Override stack had for it
  // then: a Retarget leaves each where the animation leaves it while its target is still that one, and
  // takes it back once it isn't, as a newer animation of Motion's value takes it (latest-wins).
  // Every Subject reads it, nearly none sets it (#460): the shared empty one until the first key taken.
  let taken: Map<string, TakenNote> = NONE_TAKEN
  // The legs that gave up a key in this Retarget: what each still draws is worked out at its end.
  const losing: Array<Running> = []
  // The landing every running leg counts toward: the last Retarget's.
  let current: Landing | undefined
  // A gated Retarget's (ADR-0007 `when`, #325): made at the first.
  let gated: Landing | undefined
  // The variant name the last started Retarget resolved, for its successor's `definition` (#257).
  let lastResolution: Resolution | undefined
  // The Controls change (#433) it last joined, whether it's still counted there (until a landing),
  // and the one its last started Retarget ran for: only the first runs on its override.
  let joined: AnimationControls.ControlsChange | undefined
  let counted = false
  let startedChange: AnimationControls.ControlsChange | undefined
  /** Its Retargets' change is `change` now: it leaves the last, and joins this one, held or not. */
  const joinChange = (change: AnimationControls.ControlsChange | undefined): void => {
    if (counted) AnimationControls.leave(joined as AnimationControls.ControlsChange)
    joined = change
    counted = Predicate.isNotUndefined(change)
    if (counted) AnimationControls.join(change as AnimationControls.ControlsChange)
  }
  /** It landed, or can't (a leg failed, its unmount): it leaves its change. */
  const leaveChange = (): void => {
    if (!counted) return
    counted = false
    AnimationControls.leave(joined as AnimationControls.ControlsChange)
  }
  /** It landed: it leaves its change once the gate has flushed its last frame, unless it joined another meanwhile. */
  const leaveAfterFlush = (): void => {
    if (!counted) return
    const change = joined
    gate.afterFlush(() => {
      if (joined === change) leaveChange()
    })
  }

  // The Subject's waiting Transition ends (#508), made at its first: most Subjects never have one.
  let waiting: WaitingEnds | undefined

  // A leg with no key left ends. Its fiber ends inline (ADR-0027, *Amendment (#200)*); one its token
  // didn't reach, none of its runs on the loop, is interrupted. A Transition end it is (#508) is
  // dropped, written never, as its leg was.
  const endLeg = (running: Running): void => {
    Supersede.end(running.supersede)
    if (Predicate.isNotUndefined(waiting)) waiting.drop(running)
    const fiber = running.fiber
    if (Predicate.isUndefined(fiber)) return
    if (Predicate.isNotUndefined(fiber.pollUnsafe())) return
    // Interrupted here, nothing waiting on its end, as `runCallback`'s interruptor does: a forked
    // `Fiber.interrupt` was a fiber of its own per ended leg (#618, L2).
    fiber.interruptUnsafe()
  }

  // A leg takes its keys (#325): each key's owner from now on. One callback a spine, not one a leg.
  let owning: Running | undefined
  const ownKey = (key: string): void => {
    owners.set(key, owning)
  }
  const own = (running: Running): void => {
    const keys = Rec.keys(running.targets)
    running.count = keys.length
    owning = running
    Arr.forEach(keys, ownKey)
  }

  // The legs drawing each key: a running leg's velocity is read from it (#464).
  snapshot.owners = owners
  // Its time, its provider's Clock's (#460, Q7).
  snapshot.now = FrameTime.clockNowOf(runtime)
  // Each key's velocity, at the time the Retarget or Imperative animation reading it read (#464).
  let readAt = 0
  const readVelocity: RetargetLegs.Velocities = (key) => velocityAt(snapshot, owners.get(key), key, readAt)

  // `key`'s leg gives it up: a leg ends with its last key, and draws only the rest before.
  const giveUp = (key: string, running: Running): void => {
    letGo(snapshot, key, running)
    owners.set(key, undefined)
    if (running.done) return
    running.count--
    if (running.count === 0) return endLeg(running)
    if (running.losing) return
    running.losing = true
    losing.push(running)
  }

  // The keys the Retarget being worked out resolves, for `giveUpUnresolved`: one callback a spine,
  // not one a Retarget.
  let resolvedNow: Values.Values = NO_VALUES
  // Whether `running` is whole: it still draws every key it was started for, each held now, resolved
  // by the Retarget being worked out or taken by its Imperative animation. A key its Retarget didn't
  // resolve, a Path's turn or the axis its target leaves out (#438), is the leg's own: not counted.
  const holdsWhole = (running: Running): boolean =>
    Arr.every(Rec.keys(running.targets), (key) => {
      if (taken.has(key)) return owners.get(key) === running
      if (Bool.not(Object.hasOwn(running.resolution.resolved, key))) return true
      return Bool.and(owners.get(key) === running, Object.hasOwn(resolvedNow, key))
    })
  const giveUpUnresolved = (owner: Running | undefined, key: string): void => {
    if (Predicate.isUndefined(owner)) return
    // An Imperative animation's key (#433) is its own while taken.
    if (taken.has(key)) return
    if (Object.hasOwn(resolvedNow, key)) return
    if (Object.hasOwn(owner.resolution.resolved, key)) return giveUp(key, owner)
    // A key its leg draws though its own Retarget didn't resolve it rides on with that leg while the
    // leg is whole (#460, ADR-0065): a Retarget of another key leaves a Path as it was. Once the leg
    // loses a key, its turn goes back to 0 (`turnBack`) and an axis its target left out stays.
    if (holdsWhole(owner)) return
    giveUp(key, owner)
  }

  // A Path's turn goes back to 0 once no leg draws it (#460, ADR-0065 decision 3): after a Retarget
  // whose legs don't turn, a stop, a cancel. Most Subjects never turn: a guard.
  const turnBack = (): void => {
    const turn = snapshot.values[PATH_ROTATION]
    if (Bool.or(Predicate.isUndefined(turn), turn === 0)) return
    if (Predicate.isNotUndefined(owners.get(PATH_ROTATION))) return
    snapshot.values = { ...snapshot.values, ...TURNED_BACK }
    snapshot.velocities = { ...snapshot.velocities, [PATH_ROTATION]: 0 }
    snapshot.drawnAt[PATH_ROTATION] = snapshot.now()
    gate.write(id, TURNED_BACK)
    recordFrame(TURNED_BACK)
  }

  // Each leg that gave up keys draws the ones it kept from now on: once per such leg, a Retarget.
  const keepTheRest = (): void => {
    if (losing.length === 0) return
    Arr.forEach(losing, (running) => {
      running.losing = false
      if (running.count === 0) return
      const kept = Arr.filter(Rec.keys(running.targets), (key) => owners.get(key) === running)
      running.values = keepingOnly(kept)
    })
    losing.length = 0
  }

  /**
   * Where `key` starts toward `like` (ADR-0024, D1; ADR-0022, D3): its Snapshot value, coerced to its
   * target's shape; one of another type on a positional key as it is, a Measured pair (#430); else
   * its Base value's start link, read at its first need, noted in `started`; with none, at its target
   * (no motion). Guards, not a match: per key, per Retarget, and a key with a value builds nothing.
   */
  const startKey = (key: string, like: number | string, started: Record<string, string>): void => {
    const coerced = ownValues.valueLike(snapshot.values[key], like)
    if (Option.isSome(coerced)) snapshot.values[key] = coerced.value
    // A start of another type than its target's, on a positional key, stays as it is: a Measured
    // pair (#430), measured at the end of the task.
    if (Option.isSome(coerced)) return
    if (keepsStart(measuredPairs, key, snapshot.values[key], like)) return
    const link = startLinkOf(key, like)
    if (Option.isSome(link) && isSameKind(link.value.value, like)) {
      snapshot.values[key] = link.value.value
      started[key] = link.value.source
      return
    }
    snapshot.values[key] = like
    started[key] = "target"
  }

  // A key's leg ended by a failure (#257 item 4): nothing draws its keys, so a later Retarget starts them afresh.
  const forget = (running: Running): void =>
    Arr.forEach(Rec.keys(running.targets), (key) => {
      if (owners.get(key) !== running) return
      letGo(snapshot, key, running)
      owners.set(key, undefined)
    })

  /**
   * A leg's run into its sink: one dispatcher, each sink built for the leg that needs it, a
   * Retarget's and an Imperative animation's (#433). A blend's machine is built under the Subject's
   * Key rules when its change holds a Variable value (`variables`, #542).
   */
  const legProgram = (leg: RetargetLegs.Leg, running: Running, variables: boolean): Effect.Effect<unknown, never, WardicServices.WardicServices> => {
    if (leg._tag === "Follow") {
      const key = leg.key
      const out: Record<string, number> = { [key]: 0 }
      // Per leg (#460): Machine's calls data-first; per frame, statements.
      return Effect.suspend(() =>
        Machine.run(leg.machine(), (frame) => {
          out[key] = frame.value
          snapshot.values[key] = frame.value
          let velocity = frame.velocity
          if (Predicate.isUndefined(velocity)) velocity = 0
          snapshot.velocities[key] = velocity
          gate.write(id, out)
          recordFrame(out)
          drew(running, frame.done, snapshot.now())
          if (frame.done) landEndsOf(waiting)
          return undefined
        }, running)
      )
    }
    if (leg._tag === "Numbers") {
      return Effect.suspend(() =>
        Machine.run(leg.machine(), (frame) => {
          // MULTI-OWNER MERGE (ADR-0004): merge the spring's keys into the snapshot
          // rather than replacing it, so the drag's direct-set x/y survive alongside the
          // spring's keys (drag owns x/y, spring owns the rest) and the post-drag
          // handoff continues from the rested position. Only the keys it still draws (#325).
          // In place, as the Follow sink writes (#659): a spread made two records per Subject per
          // frame. The Snapshot's records are always its own (`snapshotOf`, `emptySnapshotOf`), and
          // whatever keeps one copies it or reads it at once.
          const value = running.values(frame.value)
          Object.assign(snapshot.values, value)
          // Its velocities stay on its Frame (#663), read by index when one is asked for: copied into
          // the Snapshot each frame, they cost a boxed number a key a frame that only a Retarget read.
          running.physics = frame
          gate.write(id, value)
          recordFrame(value)
          drew(running, frame.done, snapshot.now())
          if (frame.done) {
            // Landed, its keys are at rest: the Snapshot says so for whatever reads it after it's gone.
            Arr.forEach(Rec.keys(value), (key) => {
              snapshot.velocities[key] = 0
            })
            landEndsOf(waiting)
          }
          return undefined
        }, running)
      )
    }
    // A snap's or a blend's frames: merged into the Snapshot (ADR-0004) in place, as the spring's are
    // (#659; #895: a spread made a record per Subject per frame). A blend's last two are kept for its keys'
    // velocities (#464), copied, since its Frame is its run's, rewritten each tick (`keepFrame`).
    const sink = (frame: Frame.Frame<Values.Values>, dt: number): undefined => {
      const value = running.values(frame.value)
      keepFrame(running, frame, snapshot.values)
      // Over the time its step covered (#865), its first's included: its run's dt, in ms.
      running.lastStep = dt * 1000
      Object.assign(snapshot.values, value)
      gate.write(id, value)
      recordFrame(value)
      drew(running, frame.done, snapshot.now())
      if (frame.done) landEndsOf(waiting)
      return undefined
    }
    if (leg._tag === "Snap") {
      // A snapped key comes to rest, so a later spring starts it at rest.
      snapshot.velocities = { ...snapshot.velocities, ...Rec.fromEntries(Arr.map(leg.keys, (key) => [key, 0] as const)) }
      return Effect.suspend(() => Machine.run(leg.machine(), sink, running))
    }
    // Per leg (#460): a statement, Effect's calls data-first.
    let built = Effect.suspend(leg.machine)
    if (variables) built = InterpolatorRegistry.withKeyRules(built, subjectRules)
    if (Predicate.isNotUndefined(tellingDiscrete)) built = tellingDiscrete(built)
    return Effect.flatMap(built, (machine) => Machine.run(machine, sink, running))
  }

  // A leg's end, told its landing: a Retarget's legs' and an Imperative animation's (#433).
  const legEnded = (running: Running) => (exit: Exit.Exit<unknown>): Effect.Effect<void> => {
    // Its fiber has ended, and is let go: a leg kept for its keys' velocity (#464) keeps no fiber alive.
    running.fiber = undefined
    // Per leg (#460): statements.
    if (Exit.isSuccess(exit)) {
      // A Superseded leg (#200) counts toward nothing, nor tells a name: the next Retarget's legs
      // land. Nothing made for it: a Retarget ends its Subject's legs inline.
      const end = exit.value
      if (Supersede.isSuperseded(end)) return Effect.void
      return Effect.sync(() => {
        running.landing.settled()
        const tell = running.names
        if (Predicate.isNotUndefined(tell)) tell(end)
      })
    }
    // A leg its token didn't reach is interrupted: its keys are given up already, and it isn't a failure.
    const cause = exit.cause
    if (Cause.hasInterruptsOnly(cause)) return Effect.void
    return Report.failure("wardic.spine: a leg failed", cause).pipe(
      Effect.annotateLogs({ id }),
      Effect.andThen(Effect.sync(() => {
        forget(running)
        running.landing.failed(cause)
      })),
    )
  }

  // A gated Retarget (ADR-0007 `when`, #325): a running key it resolves to its leg's target runs on,
  // the Subject reported unsettled meanwhile, when an earlier change started that leg; every other
  // running key freezes where it is. The change the gate holds may have started legs just before
  // it shut (a child Retargets before its provider's effect resets its `beforeChildren` wait; an
  // `afterChildren` provider starts before its children report): those freeze too, as before.
  const hold = (resolution: Resolution): void => {
    if (Predicate.isUndefined(gated)) gated = gatedLandingOf(onFrame)
    const landing = gated
    const resolved = resolution.resolved
    current = landing
    owners.forEach((running, key) => {
      if (Predicate.isUndefined(running)) return
      if (running.done) return
      // An Imperative animation's key (#433) is its own while taken.
      if (taken.has(key)) return
      if (Object.hasOwn(resolved, key) && running.targets[key] === resolved[key] && !sameResolution(running.resolution, resolution)) {
        running.landing = landing
        running.names = undefined
        return
      }
      giveUp(key, running)
    })
    keepTheRest()
  }

  // The translate targets of the last Retarget that ran, held or not: what a takeover of the drag's
  // release looks for a change in (#340).
  let lastX: number | string | undefined = undefined
  let lastY: number | string | undefined = undefined
  // A Retarget took `x`/`y` from the release, and the hand-back of `dragging` hasn't come yet.
  let tookRelease = false
  /**
   * Whether the drag holds `x`/`y` for this Retarget (ADR-0004): while its pointer is down and
   * through its release, unless this Retarget gives the release's axis a new target. Then it takes
   * them from the release (#340, ADR-0016 *Amendment (#340)*), as a newer animation of Motion's value
   * stops the one running, and they go on from where the release has them, at its velocity. A key a
   * entry stops setting is no new target: it stays where the drag dropped it (ADR-0022).
   */
  const dragHolds = (resolution: Resolution): boolean => {
    const { x, y } = resolution.resolved
    // Per Retarget (#460, compose once): statements.
    const newX = Predicate.isNotUndefined(x) && x !== lastX
    const newY = Predicate.isNotUndefined(y) && y !== lastY
    lastX = x
    lastY = y
    if (!resolution.dragging) return false
    // From a takeover to the hand-back of `dragging` at the end of its task, the drag holds nothing.
    if (tookRelease) return false
    const drag = dragTrack()
    if (Predicate.isUndefined(drag)) return true
    if (!newX && !newY) return true
    tookRelease = drag.takeRelease({ x: newX, y: newY })
    return !tookRelease
  }

  // --- What the spine hands over (#746) ----------------------------------------
  // To an Imperative animation (`imperative.ts`, #433) and a Batch member's hold (`member-hold.ts`, #665):
  // made at the first that asks, so an app with neither ships neither's code (ADR-0067 *Amendment (#746)*).
  let handedOver: SpineHost | undefined
  const host = (): SpineHost => {
    if (Predicate.isUndefined(handedOver)) {
      // Live reads are functions, not getters: V8 keeps a getter in its object's map, so with three of
      // its own each host had a map of its own, 1.9 KB a host against 0.5.
      handedOver = {
        lastResolution: () => lastResolution,
        snapshot,
        owners,
        taking: () => {
          readAt = snapshot.now()
          if (taken === NONE_TAKEN) taken = new Map()
          return taken
        },
        returning: () => returning,
        driven,
        timelineKeys: () => timelineKeys,
        giveUp,
        initialValues,
        ownValue,
        startKey,
        keepTheRest,
        reducedMotion: options.reducedMotion,
        skipAnimations,
        subject,
        positionalKeys,
        defaultTransition,
        unitScale,
        readVelocity,
        gate,
        forget,
        endLeg,
        live,
        own,
        legProgram,
        legEnded,
        turnBack,
        id,
        recordFrame,
        runtime,
        subjectRules,
        measuredPairs,
        variableValues,
      }
    }
    return handedOver
  }

  // --- A Batch member's Subject (#665's PR 4, ADR-0069 decision 17, Q52–Q54) -----------------------

  // Its hold on what it takes from its Batch: made as its Subject is first found a member's, at a
  // Retarget or a drag. Nearly no Subject is one: the rest pay a WeakMap read a Retarget.
  let memberHold: MemberHold | undefined
  const holdNow = (): MemberHold | undefined => {
    if (Predicate.isNotUndefined(memberHold)) return memberHold
    // An app with no Batch has no way to make one, nor any member.
    const holds = memberHoldsNow()
    if (Predicate.isUndefined(holds)) return undefined
    if (!holds.isMember(subject)) return undefined
    memberHold = holds.make(host())
    return memberHold
  }
  // A draggable Subject's drag tells it as it holds `x`/`y` and hands them back: a member's hold hears.
  if (Predicate.isNotUndefined(dragAxis())) {
    DRAG_HOOKS.set(subject, (on) => {
      const member = holdNow()
      if (Predicate.isNotUndefined(member)) member.drag(on)
    })
  }

  const retarget = (given: Resolution): void => {
    // A Controls change (#433): the Subject is in it from the Retarget it makes it run, held or not.
    if (given.change !== joined) joinChange(given.change)
    // A key an entry sets isn't its Live value's from this Retarget on, held or not: its Timeline value
    // stops (#240), and the gate draws the key in the flush that writes the entry's first value.
    if (Predicate.isNotUndefined(timelineKeys)) takeEach(timelineKeys, given.resolved)

    // `when` start-gate (ADR-0007): when canStart() is false, the keys whose target changed freeze
    // where they are (#325: the rest run on), and the Subject waits; the binding retargets once
    // the gate flips true.
    if (Predicate.isNotUndefined(canStart) && !canStart()) {
      hold(given)
      // Report NOT settled: a gated child sits at its snapshot, still
      // owing an animation, so it must not count as settled (afterChildren).
      if (Predicate.isNotUndefined(onFrame)) onFrame(false)
      return
    }
    // The first Retarget a Controls change starts here runs on its override (#433); a later one, a
    // gesture's, on the targets' own.
    let resolution = given
    // On an override, every key starts again on it, a running leg toward the same target too: `set`
    // lands it at once, as Motion's.
    let restarting = false
    if (given.change !== startedChange) {
      startedChange = given.change
      const override = UndefinedOr.map(given.change, (change) => change.override)
      if (Predicate.isNotUndefined(override)) {
        resolution = overriddenOf(given, override)
        restarting = true
      }
    }
    const { resolved, base } = resolution
    // The hand-back of `dragging` after a takeover (#340): the last Retarget already ran with `x`/`y`
    // its own, so one that changes nothing else is no new animation, as Motion's has none. It goes
    // on, and lands and is told as itself.
    if (tookRelease && !resolution.dragging) {
      tookRelease = false
      if (handsBackOnly(resolution, lastResolution)) {
        lastResolution = resolution
        return
      }
    }
    const held = dragHolds(resolution)
    // The keys an Imperative animation took (#433): one whose target here isn't the one it had when
    // taken is the Override stack's again. One taken before the first is noted with this one's (#1128).
    if (taken.size > 0) Iter.forEach(taken, ([key, was]) => {
      if (was === NOTED_AT_RETARGET) {
        taken.set(key, resolved[key])
        return
      }
      if (resolved[key] !== was) taken.delete(key)
    })

    // A key a Retarget drove and no entry sets now returns to its Base value
    // (ADR-0022); with none, it stays where it is (as before #47).
    const t: Values.Values = { ...resolved }
    Arr.forEach(Rec.keys(resolved), (key) => {
      driven.set(key, resolved[key])
    })
    if (held) Arr.forEach(dragMoves(), (key) => driven.delete(key))
    // A key the drag holds isn't its Live value's now: its Timeline value stops (#240).
    if (held) {
      const keys = timelineKeys
      if (Predicate.isNotUndefined(keys)) Arr.forEach(dragMoves(), (key) => keys.taken(key))
    }
    returning = new Map()
    // Over the Map itself: copying it into an array first costs ~20 times the walk, per Subject
    // per Retarget (#69's PR 4). Deleting the entry being visited is safe in a Map's iteration.
    Iter.forEach(driven, ([key, like]) => {
      // A translate key the strip below holds back returns once the drag lets go.
      if (Object.hasOwn(resolved, key) || (held && TRANSLATE_KEYS.has(key))) return
      // One an Imperative animation holds (#433) stays where it leaves it.
      if (taken.has(key)) return
      const back = BaseValue.of(key, { base, initial: initialLink, started: startedLink, ...linksFor(like) })
      if (Option.isNone(back)) {
        driven.delete(key)
        return
      }
      t[key] = back.value.value
      returning.set(key, back.value.source)
    })
    // MULTI-OWNER strip (ADR-0004): while dragging, x/y are DIRECT-SET by the
    // drag track, so strip the translate keys from the spring's target — the
    // spring must never fight the direct-set. Once dragging is false the
    // keys re-enter normally (post-drag handoff: the spring continues x/y only
    // if `animate` sets them, from the snapshot's rested position).
    if (held) Arr.forEach(TRANSLATE_KEY_LIST, (key) => delete t[key])
    // Every key an Imperative animation holds stays where it leaves it (#433).
    if (taken.size > 0) Iter.forEach(taken, ([key]) => {
      delete t[key]
    })
    // A Batch member's Subject (#665's PR 4, Q53): a group it moves is taken from its Batch first, and a
    // key it'd leave where the Batch draws it stays the Batch's. A drag takes `x` and `y`.
    const member = holdNow()
    if (Predicate.isNotUndefined(member)) member.retarget(t, held)
    // The keys this Retarget returns; once it lands, a key back at its `style` value is
    // handed back to the Subject's style (D4) and the rest rest where the gate drew them.
    const returns = [...returning]
    // The transition, read at Retarget time so a change applies to the next Retarget. A child
    // with no local transition inherits the parent context's (ADR-0007).
    const c = config()

    // This Retarget's landing (#257, #325): it lands when every leg drawing a key it resolves has
    // settled, its own and the ones it carries. A leg's end, told apart (ADR-0027, decision 7): a
    // settle counts; a Superseded end (a Retarget, an unmount, #200) or an interruption (a leg its
    // token didn't reach) is nothing; anything else (a step or a sink that threw, the Frame loop's
    // own failure) is logged and reported (ADR-0030, decision 4), and doesn't count.
    let legs = 0
    // The variant the Retarget before this one resolved, set once this one starts (#257).
    let previous: Resolution | undefined
    const legDone = (): void => {
      if (current !== landing) return
      // A Batch member's groups go back as their last legs end (Q54), each on its own.
      if (Predicate.isNotUndefined(memberHold)) memberHold.settle()
      if (--legs !== 0) return
      settleReturns(returns)
      // The Retarget settled with its last leg (#257): told once the gate has flushed its last frame,
      // so the Subject shows where it landed. Its Controls change hears it then too (#433).
      if (Predicate.isNotUndefined(animation)) gate.afterFlush(() => animation.settled(resolution, previous, c))
      leaveAfterFlush()
    }
    // A leg's failure (#257 item 4): the Retarget can't land, so a binding waiting on it is told,
    // once, at once: a leg that fails before it writes leaves no flush to wait for. A leg failing
    // as it's built, before `started` is told, is told right after it.
    let failedTold = false
    let startedTold = false
    let failedEarly: { readonly error: unknown } | undefined
    const tellFailed = (error: unknown): void => {
      const hooks = animation as AnimationHooks
      // Called on its hooks, which may be a class's: not taken off them.
      if (Predicate.isNotUndefined(hooks.failed)) hooks.failed(resolution, error)
    }
    const legFailed = (cause: Cause.Cause<unknown>): void => {
      // It can't land: its Controls change waits for it no longer (#433).
      if (current === landing) leaveChange()
      if (failedTold || Predicate.isUndefined(animation)) return
      failedTold = true
      const error = Cause.squash(cause)
      if (startedTold) return tellFailed(error)
      failedEarly = { error }
    }
    // The Subject settles with its last leg (ADR-0024, D5): a string leg can outlast the
    // numeric one, so each leg's frames report, and only the last leg's settle reports done.
    let reporting = 0
    let settled = 0
    const report = (done: boolean): void => {
      if (done) settled++
      if (Predicate.isNotUndefined(onFrame)) onFrame(settled === reporting)
    }
    const landing: Landing = { report, settled: legDone, failed: legFailed }
    current = landing

    // The Retarget's transitions, read before its keys: a key already there asks its own for a
    // velocity (#448).
    const wardTransition = VariantTree.ownOrInherited(c.transition, parent)
    // The base target's own transition (#277): the keys its entry drives animate on it.
    const baseTransition = VariantTarget.transitionOfTarget(resolution.transition, wardTransition)
    // Fold the per-child stagger delay (ADR-0007) into the effective
    // transition.delay = base.delay + computedDelay. extraDelay() is read
    // at Retarget time so a re-snapshot before this start is reflected. Each name's keys take that
    // name's delay (#297): the base's, its first name's.
    const layers = resolution.layers
    const extra = extraOf(extraDelay, layers[0])
    const transition = staggeredOf(baseTransition, extra, options.reuse)
    // With an entry's own transition (#277, #291), each key animates on its entry's: the base's keys
    // on the base target's, each active gesture's on its target's, else the Subject's, as Motion's
    // each animation type runs on its own.
    // A list's names (#297) split them too, each name's at its own delay; a list's returns run on the
    // Subject's transition, in a group of their own, last.
    // Guards, not matches: per Retarget, per Subject. A list's work (#297) is done apart, for a list:
    // the Retarget's other calls keep their inlining (docs/agents/effect-first.md).
    const listed = Arr.isArray(resolution.variant)
    // A list's names each wait for their own `when` (#297's PR 2): the entries whose gate is shut now.
    let shut: ReadonlyArray<boolean> | undefined
    if (listed) shut = shutOf(layers, byName)
    // Every key the Retarget resolves goes in its entry's group, the ones that stay too (#325): a
    // name's settle waits for them.
    const groups = keysByLayerOf(t, layers, extraDelay, extra, listed, shut)
    // Per key (#325, Motion's): a key whose running leg heads where this Retarget resolves it runs
    // on, counted toward this landing; one whose last leg landed there stays; every other's leg
    // gives it up, and it starts from its Snapshot value, coerced to its target's shape (ADR-0024,
    // D1). A key with no value yet, or one whose value can't take that shape, starts from its Base
    // value's start links, read here at its first need (ADR-0022, D3); with none, it starts at its
    // target (no motion).
    //
    // Every key's Own value is read first, at its first need, before anything writes it, so a return
    // later finds the Subject's value, not Wardic's (ADR-0022, D3). The read is kept: a later need is
    // a lookup. A transform key reads nothing.
    let stays: Set<string> | undefined
    let carried: Array<Running> | undefined
    let there: Record<string, number | string> | undefined
    const started: Record<string, string> = {}
    // Each key's Keyframes (#429), when any entry gives some: a key's carries on only toward the same.
    const keyframesNow = resolution.keyframes
    // The keys whose two ends may be a Measured pair (#430), found in the pass below.
    let measuring: Array<string> | undefined
    // Each key's velocity, read now (#464), for a key a spring starts or one already there.
    readAt = snapshot.now()
    // Where a Path's axis this target leaves out rests (#574), before the pass below gives up its leg.
    const rests = restsOf(owners, t)
    Arr.forEach(Rec.keys(t), (key) => {
      if (!Object.hasOwn(initialValues, key)) ownValue(key)
      const like = t[key]
      const owner = owners.get(key)
      const stops = keyframesAtOf(keyframesNow, key)
      // A leg drawing it toward another target: it's moving, so it's never already there (#448).
      let drawn = false
      if (Predicate.isNotUndefined(owner)) {
        drawn = !owner.done
        // A key whose Transition end changed starts again (#470), as Motion's value does, its end in
        // its resolved values.
        if (owner.targets[key] === like && !restarting && sameKeyframesAt(keyframesAtOf(owner.resolution.keyframes, key), stops) && !endMoved(lastResolution, resolution, key)) {
          if (Predicate.isUndefined(stays)) stays = new Set()
          stays.add(key)
          if (owner.done || owner.landing === landing) return
          owner.landing = landing
          owner.names = undefined
          legs++
          reporting++
          if (Predicate.isUndefined(carried)) carried = []
          carried.push(owner)
          return
        }
        giveUp(key, owner)
      }
      startKey(key, like, started)
      // A Measured pair (#430): its two ends of different types, found in this pass, so a Retarget
      // with none builds nothing for them.
      if (measuredPairs.needs(key, UndefinedOr.getOrThrow(snapshot.values[key]), like)) {
        if (Predicate.isUndefined(measuring)) measuring = []
        measuring.push(key)
      }
      // Already there (#448, Motion's `visual-element-target.ts`): a key at its target, coerced to its
      // shape, with no leg drawing it, at rest and given no velocity by its transition, starts none.
      // It stays, as a carried key does, and is written once more (below), as Motion sets it on the
      // next frame. One that started at its target had no value to show, so its leg writes it, as
      // Motion's does for a value it has none of. Keyframes are never there (#429): they play.
      // Its velocity read last, for a key there alone (#464): per key, per Retarget.
      let still = !drawn && started[key] !== "target"
      if (still) still = snapshot.values[key] === like
      if (still) still = readVelocity(key) === 0
      // Its transition asked last, for a key already there alone: per key, per Retarget. A quiet
      // mount's never asks (#475): Motion animates nothing at a first render that starts at its
      // `animate`, whatever velocity its transition gives (`animation-state.ts`, `shouldAnimate`).
      if (still && Predicate.isUndefined(stops) && (quiet || !RetargetLegs.givesVelocity(keyTransitionOf(resolution, groups, key, transition, wardTransition), key))) {
        if (Predicate.isUndefined(stays)) stays = new Set()
        stays.add(key)
        if (Predicate.isUndefined(there)) there = {}
        there[key] = like
      }
      // A quiet mount's Keyframes (#429): Motion animates nothing at a first render that starts at its
      // `animate`, so they stay where they start, `animate`'s last stop with `initial={false}`.
      if (quiet && Predicate.isNotUndefined(stops)) {
        if (Predicate.isUndefined(stays)) stays = new Set()
        stays.add(key)
        if (Predicate.isUndefined(there)) there = {}
        there[key] = UndefinedOr.getOrThrow(snapshot.values[key])
      }
    })
    // A key no longer resolved (one the drag holds, or one with no Base value) is given up: it stays
    // where it is.
    resolvedNow = t
    owners.forEach(giveUpUnresolved)
    keepTheRest()
    // A key only `initial` sets stays where it put it (#1022), as Motion keeps it: at the first Retarget, one
    // the resolved target doesn't name joins the keys already there, written with them as the Subject's first
    // commit takes its Starting style off. The gate keeps it after; a later layer that sets it returns it as
    // any. A Batch member's are its Batch's, which draws its groups.
    if (Predicate.isUndefined(lastResolution)) {
      if (Predicate.isUndefined(member)) {
        Arr.forEach(Rec.keys(initialValues), (key) => {
          if (Object.hasOwn(resolved, key)) return
          if (Predicate.isUndefined(there)) there = {}
          there[key] = UndefinedOr.getOrThrow(snapshot.values[key])
        })
      }
    }
    // The keys this Retarget starts legs for: all of them, unless some stay.
    let fresh: Values.Values = t
    if (Predicate.isNotUndefined(stays)) {
      const kept = stays
      fresh = Rec.filter(t, (_, key) => !kept.has(key))
      // A Path couples `x` and `y` (#438): either retargeted, the other goes along it to its target.
      fresh = RetargetLegs.withPathAxes(fresh, t, transition)
    }
    // A mount that starts at its `animate`, with nothing to animate, tells no one (#448, Motion's):
    // no start, no landing, and no list's names. It starts no leg, so it lands at once.
    const silent = quiet && Rec.isEmptyRecord(fresh) && Predicate.isUndefined(carried)
    quiet = false
    // A key only a Transition end sets (#428) starts no leg of its own: its entry's end leg holds it
    // where it is, and sets it once the entry's animated keys land.
    const ends = resolution.ends
    let freshEnds: Values.Values = NO_VALUES
    if (Predicate.isNotUndefined(ends)) {
      const endOnly = ends.endOnly
      freshEnds = Rec.filter(fresh, (_, key) => endOnly.has(key))
      if (hasKeys(freshEnds)) fresh = Rec.filter(fresh, (_, key) => !endOnly.has(key))
    }
    let from: Values.Values = Rec.map(fresh, (_, key) => UndefinedOr.getOrThrow(snapshot.values[key]))
    // Keyframes (#429) start at their first stop, a `null` one where the key is; those of more than
    // two stops run through them.
    let manyStops: RetargetLegs.StopsByKey | undefined
    if (Predicate.isNotUndefined(keyframesNow)) {
      const begun = RetargetLegs.keyframesFrom(from, fresh, Rec.map(keyframesNow, (at) => at.stops))
      from = begun.from
      manyStops = begun.stops
    }
    // Each leg: the base-value log at the head of the first, and, once the leg's run
    // settles, a count toward this landing, so the per-frame handlers stay as they were.
    let pendingLog: Effect.Effect<void> | undefined
    if (Predicate.isNotUndefined(diagnostics) && (returns.length > 0 || !Rec.isEmptyRecord(started))) pendingLog = diagnostics.baseLog(id, started, returns)
    // A list's names told settled one by one (#297, Solid 1's callbacks): each as the legs of the keys
    // it drives settle. Made only for a list with a binding that's told so.
    let names: NameSettles | undefined
    const leg = <R,>(running: Running, program: Effect.Effect<unknown, never, R>): Effect.Effect<void, never, R> => {
      legs++
      const log = pendingLog
      pendingLog = undefined
      // Per leg (#460): statements, Effect's calls data-first.
      let run: Effect.Effect<unknown, never, R> = program
      if (Predicate.isNotUndefined(log)) run = Effect.andThen(log, program)
      if (Predicate.isNotUndefined(names)) running.names = names.leg()
      return Effect.asVoid(Effect.onExit(run, legEnded(running)))
    }
    // Start a leg: forked on the provider's runtime, which runs it inline up to its add on the
    // loop, so every leg started in a task is on the loop by the end of that task and takes its
    // first step at the next tick (ADR-0027 decision 5, ADR-0033). Forked from a `runSync`, a leg
    // would inherit that call's scheduler (ADR-0027, decision 6). The runtime keeps it in its own
    // fiber Scope, which interrupts it if it's still running when the provider ends (#542).
    // The name the leg being started waits for (#297's PR 2), set as each is started; none for most.
    let gateNow: string | undefined
    const runLeg = <R extends WardicServices.WardicServices>(running: Running, program: Effect.Effect<unknown, never, R>): void => {
      let run: Effect.Effect<unknown, never, R | FrameLoop.FrameLoop> = program
      if (Predicate.isNotUndefined(gateNow)) run = gatedBy(gateNow, byName, running, program)
      running.fiber = runtime.runFork(leg(running, run))
    }
    // The legs (#48, ADR-0044 decision 8): one pure builder, which a server render's Appear
    // animation samples too, so the two can't drift. Built here; each leg's machine is built
    // in its own fiber, so a transition core rejects (#66, ADR-0025 *Amendment (#66)*) fails
    // that leg alone, reported as any leg's failure is, while the Subject's other legs run on.
    // The returns to a moving Live value (#130, ADR-0043 decision 6): a number's follows it,
    // in a leg of its own, and lands on it; the rest return to where it is now. Looked for
    // only when this Retarget returns a key.
    let follow: RetargetLegs.Follows | undefined
    if (returning.size > 0 && Predicate.isNotUndefined(live)) {
      const routes = live
      follow = { keysOf: (rest) => followingOf(routes, rest, returning), targetOf: (key, start) => liveTargetOf(ownValues, routes, key, start) }
    }
    const reduce = options.reducedMotion()
    const skipped = skipAnimations()
    // Measured pairs (#430), asked of the end-of-task batch, unless reduced motion snaps them or the
    // animation is skipped (#468): the keys found above, and those Keyframes of two stops start from their first.
    let measured: RetargetLegs.MeasuredPairs | undefined
    if (!reduce && !skipped && (Predicate.isNotUndefined(measuring) || Predicate.isNotUndefined(keyframesNow))) {
      measured = measuredOf(measuredPairs, subject, measuringOf(measuring, keyframesNow), from, fresh, snapshot.values, manyStops, runtime, id)
    }
    let told: ToldNames | undefined
    if (!silent) told = namesToldOf(animation, resolution, lastResolution)
    // Every key on one transition when they aren't split, as before; else each group's legs, tagged.
    // A key that stays starts none, and no keys make no leg (#325).
    let retargetLegs: ReadonlyArray<RetargetLegs.Leg> = NO_LEGS
    let legGroups: ReadonlyArray<number> | undefined
    if (Predicate.isUndefined(groups) && hasKeys(fresh)) {
      // Where every key is now: a Path's axis the target leaves out starts there (#438), and ends where
      // it rests (#574).
      retargetLegs = RetargetLegs.legsOf(from, fresh, transition, reduce, skipped, positionalKeys, defaultTransition, readVelocity, follow, manyStops, measured, snapshot.values, rests, unitScale)
    }
    if (Predicate.isNotUndefined(groups)) {
      const split = splitLegsOf(fresh, from, groups, resolution, listed, transition, wardTransition, extraDelay, options.reuse, reduce, skipped, positionalKeys, defaultTransition, readVelocity, follow, manyStops, measured, snapshot.values, rests, unitScale)
      retargetLegs = split.legs
      legGroups = split.tags
    }
    // A leave under reduced motion (#1108, ADR-0029 *Amendment (#1108)*): its Positional keys' snaps are
    // held where they are, and set once its other keys land, below, as a Transition end is. Asked only
    // under reduced motion.
    let heldSnaps: ReadonlyArray<RetargetLegs.Snap> | undefined
    if (reduce && Predicate.isNotUndefined(leavingNow) && leavingNow()) {
      // A running leg it carries moves keys beside its own legs.
      const onLeave = RetargetLegs.heldOnLeave(retargetLegs, Predicate.isNotUndefined(carried))
      if (Predicate.isNotUndefined(onLeave)) {
        const built = retargetLegs
        const tags = legGroups
        if (Predicate.isNotUndefined(tags)) legGroups = Arr.filter(tags, (_, i) => Bool.not(RetargetLegs.isHeld(UndefinedOr.getOrThrow(built[i]))))
        retargetLegs = onLeave.moving
        heldSnaps = onLeave.held
      }
    }
    // The Handoff (#48, ADR-0044 decision 6): the first Retarget that starts picks the Appear
    // animation up as far in as it has got, read at the legs' first tick. Its legs keep the frame
    // timeline's time, where the Appear animation's `currentTime` is (#1026).
    let takenOver = false
    if (Predicate.isNotUndefined(handoff)) {
      takenOver = true
      const taken = handoff
      handoff = undefined
      if (Predicate.isNotUndefined(diagnostics)) {
        // With the keys it leaves where they are (#1004), which the server's rule holds beside the moving ones.
        diagnostics.checkHandoff(runtime, id, taken, { tag, from, to: fresh, transition: baseTransition, reduced: reduce, layout: isLayoutNode(c), stops: manyStops, ...AppearHandoff.skippedField(skipped), ...templateField(c.transformTemplate), held: there })
      }
      const at = AppearHandoff.startAtOf(taken, baseTransition, delayOf(transition))
      retargetLegs = Arr.map(retargetLegs, (one) => RetargetLegs.startingAt(one, at))
    }
    reporting += retargetLegs.length
    // A list's names (#297): told settled with the legs of the keys each drives, the ones a key that
    // stays carries too (#325), to the binding's callbacks and its orchestration, and each shut
    // one's legs waiting on its gate (PR 2).
    let legGates: ReadonlyArray<string | undefined> | undefined
    if (listed || Predicate.isNotUndefined(told)) {
      const carriedLegs = UndefinedOr.match(carried, { onUndefined: (): ReadonlyArray<Running> => NO_RUNNING, onDefined: identity })
      const listing = listingOf({
        listed,
        told,
        byName,
        resolution,
        groups,
        legGroups,
        legCount: retargetLegs.length,
        carriedGroups: Arr.map(carriedLegs, (running) => groupsOfLeg(running, groups, owners)),
        shut,
        hold: (g) => {
          const kept = pickKeys(from, groups, g)
          if (Bool.not(Rec.isEmptyRecord(kept))) gate.write(id, kept)
        },
        afterFlush: (fn) => gate.afterFlush(fn),
        config: c,
      })
      names = listing.names
      legGates = listing.legGates
      UndefinedOr.map(names, (settles) =>
        Arr.forEach(carriedLegs, (running, i) => {
          running.names = settles.carried(i)
        }))
    }
    // Its Live routes hear the legs it starts (#443, PR4-Q1).
    tellStarted(live, retargetLegs)
    // The Subject's Key rules only for a change a Variable value is in (#542).
    const variables = holdsVariable(variableValues, from, fresh, manyStops)
    // Each leg into its sink, in the builder's order (#69's PR 2: a Retarget is per Subject). Each
    // leg draws the keys it animates (#325) until a later Retarget takes them.
    Arr.forEach(retargetLegs, (leg: RetargetLegs.Leg, i): void => {
      if (Predicate.isNotUndefined(legGates)) gateNow = legGates[i]
      const running = runningOf(leg.to, resolution, landing, leg._tag, takenOver)
      own(running)
      runLeg(running, legProgram(leg, running, variables))
    })
    // A leave's held snaps (#1108): each holds its keys where they are, and sets them where reduced
    // motion lands them once the keys this leave moves have landed, as a Transition end is (#508). It
    // counts toward this landing, so the leave lands with it; a later Retarget that takes its keys gives
    // it up, and it never sets them, as a leave that turns round finds them where they were.
    if (Predicate.isNotUndefined(heldSnaps)) {
      gateNow = undefined
      const moving = heldMovingKeysOf(retargetLegs, carried, owners)
      Arr.forEach(heldSnaps, (snap) => {
        const running = runningOf(snap.to, resolution, landing, "Snap")
        own(running)
        gate.write(id, Values.pick(from, snap.to))
        snapshot.velocities = { ...snapshot.velocities, ...Rec.map(snap.to, () => 0) }
        reporting++
        legs++
        if (Predicate.isNotUndefined(names)) running.names = names.leg()
        if (Predicate.isUndefined(waiting)) waiting = waitingEndsOf(owners, snapshot, gate, id, recordFrame)
        waiting.add({ running, animated: moving, writes: UndefinedOr.getOrThrow(snap.reducedEnd), legs: undefined, state: "waiting" })
      })
    }
    // Each entry's Transition end (#428): a leg holding the keys only its end sets where they are,
    // waiting for the keys the entry animates to land (the legs drawing them now, this Retarget's or
    // carried), then setting its end values, the keys it also animates among them. It counts toward
    // this landing, so the landing includes it. A later Retarget that resolves its keys to the same
    // values carries it (#325); one that doesn't gives them up, and it never sets them.
    if (Predicate.isNotUndefined(ends)) {
      gateNow = undefined
      Arr.forEach(ends.byLayer, (writes, at) => {
        if (Predicate.isUndefined(writes)) return
        const owned = Rec.filter(freshEnds, (_, key) => ends.endOnly.get(key) === at)
        // Its end starts again when a key it also animates starts again, or its end for one changed
        // (#470, one already there starts none), or a key only it sets does.
        if (Bool.not(hasKeys(owned))) {
          const anew = Arr.some(Rec.keys(writes), (key) => {
            if (ends.endOnly.has(key)) return false
            if (Object.hasOwn(fresh, key)) return true
            return endMoved(lastResolution, resolution, key)
          })
          if (Bool.not(anew)) return
        }
        const animated = Arr.filter(Rec.keys(resolved), (key) => Bool.and(Bool.not(ends.endOnly.has(key)), driverOf(layers, key) === at))
        // Its keys set at their end, at once: no motion, so no velocity (#464).
        const running = runningOf(owned, resolution, landing, "Snap")
        own(running)
        // Held where they are: a key with nothing to start from (it would start at its target, no
        // motion) is left unset until its end, not set to it now.
        const holding = Rec.map(Rec.filter(owned, (_, key) => started[key] !== "target"), (_, key) => UndefinedOr.getOrThrow(snapshot.values[key]))
        if (hasKeys(holding)) gate.write(id, holding)
        snapshot.velocities = { ...snapshot.velocities, ...Rec.map(owned, () => 0) }
        // Counted toward this landing as a leg is (#508), with no fiber of its own: the landing of its
        // keys' last leg writes it, or the next flush when they've landed already.
        reporting++
        legs++
        const log = pendingLog
        pendingLog = undefined
        // Forked only where a Debug log is kept (#618); a leg's runs inside the leg's own fiber.
        if (Predicate.isNotUndefined(log)) {
          if (logsDebugOn(runtime)) runtime.runFork(log)
        }
        if (Predicate.isNotUndefined(names)) running.names = names.leg()
        // One that owns no key records the legs it waits for: their interrupt drops it (ADR-0057 Q1).
        let waitsOn: ReadonlyArray<Running | undefined> | undefined
        if (Bool.not(hasKeys(owned))) waitsOn = Arr.map(animated, (key) => owners.get(key))
        if (Predicate.isUndefined(waiting)) waiting = waitingEndsOf(owners, snapshot, gate, id, recordFrame)
        waiting.add({ running, animated, writes, legs: waitsOn, state: "waiting" })
      })
    }
    // A turn none of its legs draws now goes back (#460).
    turnBack()
    // The keys already there (#448), written with each key the Retarget moves at where it starts, as
    // its leg's first frame writes it: the Subject's first commit, which takes its Starting style off,
    // holds every key, whatever frame the legs first draw in (a gated name's draws later).
    if (Predicate.isNotUndefined(there)) {
      const written = { ...from, ...there }
      gate.write(id, written)
      recordFrame(written)
    }
    // The Retarget started, its legs on their way (#257); with none, its own or carried, it landed
    // at once (#325): its returns settle, and the Subject reports settled at the gate's next flush,
    // after the effects that start its orchestration's wait (ADR-0007).
    previous = lastResolution
    lastResolution = resolution
    const landed = legs === 0
    if (landed) {
      settleReturns(returns)
      if (Predicate.isNotUndefined(memberHold)) memberHold.settle()
      leaveAfterFlush()
      if (Predicate.isNotUndefined(pendingLog)) {
        if (logsDebugOn(runtime)) runtime.runFork(pendingLog)
      }
      if (Predicate.isNotUndefined(onFrame)) {
        const tell = onFrame
        gate.afterFlush(() => {
          if (current === landing) tell(true)
        })
      }
    }
    if (Predicate.isNotUndefined(animation) && !silent) {
      const hooks = animation as AnimationHooks
      hooks.started(resolution, previous, c)
      startedTold = true
      if (landed) hooks.settled(resolution, previous, c)
      if (Predicate.isNotUndefined(failedEarly)) tellFailed(failedEarly.error)
    }
  }

  // --- Live values in `style` (#130, ADR-0043) ------------------------------
  // A routed key (a Live value, or a transform key) is its `style` link, live: while no entry of
  // the Override stack sets it, no return is running to it and no drag moves it, the Subject
  // follows it, written through the gate on every change. A return hands it back here when it
  // settles (`settleReturns`). The Starting style showed each one's value at render; from mount
  // the gate holds them.
  const follow = (now: FollowNow): void => {
    if (Predicate.isUndefined(live)) return
    const routes = live
    // Built at the first routed key, at mount or later: a Subject whose `style` routes none builds nothing.
    routes.whenRouted(() => {
      // Read at each ask: a track that waits for `drag` may drive a layout node that came with it (#551, #582).
      // Its axis read only where its layout doesn't move it: a statement, as `Bool.and` reads both (#460, Q8).
      const dragHolds = (): boolean => {
        if (projected()) return false
        return Predicate.isNotUndefined(dragAxis())
      }
      // Whether something other than the follower moves `key` now.
      const owned = (key: string): boolean =>
        Bool.some([
          driven.has(key),
          Object.hasOwn(now.resolved(), key),
          // An Imperative animation's (#433).
          taken.has(key),
          // The drag direct-sets both translate keys while it, and its release, run (ADR-0004).
          Bool.and(dragHolds(), Bool.and(now.dragging(), Bool.or(key === "x", key === "y"))),
        ])
      // Written as any frame is: into the gate, the Snapshot (at rest) and the presence record.
      const put = (values: Values.Values): void => {
        Arr.forEach(Rec.keys(values), (key) => {
          snapshot.values[key] = UndefinedOr.getOrThrow(values[key])
          delete snapshot.velocities[key]
        })
        gate.write(id, values)
        recordFrame(values)
      }
      // The Subject shows `key`'s Live value now: its Timeline value runs, when it has one (#240).
      const shown = (key: string): void => {
        const keys = timelineKeysNow(routes)
        if (Predicate.isNotUndefined(keys)) keys.shown(key)
      }
      handBack = (key) => {
        Option.match(Option.filter(routes.valueOf(key), isValue), {
          onNone: constVoid,
          onSome: (value) => {
            put({ [key]: value })
            shown(key)
          },
        })
      }
      // Every routed key nothing owns, with, before anything's committed, the values the Override
      // stack's keys start from, so a held start (a `when` gate) keeps showing them.
      const first = Rec.filter(routes.values(), (_, key) => Bool.not(owned(key)))
      if (hasKeys(first)) {
        put({ ...Values.pick(snapshot.values, now.resolved()), ...first })
        Arr.forEach(Rec.keys(first), shown)
      }
      return {
        change: (key, value) => {
          if (Bool.or(owned(key), Bool.not(isValue(value)))) return
          put({ [key]: value as number | string })
          shown(key)
        },
        removed: (key) => {
          if (Predicate.isNotUndefined(timelineKeys)) timelineKeys.taken(key)
          if (owned(key)) return
          delete snapshot.values[key]
          delete snapshot.velocities[key]
          if (Predicate.isNotUndefined(presence)) delete presence.snapshot.current[key]
          // Gone from `style`: the Subject's own value comes back, or none, its Environment's default now.
          const restore = Option.match(ownValues.styleValueOf(UndefinedOr.match(styleNow, { onUndefined: constUndefined, onDefined: (style) => style() }), key), {
            onNone: () => "",
            onSome: String,
          })
          gate.release(id, [key], { [key]: restore })
        },
      }
    })
  }

  const dispose = (): void => {
    // Unmounted, it lands in no Controls change (#433).
    leaveChange()
    if (Predicate.isNotUndefined(live)) live.stop()
    if (Predicate.isNotUndefined(timelineKeys)) timelineKeys.dispose()
    // The legs end normally first, so closing the Scope has nothing left to interrupt. A Transition
    // end waiting or due writes nothing (#508).
    if (Predicate.isNotUndefined(waiting)) waiting.dispose()
    // Each leg not landed ends as a Retarget ends one (#542): by its token, and interrupted if its
    // token didn't reach it. Nothing else ends them before the provider does.
    owners.forEach((running) => {
      if (Predicate.isUndefined(running)) return
      if (!running.done) endLeg(running)
    })
    // Its Batch member's groups go back to the Batch (#665's PR 4).
    if (Predicate.isNotUndefined(memberHold)) memberHold.dispose()
  }

  // A child back under its key (#286): its values and velocities from where the leaver is drawn, a
  // projected Subject's own translate among them (#363). Drawn at the end of the task, so nothing
  // draws the Subject at its `initial` first: not in the mount effect it's called in, where the
  // first commit's Starting-style switch would flush Solid 2 inside an effect.
  const seed = (from: PresenceRecord.PresenceSeed): void => {
    const values = from.values
    Object.assign(snapshot.values, values)
    snapshot.velocities = { ...snapshot.velocities, ...from.velocities }
    // Drawn now, by the leaver (#464).
    const now = snapshot.now()
    Arr.forEach(Rec.keys(from.velocities), (key) => {
      snapshot.drawnAt[key] = now
    })
    if (Predicate.isNotUndefined(presence)) Object.assign(presence.snapshot.current, values)
    Arr.forEach(Rec.keys(values), (key) => {
      driven.set(key, values[key])
    })
    queueMicrotask(() => gate.flushPass(() => gate.write(id, values)))
  }

  // **Animation controls**' `stop` (#433): every running leg ends where it is, its keys given up, so
  // the next Retarget starts them from where they're drawn.
  const stop = (): void => {
    owners.forEach((running) => {
      if (Predicate.isUndefined(running)) return
      forget(running)
      if (Bool.not(running.done)) endLeg(running)
    })
    turnBack()
  }

  return { retarget, follow, dispose, seed, host, stop, snapshot, readsBack: links.readsBack }
}

/**
 * `sink` with an `onCommit` that calls the config's current `onUpdate` (#233), when the config had
 * one at mount; `sink` as it is otherwise. `config` reads it untracked.
 */
export const withOnUpdate = (sink: FlushGate.Sink, atMount: Config.SpineConfig["onUpdate"], config: () => Config.SpineConfig): FlushGate.Sink => {
  // Per Subject at mount: most have none, and pay a check.
  if (Predicate.isUndefined(atMount)) return sink
  return {
    ...sink,
    onCommit: (latest) => {
      const onUpdate = config().onUpdate
      if (Predicate.isNotUndefined(onUpdate)) onUpdate(latest as Readonly<Record<string, number | string>>)
    },
  }
}

/**
 * A Retarget's note of the keys it started from their Base value, or returned to it (ADR-0022): run at
 * the head of its first leg, cold path (no fiber of its own: forking one per Subject cost 10-20 µs each
 * at a 1000-Subject mount).
 */
export const baseLog = (id: string, started: Record<string, string>, returns: ReadonlyArray<readonly [string, BaseValue.BaseSource]>): Effect.Effect<void> =>
  Effect.logDebug("wardic.base: a key with no value started from, or returned to, its Base value (ADR-0022)").pipe(
    Effect.annotateLogs({ id, started, returned: Object.fromEntries(returns) }),
  )

/** The keys a Retarget returns to a Live value that's a number: each one's return follows it (#130). */
const followingOf = (routes: LiveRoutes, rest: Values.Values, returning: ReadonlyMap<string, BaseValue.BaseSource>): ReadonlyArray<string> =>
  Arr.filter(Rec.keys(rest), (key) => Bool.and(returning.get(key) === "style", Bool.and(routes.isLive(key), Predicate.isNumber(rest[key]))))

/** Where `key`'s Live value is now, a number; where it last was when it's none (#130). */
const liveTargetOf = (ownValues: OwnValues.Shape, routes: LiveRoutes, key: string, start: number): (() => number) => {
  let last = start
  return () => {
    const now = Option.flatMap(routes.valueOf(key), (raw) => ownValues.valueLike(raw, last))
    if (Option.isSome(now)) last = now.value as number
    return last
  }
}

/** Whether a value is one a Subject can take: a number or a string. */
const isValue = (value: unknown): value is number | string => Bool.or(Predicate.isNumber(value), Predicate.isString(value))

/** A provider runtime's `AtomRegistry`, read on first need: a Subject with no Atom never reads it. */
export const registryOf = (runtime: WardicServices.Runner<WardicServices.WardicServices>): (() => AtomRegistry.AtomRegistry) => {
  let registry: AtomRegistry.AtomRegistry | undefined
  return () => {
    if (Predicate.isUndefined(registry)) registry = runtime.runSync(AtomRegistry.AtomRegistry)
    return registry
  }
}

/** Whether a config makes its Subject a layout node: `layout` (or a mode), or a `layoutId`. */
export const isLayoutNode = (c: Config.SpineConfig): boolean =>
  Bool.or(Bool.and(Predicate.isNotUndefined(c.layout), c.layout !== false), Predicate.isNotUndefined(c.layoutId))

/** A mount animation's template field (#443): left out with none, as its key reads it. */
export const templateField = (template: Config.SpineConfig["transformTemplate"]): { readonly template?: Config.SpineConfig["transformTemplate"] } =>
  UndefinedOr.match(template, { onUndefined: () => ({}), onDefined: (t) => ({ template: t }) })

