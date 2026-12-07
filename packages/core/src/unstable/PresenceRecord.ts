/**
 * What a Ward and its presence share (ADR-0007): the record a child registers, and the presence's
 * context value, over the Subjects its Environment draws. Every binding's spine writes the same record.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's presence protocol, moved for the spine to share from
// core (#209: it was Solid-free already); `@wardic/dom`'s `unstable/PresenceController` names it over
// that package's Subjects (#777).
import type * as Box from "../Box.ts"
import type * as Values from "../Values.ts"
import type * as Subject from "./Subject.ts"
import type * as Stops from "./Stops.ts"
import type * as Config from "./Config.ts"
import type * as DiscretePairs from "./DiscretePairs.ts"
import { constFalse } from "effect/Function"
import type * as Option from "effect/Option"
import type * as VariantTarget from "./VariantTarget.ts"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"

/**
 * A child's live presence registration. `snapshot` / `exit` are MUTABLE ref
 * cells (`{ current }`) the child's spine writes to while alive; they outlive
 * the child's owner so the parent-driven exit reads them after the child leaves.
 */
export interface PresenceRecord<E extends Subject.Subject = Subject.Subject> {
  /** The child's root Subject (the same `subject` the spine wires). */
  readonly subject: E
  /** The latest emitted value-map, updated by the spine each frame. */
  readonly snapshot: { current: Values.Values }
  /**
   * The exit, resolved as the child leaves: its target, a variant name or a dynamic variant
   * resolved with `custom` (the presence's, when it has one, else the child's last), and the
   * transition it runs on. The child keeps what it's resolved from current while alive.
   */
  readonly exitOf: (custom: unknown, inherited: Config.WardicVariantLabels | undefined) => PresenceExit
  /**
   * Where it sits in the variant tree, decided at setup as the tree is: whether it joins the
   * nearest Subject that provides a context (a **Variant child**, which then exits on that one's
   * exit name, in its stagger), whether its own Variant children join it, and whether it's a twin
   * (a `layoutId`, whose crossfade replaces its exit). Left out: none of them.
   */
  readonly tree?: PresenceTree
  /**
   * Where an exit key with no value in `snapshot` starts: its value as the Subject was given it (in
   * `@wardic/dom`, its `style`), else its Own value, read from the Subject kept at the exit, in the
   * shape of `like` (the key's exit target). `undefined` starts it at its target. Optional: a record
   * without it starts such a key at its target.
   */
  readonly startOf?: ((key: string, like: number | string) => number | string | undefined) | undefined
  /**
   * Its velocities now, each numeric key's: what a child back under its key starts with, when
   * this one is taken over without an exit running. Optional: left out, 0.
   */
  readonly velocities?: (() => Readonly<Record<string, number>>) | undefined
  /**
   * Whether reduced motion applies to it now: its nearest `WardicConfig`'s, else the
   * provider's, read as its exit starts. Optional: left out, the presence's.
   */
  readonly reducedMotion?: (() => boolean) | undefined
  /**
   * Whether its animations are skipped now: its nearest `WardicConfig`'s, read as its exit
   * starts. Optional: left out, never.
   */
  readonly skipAnimations?: (() => boolean) | undefined
  /**
   * Development's teller of a key's Discrete pair, its spine's: told of one its exit's legs meet, as a leg of
   * its spine's is. Optional: left out, nothing is told.
   */
  // #1107: a retained exit's legs are built outside its spine.
  readonly discretePairs?: DiscretePairs.Tell | undefined
}

/** Where a Ward's Subject starts when its child takes over from a leaver (#286, ADR-0048): the values and velocities it's drawn at. */
export interface PresenceSeed {
  readonly values: Values.Values
  readonly velocities: Readonly<Record<string, number>>
  /** Where the Subject it takes over from was drawn, in the Root frame: a layout node moves from there. */
  readonly box?: Box.Box | undefined
  /** The crossfade factor a twin it takes over from had faded out to: its handover's fade goes on from there. */
  readonly fade?: number | undefined
}

/**
 * A child's exit, resolved as it leaves (#277): its values, and the transition it runs on, whose
 * orchestration its Variant children's exits take.
 */
export interface PresenceExit {
  readonly values: Values.Values
  readonly transition: Config.WardicTransition | undefined
  /** The exit name it hands its Variant children (#290): its own `exit`, if a name or a list (#297), else the one it took. */
  readonly name: Config.WardicVariantLabels | undefined
  /**
   * A list's exit by name (#297): each name's keys (those it's the last to set) on its own transition,
   * else the Subject's, and its orchestration for its Variant children's keys of that name. Every
   * name has one, keys or none. Left out for a single name or a values map: the whole exit is one.
   */
  readonly groups?: ReadonlyArray<ExitGroup> | undefined
  /** Its Keyframes (#429): each such key's stops, its value in `values` their last. Left out with none. */
  readonly keyframes?: Readonly<Record<string, Stops.Stops>> | undefined
  /** Its exit's resolver that threw, and its variant's name (#979): it has none of that exit's values. None when it returned. */
  readonly failure: Option.Option<VariantTarget.VariantFailure>
}

/** One name of a list's exit (#297): its keys, and the transition they and its orchestration run on. */
export interface ExitGroup {
  readonly name: string
  readonly values: Values.Values
  readonly transition: Config.WardicTransition | undefined
}

/** A record's place in the variant tree (#290, {@link PresenceRecord.tree}). */
export interface PresenceTree {
  readonly joins: boolean
  readonly provides: boolean
  readonly twin: boolean
}

/** The value a presence publishes to the spines below it. */
export interface PresenceContextValue<E extends Subject.Subject = Subject.Subject> {
  /**
   * Register a child's live record. Returns a disposer the registrant MAY call,
   * but the child does NOT call it on its own cleanup — the presence
   * removes the registration after the exit completes.
   */
  readonly register: (rec: PresenceRecord<E>) => () => void
  /**
   * Whether a Subject setting up now starts at its `animate`, with nothing animating at mount:
   * `<AnimatePresence initial={false}>`, during its first render (Motion's
   * `presenceContext.initial`). A child that enters later animates in. Optional: left out, never.
   */
  readonly blocksInitial?: () => boolean
  /**
   * Whether a Subject setting up now is inside a child `mode="wait"` holds back: `undefined`
   * when it isn't, and it starts now. Else `start` is called once the child is shown, and the
   * call returned cancels that (the Subject gone first). Optional: left out, never.
   */
  readonly hold?: (subject: E, start: () => void) => (() => void) | undefined
  /**
   * A presence hook's registration: `usePresence`'s and `useIsPresent`'s.
   * Optional: left out, nothing is watched.
   */
  readonly watch?: (watch: PresenceWatch<E>) => void
  /** The presence's `custom`, reactive: `usePresenceData`'s. Left out, `undefined`. */
  readonly data?: () => unknown
  /**
   * A Ward's Subject made: its `key` and whether it's a twin, told as the Subject is
   * made, before the presence decides what it shows (so `mode="wait"` doesn't hold a child
   * back under its key), and before any of its child's wards mount (so the Subjects inside pair).
   * Optional: left out, no child is keyed.
   */
  readonly made?: (subject: E, key: string | number | undefined, twin: boolean) => void
  /**
   * Where a Subject mounting now starts, when its child takes over from a leaver: asked once,
   * before its first Retarget. `undefined`: as it would. Optional: left out, never.
   */
  readonly takeOverOf?: (subject: E) => PresenceSeed | undefined
}

/** Tell `presence` a Ward's Subject was made ({@link PresenceContextValue.made}): nothing without one. */
export const presenceMade = <E extends Subject.Subject>(presence: PresenceContextValue<E> | undefined, subject: E, key: string | number | undefined, twin: boolean): void => {
  if (Predicate.isUndefined(presence)) return
  UndefinedOr.map(presence.made, (tell) => tell(subject, key, twin))
}

/** Where `subject` starts as it mounts, taking over from a leaver ({@link PresenceContextValue.takeOverOf}): `undefined` as it would. */
export const presenceSeedOf = <E extends Subject.Subject>(presence: PresenceContextValue<E> | undefined, subject: E): PresenceSeed | undefined => {
  if (Predicate.isUndefined(presence)) return undefined
  return UndefinedOr.map(presence.takeOverOf, (of) => of(subject))
}

/**
 * What a presence hook registers (#277's PR 5b, ADR-0048): its Subject, whose leaving child it
 * belongs to, and what it's told. Kept until that child goes, the presence goes, or its Subject
 * goes some other way.
 */
export interface PresenceWatch<E extends Subject.Subject = Subject.Subject> {
  /** Its Subject, once it has one: the child that holds it is the one it belongs to. */
  readonly subject: () => E | undefined
  /** Whether it holds its child as it leaves, until `release` is called (`usePresence`). */
  readonly holds: boolean
  /**
   * Its child left: called once, with the node back in place (or popped, `mode="popLayout"`), with
   * the presence's `custom`, and `release`, which lets the child go once it holds it. `release(false)`
   * cuts the child's exit short: it goes at once, uncompleted, as a child taken over does (#286).
   * And `hold`, for a hook that didn't say it holds: it holds the child from then on, one more part
   * of its exit, until the release it hands back is called (once). Nothing once the child has gone.
   */
  readonly leave: (custom: unknown, release: (completed?: boolean) => void, hold: () => () => void) => void
  /** Its child went some other way, or the presence did: it's dropped, with no leave. */
  readonly gone: () => void
  /**
   * Its child's exit, once it was told it left, was cut short: the child is gone, uncompleted (a
   * take-over, the presence going). Optional: left out, it isn't told.
   */
  // #665, Q46: a keyed Batch's member mid-exit stops waiting on it.
  readonly interrupted?: () => void
  /** Its child, told it left, has gone, its exit completed. Optional: left out, it isn't told. */
  readonly ended?: () => void
}

/** Whether `presence` holds a Subject setting up now at its `animate` ({@link PresenceContextValue.blocksInitial}). */
export const presenceBlocksInitial = <E extends Subject.Subject>(presence: PresenceContextValue<E> | undefined): boolean =>
  UndefinedOr.match(presence, {
    onUndefined: constFalse,
    onDefined: (p) => UndefinedOr.match(p.blocksInitial, { onUndefined: constFalse, onDefined: (blocks) => blocks() }),
  })

/**
 * Whether `el` waits for its child to be shown ({@link PresenceContextValue.hold}): the call
 * that cancels `start`, or `undefined` when it starts now.
 */
export const presenceHold = <E extends Subject.Subject>(presence: PresenceContextValue<E> | undefined, subject: E, start: () => void): (() => void) | undefined =>
  UndefinedOr.map(presence, (p) => UndefinedOr.map(p.hold, (hold) => hold(subject, start)))
