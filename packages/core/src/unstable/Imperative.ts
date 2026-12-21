/**
 * **Imperative animation** (#433, CONTEXT.md; Motion's `animate`), for every Environment: an
 * **Animation scope**'s `animate`, the Subjects it animates, and the **Playback controls** it returns.
 * An Environment says what its Subjects are and how a plain one starts ({@link Subjects}), and what
 * its Batches are ({@link Batches}); each binding's `createAnimate()` builds on it.
 *
 * - **A Ward's Subject** animates through its own spine, registered here while it's mounted: the
 *   call takes the keys it animates, which stay where it leaves them until the Subject's own target
 *   for them changes (Motion's latest-wins).
 * - **A plain Subject** animates through a spine of its own (#433's Q4), with no config, presence or
 *   layout node: it starts from the Subject's Own value (ADR-0022) and keeps its values for the next
 *   call, velocity included. It's in the gate only while it animates, so the gate keeps nothing of a
 *   Subject it isn't animating. A Ward mounting on it takes over its animations under way, which run
 *   on through the Ward's spine as a call made then would.
 * - **The controls** are Motion's (`AnimationPlaybackControls`): awaitable, with `stop`, `cancel`,
 *   `complete`, `pause`, `play`, `speed`, `time` and `duration`, every Subject's legs run through one
 *   `Playback.Playhead`. Its `finished` resolves at a landing or `complete()`, never at a `stop()` or a
 *   `cancel()`, as Motion's.
 * - **A sequence** (#433's PR 2, Motion's) is compiled by core's `Sequence` to each Subject's
 *   Keyframes over the whole sequence, run on the same controls: each Subject animates as a call
 *   does, and a function Segment's value, from 0, is told to its callback each frame.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #882 (ADR-0073, *Amendment (#882)*, Q1): dom's `unstable/Imperative`
// (#672's move of solid's `imperative.ts`), its environment-agnostic part moved here behind two ports, so
// `@wardic/object` animates plain objects with no DOM code; dom fills the ports with its elements,
// selectors and Batch members.
import type * as DefaultTransition from "../DefaultTransition.ts"
import type * as Frame from "../Frame.ts"
import * as InterpolatorRegistry from "../InterpolatorRegistry.ts"
import * as Machine from "../Machine.ts"
import * as Playback from "../Playback.ts"
import * as ReducedMotion from "../ReducedMotion.ts"
import * as Sequence from "../Sequence.ts"
import type * as Values from "../Values.ts"
import type * as Config from "./Config.ts"
import type * as FlushGate from "./FlushGate.ts"
import type * as MeasuredPairs from "./MeasuredPairs.ts"
import type * as OwnValues from "./OwnValues.ts"
import * as Report from "./Report.ts"
import * as RetargetLegs from "./RetargetLegs.ts"
import * as Spine from "./Spine.ts"
import type * as VariableValues from "./VariableValues.ts"
import * as VariantTarget from "./VariantTarget.ts"
import * as VariantTree from "./VariantTree.ts"
import type * as WardicServices from "./WardicServices.ts"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as Fiber from "effect/Fiber"
import { constFalse, constTrue, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as UndefinedOr from "effect/UndefinedOr"

/** What an Imperative animation animates a Ward's Subject through: what its spine hands over (`host`), and what it last drew. */
type Animatable = Pick<Spine.SubjectSpine, "host" | "snapshot" | "readsBack">

/** Each mounted Ward's Subject's spine (Motion's `visualElementStore`), by its Subject. */
// Module state (#460, Q7): each Ward's Subject's animatable, held weakly by the Subject.
const wardedSubjects = new WeakMap<object, Animatable>()

/**
 * An animation of a Subject under way, moved: onto a Ward's spine as the Ward mounts on its Subject, or back onto
 * its plain spine, with none, as the Ward comes off it; or, as the Ward comes off for its Subject's exit (`exit`),
 * ended where it is.
 */
type MoveOn = (ward: Animatable | undefined, exit: boolean) => void

/** Each Subject's animations under way, in the order they last ran. */
// Module state (#460, Q7): held weakly by the Subject. #1128: what a Ward mounting on it takes over, whatever their
// gate, as every call to it goes through the Ward's spine once it's registered. #1152: what a Ward leaving it hands
// back, each onto its own gate's plain spine; one left on the Ward's spine ended with it, and never landed.
const underWay = new WeakMap<object, Set<MoveOn>>()

/** `subject`'s animations under way: none at first. */
const underWayOf = (subject: object): Set<MoveOn> => {
  const known = underWay.get(subject)
  if (Predicate.isNotUndefined(known)) return known
  const made = new Set<MoveOn>()
  underWay.set(subject, made)
  return made
}

/**
 * `subject`'s animations under way, moved onto `ward`'s spine, or, with none, back onto their plain spines; or, at
 * `subject`'s exit, ended where they are.
 */
const moveUnderWay = (subject: object, ward: Animatable | undefined, exit: boolean): void => {
  const running = underWay.get(subject)
  if (Predicate.isUndefined(running)) return
  // Each keeps its place, so the latest still keeps the keys they share; one ended deletes only itself.
  Iter.forEach(running, (moveOn) => moveOn(ward, exit))
}

/**
 * Where the Wards off a Subject left each key: for each, the values the last Ward to draw it held as it came off,
 * that hand-back's own, its identity what a plain spine notes it took.
 */
type HandedBack = Readonly<Record<string, Values.Values>>

/** What the Wards off each Subject handed back. */
// Module state (#460, Q7): held weakly by the Subject. #1152 (ADR-0061, *Amendment (#1152)*): a plain spine started
// each key where it had drawn it before the Ward, or, with none, from its Subject's start, which reads a key some
// Environments can't read back as its identity. By key, so a later Ward drawing other keys leaves the earlier's.
const handedBack = new WeakMap<object, HandedBack>()

/** `values`, a Ward's as it comes off `subject`, handed back: each key's now theirs, the rest as they were. */
const handBack = (subject: object, values: Values.Values): void => {
  handedBack.set(subject, { ...handedBack.get(subject), ...Rec.map(values, () => values) })
}

/**
 * Register a mounted Ward's Subject's spine for the Imperative animations of its Subject (#433): until
 * the returned function, which its unmount calls. Those under way already run on through it, in the
 * order they last ran, so the latest keeps the keys they share; one played again later runs through it too.
 * Once it's unregistered, those still under way run on, and an animation of the Subject starts each key where
 * the Ward left it. Called with `"exit"` as the Subject's exit starts, drawn by its presence and not the Ward,
 * those under way end where they are instead, as one a later animation takes every key from, so the exit draws it.
 * The Ward starts from where earlier animations and Wards left its Subject: each value they set that it has none of.
 */
// #1128 (ADR-0061, *Amendment (#1128)*): an animation begun before the mount ran on its plain spine, and one
// after it through this one never took a key from it. #1152 (ADR-0061, *Amendment (#1152)*): its values, then the
// animations under way, go back to the plain spine, each animation from where it is; at an exit (Q14), handed back,
// one held a key against the exit, the plain spine's gate entry coming after the presence's.
export const registerAnimatable = (subject: object, spine: Animatable): ((off?: "exit") => void) => {
  wardedSubjects.set(subject, spine)
  takeEarlier(subject, spine)
  moveUnderWay(subject, spine, false)
  return (off) => {
    if (wardedSubjects.get(subject) !== spine) return
    wardedSubjects.delete(subject)
    // Copied: a Ward attached on to another Subject draws on into the same Snapshot.
    handBack(subject, { ...spine.snapshot.values })
    moveUnderWay(subject, undefined, off === "exit")
  }
}

/** What a scope animates plain Subjects with: its provider's. */
export interface AnimateEnv {
  readonly runtime: WardicServices.Runner<WardicServices.WardicServices>
  readonly gate: FlushGate.Shape
  readonly reducedMotion: () => boolean
  /**
   * Whether its animations are skipped (#468): its scope's nearest `WardicConfig`'s, read as each
   * starts, and handed to each Subject's animation in its transition, as Motion's `useAnimate` does.
   */
  readonly skipAnimations: () => boolean
  readonly positionalKeys: ReducedMotion.PositionalKeys["Service"]
  readonly defaultTransition: DefaultTransition.DefaultTransition["Service"]
  /** Its Environment's reads of its Subjects' own values (#672). */
  readonly ownValues: OwnValues.Shape
  /** Its Environment's Measured pairs (#430, #672). */
  readonly measuredPairs: MeasuredPairs.Shape
  /** Its Environment's Variable values (#55, #672). */
  readonly variableValues: VariableValues.Shape
}

/**
 * An Environment's Subjects, for `animate`: what its first argument names, and where a plain one
 * starts. `@wardic/dom`'s are its own kind, the strings it looks up in the scope, and lists of them; a scene's,
 * its objects.
 */
export interface Subjects<S extends object> {
  /**
   * The Subjects one of the binding's own values stands for as a run starts, a ward (the 3.0 bar's Q4): none
   * while it has none, `undefined` for anything that isn't one. Asked before `resolve`, and before a sequence
   * reads a function as a function Segment, since a ward is a function.
   */
  readonly ownSubjectsOf: (given: unknown) => ReadonlyArray<S> | undefined
  /** The Subjects `given` names, inside `scope` (a binding's scope, or `undefined`): none when it names none. */
  readonly resolve: (given: unknown, scope: unknown) => ReadonlyArray<S>
  /** A plain Subject's Base-value links (ADR-0022): its Own values, and `@wardic/dom`'s Starting style. */
  readonly startLinksOf: (subject: S) => Spine.StartLinks
}

/** What `animate` asks of a Batch's binding (#665): its tracks, and its Segments in a sequence. */
// Methods, not properties: a binding's own calls take its Environment's targets, a narrower type.
export interface BatchCalls {
  /** An `animate` call's track over its members, or the members `members` names, driven by `head`. */
  track(call: BatchCall): Spine.ImperativeTrack
  /** The members a Batch or a member's handle names: `undefined` for every member, none once a handle's member has left. */
  namedOf(entry: BatchEntry): ReadonlyArray<number> | undefined
  /** A sequence's Segment of the Batch, or of the members `named` names: its members' entries, in member order, and its values for core. */
  segmentOf(named: ReadonlyArray<number> | undefined, target: Readonly<Record<string, unknown>>): {
    readonly subjects: ReadonlyArray<BatchMember>
    readonly values: Readonly<Record<string, Sequence.Value>>
  }
  /** A sequence's track over its members, each through its own Batch keys' stops, driven by `head`. */
  sequenceTrack(call: BatchSequenceCall): Spine.ImperativeTrack
}

/** What `animate` knows of a Batch or a member's handle: its binding, and a handle's member by its index. */
export interface BatchEntry {
  readonly binding: BatchCalls
  readonly member: number | undefined
}

/** A member's entry: a member's handle's, or a member's Subject's. */
export interface BatchMember extends BatchEntry {
  readonly member: number
}

/** An `animate` call of a Batch: its targets, its transition, its scope's settings, its Playhead and landing. */
export interface BatchCall {
  readonly target: Readonly<Record<string, unknown>>
  readonly transition: Config.WardicTransition | undefined
  readonly reducedMotion: boolean
  readonly skipAnimations: boolean
  readonly head: Playback.Playhead
  readonly settled: () => void
  /** It ended with a key a later change took, never landing (#951). */
  readonly taken: () => void
  /** The members it moves, in order: every member when left out. */
  readonly members: ReadonlyArray<number> | undefined
}

/** A sequence's part for a Batch: its members, in order, each one's compiled animation, its scope's settings, its Playhead and landing. */
export interface BatchSequenceCall {
  readonly members: ReadonlyArray<number>
  readonly animations: ReadonlyArray<Sequence.Animation>
  readonly reducedMotion: boolean
  readonly skipAnimations: boolean
  readonly head: Playback.Playhead
  readonly settled: () => void
  /** It ended with a key a later change took, never landing (#951). */
  readonly taken: () => void
}

/** An `animate` call's parts for Subjects that are Batch members' (#665): each Batch's members, and each Subject's own keys. */
export interface CallParts<S extends object> {
  readonly members: ReadonlyArray<{ readonly binding: BatchCalls; readonly members: ReadonlyArray<number>; readonly target: Readonly<Record<string, unknown>> }>
  readonly subjects: ReadonlyArray<{ readonly subject: S; readonly index: number; readonly target: object }>
}

/** A compiled sequence's part for one Batch: its members, in the order they first appear, and each one's animation. */
export interface SequencePart {
  readonly binding: BatchCalls
  readonly members: ReadonlyArray<number>
  readonly animations: ReadonlyArray<Sequence.Animation>
}

/** An Environment's Batches, for `animate`: its handles, and the Subjects that are its members'. */
// Methods, as `BatchCalls`' are: an Environment's entries carry its own binding, a wider type.
export interface Batches<S extends object> {
  /** The Batch or member handle `given` is: `undefined` for anything else. */
  entryOf(given: unknown): BatchEntry | undefined
  /** Whether any of `subjects` is a Batch member's: when none is, a call keeps the plain path. */
  hasMembers(subjects: ReadonlyArray<S>): boolean
  /** A call's parts, when some of `subjects` are members': each Batch's members as one part, with its keys. */
  callPartsOf(subjects: ReadonlyArray<S>, target: object): CallParts<S>
  /** A Segment's subjects: each member's as its member's entry, each Batch checking the Segment's values once. */
  segmentSubjectsOf(subjects: ReadonlyArray<S>, target: Readonly<Record<string, unknown>>): ReadonlyArray<S | BatchMember>
  /** A compiled sequence's parts: each Batch's members as one part, the other keys of a member's its Subject's. */
  sequencePartsOf<X>(compiled: ReadonlyArray<readonly [X | BatchMember, Sequence.Animation]>): {
    readonly batches: ReadonlyArray<SequencePart>
    readonly others: ReadonlyArray<readonly [X | S, Sequence.Animation]>
  }
}

/** An Environment with no Batches. */
export const noBatches: Batches<object> = {
  entryOf: () => undefined,
  hasMembers: () => false,
  callPartsOf: (subjects, target) => ({ members: [], subjects: Arr.map(subjects, (subject, index) => ({ subject, index, target })) }),
  segmentSubjectsOf: identity,
  sequencePartsOf: (compiled) => ({ batches: [], others: compiled as ReadonlyArray<readonly [never, Sequence.Animation]> }),
}

/** What `animate` works with: its Environment's Subjects and Batches. */
export interface Ports<S extends object> {
  readonly subjects: Subjects<S>
  readonly batches: Batches<S>
}

/** A plain Subject's spine (#433's Q4), its values, and how many of its animations run, which keep it in the gate. */
interface Plain {
  readonly spine: Spine.SubjectSpine
  readonly snapshot: Spine.Snapshot
  readonly id: string
  running: number
  unregister: () => void
  /** Each key's hand-back it has taken (`handedBack`): what it holds for the key since. */
  readonly took: Record<string, Values.Values>
}

/** Each gate's plain Subjects: a provider's own, kept while the Subject is. */
// Module state (#460, Q7): each gate's plain Subjects, held weakly by the gate.
const plainByGate = new WeakMap<FlushGate.Shape, WeakMap<object, Plain>>()

/** The Subjects with a plain spine in any gate: with those a Ward came off, the ones a Ward mounting has values to take from. */
// Module state (#460, Q7): held weakly by the Subject. #1153: so a Ward mounting on any other makes no `host` for it,
// about 0.5 KB a host (Spine's `host`, #746).
const plainSubjects = new WeakSet<object>()

/**
 * What the Subject's plain spine in a gate holds, as a Ward mounting there takes it ({@link leftOnPlain}): set as the
 * first plain spine is made.
 */
// Module state (#460, Q7): set once, as Spine's Batch member holds are (#746's way), so an app that animates nothing from
// code ships none of it (#1153's size).
let fromPlain: ((subject: object, gate: FlushGate.Shape) => Values.Values | undefined) | undefined

/** The plain Subjects' gate ids, counted. */
// Module state (#460, Q7): an id counter, unique across every gate.
let plainIds = 0

/** No config: a plain Subject's. */
const NO_CONFIG = {}

/** `subject`'s plain spine under `env`'s gate, made at its first animation. */
const plainOf = <S extends object>(env: AnimateEnv, subjects: Subjects<S>, subject: S): Plain => {
  let bySubject = plainByGate.get(env.gate)
  if (Predicate.isUndefined(bySubject)) {
    bySubject = new WeakMap()
    plainByGate.set(env.gate, bySubject)
  }
  const known = bySubject.get(subject)
  if (Predicate.isNotUndefined(known)) return known
  const id = `wardic-animate-${plainIds++}`
  const snapshot: Spine.Snapshot = Spine.emptySnapshotOf({})
  const spine = Spine.makeSubjectSpine({
    runtime: env.runtime,
    gate: env.gate,
    id,
    subject,
    tag: undefined,
    config: () => NO_CONFIG,
    parent: undefined,
    canStart: undefined,
    extraDelay: undefined,
    onFrame: undefined,
    reducedMotion: env.reducedMotion,
    positionalKeys: env.positionalKeys,
    defaultTransition: env.defaultTransition,
    ownValues: env.ownValues,
    measuredPairs: env.measuredPairs,
    variableValues: env.variableValues,
    start: { initialValues: {}, initialLink: {}, startedLink: {}, quiet: false, failure: Option.none() },
    snapshot,
    reuse: Spine.makeReuse(),
    links: subjects.startLinksOf(subject),
    styleNow: undefined,
    live: undefined,
    presence: undefined,
    handoff: undefined,
  })
  const plain: Plain = { spine, snapshot, id, running: 0, unregister: constVoid, took: {} }
  bySubject.set(subject, plain)
  plainSubjects.add(subject)
  fromPlain = leftOnPlain
  return plain
}

/**
 * What the Subject's plain spine in `gate` holds, brought up to what a Ward off it since handed back first, so it hands
 * on no value from before that Ward; with none there, nothing.
 */
const leftOnPlain = (subject: object, gate: FlushGate.Shape): Values.Values | undefined => {
  const plain = UndefinedOr.map(plainByGate.get(gate), (bySubject) => bySubject.get(subject))
  if (Predicate.isUndefined(plain)) return undefined
  takeHandedBack(plain, subject)
  return plain.snapshot.values
}

/** What the Wards off `subject` handed back: each key's last. */
const handedBackOf = (subject: object): Values.Values =>
  UndefinedOr.match(handedBack.get(subject), { onUndefined: () => Spine.NO_VALUES, onDefined: (back) => Rec.map(back, (given, key) => UndefinedOr.getOrThrow(given[key])) })

/** Whether a plain call or a Ward has drawn `subject`: what a Ward mounting on it has anything to take from. */
const drawnBefore = (subject: object): boolean => Bool.or(plainSubjects.has(subject), handedBack.has(subject))

/** Whether `subject` is a Batch member: its keys are its Batch's, which draws them. */
const isBatchMember = (subject: object): boolean => UndefinedOr.match(Spine.memberHoldsNow(), { onUndefined: constFalse, onDefined: (holds) => holds.isMember(subject) })

/**
 * Where earlier animations and Wards left `subject`, taken by a Ward mounting on it (`spine`): each value they set
 * that its Environment can't read back from the Subject, and the Ward's Snapshot has none of, drawn as its own at
 * rest, so it starts each from there and draws it with its own. Every other key it reads from the Subject, which may
 * have changed since. Its `initial` and what it carries keep theirs, and a Batch member's keys are its Batch's.
 */
// #1153 (ADR-0061, *Amendment (#1153)*): it knew nothing of them, so where several keys are drawn as one value its
// write dropped theirs and it started one from its identity. Q10: only what can't be read back, as a value the app has
// changed since a landing was undone. Before its first Retarget, which every binding makes after it registers. An
// Environment that reads every key back takes nothing, and a Subject no plain call and no Ward has drawn makes no `host`.
// At rest with no velocity of its own: a key it never drew reads none (`Spine.velocityAt`).
const takeEarlier = (subject: object, spine: Animatable): void => {
  const { readsBack, snapshot } = spine
  if (Predicate.isUndefined(readsBack)) return
  if (Bool.not(drawnBefore(subject))) return
  if (isBatchMember(subject)) return
  const host = spine.host()
  const left = UndefinedOr.map(fromPlain, (leftOn) => leftOn(subject, host.gate))
  const taken = Rec.filter(UndefinedOr.match(left, { onUndefined: () => handedBackOf(subject), onDefined: identity }), (_, key) => {
    if (Object.hasOwn(snapshot.values, key)) return false
    return Bool.not(readsBack(key))
  })
  if (Rec.isEmptyRecord(taken)) return
  snapshot.values = { ...snapshot.values, ...taken }
  host.gate.write(host.id, taken)
  host.recordFrame(taken)
}

/**
 * Where the Wards off `subject` left each key, laid over what `plain` holds, at rest: each hand-back of a key once,
 * by the plain spine of every gate, one made since among them, so a key it has drawn since keeps its own.
 */
// #1152 (ADR-0061, *Amendment (#1152)*): before its first animation since, as it's readied, so its legs start
// there, and the values its gate is written with as it comes back in are these, not the ones before the Ward.
const takeHandedBack = (plain: Plain, subject: object): void => {
  const back = handedBack.get(subject)
  if (Predicate.isUndefined(back)) return
  const { snapshot, took } = plain
  Arr.forEach(Rec.keys(back), (key) => {
    const given = UndefinedOr.getOrThrow(back[key])
    if (took[key] === given) return
    took[key] = given
    snapshot.values[key] = UndefinedOr.getOrThrow(given[key])
    snapshot.velocities[key] = 0
    snapshot.drawnAt[key] = snapshot.now()
  })
}

/**
 * `transition` with `skipAnimations` when its scope's animations are skipped (#468, Motion's
 * `useAnimate`, which hands its config's to each animation): a Ward's Subject's own config can skip it
 * too, and a plain Subject has none.
 */
const skippedIn = (env: AnimateEnv, transition: Config.WardicTransition | undefined): Config.WardicTransition | undefined => {
  if (Bool.not(env.skipAnimations())) return transition
  return { ...transition, skipAnimations: true } as Config.WardicTransition
}

/**
 * The resolution an **Imperative animation**'s legs run under (#433): none of the Override stack's,
 * so a Retarget that takes a key back never carries one as its own Keyframes or names.
 */
const IMPERATIVE: Spine.Resolution = {
  resolved: {},
  base: {},
  dragging: false,
  variant: undefined,
  active: { inView: false, focusedWithin: false, focused: false, hovered: false, pressed: false, dragged: false, dragging: false },
  transition: undefined,
  layers: [],
  names: VariantTree.NO_GESTURE_NAMES,
  layersOn: VariantTree.NO_GESTURE_STATES,
  ends: undefined,
  keyframes: undefined,
  change: undefined,
}

/** The target the Override stack had for each key at the spine's last Retarget: what a taken key is noted with. */
const lastTargetsOf = (host: Spine.SpineHost): Values.Values => UndefinedOr.match(host.lastResolution(), { onUndefined: () => Spine.NO_VALUES, onDefined: (last) => last.resolved })

/**
 * `key` taken by an Imperative animation from whatever runs it (#433): noted in `taking` with `noted`,
 * the target the Override stack has for it now, no longer returning, its Timeline value stopped, given
 * up by its owner, owned, and started where it's drawn toward `like`, noted in `started`. Its Own value
 * is read before it's taken, by the call (`readiedOf`) or the landing (`settableOrReported`); a run's
 * retake at a replay reads none, the call having read it.
 */
// #973 (ADR-0061, *Amendment (#973)*, Q3): read here, a key refused at the call had already taken the keys
// before it, of its Subject and of a list's earlier Subjects, ending the animations that drew them.
const takeKey = (host: Spine.SpineHost, taking: Map<string, Spine.TakenNote>, key: string, noted: Spine.TakenNote, like: number | string, started: Record<string, string>): void => {
  taking.set(key, noted)
  host.returning().delete(key)
  // Its Timeline value stops while the animation draws the key (#240).
  const timelineKeys = host.timelineKeys()
  if (Predicate.isNotUndefined(timelineKeys)) timelineKeys.taken(key)
  const owner = host.owners.get(key)
  if (Predicate.isNotUndefined(owner)) host.giveUp(key, owner)
  host.startKey(key, like, started)
}

/**
 * `key`'s Own value read, where it has no `initial` value: a key the Subject lacks, or can't write, is
 * its Environment's error, naming it.
 */
// Per key at a call and at a landing, the hot path (effect-first.md): a statement.
const readOwn = (host: Spine.SpineHost, key: string): void => {
  if (!Object.hasOwn(host.initialValues, key)) host.ownValue(key)
}

/** Whether a Transition end may set a key drawn by `owner`: none draws it, or its leg is done. */
const endFree = (owner: Spine.Running | undefined): boolean => {
  if (Predicate.isUndefined(owner)) return true
  return owner.done
}

/** An Imperative animation's track, which moves between its Subject's plain spine and a Ward's as the Ward mounts and comes off. */
interface MovingTrack extends Spine.ImperativeTrack {
  /** Under way: its legs ended where they are, and run on through `next` from the Playhead's time, with the keys it still draws. */
  readonly moveTo: (next: Spine.SpineHost) => void
  /** Not under way: it runs through `next` from now on, its next run taking every key, as a call made then does. */
  readonly rehost: (next: Spine.SpineHost) => void
  /** Under way: its legs ended where they are, and it ends without landing, as one a later animation takes every key from. */
  readonly endTaken: () => void
}

/**
 * What a Ward's spine notes a key it takes over with: its last Retarget's target for the key, or, before its first,
 * that Retarget's, as a call made just after the mount is noted.
 */
// #1128 (ADR-0061, *Amendment (#1128)*, Q6).
const takenOverNotesOf = (host: Spine.SpineHost, keys: Values.Values): Readonly<Record<string, Spine.TakenNote>> =>
  UndefinedOr.match(host.lastResolution(), { onUndefined: () => Rec.map(keys, () => Spine.NOTED_AT_RETARGET), onDefined: (last) => last.resolved })

/**
 * An **Imperative animation** of a Subject (#433), through its spine's `host`: it takes `target`'s
 * keys from whatever runs them, each noted with the target the Override stack has for it now, so a
 * Retarget leaves it where the animation leaves it until that target changes (Motion's latest-wins).
 * Its legs start where the keys are drawn, with their velocity, on `given` (a key with none of its own
 * on its Default transition), reduced motion as the provider says, and run through `head` once
 * {@link Spine.ImperativeTrack.run} is called. Once they land, none taken, its target's Transition
 * end is set (#896), and put back by a cancel or a run again. Its keys, the end's too, were read before
 * it's made (`readiedOf`); one the Subject can no longer set by a landing is reported there and left as it
 * is, and the rest of the end set (#970).
 */
// #746 (ADR-0067, *Amendment (#746)*, decision 10): here, not in the spine, so an app that never animates
// imperatively ships none of it; the spine hands over what it takes (`SpineHost`).
const imperativeTrackOf = (builtOn: Spine.SpineHost, target: VariantTarget.Target, given: Config.WardicTransition | undefined, head: Playback.Playhead, hooks: Spine.ImperativeHooks): MovingTrack => {
  const { keepTheRest, subject, positionalKeys, defaultTransition, unitScale, readVelocity, measuredPairs, variableValues } = builtOn
  // The spine it runs through, and what its legs, landing and controls work with: its Subject's plain spine, or
  // the Ward's on it, moving as a Ward mounts on its Subject (#1128) and comes off it (#1152). The names are `rehost`'s
  // too, kept in step.
  let host = builtOn
  let { snapshot, owners, gate, forget, endLeg, live, own, legProgram, legEnded, turnBack, id, recordFrame, runtime, subjectRules } = builtOn
  // Moved onto a Ward's spine while it wasn't under way: its next run takes every key there (#1128).
  let takesAll = false
  /** A leg of an Imperative animation, forked as a Retarget's are; it lands on its track. */
  // Data-first: a pipe's curried forms are two closures more for every leg (#618, H1).
  const runImperative = (running: Spine.Running, program: Effect.Effect<unknown, never, WardicServices.WardicServices>): void => {
    const at = runs
    running.fiber = runtime.runFork(Effect.asVoid(Effect.onExit(program, (exit) => {
      if (at === runs) supersededAt(running)
      return legEnded(running)(exit)
    })))
  }
  const to = target.values
  const ends = target.transitionEnd
  const before = lastTargetsOf(host)
  const started: Record<string, string> = {}
  let measuring: Array<string> | undefined
  // Each key taken from whatever runs it, noted with its target now, and started where it's drawn.
  // Its velocity read now (#464), as its legs are built.
  const takenNow = host.taking()
  // Where a Path's axis this target leaves out rests (#574), before its keys are taken below.
  const rests = Spine.restsOf(owners, to)
  Arr.forEach(Rec.keys(to), (key) => {
    const like = UndefinedOr.getOrThrow(to[key])
    takeKey(host, takenNow, key, before[key], like, started)
    if (measuredPairs.needs(key, UndefinedOr.getOrThrow(snapshot.values[key]), like)) {
      if (Predicate.isUndefined(measuring)) measuring = []
      measuring.push(key)
    }
  })
  keepTheRest()
  let from: Values.Values = Rec.map(to, (_, key) => UndefinedOr.getOrThrow(snapshot.values[key]))
  let stops: RetargetLegs.StopsByKey | undefined
  if (Predicate.isNotUndefined(target.keyframes)) {
    const begun = RetargetLegs.keyframesFrom(from, to, target.keyframes)
    from = begun.from
    stops = begun.stops
  }
  const reduce = host.reducedMotion()
  const skipped = host.skipAnimations()
  let measured: RetargetLegs.MeasuredPairs | undefined
  if (Bool.and(Bool.not(Bool.or(reduce, skipped)), Predicate.isNotUndefined(measuring))) measured = Spine.measuredOf(measuredPairs, subject, UndefinedOr.getOrThrow(measuring), from, to, snapshot.values, stops, runtime, id)
  // Built once: a seek or a replay runs the same legs, from the same start, with the same velocities.
  const built = RetargetLegs.legsOf(from, to, given, reduce, skipped, positionalKeys, defaultTransition, readVelocity, undefined, stops, measured, snapshot.values, rests, unitScale)
  const variables = Spine.holdsVariable(variableValues, from, to, stops)
  const legs = Arr.map(built, (leg) => RetargetLegs.mapMachine(leg, Playback.drive(head)))
  let runnings: ReadonlyArray<Spine.Running> = Spine.NO_RUNNING
  let left = 0
  // What its Transition end's keys were before it set them (Q5): `undefined` until it has.
  let overwritten: Values.Values | undefined
  // Its runs, stops and cancels, counted: what a landing waiting on a flush checks it's still for.
  let runs = 0
  // `values` drawn at once, at rest: newer than the legs that let them go (#464).
  const setAtRest = (values: Values.Values): void => {
    snapshot.values = { ...snapshot.values, ...values }
    snapshot.velocities = { ...snapshot.velocities, ...Rec.map(values, () => 0) }
    const now = snapshot.now()
    Arr.forEach(Rec.keys(values), (key) => {
      snapshot.drawnAt[key] = now
    })
    gate.write(id, values)
    recordFrame(values)
  }
  /**
   * Its **Transition end** set (#896, ADR-0061 *Amendment (#896)*, Q2 and Q4): each key no leg draws
   * now taken as the keys it animates are, started where it's drawn, then set at once.
   */
  // Each of `values`' keys `only` picks taken as the call took its own (`takeKey`), noted with `notes`: the
  // Override stack's targets now for an end's keys as it's set and a run's again as it starts (#951), a Ward's as it
  // takes the animation over (#1128).
  const takeEach = (values: Values.Values, only: (key: string) => boolean, notes: Readonly<Record<string, Spine.TakenNote>>): void => {
    const takingNow = host.taking()
    const startedNow: Record<string, string> = {}
    Arr.forEach(Rec.keys(values), (key) => {
      if (only(key)) takeKey(host, takingNow, key, notes[key], UndefinedOr.getOrThrow(values[key]), startedNow)
    })
  }
  // Whether an end's `key` can still be set, else reported: one its Subject has lost, or can no longer
  // write, since the call read it is reported at the landing and left as it is, and the rest of the end is
  // set (#970).
  const settableOrReported = (key: string): boolean => {
    try {
      readOwn(host, key)
      return true
    } catch (defect) {
      runtime.runFork(Report.failure(`wardic.animate: a Transition end's "${key}" couldn't be set, the rest of it set and the animation landed`, Cause.die(defect)))
      return false
    }
  }
  const writeEnds = (values: Values.Values): void => {
    const free = Rec.filter(values, (_, key) => endFree(owners.get(key)) && settableOrReported(key))
    if (Rec.isEmptyRecord(free)) return
    takeEach(free, constTrue, lastTargetsOf(host))
    // Kept from an earlier landing a run from its end didn't put back: what they were before any.
    if (Predicate.isUndefined(overwritten)) overwritten = Rec.map(free, (_, key) => UndefinedOr.getOrThrow(snapshot.values[key]))
    setAtRest(free)
  }
  /**
   * Its Transition end's keys put back as they were before it was set (Q5): at a cancel, a seek or a
   * replay, each a key no leg has drawn since, a later call's or the Subject's own. The next landing
   * sets them again.
   */
  const putBack = (): void => {
    if (Predicate.isUndefined(overwritten)) return
    // Its take left each without an owner: one since is a later animation's, which wins.
    const back = Rec.filter(overwritten, (_, key) => Predicate.isUndefined(owners.get(key)))
    overwritten = undefined
    if (Bool.not(Rec.isEmptyRecord(back))) setAtRest(back)
  }
  // Whether its `i`th leg snaps (#468's skip, reduced motion's positional keys): it lands on its next
  // frame, its keys landed from its start, so a take before then takes nothing in flight, as Motion's
  // skipped value makes no animation. Its machine read only for a leg that lost a key.
  const snaps = (i: number): boolean => Machine.durationOf(machineOf(UndefinedOr.getOrThrow(built[i]))) === 0
  // A leg the Subject's own Retarget carried on, toward the same target, as its own (Q7): the call has lost it.
  let carried = false
  // Taken (#896's Q3, #951): a key it animates taken from its leg mid-flight, by a later animation or the
  // Subject's own target, or a leg carried off whole. A leg that lost one has fewer than it started
  // with; one taken after its leg landed doesn't count, as Motion's, nor one that snaps.
  const taken = (): boolean => {
    if (carried) return true
    return Arr.some(runnings, (running, i) => Bool.and(running.count < Rec.size(running.targets), Bool.not(snaps(i))))
  }
  // Landed: its Transition end set at the flush after its last leg's frame, then the landing told
  // after the flush that draws it, so the landing includes it (ADR-0057 decision 4). Taken, it ends
  // without landing, its end dropped, as Motion's call never resolves (ADR-0061 *Amendment (#951)*).
  // A run, a stop or a cancel since makes each wait stale: a take reported synchronously, then a seek
  // in the same task, or a stop between its end and its landing, tells none.
  const landed = (): void => {
    const at = runs
    if (taken()) {
      return gate.afterFlush(() => {
        if (at === runs) hooks.settled(false)
      })
    }
    if (Predicate.isUndefined(ends)) {
      return gate.afterFlush(() => {
        if (at === runs) hooks.settled(true)
      })
    }
    gate.afterFlush(() => {
      if (at !== runs) return
      writeEnds(ends)
      gate.afterFlush(() => {
        if (at === runs) hooks.settled(true)
      })
    })
  }
  // A leg landed, or was Superseded (#951): the last lands the track, or finds it taken.
  const legDone = (): void => {
    left--
    if (left === 0) landed()
  }
  const landing: Spine.Landing = {
    report: constVoid,
    settled: legDone,
    failed: hooks.failed,
  }
  /**
   * A leg of this run ended **Superseded** (#951), told at its end, as it settles nothing of this
   * track's: carried on by the Subject's own Retarget as its own, its landing the Retarget's now (Q7);
   * or with every key taken, a count of 0 (only a take lowers it), which `taken` reads. Either counts
   * toward the track's landing, which finds it taken.
   */
  // Here, not in the spine, so an app with no Imperative animation pays nothing for it.
  const supersededAt = (running: Spine.Running): void => {
    if (running.landing !== landing) {
      carried = true
      return legDone()
    }
    if (running.count === 0) legDone()
  }
  // Its legs ended where they are: the keys they draw are drawn by none.
  const end = (): void =>
    Arr.forEach(runnings, (running) => {
      forget(running)
      if (Bool.not(running.done)) endLeg(running)
    })
  // Whether a run starts at its end, going forward, its end set: it lands at once, so its end stays,
  // with no frame without it (a seek to the end, `complete()`). Its duration read only then.
  const fromItsEnd = (): boolean => {
    if (Predicate.isUndefined(overwritten)) return false
    if (head.speed < 0) return false
    return head.time >= duration()
  }
  // A key another leg draws: a later animation's, or the Subject's own.
  const drawnByAnother = (key: string): boolean => Predicate.isNotUndefined(owners.get(key))
  // Its legs started from the Playhead's time.
  const start = (): void => {
    left = legs.length
    Spine.tellStarted(live, legs)
    runnings = Arr.map(legs, (leg) => {
      const running = Spine.runningOf(leg.to, IMPERATIVE, landing, leg._tag)
      own(running)
      runImperative(running, legProgram(leg, running, variables))
      return running
    })
    // A target with no key lands at once.
    if (left === 0) landed()
  }
  // Run again, it takes each of its keys from whatever draws it now, as the call took them (#951): one leg draws
  // a key. The first run's are taken already. Moved onto a Ward's spine since its last, it takes every key there,
  // as a call made then does (#1128).
  const takeAgain = (): void => {
    if (takesAll) {
      takesAll = false
      return takeEach(to, constTrue, takenOverNotesOf(host, to))
    }
    if (runs > 1) takeEach(to, drawnByAnother, lastTargetsOf(host))
  }
  const run = (): void => {
    runs++
    end()
    carried = false
    takeAgain()
    if (Bool.not(fromItsEnd())) putBack()
    start()
  }
  // Onto a Ward's spine (#1128), or back onto its plain one (#1152): what it works with is `next`'s from now on, the
  // names the `let` above binds, kept in step.
  const rehost = (next: Spine.SpineHost): void => {
    host = next
    ;({ snapshot, owners, gate, forget, endLeg, live, own, legProgram, legEnded, turnBack, id, recordFrame, runtime, subjectRules } = next)
    takesAll = true
  }
  // Moved under way, taken over by a Ward (#1128) or handed back as it comes off (#1152): its legs end on the spine they
  // ran on and run on through `next`'s from the Playhead's time. It takes the keys it still draws; a key a later
  // animation took stays that one's, its leg starting without it as a take leaves it, and whatever drew the key on
  // `next` still drawing it (a binding may register after its first Retarget).
  const moveTo = (next: Spine.SpineHost): void => {
    const drawn = Rec.filter(to, (_, key) => drawsNow(owners.get(key)))
    runs++
    end()
    rehost(next)
    takesAll = false
    carried = false
    takeEach(drawn, constTrue, takenOverNotesOf(next, drawn))
    const lost = Arr.filter(Rec.keys(to), (key) => Bool.not(Object.hasOwn(drawn, key)))
    const drewThere = Arr.map(lost, (key) => owners.get(key))
    start()
    Arr.forEach(lost, (key, i) => {
      next.giveUp(key, UndefinedOr.getOrThrow(owners.get(key)))
      owners.set(key, drewThere[i])
    })
    next.keepTheRest()
  }
  // Whether `owner` is one of its legs.
  const drawsNow = (owner: Spine.Running | undefined): boolean => Arr.some(runnings, (running) => running === owner)
  const cancel = (): void => {
    runs++
    end()
    turnBack()
    putBack()
    // Put back at once, its keys where it started them.
    setAtRest(from)
  }
  // Each leg's machine, run from its start to rest, apart from the Playhead, which it would move: a
  // blend's built with the Subject's Key rules.
  const duration = (): number =>
    Arr.reduce(built, 0, (longest, leg) => Math.max(longest, Machine.durationOf(machineOf(leg))))
  const machineOf = (leg: RetargetLegs.Leg): Machine.Machine<Frame.Frame<unknown>> => {
    if (leg._tag === "Blend") return runtime.runSync(Effect.suspend(leg.machine).pipe(InterpolatorRegistry.withKeyRules(subjectRules)))
    return leg.machine() as Machine.Machine<Frame.Frame<unknown>>
  }
  const stop = (): void => {
    runs++
    end()
    turnBack()
  }
  // Its Ward come off for its Subject's exit (#1152, Q14): the exit takes it over from where its legs end.
  const endTaken = (): void => {
    runs++
    end()
    hooks.settled(false)
  }
  return { run, stop, cancel, duration, moveTo, rehost, endTaken }
}

/**
 * A call's transition on its target's own (#896, ADR-0061 *Amendment (#896)*, Q1): the options' fields
 * laid over the target's, shallowly, as `inherit: true` lays a target's over its Subject's. Motion's
 * `animate` reads the options alone.
 */
// Its own handed back as it is with no options, so the legs' decode cache (#66) holds for it. Its
// `inherit` has nothing above it in a call: the legs read none (`RetargetLegs`' `NOT_DEFINING`).
const overOwn = (own: Config.WardicVariantTransition | undefined, given: Config.WardicTransition | undefined): Config.WardicTransition | undefined => {
  if (Predicate.isUndefined(own)) return given
  if (Predicate.isUndefined(given)) return own as Config.WardicTransition
  return { ...own, ...given } as Config.WardicTransition
}

/** A Subject's animation, its keys read and none taken yet: its target, and the spine it runs through. */
interface Readied<S extends object> {
  readonly subject: S
  /** Its Environment's Subjects: what its plain spine is made with, once a Ward is off its Subject. */
  // #1152 (ADR-0061, *Amendment (#1152)*).
  readonly subjects: Subjects<S>
  readonly target: VariantTarget.Target
  readonly host: Spine.SpineHost
  /** Its plain spine: `undefined` for a Ward's Subject's, which runs through the Subject's own. */
  readonly plain: Plain | undefined
  /** The Ward on its Subject, whose spine it runs through: `undefined` for a plain Subject's. */
  readonly ward: Animatable | undefined
}

/**
 * `subject`'s animation of `variant`, readied: each key the target names, its Transition end's then its
 * values', read as its Environment reads it, so one the Subject can't take is an error now, naming it.
 * A call readies each of its Subjects before it builds any track ({@link trackOf}), so a call refused here
 * has taken nothing: an animation it would have taken a key from runs on.
 */
// #973 (ADR-0061, *Amendment (#973)*, Q1): tracks took their keys as each was built, so a later key's
// refusal, its Subject's or a later Subject's, ended the animations that drew the keys taken before it.
const readiedOf = <S extends object>(env: AnimateEnv, subjects: Subjects<S>, subject: S, variant: Config.WardicVariant): Readied<S> => {
  const target = VariantTarget.resolveTarget(variant, undefined, undefined, VariantTarget.NO_VARIANT_STATE)
  // A function given as the target (past the types) that throws is an error at the call, as a key it
  // can't take is: the call takes nothing (#979; ADR-0074 keeps a refusal at the call a throw).
  if (Option.isSome(target.failure)) throw target.failure.value.defect
  const own = wardedSubjects.get(subject)
  if (Predicate.isNotUndefined(own)) return readOwnValues({ subject, subjects, target, host: own.host(), plain: undefined, ward: own })
  const plain = plainOf(env, subjects, subject)
  takeHandedBack(plain, subject)
  return readOwnValues({ subject, subjects, target, host: plain.spine.host(), plain, ward: undefined })
}

/**
 * `readied`'s Own values read, its Transition end's keys then its target's: an error the Environment's
 * read throws is thrown, naming the first key it can't take.
 */
// Its end's first, as #970 read them, so a key refused in both names the end's. Per key at a call, the hot
// path (effect-first.md): statements, a loop's body its closure.
const readOwnValues = <S extends object>(readied: Readied<S>): Readied<S> => {
  const { host, target } = readied
  const ends = target.transitionEnd
  if (Predicate.isNotUndefined(ends)) Arr.forEach(Rec.keys(ends), (key) => readOwn(host, key))
  Arr.forEach(Rec.keys(target.values), (key) => readOwn(host, key))
  return readied
}

/**
 * `plain` into `env`'s gate as an animation of `subject` comes under way on it: the first brings it in with every
 * value it holds, where the Wards off its Subject left them among them, so a transform it draws keeps the keys it
 * isn't animating.
 */
const joinGate = (env: AnimateEnv, plain: Plain, subject: object): void => {
  if (plain.running === 0) {
    takeHandedBack(plain, subject)
    plain.unregister = env.gate.register(plain.id, { target: subject })
    if (Bool.not(Rec.isEmptyRecord(plain.snapshot.values))) env.gate.write(plain.id, plain.snapshot.values)
  }
  plain.running++
}

/** `plain` out of `env`'s gate once its last animation is done, after the flush of its last frame. */
const partGate = (env: AnimateEnv, plain: Plain): void => {
  plain.running--
  if (plain.running === 0) env.gate.afterFlush(() => {
    if (plain.running === 0) plain.unregister()
  })
}

/**
 * A readied Subject's animation (`readiedOf`): through its spine when it's a Ward's Subject's, else through
 * its plain spine, in the gate while any of its animations runs. Under way, it moves onto a Ward's spine as the
 * Ward mounts on its Subject, and back onto its plain spine once the Ward is off it; played again, it runs through
 * whichever is its Subject's then.
 */
// #1128 (ADR-0061, *Amendment (#1128)*): onto the Ward's. #1152 (ADR-0061, *Amendment (#1152)*): back, where one
// left on the Ward's spine ended with it and never landed.
const trackOf = <S extends object>(env: AnimateEnv, readied: Readied<S>, given: Config.WardicTransition | undefined, head: Playback.Playhead, settled: (landed: boolean) => void): Spine.ImperativeTrack => {
  const { subject, subjects, target, host } = readied
  const transition = skippedIn(env, overOwn(target.transition, given))
  // The spine it runs through: `plain`, or, while that's `undefined`, the spine of `on`, the Ward on its Subject.
  let plain = readied.plain
  let on = readied.ward
  // Under way: in its Subject's `underWay`, and, on its plain spine, in the gate.
  let live = false
  // What it runs through from now: `ward`'s spine, or its plain spine with none.
  const hostOn = (ward: Animatable | undefined): Spine.SpineHost => {
    on = ward
    if (Predicate.isNotUndefined(ward)) {
      plain = undefined
      return ward.host()
    }
    const back = plainOf(env, subjects, subject)
    plain = back
    return back.spine.host()
  }
  // Under way, onto `ward`'s spine, or back onto its plain spine with none, in the gate: its legs end where they
  // are and run on through the other from the Playhead's time, with the keys they still draw. At its Subject's
  // exit, ended there.
  const moveOn: MoveOn = (ward, exit) => {
    if (exit) return track.endTaken()
    if (ward === on) return
    if (Predicate.isNotUndefined(plain)) partGate(env, plain)
    const next = hostOn(ward)
    if (Predicate.isNotUndefined(plain)) joinGate(env, plain, subject)
    track.moveTo(next)
  }
  const enter = (): void => {
    // Played again since a Ward mounted on its Subject, or came off it, it runs through whichever spine is its
    // Subject's now, taking every key there.
    const ward = wardedSubjects.get(subject)
    if (ward !== on) track.rehost(hostOn(ward))
    // Last to run, it's the last moved.
    const running = underWayOf(subject)
    running.delete(moveOn)
    running.add(moveOn)
    if (live) return
    live = true
    if (Predicate.isNotUndefined(plain)) joinGate(env, plain, subject)
  }
  const leave = (): void => {
    if (Bool.not(live)) return
    live = false
    underWayOf(subject).delete(moveOn)
    if (Predicate.isNotUndefined(plain)) partGate(env, plain)
  }
  const track = imperativeTrackOf(host, target, transition, head, {
    settled: (landed) => {
      leave()
      settled(landed)
    },
    failed: () => leave(),
  })
  return {
    run: () => {
      enter()
      track.run()
    },
    stop: () => {
      track.stop()
      leave()
    },
    cancel: () => {
      enter()
      track.cancel()
      leave()
    },
    duration: track.duration,
  }
}

/** The transition `T` without its `delay`, each arm: `animate`'s and a Segment's take their own. */
type WithoutDelayOf<T> = T extends unknown ? { readonly [K in keyof T as Exclude<K, "delay">]: T[K] } : never

/** A transition without its `delay`, each arm. */
type WithoutDelay = WithoutDelayOf<Config.WardicTransition>

/** `animate`'s options over the transition `T`: its `delay` each Subject's, and `onComplete`. */
type AnimateOptionsOver<T> = WithoutDelayOf<T> & EachDelay & {
  readonly onComplete?: (() => void) | undefined
}

/** A `delay` that may be each Subject's (Motion's `delay(i, n)`; `stagger()` is #436). */
interface EachDelay {
  readonly delay?: number | ((index: number, count: number) => number) | undefined
}

/**
 * `animate`'s options: a transition, laid field by field over the target's own, its `delay` a number,
 * or a function of each Subject's index and their count, such as `stagger(0.05)`; and `onComplete`,
 * called as it lands, each Subject's `transitionEnd` already set and the animation already `"finished"`,
 * so one that throws is reported and leaves it finished. Motion's, though Motion's `animate` runs on the
 * options alone.
 */
export type WardicAnimateOptions = AnimateOptionsOver<Config.WardicTransition>

/**
 * {@link WardicAnimateOptions} for a Subject whose keys are `K`: its transition's entries are under
 * `K`'s names, as {@link Config.WardicTransitionFor}'s, `default` for the rest.
 */
// #952: `@wardic/object`'s and `@wardic/three`'s `animate`, by the Subject the call names.
export type WardicAnimateOptionsFor<K extends string> = AnimateOptionsOver<Config.WardicTransitionFor<Exclude<K, "onComplete">>>

/** A call's options without its `onComplete`: its transition. */
const withoutComplete = (given: WardicAnimateOptions): Readonly<Record<string, unknown>> => {
  const { onComplete: _onComplete, ...rest } = given as Readonly<Record<string, unknown>>
  return rest
}

/** Each Subject's transition: its `delay` worked out for it (Motion's `delay(i, n)`). */
const transitionFor = (options: WardicAnimateOptions | undefined, index: number, count: number): Config.WardicTransition | undefined =>
  UndefinedOr.map(options, (given) => {
    const { delay, ...rest } = withoutComplete(given)
    if (Predicate.isFunction(delay)) return { ...rest, delay: (delay as (index: number, count: number) => number)(index, count) } as Config.WardicTransition
    if (Predicate.isUndefined(delay)) return rest as Config.WardicTransition
    return { ...rest, delay } as Config.WardicTransition
  })

/** A Batch call's transition (#665): the options without `onComplete`, a `stagger()` delay kept for the Batch to count its movers. */
const batchTransitionOf = (options: WardicAnimateOptions | undefined): Config.WardicTransition | undefined =>
  UndefinedOr.map(options, (given) => withoutComplete(given) as Config.WardicTransition)

/** A Batch call's track over `members` (every member when left out), driven by `head`: the call's options its transition. */
const batchTrackOf = (env: AnimateEnv, binding: BatchCalls, target: Readonly<Record<string, unknown>>, members: ReadonlyArray<number> | undefined, options: WardicAnimateOptions | undefined, head: Playback.Playhead, settled: (landed: boolean) => void): Spine.ImperativeTrack =>
  binding.track({
    target,
    transition: batchTransitionOf(options),
    reducedMotion: env.reducedMotion(),
    skipAnimations: skipsBatchCall(env, options),
    head,
    settled: () => settled(true),
    taken: () => settled(false),
    members,
  })

/** Whether a Batch call lands at once: its scope's animations are skipped, or its own `skipAnimations` (#468). */
const skipsBatchCall = (env: AnimateEnv, options: WardicAnimateOptions | undefined): boolean => {
  if (env.skipAnimations()) return true
  return UndefinedOr.match(options, { onUndefined: () => false, onDefined: (given) => given.skipAnimations === true })
}

/** Where an animation is: `"idle"`, `"running"`, `"paused"` or `"finished"`. Motion's `AnimationPlayState`. */
export type WardicPlayState = "idle" | "running" | "paused" | "finished"

/** How an animation ended: whether it landed. */
export interface WardicAnimationEnd {
  /** It arrived: it landed at its end, or `complete()` took it there. False when it was stopped, cancelled or taken over. */
  readonly landed: boolean
}

/**
 * What `animate` returns: an animation's controls, and a promise of its landing, so it can be awaited.
 * Motion's `AnimationPlaybackControls`.
 */
// #433: every Subject's legs run through one Playhead.
export interface WardicPlaybackControls extends PromiseLike<void> {
  /** Seconds played, a delay included. Set, it seeks: each key starts again there, holding while paused. */
  time: number
  /** How fast it plays: 1 as given, 2 twice as fast, 0 held, below 0 backwards. */
  speed: number
  /** How long it runs, in seconds: its longest Subject's longest key, a spring's to rest. */
  readonly duration: number
  /**
   * Where it is: `"running"`, `"paused"`, `"finished"` once it lands, and `"idle"` after `stop()` or
   * `cancel()`, or once a later animation has taken one of its keys and the rest have landed.
   */
  readonly state: WardicPlayState
  /**
   * Resolves when it lands, or at `complete()`; never at `stop()` or `cancel()`, nor once a later
   * animation takes one of its keys, as Motion's.
   */
  readonly finished: Promise<void>
  /**
   * Resolves once it ends, however it ends, with whether it landed: `landed` at its landing or
   * `complete()`, and not at `stop()`, `cancel()`, or once a later animation takes one of its keys.
   * It never rejects. Each time it plays has its own: played again, sought or completed after it ended,
   * it gives a new one.
   *
   * @example
   * setBusy(true)
   * try {
   *   await controls.ended
   * } finally {
   *   setBusy(false)
   * }
   */
  // #955 (ADR-0061, *Amendment (#955)*): Wardic's own, beside Motion's `finished`.
  readonly ended: Promise<WardicAnimationEnd>
  /** Play it on: from where it's paused, or again from its start once it's finished or cancelled. Not after `stop()`. */
  readonly play: () => void
  /** Hold it where it is. */
  readonly pause: () => void
  /** End it where it is, for good: its keys stay there. */
  readonly stop: () => void
  /** End it, and put its keys back where it started them. */
  readonly cancel: () => void
  /** Go to its end at once, and finish. */
  readonly complete: () => void
}

/** What a scope hears of its animations: each one's start and its end, however it ended. */
export interface AnimationWatch {
  readonly started: (controls: WardicPlaybackControls) => void
  /** It's no longer in flight: `landed` when it finished. */
  readonly ended: (controls: WardicPlaybackControls, landed: boolean) => void
}

/**
 * A run's outcome as a promise: made at its first read, resolved once, and renewed for the next run. A run
 * is what the scope's watch hears of an animation, from a start to its end.
 */
interface RunPromise<A> {
  /** This run's promise, made as it's first read: resolved already when the run has its outcome. */
  readonly get: () => Promise<A>
  /** The run's outcome, `value`, read yet or not. */
  readonly resolve: (value: A) => void
  /** A new run: the next read makes a new promise. */
  readonly renew: () => void
}

/** A promise of each run's outcome, nothing made until it's read (#955: `finished` and `ended`). */
const runPromiseOf = <A>(): RunPromise<A> => {
  let promise: Promise<A> | undefined
  let settle: ((value: A) => void) | undefined
  let outcome: Option.Option<A> = Option.none()
  return {
    get: () => {
      if (Predicate.isNotUndefined(promise)) return promise
      promise = Option.match(outcome, {
        onSome: (value) => Promise.resolve(value),
        onNone: () =>
          new Promise<A>((settleWith) => {
            settle = settleWith
          }),
      })
      return promise
    },
    resolve: (value) => {
      outcome = Option.some(value)
      if (Predicate.isNotUndefined(settle)) settle(value)
    },
    renew: () => {
      promise = undefined
      settle = undefined
      outcome = Option.none()
    },
  }
}

/** A run that landed, as `ended` gives it. */
const LANDED: WardicAnimationEnd = Object.freeze({ landed: true })

/** A run that ended without landing: stopped, cancelled or taken over. */
const NOT_LANDED: WardicAnimationEnd = Object.freeze({ landed: false })

/** How a run ended, as `ended` gives it. */
const endOf: (landed: boolean) => WardicAnimationEnd = /*#__PURE__*/ Bool.match({ onTrue: () => LANDED, onFalse: () => NOT_LANDED })

/** Playback controls over `tracks`, all run through `head`, started now: a throw from `onComplete` reported on `runtime`. */
const controlsOf = (
  tracks: ReadonlyArray<Spine.ImperativeTrack>,
  head: Playback.Playhead,
  watch: AnimationWatch,
  onComplete: (() => void) | undefined,
  runtime: AnimateEnv["runtime"],
): {
  readonly controls: WardicPlaybackControls
  readonly settledOne: (landed: boolean) => void
} => {
  let state: WardicPlayState = "running"
  let stopped = false
  let landed = 0
  // Whether a Subject's part ended without landing, a key of it taken by a later animation (#951).
  let anyTaken = false
  const finished = runPromiseOf<void>()
  // Each run's end, however it ended (#955): a run is what `watch` hears, from its start to its end.
  const ended = runPromiseOf<WardicAnimationEnd>()
  let duration: number | undefined
  const durationNow = (): number => {
    if (Predicate.isUndefined(duration)) duration = Arr.reduce(tracks, 0, (longest, track) => Math.max(longest, track.duration()))
    return duration
  }
  const runAll = (): void => {
    landed = 0
    anyTaken = false
    Arr.forEach(tracks, (track) => track.run())
  }
  const end = (how: WardicPlayState, landedNow: boolean): void => {
    const was = state
    state = how
    if (Bool.or(was === "running", was === "paused")) {
      ended.resolve(endOf(landedNow))
      watch.ended(controls, landedNow)
    }
  }
  // A new run, from an end: its own `ended`, and the watch told it started.
  const newRun = (): void => {
    ended.renew()
    watch.started(controls)
  }
  const restart = (): void => {
    const was = state
    state = "running"
    if (Bool.or(was === "finished", was === "idle")) newRun()
  }
  const controls: WardicPlaybackControls = {
    get time() {
      return head.time
    },
    set time(at: number) {
      Playback.seek(head, at)
      // A seek of one that isn't running holds where it goes, as Motion's.
      if (state !== "running") {
        Playback.pause(head)
        if (Bool.or(state === "finished", state === "idle")) {
          finished.renew()
          newRun()
        }
        state = "paused"
      }
      runAll()
    },
    get speed() {
      return head.speed
    },
    set speed(speed: number) {
      Playback.setSpeed(head, speed)
    },
    get duration() {
      return durationNow()
    },
    get state() {
      return state
    },
    get finished() {
      return finished.get()
    },
    get ended() {
      return ended.get()
    },
    then: (onResolve, onReject) => controls.finished.then(onResolve, onReject),
    play: () => {
      if (stopped) return
      if (state === "paused") {
        Playback.play(head)
        state = "running"
        return
      }
      if (state === "running") return
      // Again from its start: its end when it plays backwards.
      finished.renew()
      Playback.play(head)
      Playback.seek(head, Bool.match(head.speed < 0, { onTrue: durationNow, onFalse: () => 0 }))
      restart()
      runAll()
    },
    pause: () => {
      if (stopped) return
      Playback.pause(head)
      if (state === "running") state = "paused"
    },
    stop: () => {
      stopped = true
      Arr.forEach(tracks, (track) => track.stop())
      end("idle", false)
    },
    cancel: () => {
      Arr.forEach(tracks, (track) => track.cancel())
      Playback.seek(head, 0)
      end("idle", false)
    },
    complete: () => {
      if (stopped) return
      if (state !== "running") restart()
      Playback.play(head)
      Playback.seek(head, durationNow())
      runAll()
    },
  }
  // Each Subject's legs landed, or ended with a key taken: the last lands the animation, or, with one
  // taken, ends it without landing, as a stop does (#951, Q1 and Q5). Motion's never resolves then.
  const settledOne = (landedOne: boolean): void => {
    landed++
    if (Bool.not(landedOne)) anyTaken = true
    if (landed < tracks.length) return
    if (anyTaken) {
      stopped = true
      return end("idle", false)
    }
    finished.resolve(undefined)
    // Finished before its onComplete runs, as Motion's `finish()`: a throw there leaves it finished, and
    // is reported each time it lands (#977; ADR-0074, *Amendment (#979, group A)*).
    end("finished", true)
    UndefinedOr.map(onComplete, (complete) => {
      try {
        complete()
      } catch (defect) {
        runtime.runFork(Report.callbackFailed("wardic.animate: an onComplete failed", Cause.die(defect)))
      }
    })
  }
  return { controls, settledOne }
}

/** An animation of no Subject: finished at once (a server's, or a subject that matched none). */
export const finishedControls = (): WardicPlaybackControls => {
  const done = Promise.resolve()
  return {
    time: 0,
    speed: 1,
    duration: 0,
    state: "finished",
    finished: done,
    ended: Promise.resolve(LANDED),
    then: (onResolve, onReject) => done.then(onResolve, onReject),
    play: constVoid,
    pause: constVoid,
    stop: constVoid,
    cancel: constVoid,
    complete: constVoid,
  }
}

/**
 * Where a Segment starts in a sequence: seconds in, `1.5`; after or before the end of the Segment
 * before, `"+0.5"` or `"-0.5"`; at its start, `"<"`, or around it, `"<+0.5"` or `"<-0.5"`; or a label's
 * name. Motion's `SequenceTime`.
 */
export type WardicSequenceTime = number | "<" | `+${number}` | `-${number}` | `<+${number}` | `<-${number}` | (string & {})

/** A label in a sequence: a name for where the Segment before ends, or `{ name, at }` for a time of its own. Motion's. */
export type WardicSequenceLabel = string | { readonly name: string; readonly at: WardicSequenceTime }

/**
 * A Segment's options: a transition, with a value's own entries laid over it; its `delay`, a number or
 * a function of each Subject's index and count, such as `stagger(0.05)`; and `at`, where it starts. A
 * spring through two stops or fewer plays as an easing over its time to rest. Motion's.
 */
export type WardicSegmentOptions = WithoutDelay & EachDelay & {
  readonly at?: WardicSequenceTime | undefined
}

/** A Segment's values: each a value or a list of keyframes, as a target's. */
export type WardicSegmentTarget = Omit<Config.WardicTargetValues, "transition">

/**
 * A function Segment, `[callback, value?, options?]`: its callback is given a value each frame, from 0
 * to 1 unless it gives its own stops, for what isn't a Subject's own value. Motion's, in place of its
 * motion value Segments. A callback that throws is reported, once until it returns, and given the next
 * frame's value all the same: its Segment, and its sequence, land as their stops do.
 */
export type WardicFunctionSegment =
  | readonly [callback: (value: number) => void]
  | readonly [callback: (value: number) => void, options: WardicSegmentOptions]
  | readonly [callback: (value: number) => void, value: number | Config.WardicKeyframes<number>, options?: WardicSegmentOptions]
  | readonly [callback: (value: string) => void, value: string | Config.WardicKeyframes<string>, options?: WardicSegmentOptions]

/**
 * A sequence's options: `duration`, the whole sequence scaled to it; `delay`; `repeat`, `repeatType`
 * and `repeatDelay`; `defaultTransition`, each Segment's when it gives none (a 0.3 s `easeOut` tween
 * otherwise); and `onComplete`, called as it lands. Motion's `SequenceOptions`.
 */
export interface WardicSequenceOptions {
  readonly duration?: number | undefined
  readonly delay?: number | undefined
  readonly repeat?: number | undefined
  readonly repeatType?: "loop" | "reverse" | "mirror" | undefined
  readonly repeatDelay?: number | undefined
  readonly defaultTransition?: Config.WardicTransition | undefined
  readonly onComplete?: (() => void) | undefined
}

/**
 * An animation of `count` tracks started (#433): its controls over them, through one Playhead, told
 * to `watch`, each track run. Finished at once with none.
 */
const started = (
  runtime: AnimateEnv["runtime"],
  watch: AnimationWatch,
  count: number,
  onComplete: (() => void) | undefined,
  tracksOf: (head: Playback.Playhead, settled: (landed: boolean) => void) => ReadonlyArray<Spine.ImperativeTrack>,
): WardicPlaybackControls => {
  if (count === 0) return finishedControls()
  const head = Playback.make()
  let settledOne: (landed: boolean) => void = constVoid
  const tracks = tracksOf(head, (landedOne) => settledOne(landedOne))
  const made = controlsOf(tracks, head, watch, onComplete, runtime)
  settledOne = made.settledOne
  watch.started(made.controls)
  // A run that refuses the call (a Batch part's `delay` that throws, at its first play) stops it, so its
  // scope hears it end, and the throw goes on to the call (#979, row 20).
  try {
    Arr.forEach(tracks, (track) => track.run())
  } catch (defect) {
    made.controls.stop()
    throw defect
  }
  return made.controls
}

/**
 * A track built as it first runs: a mixed call's plain Subject, whose keys are taken only once the Batch
 * parts before it have run, a Batch part's `delay` among what they call. Stopped or cancelled before it
 * runs, it has taken nothing.
 */
const builtAtRun = (build: () => Spine.ImperativeTrack): Spine.ImperativeTrack => {
  let built: Spine.ImperativeTrack | undefined
  const track = (): Spine.ImperativeTrack => {
    if (Predicate.isUndefined(built)) built = build()
    return built
  }
  return {
    run: () => track().run(),
    stop: () => UndefinedOr.map(built, (made) => made.stop()),
    cancel: () => UndefinedOr.map(built, (made) => made.cancel()),
    duration: () => track().duration(),
  }
}

/**
 * An **Animation scope**'s `animate` (#433), over an Environment's {@link Ports}: `animate(subject,
 * target, options?)`, a Batch's `animate(batch, target, options?)` and `animate(sequence, options?)`,
 * each returning its Playback controls. `scope()` is handed to the Environment's {@link Subjects.resolve}
 * (`@wardic/dom` looks its strings up inside it); each animation is told to `watch` as it starts and
 * ends. Every Subject's legs start in the call, on the loop by the end of its task. An Environment
 * types its own overloads over it.
 *
 * A key a target or its Transition end names that a Subject can't take (its Environment's own value
 * read throws: a key it lacks, say) is an error at the call, naming it, and so is a `delay` function that
 * throws. The call then takes nothing from any of its Subjects: an animation it would have taken a key
 * from runs on.
 * A Transition end's key a Subject can no longer set when it lands is reported, left as it is, and the
 * rest of its end set: the call lands.
 */
export const make = <S extends object>(env: AnimateEnv, ports: Ports<S>, scope: () => unknown, watch: AnimationWatch) =>
  (first: unknown, second?: unknown, third?: WardicAnimateOptions): WardicPlaybackControls => {
    if (isSequence(first)) return sequenceOf(env, ports, scope(), watch, first, second as WardicSequenceOptions | undefined)
    // A Batch, or a member's handle (#665): one track over its members, on the Batch's own run.
    const batch = ports.batches.entryOf(first)
    if (Predicate.isNotUndefined(batch)) {
      const members = batch.binding.namedOf(batch)
      return started(env.runtime, watch, 1, UndefinedOr.map(third, (given) => given.onComplete), (head, settled) => [
        batchTrackOf(env, batch.binding, second as Readonly<Record<string, unknown>>, members, third, head, settled),
      ])
    }
    const subjects = UndefinedOr.match(ports.subjects.ownSubjectsOf(first), { onDefined: identity, onUndefined: () => ports.subjects.resolve(first, scope()) })
    const target = second as Config.WardicVariant
    const onComplete = UndefinedOr.map(third, (given) => given.onComplete)
    // No member's Subject among them: each Subject's track, building no parts (bench:solid --batch's
    // per-element page, a call per element: 8.2 -> 8.5 ms at 1,000 with the parts built for every call; #665).
    if (Bool.not(ports.batches.hasMembers(subjects))) {
      return started(env.runtime, watch, subjects.length, onComplete, (head, settled) => {
        // One Subject: readied, then its track, which takes its keys once they're all read.
        if (subjects.length === 1) return [trackOf(env, readiedOf(env, ports.subjects, subjects[0], target), transitionFor(third, 0, 1), head, settled)]
        // Every Subject readied, and its transition worked out (a `delay(i, n)` called), before any track takes a key (#973; #979, row 20).
        const readied = Arr.map(subjects, (subject) => readiedOf(env, ports.subjects, subject, target))
        const transitions = Arr.map(subjects, (_, index) => transitionFor(third, index, subjects.length))
        return Arr.zipWith(readied, transitions, (each, transition) => trackOf(env, each, transition, head, settled))
      })
    }
    // A Batch's members' Subjects as one call over them, with its keys; the rest of each Subject's on its own (#665, Q14, Q35).
    const parts = ports.batches.callPartsOf(subjects, target)
    return started(env.runtime, watch, parts.members.length + parts.subjects.length, onComplete, (head, settled) => {
      // A Batch's track takes nothing until it runs; every other Subject readied, and its transition worked
      // out, before any track is built (#973). The Batch parts run first, and each other Subject's track is
      // built as it runs, so a Batch part's `delay` that throws takes nothing either (#979, row 20).
      const readied = Arr.map(parts.subjects, (part) => readiedOf(env, ports.subjects, part.subject, part.target as Config.WardicVariant))
      const transitions = Arr.map(parts.subjects, (part) => transitionFor(third, part.index, subjects.length))
      return [
        ...Arr.map(parts.members, (part) => batchTrackOf(env, part.binding, part.target, part.members, third, head, settled)),
        ...Arr.zipWith(readied, transitions, (each, transition) => builtAtRun(() => trackOf(env, each, transition, head, settled))),
      ]
    })
  }

// --- Sequences (#433's PR 2) ------------------------------------------------------------------

/** Whether `given` is a sequence rather than a subject (#433, Motion's `isSequence`): a list with a Segment, itself a list, in it; a list of Subjects has none. A binding whose `animate` is its own tells the forms apart by it (#798). */
export const isSequence = (given: unknown): given is ReadonlyArray<unknown> =>
  Bool.match(Arr.isArray(given), { onTrue: () => Arr.some(given as ReadonlyArray<unknown>, Arr.isArray), onFalse: () => false })

/** A function Segment's value (Motion's motion value): its own subject, its callback told each frame. */
interface Callback {
  readonly call: (value: number | string) => void
}

/** Whether a sequence's subject is a function Segment's value. */
const isCallback = (subject: unknown): subject is Callback => Predicate.hasProperty(subject, "call")

/** The key a function Segment's value animates under. */
const VALUE = "value"

/** A function Segment's stops with none given (Motion's). */
const ZERO_TO_ONE: ReadonlyArray<number> = [0, 1]

/** No fields. */
const NO_FIELDS: Readonly<Record<string, unknown>> = {}

/** What a function Segment's callback, or its run, failing is reported as. */
const SEGMENT_FAILED = "wardic.animate: a function Segment failed"

/**
 * What a Segment's transition doesn't take from the sequence's `defaultTransition` (Motion's): its
 * delay, times and repeat, which are each Segment's own, and a value's own transitions.
 */
const PLACING: ReadonlySet<string> = new Set(["delay", "times", "repeat", "repeatType", "repeatDelay", "reverse", "at"])

/** A Segment's default transition (Motion's): a 0.3 s `easeOut` tween. */
const SEGMENT_TWEEN: Sequence.Transition = { type: "tween" }

/** The fields of a sequence's options laid over each key's animation: `duration`, `delay` and the repeat. */
const WHOLE = ["duration", "delay", "repeat", "repeatType", "repeatDelay"] as const

/**
 * The fields of a sequence's `defaultTransition` laid over each key's animation, under its own
 * options' (Motion's): its delay and repeat. Its `duration` is a Segment's, never the sequence's.
 */
const WHOLE_DEFAULTS = ["delay", "repeat", "repeatType", "repeatDelay"] as const

/** `fields`' `keys`, those it has. */
const picked = (fields: Readonly<Record<string, unknown>>, keys: ReadonlyArray<string>): Readonly<Record<string, unknown>> =>
  Rec.filter(fields, (value, key) => Bool.and(Arr.contains(keys, key), Predicate.isNotUndefined(value)))

/**
 * `key`'s transition in a Segment (Motion's `getValueTransition` for sequences): the Segment's,
 * the value's own laid over it, over the sequence's `defaultTransition` less its placing; a spring
 * or a tween as Wardic's transitions are (ADR-0051), Motion's 0.3 s `easeOut` tween when it defines
 * neither; its `delay` kept as given, each Subject's when it's a function.
 */
const segmentTransitionOf = (options: WardicSegmentOptions | undefined, key: string, defaults: Config.WardicTransition | undefined): Sequence.Transition => {
  const own = UndefinedOr.match(options as Readonly<Record<string, unknown>> | undefined, {
    onUndefined: () => NO_FIELDS,
    onDefined: (given) => ({ ...given, ...UndefinedOr.match(given[key], { onUndefined: () => NO_FIELDS, onDefined: (entry) => Bool.match(Predicate.isObject(entry), { onTrue: () => entry as Readonly<Record<string, unknown>>, onFalse: () => NO_FIELDS }) }) }),
  })
  const base = UndefinedOr.match(defaults as Readonly<Record<string, unknown>> | undefined, {
    onUndefined: () => NO_FIELDS,
    onDefined: (given) => Rec.filter(given, (_, field) => Bool.not(PLACING.has(field))),
  })
  const { delay, at: _at, ...fields } = own
  // An inertia (#435) isn't a sequence's: a Segment's time is placed on its timeline, and a glide has none to place.
  const run = UndefinedOr.match(RetargetLegs.runOf({ ...base, ...fields } as Config.WardicTransition), {
    onUndefined: () => SEGMENT_TWEEN,
    onDefined: (made) => Bool.match(made.type === "inertia", { onTrue: () => SEGMENT_TWEEN, onFalse: () => made as Sequence.Transition }),
  })
  return Bool.match(Predicate.isUndefined(delay), { onTrue: () => run, onFalse: () => ({ ...run, delay }) as Sequence.Transition })
}

/** Whether a function Segment's second part is its value: a number, a string or a list of stops. Anything else is its options. */
const isFunctionSegmentValue: Predicate.Predicate<unknown> = /*#__PURE__*/ Predicate.or(/*#__PURE__*/ Predicate.or(Predicate.isNumber, Predicate.isString), Arr.isArray)

/** Whether a Segment's value is one: a number, a string, `null` or Keyframes. */
const isSegmentValue: Predicate.Predicate<unknown> = /*#__PURE__*/ Predicate.or(isFunctionSegmentValue, Predicate.isNull)

/** A Segment's values: those that are a value, `null` or Keyframes. */
const segmentValuesOf = (target: WardicSegmentTarget): Readonly<Record<string, Sequence.Stop | ReadonlyArray<Sequence.Stop>>> =>
  Rec.filter(target as Readonly<Record<string, unknown>>, isSegmentValue) as Readonly<Record<string, Sequence.Stop | ReadonlyArray<Sequence.Stop>>>

/** Each of `values`' keys' transition in a Segment. */
const segmentTransitionsOf = (values: Readonly<Record<string, unknown>>, options: WardicSegmentOptions | undefined, defaults: Config.WardicTransition | undefined): Readonly<Record<string, Sequence.Transition>> =>
  Rec.map(values, (_, key) => segmentTransitionOf(options, key, defaults))

/** A Segment's `at`, when it gives one. */
const atOf = (options: WardicSegmentOptions | undefined): Sequence.Time | undefined => UndefinedOr.map(options, (given) => given.at)

/**
 * A Segment's subjects (#665, Q40): each Subject, a member's as its member's entry, so its Batch keys
 * run in its Batch, as one subject with the member a Segment of the Batch names.
 */
const subjectsIn = <S extends object>(batches: Batches<S>, subjects: ReadonlyArray<S>, target: Readonly<Record<string, unknown>>): ReadonlyArray<S | BatchMember> => {
  if (Bool.not(batches.hasMembers(subjects))) return subjects
  return batches.segmentSubjectsOf(subjects, target)
}

/**
 * A sequence's steps for core (#433): labels as they are; a Segment of Subjects' Subjects (a string
 * the Environment resolves, looked up once a sequence, inside `scope`), values and each
 * value's transition; a function Segment's own value, from 0 to 1 unless it gives its stops.
 */
const stepsOf = <S extends object>(ports: Ports<S>, sequence: ReadonlyArray<unknown>, scope: unknown, defaults: Config.WardicTransition | undefined): ReadonlyArray<Sequence.Step<S | Callback | BatchMember>> => {
  const named = new Map<string, ReadonlyArray<S>>()
  const subjectsOf = (subject: unknown): ReadonlyArray<S> => {
    if (Bool.not(Predicate.isString(subject))) return ports.subjects.resolve(subject, scope)
    const name = subject as string
    const known = named.get(name)
    if (Predicate.isNotUndefined(known)) return known
    const found = ports.subjects.resolve(name, scope)
    named.set(name, found)
    return found
  }
  return Arr.map(sequence, (segment): Sequence.Step<S | Callback | BatchMember> => {
    if (Predicate.isString(segment)) return segment
    if (Bool.not(Arr.isArray(segment))) return segment as { readonly name: string; readonly at: Sequence.Time }
    const parts = segment as ReadonlyArray<unknown>
    // A Batch, or a member's handle (#665, Q38, Q39): its members, each through its own stops in the Batch.
    const batch = ports.batches.entryOf(parts[0])
    if (Predicate.isNotUndefined(batch)) {
      const options = parts[2] as WardicSegmentOptions | undefined
      const { subjects, values } = batch.binding.segmentOf(batch.binding.namedOf(batch), parts[1] as Readonly<Record<string, unknown>>)
      return { subjects, target: values, transitions: segmentTransitionsOf(values, options, defaults), at: atOf(options) }
    }
    // The binding's own value, a ward (the 3.0 bar's Q4): its Subjects as the sequence starts, though it's a function.
    const owned = ports.subjects.ownSubjectsOf(parts[0])
    if (Bool.and(Predicate.isUndefined(owned), Predicate.isFunction(parts[0]))) {
      const call = parts[0] as (value: number | string) => void
      // #975 (ADR-0061, *Amendment (#975)*): two parts are a value and no options when the second is one,
      // as Motion's `[value, keyframes]`; read as options, a number was dropped, and an array's `at` threw.
      const [given, options] = Bool.match(Bool.or(parts.length === 3, isFunctionSegmentValue(parts[1])), {
        onTrue: () => [parts[1] as Sequence.Stop | ReadonlyArray<Sequence.Stop>, parts[2] as WardicSegmentOptions | undefined] as const,
        onFalse: () => [ZERO_TO_ONE, parts[1] as WardicSegmentOptions | undefined] as const,
      })
      const target = { [VALUE]: given }
      return { subjects: [{ call }], target, transitions: segmentTransitionsOf(target, options, defaults), at: atOf(options) }
    }
    const [subject, values, options] = segment as readonly [unknown, WardicSegmentTarget, WardicSegmentOptions | undefined]
    const target = segmentValuesOf(values)
    const subjects = UndefinedOr.match(owned, { onDefined: identity, onUndefined: () => subjectsOf(subject) })
    return { subjects: subjectsIn(ports.batches, subjects, target), target, transitions: segmentTransitionsOf(target, options, defaults), at: atOf(options) }
  })
}

/**
 * Whether a Segment animates anything under `scope` (#798): a function Segment does, and a Batch's; a
 * Segment of Subjects when its subject names one; a label (a string, or `{ name, at }`) never. What a
 * binding asks of a sequence before it plays it, since one that animates nothing lands at once.
 */
export const segmentAnimates = <S extends object>(ports: Ports<S>, segment: unknown, scope: unknown): boolean => {
  if (Predicate.isString(segment)) return false
  if (Bool.not(Arr.isArray(segment))) return false
  const parts = segment as ReadonlyArray<unknown>
  if (Predicate.isNotUndefined(ports.batches.entryOf(parts[0]))) return true
  // The binding's own value, a ward (the 3.0 bar's Q4), though it's a function: when it has a Subject.
  const owned = ports.subjects.ownSubjectsOf(parts[0])
  if (Predicate.isNotUndefined(owned)) return owned.length > 0
  if (Predicate.isFunction(parts[0])) return true
  return ports.subjects.resolve(parts[0], scope).length > 0
}

/**
 * A function Segment's value animated (#433): its stops, a first `null` 0, through the
 * Interpolators on its tween over the sequence, each frame told to its callback. Cancelled, the
 * callback hears its first stop again, as Motion's motion value is set back. A callback that throws is
 * reported, once a run of throws, and told the next frame's value all the same; one that throws on a
 * cancel, each time, the call's cancel going on.
 */
const callbackTrackOf = (env: AnimateEnv, callback: Callback, animation: Sequence.Animation, head: Playback.Playhead, settled: (landed: boolean) => void): Spine.ImperativeTrack => {
  const stops = RetargetLegs.filledStops(UndefinedOr.getOrThrow(animation.keyframes[VALUE]), 0)
  const options = UndefinedOr.getOrThrow(animation.transition[VALUE])
  // Skipped (#468): its callback told the value it would end on, on the first tick.
  const machine = Bool.match(env.skipAnimations(), {
    onTrue: () => Effect.succeed(ReducedMotion.snap<Values.Values>({ [VALUE]: UndefinedOr.getOrThrow(stops[0]) }, { [VALUE]: ReducedMotion.endOf(UndefinedOr.getOrThrow(stops[0]), UndefinedOr.getOrThrow(stops[stops.length - 1]), options) })),
    onFalse: () => Machine.keyframesValues({ [VALUE]: stops }, options),
  })
  let fiber: Fiber.Fiber<unknown> | undefined
  // Its callback threw, reported, and hasn't returned since (#979, row 18).
  let failing = false
  const end = (): void => {
    if (Predicate.isUndefined(fiber)) return
    const running = fiber
    fiber = undefined
    // Nothing waits on its end: interrupted here, not by a fiber forked for it (#618, L2).
    if (Predicate.isUndefined(running.pollUnsafe())) running.interruptUnsafe()
  }
  const landed = (exit: Exit.Exit<unknown>): Effect.Effect<void> =>
    Exit.match(exit, {
      onSuccess: () => Effect.sync(() => settled(true)),
      onFailure: (cause) => Bool.match(Cause.hasInterruptsOnly(cause), { onTrue: () => Effect.void, onFalse: () => Report.callbackFailed(SEGMENT_FAILED, cause) }),
    })
  const run = (): void => {
    end()
    // A run of its own: a throw in it is reported, whatever the last run's last call did.
    failing = false
    fiber = env.runtime.runFork(
      machine.pipe(
        Effect.map(Playback.drive(head)),
        Effect.flatMap(Machine.run((frame) => {
          const value = UndefinedOr.getOrThrow(frame.value[VALUE])
          // Its callback's throw is its own: told again next frame, its Segment landing as its stops do (ADR-0074).
          try {
            callback.call(value)
            if (failing) failing = false
          } catch (defect) {
            if (!failing) {
              failing = true
              env.runtime.runFork(Report.callbackFailed(SEGMENT_FAILED, Cause.die(defect)))
            }
          }
          return undefined
        })),
        Effect.onExit(landed),
      ),
    )
  }
  return {
    run,
    stop: end,
    cancel: () => {
      end()
      const first = UndefinedOr.getOrThrow(stops[0])
      // Told its first stop once its run has ended: a throw there is reported, and the call's cancel goes on (#979, row 19).
      try {
        callback.call(first)
      } catch (defect) {
        env.runtime.runFork(Report.callbackFailed("wardic.animate: a function Segment's cancel failed", Cause.die(defect)))
      }
    },
    duration: () => Machine.durationOf(env.runtime.runSync(machine)),
  }
}

/**
 * A sequence started (#433's PR 2, Motion's): compiled by core's `Sequence`, each Subject animated
 * through its Keyframes on its spine or its plain one, as a call animates it, and each function
 * Segment's value told to its callback; one Playhead for all, so it seeks, pauses and awaits as one.
 */
const sequenceOf = <S extends object>(env: AnimateEnv, ports: Ports<S>, scope: unknown, watch: AnimationWatch, sequence: ReadonlyArray<unknown>, options: WardicSequenceOptions | undefined): WardicPlaybackControls => {
  const defaults = UndefinedOr.map(options, (given) => given.defaultTransition)
  // The sequence's own options over its `defaultTransition`'s, as Motion's.
  const whole = {
    ...picked(UndefinedOr.match(defaults as Readonly<Record<string, unknown>> | undefined, { onUndefined: () => NO_FIELDS, onDefined: identity }), WHOLE_DEFAULTS),
    ...picked(UndefinedOr.match(options as Readonly<Record<string, unknown>> | undefined, { onUndefined: () => NO_FIELDS, onDefined: identity }), WHOLE),
  } as Sequence.Options
  const compiled = Arr.fromIterable(Sequence.compile(stepsOf(ports, sequence, scope, defaults), whole))
  // Each Batch's members as one track, their other keys their Subjects' (#665, Q40).
  const parts = ports.batches.sequencePartsOf<S | Callback>(compiled)
  return started(env.runtime, watch, compiled.length, UndefinedOr.map(options, (given) => given.onComplete), (head, settled) => {
    // Every Segment's Subject readied before any track takes a key, a later one's refusal taking nothing (#973).
    const readied = Arr.map(parts.others, ([subject, animation]) => segmentReadiedOf(env, ports.subjects, subject, animation))
    return [
      ...Arr.map(parts.others, ([subject, animation], i) => {
        if (isCallback(subject)) return callbackTrackOf(env, subject, animation, head, settled)
        return trackOf(env, UndefinedOr.getOrThrow(readied[i]), animation.transition as Config.WardicTransition, head, settled)
      }),
      ...Arr.map(parts.batches, (part) =>
        part.binding.sequenceTrack({ members: part.members, animations: part.animations, reducedMotion: env.reducedMotion(), skipAnimations: env.skipAnimations(), head, settled: () => settled(true), taken: () => settled(false) })),
    ]
  })
}

/** A sequence's Subject readied (`readiedOf`) for its compiled animation: none for a function Segment's callback, which has no keys. */
const segmentReadiedOf = <S extends object>(env: AnimateEnv, subjects: Subjects<S>, subject: S | Callback, animation: Sequence.Animation): Readied<S> | undefined => {
  if (isCallback(subject)) return undefined
  return readiedOf(env, subjects, subject as S, animation.keyframes as Config.WardicVariant)
}

/** `watch`, with `also` told each start and end after it, when given: a scope's own watch beside its owner's (#433), a binding's beside a scope's (#798). */
export const alsoTold = (watch: AnimationWatch, also: AnimationWatch | undefined): AnimationWatch =>
  UndefinedOr.match(also, {
    onUndefined: () => watch,
    onDefined: (more) => ({
      started: (controls) => {
        watch.started(controls)
        more.started(controls)
      },
      ended: (controls, landed) => {
        watch.ended(controls, landed)
        more.ended(controls, landed)
      },
    }),
  })
