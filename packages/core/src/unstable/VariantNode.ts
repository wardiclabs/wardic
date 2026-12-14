/**
 * A ward's place in variant orchestration: the context it hands its followers, its names, transition and
 * orchestration, and the registry, stagger and `when` a ward with variants of its own runs for them. The
 * rules are `VariantTree`'s; this is the node that runs them, over a binding's reactivity.
 *
 * - **Its values are memos,** read where a follower reads them: a follower reads a name handed down,
 *   its stagger slot and its leader's settle in the same pass as its leader writes them, so nothing it
 *   reads at its Retarget waits for an effect.
 * - **Stagger slots** are plain fields, taken again as the name handed down changes, in the memo that
 *   works it out: every follower reads that memo for its target, so the slots are taken before any
 *   follower's Retarget, and read there through its `extraDelay`.
 * - **`beforeChildren`** compares two values its followers read in the same pass: the name handed down
 *   now, and the one the leader last settled at, written by its spine's frames. A new name holds them
 *   until the leader settles at it.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// #1124's 3b (Q8): Solid's `variant-node.ts` (ADR-0007, #50, #209), moved over `Reactivity`'s memo and
// signal, which Solid 2's binding gives as `createMemo` and `createSignal` with the options the node had.
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constTrue, constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as AnimationControls from "./AnimationControls.ts"
import type * as Config from "./Config.ts"
import * as Reactivity from "./Reactivity.ts"
import * as Spine from "./Spine.ts"
import * as VariantTarget from "./VariantTarget.ts"
import * as VariantTree from "./VariantTree.ts"

/** A ward's place in variant orchestration. */
export interface VariantNode {
  /** What its followers read: its own context, its parent's passed through, or none. */
  readonly provided: VariantTree.WardicVariantContextValue | undefined
  /** The context its spine inherits names and its default transition from: its parent's, for a follower. */
  readonly inherited: VariantTree.WardicVariantContextValue | undefined
  /** Its stagger delay in seconds, as a follower; none for any other ward. */
  readonly extraDelay: ((name: string | undefined) => number) | undefined
  /** Whether its spine may start a Retarget: its leader's `beforeChildren` and its own `afterChildren` allow it. */
  readonly canStart: () => boolean
  /** Its spine's settle report on each frame: to its leader's registry, and to its own `beforeChildren`. */
  readonly onFrame: (done: boolean) => void
  /** Bind its spine's gesture states: the names it hands its followers follow them. Only a leader has one. */
  readonly bindGestures: ((states: Reactivity.Accessor<VariantTree.GestureStates>) => void) | undefined
  /** A list's names orchestrated each on their own: its spine's gates and per-name settles. */
  readonly names: VariantTree.NameOrchestration | undefined
  /** The names it hands its followers, from its own `animate`: none for a ward that leads none. */
  readonly handsDown: VariantTree.WardicVariantContextValue["variant"] | undefined
  /** Its end: its place in its leader's registry given up. */
  readonly dispose: () => void
}

/** What a node is made from. */
export interface Options {
  /** Its config, read where it tracks. */
  readonly config: Reactivity.Accessor<VariantTree.VariantConfig>
  /** Its config as it's made. */
  readonly at: VariantTree.VariantConfig
  /** The nearest context: its leader's, or the binding's tree's. */
  readonly parent: VariantTree.WardicVariantContextValue | undefined
  /** Its Animation controls' change in effect, where it has controls. */
  readonly controls?: Reactivity.Accessor<AnimationControls.ControlsChange | undefined> | undefined
  /** Where what it resolves is told, as it fails. */
  readonly failures?: Spine.VariantFailures | undefined
  /** Whether its ward is leaving: its followers leave with it. */
  readonly leaving?: (() => boolean) | undefined
  /**
   * Its place with the leader it joins, where its ward took it before its node was made ({@link join}):
   * its node joins with it, and registers no other.
   */
  readonly joined?: Joined | undefined
  /**
   * Whether it has an entrance: one with none, which starts where its `animate` is, hands its followers no
   * `initial` either, so they start where its `animate` names. Yes where it isn't said.
   */
  readonly enters?: boolean | undefined
  /**
   * Whether its exit may name one of its followers' variants only as it leaves, given as a function its config
   * doesn't read until then: it leads them from now, as one that names its own does, and hands them the name then.
   */
  readonly namesAsItLeaves?: boolean | undefined
}

/** A follower's place with the leader it joins: the leader's context, and its registration there. */
export interface Joined {
  readonly context: VariantTree.WardicVariantContextValue
  readonly registration: VariantTree.WardicChildRegistration
}

/** Whether a node of `config` takes part in orchestration: it has variants, or names its own. */
const orchestrates = (config: VariantTree.VariantConfig): boolean => {
  if (Predicate.isNotUndefined(config.variants)) return true
  return VariantTree.namesOwnVariants(config)
}

/** The name a node of `config` hands its followers now: `VariantTree.handedDown`'s, its own and `parent`'s read in place. */
// #1124's PR 4, the tenth speed pass (Q81): worked out again at each of its ward's Retargets, as its `animate`
// changes, where each run made two functions, and a third for its parent's.
// Per Subject at mount (#540): statements.
const handedDownNow = (config: VariantTree.VariantConfig, parent: VariantTree.WardicVariantContextValue | undefined): Config.WardicVariantLabels | undefined => {
  if (VariantTree.namesOwnVariants(config)) return VariantTree.nameOf(config.animate)
  if (config.inherit === false) return undefined
  if (Predicate.isUndefined(parent)) return undefined
  return parent.variant()
}

/**
 * The place a ward of `config` takes with the leader it joins under `parent`, taken now: none where it
 * joins none. A ward that works its node out later takes it as it's made, so its leader counts it from its
 * first Retarget, as a node made then would have.
 */
// #1124's PR 4, Q2: a leader's followers are counted at their first slot read (ADR-0007's snapshot).
export const join = (config: VariantTree.VariantConfig, parent: VariantTree.WardicVariantContextValue | undefined): Joined | undefined => {
  // With no leader, nothing to join: its config isn't read, a key of it still loading among them.
  if (Predicate.isUndefined(parent)) return undefined
  // A Variant child alone joins, and it has variants: one with none reads none of its names (#1124's PR 4, Q63).
  if (Predicate.isUndefined(config.variants)) return undefined
  if (!orchestrates(config)) return undefined
  return UndefinedOr.map(VariantTree.inheritedContext(config, parent), (context) => ({ context, registration: context.register() }))
}

/** The orchestration a ward with variants of its own runs for its followers. */
interface OwnOrchestration {
  readonly context: VariantTree.WardicVariantContextValue
  readonly canStart: () => boolean
  readonly settled: (done: boolean) => void
  readonly bindGestures: (states: Reactivity.Accessor<VariantTree.GestureStates>) => void
  /** A list's name's own `afterChildren`: its keys wait for its followers' of that name. */
  readonly canStartFor: (name: string) => boolean
  /** Its keys of a list's names settled, or moving again. */
  readonly settledFor: (names: ReadonlyArray<string>, done: boolean) => void
}

/** A registered follower's stagger slot, as its leader's registry holds it: set at each trigger. */
interface ChildRecord {
  index: number
  total: number
  /** Each of a list's names whose keys it has settled, with the trigger it settled at. */
  readonly names: Map<string, string>
}

/** What a leader has settled at while it moves: no name. */
const MOVING: unique symbol = Symbol("wardic.moving")

/** The registry, stagger and `when` a ward with variants of its own runs for its followers, and the names it hands them. */
const ownOrchestration = (
  reactivity: Reactivity.Reactivity,
  options: Options,
  inherited: VariantTree.WardicVariantContextValue | undefined,
  change: Reactivity.Accessor<AnimationControls.ControlsChange | undefined>,
): OwnOrchestration => {
  const memo = Reactivity.memoOf(reactivity)
  const signal = Reactivity.signalOf(reactivity)
  const untrack = reactivity.untrack
  const cfg = options.config
  const config = options.at
  const parent = options.parent
  // What it resolves, told to its ward's failures: made here, as only a ward that orchestrates has one.
  const orchestrated = UndefinedOr.map(options.failures, Spine.orchestrationOf)
  // Followers in mount order (a Set keeps insertion order), snapshotted at each trigger. Kept with a count
  // of the unsettled ones rather than a signal of the records, so a follower's mount, unmount or settle
  // costs the same at 1,000 followers as at 1. The count is plain, and the signal its copy: two writes in
  // one pass each see the other's.
  const records = new Set<ChildRecord>()
  let unsettledCount = 0
  const [unsettled, setUnsettled] = signal(0)
  const countUnsettled = (by: number): void => {
    unsettledCount += by
    setUnsettled(unsettledCount)
  }

  const register = (): VariantTree.WardicChildRegistration => {
    const record: ChildRecord = { index: 0, total: 1, names: new Map() }
    // A follower starts unsettled; its spine reports each frame, so only a change counts.
    let settled = false
    records.add(record)
    countUnsettled(1)
    const setSettled = (done: boolean): void => {
      if (done === settled) return
      settled = done
      countUnsettled(Bool.match(done, { onTrue: () => -1, onFalse: () => 1 }))
    }
    const dispose = (): void => {
      if (!records.delete(record)) return
      if (!settled) countUnsettled(-1)
    }
    return {
      index: () => {
        fresh()
        return record.index
      },
      total: () => {
        fresh()
        return record.total
      },
      setSettled,
      // At this leader's trigger now: a settle from before its list changed counts for nothing.
      setSettledFor: (name, done) => {
        Bool.match(done, { onTrue: () => record.names.set(name, untrack(trigger)), onFalse: () => record.names.delete(name) })
      },
      dispose,
    }
  }

  // Snapshot-at-trigger (ADR-0007): each follower's index and total are worked out again only when this
  // leader's variant changes, so a mount, unmount or reorder mid-transition doesn't reshuffle in-flight
  // delays. Taken at the first slot read after the change: at mount the leader's name is first worked
  // out in its make, before its followers register, and they read their slots at their first Retarget.
  let stale = true
  const fresh = (): void => {
    if (!stale) return
    stale = false
    snapshotSlots()
  }
  const snapshotSlots = (): void => {
    const n = records.size
    let i = 0
    records.forEach((record) => {
      record.total = n
      record.index = i
      i++
    })
  }

  // The names handed down. `animate`'s is reactive, its change the trigger; `initial`'s is read once. A
  // list the same name by name is no change: the one before is kept.
  const variant: Reactivity.Accessor<Config.WardicVariantLabels | undefined> = memo<Config.WardicVariantLabels | undefined>(
    (previous: Config.WardicVariantLabels | undefined) => {
      const next = handedDownNow(cfg(), parent)
      if (VariantTarget.sameLabels(next, previous)) return previous
      stale = true
      return next
    },
    { equals: (a, b) => VariantTarget.sameLabels(a, b) },
  )

  // What it hands down for its gestures, whether each is on and its label: its spine's states, bound at
  // its ward's attach. Changed only when a name does, so its followers resolve again only then; a change
  // is a trigger.
  const [states, setStates] = signal<Reactivity.Accessor<VariantTree.GestureStates> | undefined>(undefined)
  const gestures: Reactivity.Accessor<VariantTree.GestureHandDown> = memo<VariantTree.GestureHandDown>(
    (previous: VariantTree.GestureHandDown | undefined) => {
      const next = VariantTree.handDownOf(cfg(), UndefinedOr.match(states(), { onUndefined: () => VariantTree.NO_GESTURE_STATES, onDefined: (on) => on() }), VariantTree.handDownFrom(inherited))
      if (Predicate.isNotUndefined(previous)) {
        if (VariantTree.sameHandDown(previous, next)) return previous
      }
      stale = true
      return next
    },
    { sync: true, equals: (a, b) => VariantTree.sameHandDown(a, b) },
  )

  // The Controls change its latest trigger came with: while it's the latest, its override is the
  // orchestration. A new one is a trigger, to the same name too: its followers' slots are taken again.
  const at: Reactivity.Accessor<VariantTree.ChangeAtTrigger> = memo<VariantTree.ChangeAtTrigger>(
    (previous: VariantTree.ChangeAtTrigger | undefined) => {
      const made = VariantTree.changeAtTrigger(change(), VariantTree.triggerKeyOf(variant(), gestures(), change()), previous)
      if (Predicate.isNotUndefined(previous)) {
        if (made.change !== previous.change) stale = true
      }
      return made
    },
    { sync: true },
  )
  // Its orchestration (Motion's): the own transition of its highest active gesture's name, else of its
  // target (the variant it names), else its `transition`; a Controls change's override at its trigger.
  // #1124's PR 4, the tenth speed pass (Q81): worked out again at each of its ward's Retargets, as its `animate`
  // changes: `VariantTree.orchestrationAt`'s, read in place, where each run made three functions.
  // Per Subject at mount (#540): statements.
  const orchestration: Reactivity.Accessor<Config.WardicTransition | undefined> = memo<Config.WardicTransition | undefined>(() => {
    const by = at().by
    if (Predicate.isNotUndefined(by)) {
      const override = by.override
      if (Predicate.isNotUndefined(override)) return override
    }
    const c = cfg()
    const name = VariantTree.topGestureName(VariantTree.activeNamesOf(gestures()))
    if (Predicate.isNotUndefined(name)) return VariantTarget.transitionOfTarget(VariantTarget.ownTransitionOf(undefined, name, c.variants, c.custom, orchestrated), c.transition)
    return VariantTarget.transitionOfTarget(VariantTarget.ownTransitionOf(c.animate, variant(), c.variants, c.custom, orchestrated), c.transition)
  })
  // What its `beforeChildren` settles at: its variant, its gestures' names, and a Controls change.
  const trigger: Reactivity.Accessor<string> = memo<string>(() => at().key)
  const stagger: Reactivity.Accessor<VariantTree.WardicStaggerConfig> = memo<VariantTree.WardicStaggerConfig>(() => VariantTree.staggerOf(orchestration()), { sync: true, equals: VariantTree.sameStagger })
  // A list's names have each their own: none for the list as a whole.
  // Read at each of its ward's Retargets, by its start's gate: statements (#1124's PR 4, the tenth speed pass, Q81).
  const when: Reactivity.Accessor<"beforeChildren" | "afterChildren" | undefined> = () => {
    if (Arr.isArray(variant())) return undefined
    const t = orchestration()
    if (Predicate.isUndefined(t)) return undefined
    return t.when
  }
  // One with no entrance hands its followers none: they start where its `animate` names, as it does.
  const own = (): Config.WardicVariantLabels | false | undefined => Bool.match(options.enters === false, { onTrue: (): false => false, onFalse: () => VariantTree.initialNameOf(config.initial) })
  const initial = VariantTree.handedDown<Config.WardicVariantLabels | false>(config, own, () => UndefinedOr.map(parent, (p) => p.initial))

  // Each name's orchestration for its followers' keys of that name (Motion's `animateVariant` a name): its
  // own transition's, else the leader's. Kept per name until what it's resolved from changes; a key from no
  // name takes the leader's whole orchestration.
  const byName: Reactivity.Accessor<Map<string, VariantTree.NameConfig>> = memo<Map<string, VariantTree.NameConfig>>(
    () => {
      const c = cfg()
      void c.variants
      void c.custom
      void c.transition
      return new Map<string, VariantTree.NameConfig>()
    },
    { sync: true },
  )
  const configOf = (name: string): VariantTree.NameConfig => {
    // A Controls change's override orchestrates every name at its trigger.
    const changed = VariantTree.changeConfigOf(untrack(at))
    if (Predicate.isNotUndefined(changed)) return changed
    const known = untrack(byName)
    const kept = known.get(name)
    if (Predicate.isNotUndefined(kept)) return kept
    const c = untrack(cfg)
    const made = untrack(() => VariantTree.nameConfigOf(VariantTarget.transitionOfTarget(VariantTarget.ownTransitionOf(undefined, name, c.variants, c.custom, orchestrated), c.transition)))
    known.set(name, made)
    return made
  }
  const staggerFor = (name: string | undefined): VariantTree.WardicStaggerConfig => {
    if (Predicate.isUndefined(name)) return untrack(stagger)
    return configOf(name).stagger
  }
  // Each of a list's names' own `when`, read by polling: the trigger each of its names' keys settled at,
  // and (in each record) its followers'. A settle at an earlier trigger counts for nothing, so nothing is
  // reset when the list changes.
  const ownNames = new Map<string, string>()
  const mayStartFor = (name: string): boolean => {
    if (configOf(name).when !== "beforeChildren") return true
    return ownNames.get(name) === untrack(trigger)
  }
  const canStartFor = (name: string): boolean => {
    if (configOf(name).when !== "afterChildren") return true
    const now = untrack(trigger)
    let all = true
    records.forEach((record) => {
      if (record.names.get(name) !== now) all = false
    })
    return all
  }
  const settledFor = (names: ReadonlyArray<string>, done: boolean): void => {
    const now = untrack(trigger)
    Arr.forEach(names, (name) => {
      Bool.match(done, { onTrue: () => ownNames.set(name, now), onFalse: () => ownNames.delete(name) })
    })
  }

  // The name this leader last settled at: `MOVING` while its own animation runs. Its spine reports every
  // frame (the per-frame path), so it's written only as it changes, through a plain copy.
  const [settledAt, setSettledAt] = signal<string | undefined | typeof MOVING>(MOVING)
  let settledLast: string | undefined | typeof MOVING = MOVING
  const settleAt = (at: string | undefined | typeof MOVING): void => {
    if (at === settledLast) return
    settledLast = at
    setSettledAt(at)
  }

  // A statement, not a `Bool.or`: what it skips it doesn't read, so it isn't a dependency.
  const childrenMayStart: Reactivity.Accessor<boolean> = () => {
    if (when() !== "beforeChildren") return true
    return settledAt() === trigger()
  }
  const allChildrenSettled: Reactivity.Accessor<boolean> = () => unsettled() === 0
  // The transition its followers default to: its own, else the one it inherits.
  const transition: Reactivity.Accessor<Config.WardicTransition | undefined> = memo<Config.WardicTransition | undefined>(() => VariantTree.ownOrInherited(cfg().transition, inherited))

  return {
    context: {
      variant,
      initial,
      transition,
      gestures,
      register,
      stagger,
      staggerFor,
      mayStartFor,
      when,
      childrenMayStart,
      allChildrenSettled,
      change,
      leaving: VariantTree.leavingWith(options.leaving, inherited),
    },
    // It holds its own start for `afterChildren` (it owns the registry, so it reads it directly).
    canStart: () => {
      if (when() !== "afterChildren") return true
      return allChildrenSettled()
    },
    settled: (done) => {
      if (done) {
        settleAt(untrack(trigger))
        return
      }
      settleAt(MOVING)
    },
    bindGestures: (on) => {
      setStates(on)
    },
    canStartFor,
    settledFor,
  }
}

/**
 * A ward's place in variant orchestration, from its config (read where it tracks, and as it's made) and
 * the nearest context: its leader's, else the binding's tree's.
 */
export const make = (reactivity: Reactivity.Reactivity, options: Options): VariantNode => {
  const config = options.at
  if (!orchestrates(config)) {
    // One whose exit may name a name only as it leaves leads from now, so its followers are there to hand it to.
    // #1124's PR 4, Q67: its exit given as a function isn't read as it's attached (Q65 (b)).
    if (options.namesAsItLeaves !== true) {
      // A place taken earlier that its config no longer joins with is given up.
      UndefinedOr.map(options.joined, ({ registration }) => registration.dispose())
      return plainNode(config, options.parent)
    }
  }
  const inherited = VariantTree.inheritedContext(config, options.parent)
  // The Controls change in effect: its own controls', else the one its leader is in.
  const change = VariantTree.controlsChangeOf(options.controls, inherited)
  // A follower registers with the leader it joins, for its stagger slot and its `when`: as its ward was made, where it took its place then.
  const joined = UndefinedOr.match(options.joined, {
    onDefined: (taken): Joined | undefined => taken,
    onUndefined: () => UndefinedOr.map(inherited, (context) => ({ context, registration: context.register() })),
  })
  // Every node that orchestrates leads: one with variants names its own, as `orchestrates` says.
  const own = ownOrchestration(reactivity, options, inherited, change)
  // The spine reports on every frame (the per-frame path): both reports are resolved here, once, so a
  // frame makes two plain calls and allocates nothing.
  const reportJoined: (done: boolean) => void = UndefinedOr.match(joined, {
    onUndefined: () => constVoid,
    onDefined: ({ registration }) => registration.setSettled,
  })
  const reportOwn = own.settled
  const failures = options.failures
  return {
    provided: own.context,
    inherited,
    extraDelay: UndefinedOr.map(joined, ({ context, registration }) => (name: string | undefined) => {
      const s = VariantTree.staggerOfName(context, name)
      const n = registration.total()
      return VariantTree.childDelayOf(s, registration.index(), n, failures)
    }),
    // Asked at each of its ward's Retargets: statements (#1124's PR 4, the tenth speed pass, Q81).
    canStart: () => {
      if (Predicate.isNotUndefined(inherited)) {
        if (!inherited.childrenMayStart()) return false
      }
      return own.canStart()
    },
    onFrame: (done) => {
      reportJoined(done)
      reportOwn(done)
    },
    bindGestures: own.bindGestures,
    names: namesOf(joined, own),
    handsDown: own.context.variant,
    dispose: UndefinedOr.match(joined, { onUndefined: () => constVoid, onDefined: ({ registration }) => registration.dispose }),
  }
}

/**
 * The node of a ward with no variants and no names of its own: it joins nothing and provides nothing, so
 * all it holds is the context it passes through. Most wards' is one: no closures a ward.
 */
const plainNode = (config: VariantTree.VariantConfig, parent: VariantTree.WardicVariantContextValue | undefined): VariantNode => {
  if (Bool.or(config.inherit === false, Predicate.isUndefined(parent))) return PLAIN_NODE
  return { ...PLAIN_NODE, provided: parent }
}
const PLAIN_NODE: VariantNode = Object.freeze({
  provided: undefined,
  inherited: undefined,
  extraDelay: undefined,
  canStart: constTrue,
  onFrame: constVoid,
  bindGestures: undefined,
  names: undefined,
  handsDown: undefined,
  dispose: constVoid,
})

/** The node of a ward that joins nothing and provides nothing: what a ward holds until it makes its own. */
export const plain: VariantNode = PLAIN_NODE

/**
 * Its spine's per-name orchestration: a name's keys start once its leader's `beforeChildren` and its own
 * `afterChildren` for that name allow; their starts and settles are told to both. None for a ward that
 * joins nothing and provides nothing.
 */
const namesOf = (
  joined: { readonly context: VariantTree.WardicVariantContextValue; readonly registration: VariantTree.WardicChildRegistration } | undefined,
  own: OwnOrchestration | undefined,
): VariantTree.NameOrchestration | undefined => {
  if (Bool.and(Predicate.isUndefined(joined), Predicate.isUndefined(own))) return undefined
  const tell = (names: ReadonlyArray<string>, done: boolean): void => {
    UndefinedOr.map(joined, ({ registration }) => UndefinedOr.map(registration.setSettledFor, (set) => Arr.forEach(names, (name) => set(name, done))))
    UndefinedOr.map(own, (o) => o.settledFor(names, done))
  }
  return {
    mayStart: (name) => {
      if (!UndefinedOr.match(joined, { onUndefined: constTrue, onDefined: ({ context }) => VariantTree.mayStartOf(context, name) })) return false
      return UndefinedOr.match(own, { onUndefined: constTrue, onDefined: (o) => o.canStartFor(name) })
    },
    moving: (names) => tell(names, false),
    settled: (names) => tell(names, true),
  }
}
