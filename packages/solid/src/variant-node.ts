/**
 * An element's place in variant orchestration on Solid 2 (ADR-0007, #50, #209): the variant context
 * a ward's `.Provider` and every `wardic.*` element provide, and the registry, stagger and `when` an
 * element with variants of its own runs for its Variant children. The rules are both
 * bindings', Solid-free, in core's `unstable/VariantTree`; what Solid 2 changes is when a write is seen.
 *
 * A Solid 2 signal's read lags its write until the flush, and an effect's apply runs in an order
 * the binding doesn't choose. So nothing a child reads at its Retarget is written by an effect at
 * the trigger:
 *
 * - **Stagger slots** are plain fields, snapshotted as the handed-down name changes, in the memo
 *   that computes it. Every Variant child reads that memo for its target, so the snapshot is taken
 *   before any child's Retarget in that flush, and read there through its `extraDelay`.
 * - **`beforeChildren`** compares two values its children read in the same flush: the name handed
 *   down now, and the one the element last settled at (written by its spine's frames, outside any
 *   flush). A new name holds them until the element settles at it.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constTrue, constUndefined, constVoid } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createContext, createMemo, createSignal, onCleanup, untrack, useContext } from "solid-js"
import type * as AnimationControls from "@wardic/core/unstable/AnimationControls"
import type * as WardConfig from "@wardic/dom/unstable/WardConfig"
import * as VariantTree from "@wardic/core/unstable/VariantTree"
import { CLIENT_ONLY, CLIENT_ONLY_SYNC } from "./solid-reactivity.ts"
import * as Spine from "@wardic/core/unstable/Spine"
import * as VariantTarget from "@wardic/core/unstable/VariantTarget"

/**
 * The variant context: what the nearest variant parent hands its children, its names, transition and
 * orchestration. Wardic's elements read it to follow their parent's variants; a binding of your own
 * provides or reads it the same way. `null` outside a parent.
 *
 * @see https://wardic.dev/reference/solid/advanced/variant-context
 */
// ADR-0007.
// Solid 2 reads a context made with `undefined` as having none, and throws in `useContext`.
export const WardicVariantContext = createContext<VariantTree.WardicVariantContextValue | null>(null)

/**
 * The nearest variant parent's context, or `undefined` outside one: its current variant name,
 * `initial`, transition and orchestration, for an element of your own that follows a parent's variants.
 *
 * @example
 * const parent = useVariantContext()
 * const name = () => parent?.variant()
 * @see https://wardic.dev/reference/solid/advanced/variant-context
 */
// ADR-0007: local `animate` over the inherited name over `initial`.
export const useVariantContext = (): VariantTree.WardicVariantContextValue | undefined =>
  Option.getOrUndefined(Option.fromNullishOr(useContext(WardicVariantContext)))

/** An element's place in variant orchestration, on the client. */
export interface VariantNode {
  /** What its children read: its own context, its parent's passed through, or none. */
  readonly provided: VariantTree.WardicVariantContextValue | undefined
  /** The context its spine inherits names and its default transition from: its parent's, for a Variant child. */
  readonly inherited: VariantTree.WardicVariantContextValue | undefined
  /** Its stagger delay in seconds, as a Variant child; `undefined` for any other element. */
  readonly extraDelay: ((name: string | undefined) => number) | undefined
  /** Whether its spine may start a Retarget: its ancestor's `beforeChildren` and its own `afterChildren` allow it. */
  readonly canStart: () => boolean
  /** Its spine's settle report on each frame: to its ancestor's registry, and to its own `beforeChildren`. */
  readonly onFrame: (done: boolean) => void
  /**
   * Bind its spine's gesture states (#291), at its ward's setup: the names it hands its Variant
   * children follow them. Only an element whose Variant children join it has one.
   */
  readonly bindGestures: ((states: Accessor<VariantTree.GestureStates>) => void) | undefined
  /**
   * A list's names orchestrated each on their own (#297's PR 2): its spine's gates and per-name
   * settles. Only an element that joins a provider or provides has one.
   */
  readonly names: VariantTree.NameOrchestration | undefined
  /**
   * The names it hands its Variant children, worked out from its config's `animate`: its own, none
   * for an element that provides nothing. Read again when more of that config is fixed after the
   * ward is made (probe: hooks-first; `targetAgain`, `ward.tsx`).
   */
  readonly handsDown: VariantTree.WardicVariantContextValue["variant"] | undefined
}

/** The orchestration an element with variants of its own runs for its Variant children. */
interface OwnOrchestration {
  readonly context: VariantTree.WardicVariantContextValue
  readonly canStart: () => boolean
  readonly settled: (done: boolean) => void
  readonly bindGestures: (states: Accessor<VariantTree.GestureStates>) => void
  /** A list's name's own `afterChildren` (#297's PR 2): its keys wait for its children's of that name. */
  readonly canStartFor: (name: string) => boolean
  /** Its keys of a list's names settled, or moving again (#297's PR 2). */
  readonly settledFor: (names: ReadonlyArray<string>, done: boolean) => void
}

/** A registered Variant child's stagger slot, as its ancestor's registry holds it: set at each trigger. */
interface ChildRecord {
  index: number
  total: number
  /** Each of a list's names whose keys it has settled, with the trigger it settled at (#297's PR 2). */
  readonly names: Map<string, string>
}

/** What an element has settled at while it moves: no name. */
const MOVING: unique symbol = Symbol("wardic.moving")

/**
 * The registry, stagger and `when` an element with variants of its own runs for its Variant
 * children (ADR-0007), and the names it hands them. Call within a Solid owner.
 */
const ownOrchestration = (
  cfg: Accessor<VariantTree.VariantConfig>,
  config: VariantTree.VariantConfig,
  parent: VariantTree.WardicVariantContextValue | undefined,
  inherited: VariantTree.WardicVariantContextValue | undefined,
  change: Accessor<AnimationControls.ControlsChange | undefined>,
  failures: Spine.VariantFailures | undefined,
  leaving: (() => boolean) | undefined,
): OwnOrchestration => {
  // What it resolves, told to its element's failures (#979): made here, as only an element that orchestrates has one.
  const orchestrated = UndefinedOr.map(failures, Spine.orchestrationOf)
  // Children in mount order (a Set keeps insertion order), snapshotted at each trigger. Kept with a
  // count of the unsettled ones rather than a signal of the records, so a child's mount, unmount or
  // settle costs the same at 1,000 children as at 1. The count is plain, and the signal its copy:
  // two writes in one flush each see the other's. A Variant child registers in its own body, an owned
  // scope, as it renders: so this signal is written there (`ownedWrite`, #257's audit).
  const records = new Set<ChildRecord>()
  let unsettledCount = 0
  const [unsettled, setUnsettled] = createSignal(0, { ownedWrite: true })
  const countUnsettled = (change: number): void => {
    unsettledCount += change
    setUnsettled(unsettledCount)
  }

  const register = (): VariantTree.WardicChildRegistration => {
    const record: ChildRecord = { index: 0, total: 1, names: new Map() }
    // A child starts unsettled; its spine reports each frame, so only a change counts.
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
      // At this element's trigger now: a settle from before its list changed counts for nothing.
      setSettledFor: (name, done) => {
        Bool.match(done, { onTrue: () => record.names.set(name, untrack(trigger)), onFalse: () => record.names.delete(name) })
      },
      dispose,
    }
  }


  // Snapshot-at-trigger (ADR-0007): each child's index and total are recomputed only when this
  // element's variant changes, so a mount, unmount or reorder mid-transition doesn't reshuffle
  // in-flight delays. `staggerDirection: -1` reverses the index. Taken at the first slot read after
  // the change (#209 PR 4a): at mount this element's name is first computed in its setup, before
  // its children register, and they read their slots at their first Retarget, once all have.
  let stale = true
  const fresh = (): void => {
    if (!stale) return
    stale = false
    snapshotSlots()
  }
  // Each in order: a name's `staggerDirection` turns it at its delay (#297), a list's names each theirs.
  const snapshotSlots = (): void => {
    const n = records.size
    let i = 0
    records.forEach((record) => {
      record.total = n
      record.index = i
      i++
    })
  }

  // The names handed down. `animate`'s is reactive, its change the trigger; `initial`'s is read once.
  // A list the same name by name is no change (#297): the one before is kept.
  const variant: Accessor<WardConfig.WardicVariantLabels | undefined> = createMemo(
    (previous: WardConfig.WardicVariantLabels | undefined) => {
      const c = cfg()
      const next = VariantTree.handedDown(c, () => VariantTree.nameOf(c.animate), () => UndefinedOr.map(parent, (p) => p.variant()))
      if (VariantTarget.sameLabels(next, previous)) return previous
      stale = true
      return next
    },
    { ...CLIENT_ONLY, equals: (a: WardConfig.WardicVariantLabels | undefined, b: WardConfig.WardicVariantLabels | undefined) => VariantTarget.sameLabels(a, b) },
  )

  // What it hands down for its gestures (#291), whether each is on and its label: its spine's states, bound at its ward's
  // setup. Changed only when a name does, so its children re-resolve only then; a change is a trigger.
  // Written where its ward binds its spine's states, at setup, in a component's body: an owned scope,
  // so said (`ownedWrite`, #257's audit; #618).
  const [states, setStates] = createSignal<Accessor<VariantTree.GestureStates> | undefined>(undefined, { ownedWrite: true })
  const gestures: Accessor<VariantTree.GestureHandDown> = createMemo(
    (previous: VariantTree.GestureHandDown | undefined) => {
      const next = VariantTree.handDownOf(cfg(), UndefinedOr.match(states(), { onUndefined: () => VariantTree.NO_GESTURE_STATES, onDefined: (on) => on() }), VariantTree.handDownFrom(inherited))
      if (Predicate.isNotUndefined(previous) && VariantTree.sameHandDown(previous, next)) return previous
      stale = true
      return next
    },
    { ...CLIENT_ONLY_SYNC, equals: (a: VariantTree.GestureHandDown, b: VariantTree.GestureHandDown) => VariantTree.sameHandDown(a, b) },
  )

  // The Controls change its latest trigger came with (#433): while it's the latest, its override is
  // the orchestration. A new one is a trigger, to the same name too: its children's slots are taken again.
  const at: Accessor<VariantTree.ChangeAtTrigger> = createMemo((previous: VariantTree.ChangeAtTrigger | undefined) => {
    const made = VariantTree.changeAtTrigger(change(), VariantTree.triggerKeyOf(variant(), gestures(), change()), previous)
    if (Bool.and(Predicate.isNotUndefined(previous), made.change !== UndefinedOr.map(previous, (p) => p.change))) stale = true
    return made
  }, CLIENT_ONLY_SYNC)
  // Its orchestration (#277, #291, Motion's): the own transition of its highest active gesture's name,
  // else of its target (the variant it names), else its `transition`; a Controls change's override at
  // the trigger it came with (#433).
  const orchestration: Accessor<WardConfig.WardicTransition | undefined> = createMemo(
    () =>
      // eslint-disable-next-line solid/reactivity -- orchestrationAt calls it at once, inside the memo, where it tracks
      VariantTree.orchestrationAt(at(), () => {
        const c = cfg()
        const own = UndefinedOr.match(VariantTree.topGestureName(VariantTree.activeNamesOf(gestures())), {
          onDefined: (name) => VariantTarget.ownTransitionOf(undefined, name, c.variants, c.custom, orchestrated),
          onUndefined: () => VariantTarget.ownTransitionOf(c.animate, variant(), c.variants, c.custom, orchestrated),
        })
        return VariantTarget.transitionOfTarget(own, c.transition)
      }),
    CLIENT_ONLY,
  )
  // What its `beforeChildren` settles at: its variant, its gestures' names (#291), and a Controls change (#433).
  const trigger: Accessor<string> = createMemo(() => at().key, CLIENT_ONLY)
  const stagger: Accessor<VariantTree.WardicStaggerConfig> = createMemo(() => VariantTree.staggerOf(orchestration()), { ...CLIENT_ONLY_SYNC, equals: VariantTree.sameStagger })
  // A list's names have each their own (#297's PR 2): none for the list as a whole.
  const when: Accessor<"beforeChildren" | "afterChildren" | undefined> = () => {
    if (Arr.isArray(variant())) return undefined
    return UndefinedOr.map(orchestration(), (t) => t.when)
  }
  const initial = VariantTree.handedDown<WardConfig.WardicVariantLabels | false>(config, () => VariantTree.initialNameOf(config.initial), () => UndefinedOr.map(parent, (p) => p.initial))

  // Each name's orchestration for the Variant children's keys of that name (#297, Motion's
  // `animateVariant` a name): its own transition's, else the element's. Kept per name until what it's
  // resolved from changes; a key from no name takes the element's whole orchestration.
  const byName: Accessor<Map<string, VariantTree.NameConfig>> = createMemo(() => {
    const c = cfg()
    void c.variants
    void c.custom
    void c.transition
    return new Map<string, VariantTree.NameConfig>()
  }, CLIENT_ONLY_SYNC)
  const configOf = (name: string): VariantTree.NameConfig => {
    // A Controls change's override orchestrates every name at its trigger (#433).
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
  // Each of a list's names' own `when` (#297's PR 2), read by polling: the trigger each of its names'
  // keys settled at, and (in each record) its children's. A settle at an earlier trigger counts for
  // nothing, so nothing is reset when the list changes.
  const ownNames = new Map<string, string>()
  const mayStartFor = (name: string): boolean => Bool.or(configOf(name).when !== "beforeChildren", ownNames.get(name) === untrack(trigger))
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

  // The name this element last settled at: `MOVING` while its own animation runs.
  const [settledAt, setSettledAt] = createSignal<string | undefined | typeof MOVING>(MOVING)

  const childrenMayStart: Accessor<boolean> = () => when() !== "beforeChildren" || settledAt() === trigger()
  const allChildrenSettled: Accessor<boolean> = () => unsettled() === 0
  // The transition its children default to: its own, else the one it inherits.
  const transition: Accessor<WardConfig.WardicTransition | undefined> = createMemo(() => VariantTree.ownOrInherited(cfg().transition, inherited), CLIENT_ONLY)

  return {
    context: { variant, initial, transition, gestures, register, stagger, staggerFor, mayStartFor, when, childrenMayStart, allChildrenSettled, change, leaving: VariantTree.leavingWith(leaving, inherited) },
    // It holds its own start for `afterChildren` (it owns the registry, so it reads it directly).
    canStart: () => when() !== "afterChildren" || allChildrenSettled(),
    settled: (done) => {
      setSettledAt(Bool.match(done, { onTrue: () => untrack(trigger), onFalse: (): typeof MOVING => MOVING }))
    },
    bindGestures: (on) => {
      setStates(() => on)
    },
    canStartFor,
    settledFor,
  }
}

/** A node's gesture binding: its own orchestration's, none without one. A guard: it's made per element. */
const bindOf = (own: OwnOrchestration | undefined): ((states: Accessor<VariantTree.GestureStates>) => void) | undefined => {
  if (Predicate.isUndefined(own)) return undefined
  return own.bindGestures
}

/**
 * An element's place in variant orchestration on the client, from its config (`cfg`, read where it
 * tracks; `config`, the ward's plain copy at setup, #259) and the nearest context
 * (`useVariantContext()`). Call within a Solid owner.
 */
export const createVariantNode = (
  cfg: Accessor<VariantTree.VariantConfig>,
  config: VariantTree.VariantConfig,
  parent: VariantTree.WardicVariantContextValue | undefined,
  controls?: Accessor<AnimationControls.ControlsChange | undefined>,
  failures?: Spine.VariantFailures,
  leaving?: () => boolean,
): VariantNode => {
  if (Bool.and(Predicate.isUndefined(config.variants), Bool.not(VariantTree.namesOwnVariants(config)))) return plainNode(config, parent)
  const inherited = VariantTree.inheritedContext(config, parent)
  // The Controls change in effect (#433): its own controls', else the one its provider is in.
  const change = VariantTree.controlsChangeOf(controls, inherited)
  // A Variant child registers with the ancestor it joins, for its stagger slot and its `when`.
  const joined = UndefinedOr.map(inherited, (context) => ({ context, registration: context.register() }))
  if (Predicate.isNotUndefined(joined)) onCleanup(joined.registration.dispose)
  const own = Bool.match(VariantTree.hasOwnVariants(config), {
    onFalse: constUndefined,
    onTrue: () => ownOrchestration(cfg, config, parent, inherited, change, failures, leaving),
  })
  // The spine reports on every frame (the per-frame path, docs/agents/effect-first.md): both
  // reports are resolved here, once, so a frame makes two plain calls and allocates nothing.
  const reportJoined: (done: boolean) => void = UndefinedOr.match(joined, {
    onUndefined: () => constVoid,
    onDefined: ({ registration }) => registration.setSettled,
  })
  const reportOwn: (done: boolean) => void = UndefinedOr.match(own, { onUndefined: () => constVoid, onDefined: (o) => o.settled })
  return {
    provided: UndefinedOr.match(own, { onDefined: (o) => o.context, onUndefined: () => VariantTree.passedThrough(config, parent) }),
    inherited,
    extraDelay: UndefinedOr.map(joined, ({ context, registration }) => (name: string | undefined) => {
      const s = VariantTree.staggerOfName(context, name)
      const n = registration.total()
      return VariantTree.childDelayOf(s, registration.index(), n, failures)
    }),
    canStart: () =>
      UndefinedOr.match(inherited, { onUndefined: constTrue, onDefined: (context) => context.childrenMayStart() }) &&
      UndefinedOr.match(own, { onUndefined: constTrue, onDefined: (o) => o.canStart() }),
    onFrame: (done) => {
      reportJoined(done)
      reportOwn(done)
    },
    bindGestures: bindOf(own),
    names: namesOf(joined, own),
    handsDown: UndefinedOr.map(own, (o) => o.context.variant),
  }
}

/**
 * The node of an element with no variants and no names of its own (#398): it joins nothing and
 * provides nothing, so all it holds is the context it passes through. Most elements are one, and
 * each Listening ward's driving ward makes one: no closures per element.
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
})

/**
 * Its spine's per-name orchestration (#297's PR 2): a name's keys start once its provider's
 * `beforeChildren` and its own `afterChildren` for that name allow; their starts and settles are told
 * to both. None for an element that joins nothing and provides nothing: made per element, a guard.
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
    mayStart: (name) =>
      Bool.and(
        UndefinedOr.match(joined, { onUndefined: constTrue, onDefined: ({ context }) => VariantTree.mayStartOf(context, name) }),
        UndefinedOr.match(own, { onUndefined: constTrue, onDefined: (o) => o.canStartFor(name) }),
      ),
    moving: (names) => tell(names, false),
    settled: (names) => tell(names, true),
  }
}
