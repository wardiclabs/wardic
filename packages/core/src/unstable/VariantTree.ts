/**
 * The rules of a Subject's place in variant orchestration (ADR-0007, #50), on every binding: the
 * names a Subject hands its children and inherits from its parent, the values it starts from, and
 * what a server render builds. Each binding's variant node runs the orchestration over them, with its
 * own reactivity.
 *
 * Motion's rule (CONTEXT.md, **Variant child**):
 * - A Subject that names its own variants, a name on any variant prop (`initial`, `animate`, the
 *   `while*` gestures, `exit`; #618), hands its children its `initial` and `animate` names, and an
 *   `initial={false}` with them (#134). Any other passes its parent's through, unless it sets
 *   `inherit={false}`, which passes none.
 * - A **Variant child** (`variants`, no names of its own, `inherit` not `false`) inherits its
 *   ancestor's names and default transition, takes a stagger slot among the ancestor's variant
 *   children, and counts for the ancestor's `when`.
 * - A Subject with variants of its own (`variants`, or a name) is what its Variant children
 *   join: it owns their registry, their stagger and their `when`. Any other Subject passes its
 *   parent's context through, so a Variant child joins its nearest such ancestor; it renders no
 *   Provider unless it sets `inherit={false}` ({@link changesContext}).
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `variant-tree.ts`, moved for the spine to read an
// Subject's place in variant orchestration in core.
import * as Stagger from "../Stagger.ts"
import type * as Values from "../Values.ts"
import * as Report from "./Report.ts"
import * as Stops from "./Stops.ts"
import type * as WardicServices from "./WardicServices.ts"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { constTrue, constUndefined, identity } from "effect/Function"
import type * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import * as AnimationControls from "./AnimationControls.ts"
import type * as Config from "./Config.ts"
import type * as Reactivity from "./Reactivity.ts"
import * as VariantTarget from "./VariantTarget.ts"

/**
 * The handle a child receives from {@link WardicVariantContextValue.register}
 * when it mounts under a `ward.Provider` (ADR-0007, step 21b).
 *
 * - `index` / `total` — the child's SNAPSHOT position + sibling count for the
 *   CURRENT transition. The Provider rewrites these only at the trigger (the
 *   parent variant changing), never mid-transition; the child reads them to feed
 *   core `stagger(amount, { from })(index, total)`.
 * - `setSettled` — the child reports its own settle state (true when its spine
 *   settles, false while animating), feeding the parent's `allChildrenSettled`.
 * - `dispose` — removes this record from the registry on unmount.
 */
export interface WardicChildRegistration {
  readonly index: Reactivity.Accessor<number>
  readonly total: Reactivity.Accessor<number>
  readonly setSettled: (settled: boolean) => void
  /**
   * The child's keys of one of a list's names settled, or moving again (#297's PR 2): for that name's
   * own `afterChildren`. Optional: left out, nothing per name.
   */
  readonly setSettledFor?: (name: string, settled: boolean) => void
  readonly dispose: () => void
}

/**
 * A list's names orchestrated each on their own (#297's PR 2, Motion's `animateVariant` a name): whether
 * a name's keys may start (its provider's `beforeChildren` for that name, and its own `afterChildren`),
 * and what a spine tells as a list's names start moving and settle. Read by polling: a group waiting
 * on a name's gate reads it each tick.
 */
export interface NameOrchestration {
  readonly mayStart: (name: string) => boolean
  readonly moving: (names: ReadonlyArray<string>) => void
  readonly settled: (names: ReadonlyArray<string>) => void
}

/** The resolved stagger config the Provider exposes to its children. */
export interface WardicStaggerConfig {
  /** Seconds between siblings (core `stagger` amount). */
  readonly amount: number
  /** Fixed offset added to every child's computed delay, or a function that decides it whole (#436). */
  readonly delayChildren: number | Config.WardicStagger
  /** Origin the stagger distance grows outward from (core option). */
  readonly from: Stagger.Origin
  /** `1` forward (index = position), `-1` reverses the effective index. */
  readonly direction: 1 | -1
}

/**
 * The value carried down the tree by its binding's variant context.
 *
 * - `variant` — the parent instance's CURRENT variant NAME (reactive). It is
 *   `undefined` when the parent's resolved `animate` is a `Values` map rather
 *   than a name (propagation is by name only — a values map has no name to
 *   inherit).
 * - `initial` — the parent's `initial` NAME, or `false`, read once (#50, #134).
 *
 * Every Ward's Subject provides one (#50): its own if it has variants of its own, else its
 * parent's, passed through (`variant-node.ts`).
 * - `transition` — the parent's transition, inherited as the DEFAULT for
 *   children that supply no local `transition`.
 *
 * Designed to extend without breaking: 21b adds optional `registry` / `stagger`
 * / `when` members; readers consume only the fields they know.
 */
/**
 * A gesture layer, in Motion's priority, lowest first: `whileInView` … `whileDrag`, with Wardic's
 * `whileFocusWithin` just under `whileFocus`, a focus on the Subject itself the closer one.
 */
// #291; #1110: focus within.
export type GestureLayer = "inView" | "focusedWithin" | "focused" | "hovered" | "pressed" | "dragged"

/** The gesture layers in that priority, lowest first. */
export const GESTURE_LAYERS: ReadonlyArray<GestureLayer> = ["inView", "focusedWithin", "focused", "hovered", "pressed", "dragged"]

/** The variant names a Subject hands its Variant children for its active gestures (#291): a name or a list each (#297). */
export type GestureNames = Readonly<Partial<Record<GestureLayer, Config.WardicVariantLabels | undefined>>>

/** No gesture on: what a Subject with none active hands down. */
export const NO_GESTURE_NAMES: GestureNames = {}

/** Two {@link GestureNames} the same: the same names for each gesture, a list name by name (#297). */
export const sameGestureNames = (a: GestureNames, b: GestureNames): boolean =>
  GESTURE_LAYERS.every((layer) => VariantTarget.sameLabels(a[layer], b[layer]))

/** Whether each gesture is on (#291): a spine's, bound to its variant node. */
export type GestureStates = Readonly<Record<GestureLayer, boolean>>

/** No gesture on. */
export const NO_GESTURE_STATES: GestureStates = { inView: false, focusedWithin: false, focused: false, hovered: false, pressed: false, dragged: false }

/**
 * What a Subject hands its Variant children for its gestures (#291, Motion's `setActive` and variant
 * context): whether each is on (its own, or its own provider's), and each one's label (its own
 * `while*`, if a name, else the one it took). A Variant child's gesture is on while its provider's is.
 */
export interface GestureHandDown {
  readonly on: GestureStates
  readonly names: GestureNames
}

/** Nothing on, no labels: what a Subject hands down with no provider and no gesture. */
export const NO_HAND_DOWN: GestureHandDown = { on: NO_GESTURE_STATES, names: NO_GESTURE_NAMES }

/** Two hand-downs the same: each gesture on alike, with the same label. */
export const sameHandDown = (a: GestureHandDown, b: GestureHandDown): boolean =>
  GESTURE_LAYERS.every((layer) => Bool.and(a.on[layer] === b.on[layer], VariantTarget.sameLabels(a.names[layer], b.names[layer])))

/** What a context hands down, nothing without a context or its gestures. */
export const handDownFrom = (context: WardicVariantContextValue | undefined): GestureHandDown => {
  // Per Retarget, per Subject: guards, nothing made (most Subjects have no provider).
  if (Predicate.isUndefined(context)) return NO_HAND_DOWN
  const gestures = context.gestures
  if (Predicate.isUndefined(gestures)) return NO_HAND_DOWN
  return gestures()
}

/** The gesture props a variant node reads (#291). */
export interface GestureConfig {
  readonly whileInView?: object | Config.WardicVariantLabels | undefined
  readonly whileFocusWithin?: object | Config.WardicVariantLabels | undefined
  readonly whileFocus?: object | Config.WardicVariantLabels | undefined
  readonly whileHover?: object | Config.WardicVariantLabels | undefined
  readonly whileTap?: object | Config.WardicVariantLabels | undefined
  readonly whileDrag?: object | Config.WardicVariantLabels | undefined
}

/** Each gesture on: its own, or its provider's. */
export const gesturesOn = (own: GestureStates, above: GestureStates): GestureStates => ({
  inView: Bool.or(own.inView, above.inView),
  focusedWithin: Bool.or(own.focusedWithin, above.focusedWithin),
  focused: Bool.or(own.focused, above.focused),
  hovered: Bool.or(own.hovered, above.hovered),
  pressed: Bool.or(own.pressed, above.pressed),
  dragged: Bool.or(own.dragged, above.dragged),
})

/** A gesture's label (#291): its own `while*`, if a name or a list (#297); with none of its own, the one it took. */
const labelOf = (own: object | Config.WardicVariantLabels | undefined, inherited: Config.WardicVariantLabels | undefined): Config.WardicVariantLabels | undefined => {
  if (Predicate.isNotUndefined(own)) return nameOf(own)
  return inherited
}

/** What a Subject hands down (#291), from its config, its own states, and what it takes. */
export const handDownOf = (config: GestureConfig, own: GestureStates, above: GestureHandDown): GestureHandDown => ({
  on: gesturesOn(own, above.on),
  names: {
    inView: labelOf(config.whileInView, above.names.inView),
    focusedWithin: labelOf(config.whileFocusWithin, above.names.focusedWithin),
    focused: labelOf(config.whileFocus, above.names.focused),
    hovered: labelOf(config.whileHover, above.names.hovered),
    pressed: labelOf(config.whileTap, above.names.pressed),
    dragged: labelOf(config.whileDrag, above.names.dragged),
  },
})

/** The name each gesture's layer resolves while it's on (#291): its label then; off, none. */
export const activeNamesOf = (handDown: GestureHandDown): GestureNames => ({
  inView: activeName(handDown, "inView"),
  focusedWithin: activeName(handDown, "focusedWithin"),
  focused: activeName(handDown, "focused"),
  hovered: activeName(handDown, "hovered"),
  pressed: activeName(handDown, "pressed"),
  dragged: activeName(handDown, "dragged"),
})

/** A gesture's label while it's on. */
const activeName = (handDown: GestureHandDown, layer: GestureLayer): Config.WardicVariantLabels | undefined => {
  if (Bool.not(handDown.on[layer])) return undefined
  return handDown.names[layer]
}

/**
 * A key for a variant name and the active gestures' names: what a provider's orchestration snapshots
 * at (#291), a list's names each (#297). A **Controls change** (#433) is one too, to the same name.
 */
export const triggerKeyOf = (variant: Config.WardicVariantLabels | undefined, handDown: GestureHandDown, change: AnimationControls.ControlsChange | undefined): string =>
  [keyOfLabels(variant), ...GESTURE_LAYERS.map((layer) => keyOfLabels(activeName(handDown, layer))), UndefinedOr.match(change, { onUndefined: () => "", onDefined: (c) => `${c.serial}` })].join("|")

/**
 * The **Controls change** a provider's latest trigger came with (#433): its orchestration is that
 * change's override until a trigger without one. `previous` is the last answer.
 */
export interface ChangeAtTrigger {
  readonly change: AnimationControls.ControlsChange | undefined
  readonly key: string
  /** The change that orchestrates now: the one the latest trigger came with, or none. */
  readonly by: AnimationControls.ControlsChange | undefined
}

/** {@link ChangeAtTrigger} after a trigger `key` with `change` in effect. */
export const changeAtTrigger = (change: AnimationControls.ControlsChange | undefined, key: string, previous: ChangeAtTrigger | undefined): ChangeAtTrigger => {
  if (Predicate.isUndefined(previous)) return { change, key, by: change }
  if (change !== previous.change) return { change, key, by: change }
  if (key !== previous.key) return { change, key, by: undefined }
  return previous
}

/** Each Controls change's override as a name's orchestration (#433), made once a change. */
// Module state (#460, Q7): a cache held weakly by the object it's for, so it goes with it.
const CHANGE_CONFIGS = new WeakMap<AnimationControls.ControlsChange, NameConfig>()

/**
 * The orchestration every name of a list takes at a trigger a Controls change came with (#433): its
 * override's, or `undefined` for none (each name its own).
 */
export const changeConfigOf = (at: ChangeAtTrigger): NameConfig | undefined => {
  const by = at.by
  if (Predicate.isUndefined(by)) return undefined
  const override = by.override
  if (Predicate.isUndefined(override)) return undefined
  const known = CHANGE_CONFIGS.get(by)
  if (Predicate.isNotUndefined(known)) return known
  const made = nameConfigOf(override)
  CHANGE_CONFIGS.set(by, made)
  return made
}

/** A provider's orchestration at a trigger (#433): the override of the change it came with, else its own. */
export const orchestrationAt = (at: ChangeAtTrigger, own: () => Config.WardicTransition | undefined): Config.WardicTransition | undefined =>
  UndefinedOr.match(UndefinedOr.map(at.by, (by) => by.override), { onUndefined: own, onDefined: identity })

/** Labels as one key: a list's names apart by a character no name has in practice. */
const keyOfLabels = (labels: Config.WardicVariantLabels | undefined): string => Arr.join(VariantTarget.labelsOf(labels), "\u0001")

/** The highest-priority active gesture's name, or list (#297), if any hands one down. */
// #1124's PR 4, the tenth speed pass (Q81): worked out again at each of a variant node's ward's Retargets.
// Per Subject at mount (#540): statements.
export const topGestureName = (names: GestureNames): Config.WardicVariantLabels | undefined => {
  if (Predicate.isNotUndefined(names.dragged)) return names.dragged
  if (Predicate.isNotUndefined(names.pressed)) return names.pressed
  if (Predicate.isNotUndefined(names.hovered)) return names.hovered
  if (Predicate.isNotUndefined(names.focused)) return names.focused
  if (Predicate.isNotUndefined(names.focusedWithin)) return names.focusedWithin
  return names.inView
}

/**
 * What a variant parent hands its children: `variant()`, its current name or names; `initial`;
 * `transition()`; `when()` and its stagger; and the registration its children make, in mount order,
 * for that orchestration.
 *
 * @see https://wardic.dev/reference/solid/advanced/variant-context
 */
export interface WardicVariantContextValue {
  /** The parent's current variant NAME, or list of names, reactive (undefined if it's a values map). */
  readonly variant: Reactivity.Accessor<Config.WardicVariantLabels | undefined>
  /**
   * The parent's `initial` variant NAME, or `false`, read once (undefined if it's a values map or
   * absent): a Variant child with no `initial` of its own starts from it, or, for `false`,
   * at its `animate` (Motion's `getCurrentTreeVariants`).
   */
  readonly initial: Config.WardicVariantLabels | false | undefined
  /** The parent's transition, inherited as the default for children. */
  readonly transition: Reactivity.Accessor<Config.WardicTransition | undefined>
  /**
   * What the parent hands down for its gestures (Motion's): whether each is on, and its label.
   * A Variant child's gesture is on while the parent's is, on its own `while*`, else that label.
   * Optional: left out, nothing.
   */
  readonly gestures?: Reactivity.Accessor<GestureHandDown>
  /**
   * Register this child with the parent's ordered registry (call on mount).
   * Returns the child's reactive snapshot index/total + a settle reporter +
   * a disposer. Children register in mount order; the parent snapshots that
   * order at each change it hands down.
   */
  // ADR-0007: snapshot at trigger.
  readonly register: () => WardicChildRegistration
  /**
   * The parent's resolved stagger config (from `config.transition`): amount =
   * `staggerChildren`, plus `delayChildren` / `from` / `direction`.
   */
  readonly stagger: Reactivity.Accessor<WardicStaggerConfig>
  /**
   * The parent's stagger config for one of its names (Motion's `animateVariant` a name): that
   * name's own transition's, else the parent's `transition`. A Variant child's keys of that name take
   * their delay from it. `undefined` asks for `stagger`. Optional: left out, `stagger` for all.
   */
  readonly staggerFor?: (name: string | undefined) => WardicStaggerConfig
  /**
   * For a list: whether a Variant child's keys of `name` may start, that name's own
   * `beforeChildren`: true unless it has one and this Subject's keys of that name haven't settled
   * since its list last changed. Optional: left out, always.
   */
  readonly mayStartFor?: (name: string) => boolean
  /**
   * Whether the parent is leaving now: a Variant child that takes its names leaves with it, and under
   * reduced motion holds its Positional keys as the parent's own leave does. Optional: left out, never.
   */
  // #1108, ADR-0029 *Amendment (#1108)*: a hook ward's follower.
  readonly leaving?: (() => boolean) | undefined
  /** The parent's `when` mode, or `undefined` (default concurrent); a list's names have each their own. */
  readonly when: Reactivity.Accessor<"beforeChildren" | "afterChildren" | undefined>
  /**
   * Whether children may START their inherited-variant Retarget yet. True
   * immediately UNLESS `when === "beforeChildren"`, in which case it flips true
   * once the parent's own variant animation settles.
   */
  readonly childrenMayStart: Reactivity.Accessor<boolean>
  /** Whether EVERY Variant child has reported its spine as settled. */
  readonly allChildrenSettled: Reactivity.Accessor<boolean>
  /**
   * The **Controls change** in effect: its own controls' latest, else the one it inherits. A
   * Variant child joins it, and runs its first Retarget for it on its override. Optional: none.
   */
  readonly change?: Reactivity.Accessor<AnimationControls.ControlsChange | undefined>
  /**
   * During a server render, the parent's Appear group: its Variant
   * children join it in render order, for their stagger and `when` before hydration. Opaque here:
   * the server's Appear entry writes it and reads it, and the variant tree passes it on.
   */
  // #672 (PR4-Q4): `unknown`, so the variant tree names none of the server sampler's types.
  readonly appearGroup?: unknown
}

/** The part of a Subject's config its place in variant orchestration reads. */
export interface VariantConfig extends GestureConfig {
  readonly initial?: object | Config.WardicVariantLabels | false | undefined
  readonly animate?: object | Config.WardicVariantLabels | undefined
  readonly exit?: object | Config.WardicVariantLabels | undefined
  readonly variants?: object | undefined
  readonly inherit?: boolean | undefined
  readonly transition?: Config.WardicTransition | undefined
  /** What its dynamic variants resolve with (#277). */
  readonly custom?: unknown
  /**
   * Whether its `animate` is **Animation controls**' (#433): it names its own variants whatever its
   * entry is, as Motion's `isControllingVariants`, so it hands down the names its controls set.
   */
  readonly controlled?: boolean | undefined
  /**
   * Whether it's a **Variant child** by its own word (probe: hooks-first, the gap grill's Q26): one
   * that names gesture variants of its own is one all the same, joining its nearest ancestor with
   * variants and handing its own gesture names down with the ones it takes. Left out, Motion's rule
   * alone decides, as today.
   */
  readonly variantChild?: boolean | undefined
}

/** An `initial` a Subject hands its children: a variant name or list (#297), `false` (#134), or `undefined` for a values map or nothing. */
export const initialNameOf = (entry: object | Config.WardicVariantLabels | false | undefined): Config.WardicVariantLabels | false | undefined =>
  Bool.match(entry === false, { onTrue: () => false as const, onFalse: () => nameOf(entry as object | Config.WardicVariantLabels | undefined) })

/** A variant name or a list of names (#297), or `undefined` for a values map or nothing. */
// Per Subject at mount (#540): statements.
export const nameOf = (entry: object | Config.WardicVariantLabels | undefined): Config.WardicVariantLabels | undefined => {
  if (VariantTarget.isLabels(entry)) return entry as Config.WardicVariantLabels
  return undefined
}

/**
 * Whether `config` names its own variants: any of its variant props, `initial`, `animate`, the five
 * `while*` and `exit`, is a name or a list, or its `animate` is **Animation controls** (#433), as given
 * or as its binding marks the config it reads (Motion's `isControllingVariants`, `isVariantLabel`).
 */
// #618 (decision 8): Motion's `variantProps` (motion-dom 14.6 render/utils/variant-props.mjs); only
// `initial` and `animate` counted before. Statements, not a loop over the keys: it's read per change.
// #1124's PR 4, the tenth speed pass (Q81): a variant node works it out again at each of its ward's Retargets, as
// its `animate` changes, and a ward's config reads a key across its runes at each read: `animate` read once, where
// it was read twice.
// Per Subject at mount (#540): statements.
export const namesOwnVariants = (config: VariantConfig): boolean => {
  if (config.controlled === true) return true
  const animate = config.animate
  return (
    AnimationControls.isAnimationControls(animate) ||
    VariantTarget.isLabels(config.initial) ||
    VariantTarget.isLabels(animate) ||
    VariantTarget.isLabels(config.whileInView) ||
    VariantTarget.isLabels(config.whileFocusWithin) ||
    VariantTarget.isLabels(config.whileFocus) ||
    VariantTarget.isLabels(config.whileHover) ||
    VariantTarget.isLabels(config.whileTap) ||
    VariantTarget.isLabels(config.whileDrag) ||
    VariantTarget.isLabels(config.exit)
  )
}

/** Whether a Subject has variants of its own, so Variant children join it (Motion's `isVariantNode`). */
export const hasOwnVariants = (config: VariantConfig): boolean =>
  Predicate.isNotUndefined(config.variants) || namesOwnVariants(config)

/**
 * Whether a Subject changes what its children read, so it renders its variant context's
 * Provider (#50): it has variants of its own, or it sets `inherit={false}`. Any other Subject hands
 * its children its parent's context as it is, so it renders none. Decided once, at setup, from the
 * same props on a server and on the client, so the nesting never changes after mount.
 */
export const changesContext = (config: VariantConfig): boolean => hasOwnVariants(config) || config.inherit === false

/**
 * The **Controls change** in effect for a Subject (#433): its own controls', else the one the context
 * it inherits from is in, else none. Per mount, for every Subject (#460): guards, nothing built.
 */
export const controlsChangeOf = (
  controls: Reactivity.Accessor<AnimationControls.ControlsChange | undefined> | undefined,
  inherited: WardicVariantContextValue | undefined,
): Reactivity.Accessor<AnimationControls.ControlsChange | undefined> => {
  if (Predicate.isNotUndefined(controls)) return controls
  if (Predicate.isUndefined(inherited)) return constUndefined
  const change = inherited.change
  if (Predicate.isUndefined(change)) return constUndefined
  return change
}

/** Whether a Subject is a **Variant child** (CONTEXT.md): by Motion's rule, or by its own word ({@link VariantConfig.variantChild}). */
export const isVariantChild = (config: VariantConfig): boolean =>
  Predicate.isNotUndefined(config.variants) && (config.variantChild === true || !namesOwnVariants(config)) && config.inherit !== false

/** The context a Subject inherits names and its default transition from: its parent's, for a Variant child. */
export const inheritedContext = (
  config: VariantConfig,
  parent: WardicVariantContextValue | undefined,
): WardicVariantContextValue | undefined => {
  // Per Subject at mount (#540): statements.
  if (isVariantChild(config)) return parent
  return undefined
}

/**
 * The `initial` a Subject's Starting style resolves: its own, else the `initial` name (or `false`) of
 * the context it inherits from (#50, #134). Read once, as every `initial` is.
 */
export const initialOf = (
  config: VariantConfig,
  inherited: WardicVariantContextValue | undefined,
): object | Config.WardicVariantLabels | false | undefined =>
  UndefinedOr.match(config.initial, {
    onDefined: (initial) => initial,
    onUndefined: () => UndefinedOr.match(inherited, { onUndefined: constUndefined, onDefined: (context) => context.initial }),
  })

/** The `animate` a Subject starts at with `initial={false}`: its own, else the name its context hands down (#134). Read once, untracked. */
const animateOf = (
  config: VariantConfig,
  inherited: WardicVariantContextValue | undefined,
  untrack: Reactivity.Reactivity["untrack"],
): object | Config.WardicVariantLabels | undefined =>
  UndefinedOr.match(config.animate, {
    onDefined: (animate) => animate,
    onUndefined: () => UndefinedOr.match(inherited, { onUndefined: constUndefined, onDefined: (context) => untrack(context.variant) }),
  })

/**
 * Whether a Subject starts at its `animate`, with nothing animating at mount (#134, Motion's
 * `isInitialAnimationBlocked`): its `initial` (own or inherited) is `false`, or it renders with an
 * `<AnimatePresence initial={false}>`'s first render (`presenceBlocks`).
 */
export const startsAtAnimate = (
  config: VariantConfig,
  inherited: WardicVariantContextValue | undefined,
  presenceBlocks: boolean,
): boolean => presenceBlocks || initialOf(config, inherited) === false

/**
 * Whether a Subject's mount tells nothing (#448, Motion's `animation-state.ts`): it
 * {@link startsAtAnimate}, or its `initial` (own, else inherited) is the same name, list or values map
 * as its `animate` (own, else inherited). Its first Retarget, landing with nothing to animate, is told
 * to no one. Read once, untracked.
 */
export const startsQuiet = (
  config: VariantConfig,
  inherited: WardicVariantContextValue | undefined,
  presenceBlocks: boolean,
  untrack: Reactivity.Reactivity["untrack"],
): boolean => {
  if (startsAtAnimate(config, inherited, presenceBlocks)) return true
  const initial = initialOf(config, inherited)
  if (Predicate.isUndefined(initial)) return false
  // The same map is the same entry, as the same name or list is.
  return VariantTarget.sameLabels(initial as Config.WardicVariantLabels, animateOf(config, inherited, untrack) as Config.WardicVariantLabels)
}

/** What a Subject starts from, and the first of its variants whose resolver threw (#979). */
export interface Starting {
  readonly values: Values.Values
  readonly failure: Option.Option<VariantTarget.VariantFailure>
}

/**
 * The values a Subject starts from, its Starting style's input (ADR-0003): its `initial` (own, else
 * inherited, #50), or, when it {@link startsAtAnimate}, its `animate` (own, else inherited), as
 * Motion's `initial={false}` (#134). Read once: an inherited name is read through `untrack`.
 */
export const startingValuesOf = (
  config: VariantConfig,
  inherited: WardicVariantContextValue | undefined,
  presenceBlocks: boolean,
  untrack: Reactivity.Reactivity["untrack"],
): Values.Values => startingValuesFrom(config, inherited, presenceBlocks, untrack, VariantTarget.startingVariantsOf(config.variants, config.custom).variants)

/**
 * {@link startingValuesOf}, with what a resolver among the Subject's variants threw: its entry gives no
 * values, and the Subject starts at the rest (#979).
 */
export const startingOf = (
  config: VariantConfig,
  inherited: WardicVariantContextValue | undefined,
  presenceBlocks: boolean,
  untrack: Reactivity.Reactivity["untrack"],
): Starting => {
  const variants = VariantTarget.startingVariantsOf(config.variants, config.custom)
  return { values: startingValuesFrom(config, inherited, presenceBlocks, untrack, variants.variants), failure: variants.failure }
}

/**
 * {@link startingValuesOf} from its variants already resolved to values (`VariantTarget.startingVariantsOf`):
 * what a Subject's start reads, which reads their failure too.
 */
export const startingValuesFrom = (
  config: VariantConfig,
  inherited: WardicVariantContextValue | undefined,
  presenceBlocks: boolean,
  untrack: Reactivity.Reactivity["untrack"],
  variants: object | undefined,
): Values.Values => {
  const atAnimate = startsAtAnimate(config, inherited, presenceBlocks)
  const animate = animateOf(config, inherited, untrack)
  const initial = initialOf(config, inherited)
  // Per Subject at mount (#540): statements. Starting at `animate` resolves as `initial={false}`,
  // and its first target is `animate`.
  let from = initial
  let first = initial
  if (atAnimate) {
    from = false
    first = animate
  }
  // Dynamic variants resolved first (#277): `@wardic/dom`'s Starting style reads values maps only.
  const values = Stops.resolveInitial({
    initial: from,
    animate,
    variants: variants as Readonly<Record<string, object | undefined>> | undefined,
  })
  // The first target's Transition end (#428, Motion's `makeLatestValues`): set at once, so a server
  // renders it, and a hydration finds it.
  if (Predicate.isUndefined(first) || first === false) return values
  const end = VariantTarget.resolveTarget(first as VariantTarget.Entry, config.variants as Config.WardicVariants | undefined, config.custom, VariantTarget.NO_VARIANT_STATE).transitionEnd
  if (Predicate.isUndefined(end)) return values
  return { ...values, ...end }
}

/**
 * A name a Subject hands its children (Motion's `getCurrentTreeVariants`): `own` if it names its own
 * variants, else `fromParent` unless it sets `inherit={false}`.
 */
export const handedDown = <A extends Config.WardicVariantLabels | false>(config: VariantConfig, own: () => A | undefined, fromParent: () => A | undefined): A | undefined =>
  Bool.match(namesOwnVariants(config), {
    onTrue: own,
    onFalse: () => Bool.match(config.inherit === false, { onTrue: constUndefined, onFalse: fromParent }),
  })

/** A Subject's own transition, else the one it inherits. */
export const ownOrInherited = (own: Config.WardicTransition | undefined, inherited: WardicVariantContextValue | undefined): Config.WardicTransition | undefined =>
  UndefinedOr.match(own, { onUndefined: () => UndefinedOr.map(inherited, (context) => context.transition()), onDefined: identity })

/** The stagger config a Subject's `transition` gives its Variant children. */
export const staggerOf = (transition: Config.WardicTransition | undefined): WardicStaggerConfig =>
  UndefinedOr.match(transition, { onUndefined: () => staggerWith({}), onDefined: staggerWith })

/** A context's stagger config for one of its names (#297): its `staggerFor`'s, else its whole orchestration's. */
export const staggerOfName = (context: WardicVariantContextValue, name: string | undefined): WardicStaggerConfig => {
  const of = context.staggerFor
  if (Predicate.isUndefined(of)) return context.stagger()
  return of(name)
}

/** Whether a context lets a Variant child's keys of a list's name start (#297's PR 2): its `mayStartFor`, else always. */
export const mayStartOf = (context: WardicVariantContextValue, name: string): boolean => {
  const of = context.mayStartFor
  if (Predicate.isUndefined(of)) return true
  return of(name)
}

/** A child's place in a stagger, turned by its `staggerDirection`: `-1` counts from the last. */
export const directed = (index: number, total: number, direction: 1 | -1): number => {
  if (direction === -1) return total - 1 - index
  return index
}

/**
 * Where a stagger reports a `delayChildren` function that throws: the runtime it's reported on, and whether
 * it's failing, so a run of throws is reported once. A Variant child's is its Subject's, for its life, its
 * run ended by its next clean call. A presence's exit and a server's Appear timing make one for the event,
 * `event`, whose first throw is reported whatever its other calls do.
 */
export interface DelayFailures {
  delayFailing: boolean
  readonly runtime: Pick<WardicServices.Runner<never>, "runFork">
  readonly event?: true
}

/** The runtime a server render reports on: Effect's default, as a server holds no app reporters. */
export const ON_SERVER: Pick<WardicServices.Runner<never>, "runFork"> = { runFork: (effect) => Effect.runFork(effect) }

/** One exit's or one render's {@link DelayFailures}, reported on `runtime` at its first throw. */
export const eventDelayFailuresOf = (runtime: Pick<WardicServices.Runner<never>, "runFork">): DelayFailures => ({ delayFailing: false, runtime, event: true })

/**
 * A child's delay in a stagger (ADR-0007): its `delayChildren` plus its place from the origin, turned
 * by its `staggerDirection`. A function `delayChildren` (#436, Motion's `calcChildStagger`) decides it
 * whole, from the child's index and the count; one that throws gives the child no delay, reported on
 * `failures` (on Effect's default runtime with none) at the first throw of a run of them. Every stagger,
 * a Variant child's, a presence's exit's and a server's Appear timing, is placed by it.
 */
export const childDelayOf = (s: WardicStaggerConfig, index: number, total: number, failures: DelayFailures | undefined): number => {
  if (Predicate.isFunction(s.delayChildren)) return calledDelayOf(s.delayChildren, index, total, failures)
  return s.delayChildren + Stagger.make(s.amount, { from: s.from })(directed(index, total, s.direction), total)
}

// #979 (ADR-0074, row 43, found by group H's probe): a `delayChildren` function is the app's, called at each
// child's Retarget, exit and Appear timing with no try. A throw halted Solid 2, came out of Solid 1's
// setter, and skipped Foldkit's later watches at a patch.
const DELAY_FAILED = "wardic.stagger: a delayChildren function failed"

/** `delayChildren` called for a child, a throw its child's: no delay, reported once a run on `failures`. */
// A child's run is its Subject's, whatever name it's staggered under: a parent's own transition staggers
// every name with one function, so a run kept by name would report it again for each. (The review's: a
// child staggered under two names at once, one function throwing and one not, is reported at each change.)
const calledDelayOf = (delayChildren: Config.WardicStagger, index: number, total: number, failures: DelayFailures | undefined): number => {
  try {
    const delay = delayChildren(index, total)
    if (Predicate.isNotUndefined(failures) && failures.delayFailing && failures.event !== true) failures.delayFailing = false
    return delay
  } catch (defect) {
    if (Predicate.isUndefined(failures)) {
      Report.callbackFailedOn(undefined, DELAY_FAILED, Cause.die(defect), { index })
      return 0
    }
    if (!failures.delayFailing) failures.runtime.runFork(Report.callbackFailed(DELAY_FAILED, Cause.die(defect)).pipe(Effect.annotateLogs({ index })))
    failures.delayFailing = true
    return 0
  }
}

/** A name's orchestration (#297): its stagger config, and its own `when`, from its own transition, else the Subject's. */
export interface NameConfig {
  readonly stagger: WardicStaggerConfig
  readonly when: "beforeChildren" | "afterChildren" | undefined
}

/** A {@link NameConfig} from the transition a name orchestrates on. */
export const nameConfigOf = (transition: Config.WardicTransition | undefined): NameConfig => ({
  stagger: staggerOf(transition),
  when: UndefinedOr.map(transition, (t) => t.when),
})

/** The stagger config of a transition's stagger keys, each defaulted. */
export const staggerWith = ({ staggerChildren = 0, delayChildren = 0, from = "first", staggerDirection = 1 }: Config.WardicTransition): WardicStaggerConfig => ({
  amount: staggerChildren,
  delayChildren,
  from,
  direction: staggerDirection,
})

/**
 * Two stagger configs the same field by field: a memo of one holds while its orchestration changes to
 * a transition with the same stagger (#460: a Variant child with no `press` variant, its parent
 * pressed, made a new, equal config at each press and release, `UNSTABLE_MEMO_OUTPUT`).
 */
export const sameStagger = (a: WardicStaggerConfig, b: WardicStaggerConfig): boolean =>
  a.amount === b.amount && a.delayChildren === b.delayChildren && a.from === b.from && a.direction === b.direction

/** What a Subject provides when it has no variants of its own: its parent's context, unless `inherit={false}`. */
export const passedThrough = (
  config: VariantConfig,
  parent: WardicVariantContextValue | undefined,
): WardicVariantContextValue | undefined => Bool.match(config.inherit === false, { onTrue: constUndefined, onFalse: () => parent })

/**
 * Whether a Subject is leaving now: its own word, or the one of the parent whose names it takes, so a
 * Variant child leaves with the parent it follows, and a follower of a follower with theirs. Built once;
 * none where neither says.
 */
// #1108, ADR-0029 *Amendment (#1108)*: under reduced motion, a leave holds its Positional keys.
export const leavingWith = (own: (() => boolean) | undefined, parent: WardicVariantContextValue | undefined): (() => boolean) | undefined => {
  let theirs: (() => boolean) | undefined
  if (Predicate.isNotUndefined(parent)) theirs = parent.leaving
  if (Predicate.isUndefined(own)) return theirs
  if (Predicate.isUndefined(theirs)) return own
  const parents = theirs
  return () => {
    if (own()) return true
    return parents()
  }
}

/** A registration that does nothing: a server render has no orchestration to join. */
export const INERT_REGISTRATION: WardicChildRegistration = Object.freeze({
  index: () => 0,
  total: () => 1,
  setSettled: () => {},
  dispose: () => {},
})

/** A Subject's place in variant orchestration during a server render (ADR-0021). */
export interface ServerVariantNode {
  /** What its children read: the same context the client builds, with inert orchestration. */
  readonly provided: WardicVariantContextValue | undefined
  /** The context it inherits from: its parent's, for a Variant child. */
  readonly inherited: WardicVariantContextValue | undefined
}

/**
 * A binding's variant node during a server render: the same names, read once, and orchestration
 * that does nothing. No runtime, no signals.
 */
export const serverVariantNode = (config: VariantConfig, parent: WardicVariantContextValue | undefined): ServerVariantNode => {
  const inherited = inheritedContext(config, parent)
  const own = (): WardicVariantContextValue => {
    const variant = handedDown(config, () => nameOf(config.animate), () => UndefinedOr.map(parent, (p) => p.variant()))
    const transition = ownOrInherited(config.transition, inherited)
    const stagger = staggerOf(config.transition)
    return {
      variant: () => variant,
      initial: handedDown<Config.WardicVariantLabels | false>(config, () => initialNameOf(config.initial), () => UndefinedOr.map(parent, (p) => p.initial)),
      transition: () => transition,
      register: () => INERT_REGISTRATION,
      stagger: () => stagger,
      when: () => UndefinedOr.map(config.transition, (t) => t.when),
      childrenMayStart: constTrue,
      allChildrenSettled: constTrue,
    }
  }
  return {
    provided: Bool.match(hasOwnVariants(config), { onTrue: own, onFalse: () => passedThrough(config, parent) }),
    inherited,
  }
}
