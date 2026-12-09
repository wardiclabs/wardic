/**
 * Wards: what moves a Subject. A ward is made from a rune before it has a Subject, and an attach gives it
 * one, one at a time: a ward is one run of its rune, as a Fiber is one run of an Effect.
 *
 * - **Made** (`make`, or `makeUnsafe` with the same code run at once): the rune's parts joined, its
 *   start, its `show`, its reads' values at rest, and its behaviours, each run once for the ward.
 * - **Attached** (`attach`, `attachUnsafe`): its Subject's setup and spine, which draws it, its
 *   gestures and each rune's `ref`. Attaching another moves the ward, its motion carried on unless the
 *   attach says `fresh`.
 * - **Read** through members (`ward.shown()`, `ward.read("x")`, and the gestures its Environment takes,
 *   `ward.hovering()`), tracked by the binding's reactivity; **heard** through its events (`on`, `listen`,
 *   `events`); **driven** with `animate`.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise. Each binding gives its own ward
 * over it.
 *
 * @module
 */
// ADR-0078 decisions 1, 6, 9 to 13 (#1124's 3a; PR 3's grill P1 to P10; 3b's grill Q4 to Q7, Q12). The Stage's
// ward (`@wardic/solid`'s `stage-ward.tsx`) is its pattern: a ward on core's spine over `Imperative.AnimateEnv`,
// its framework's parts (signals, an owner, a lifecycle) here the binding's Reactivity, a Scope or an end, and
// Input feeds.
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { constFalse, constTrue, constUndefined, constVoid, identity } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as Iter from "effect/Iterable"
import * as Option from "effect/Option"
import { type Pipeable, pipeArguments } from "effect/Pipeable"
import * as Predicate from "effect/Predicate"
import type * as Atom from "effect/reactivity/Atom"
import * as Rec from "effect/Record"
import * as Scope from "effect/Scope"
import type * as Stream from "effect/Stream"
import * as UndefinedOr from "effect/UndefinedOr"
import * as BaseValue from "../BaseValue.ts"
import * as RefreshFrameSource from "../RefreshFrameSource.ts"
import * as InputFeed from "../InputFeed.ts"
import type * as Values from "../Values.ts"
import { dual } from "../internal/dual.ts"
import * as AnimationControls from "./AnimationControls.ts"
import type * as Config from "./Config.ts"
import * as Diagnostic from "./Diagnostic.ts"
import type * as FlushGate from "./FlushGate.ts"
import * as Imperative from "./Imperative.ts"
import * as PresenceRecord from "./PresenceRecord.ts"
import * as Reactivity from "./Reactivity.ts"
import * as Report from "./Report.ts"
import * as Rune from "./Rune.ts"
import * as Spine from "./Spine.ts"
import * as VariantNode from "./VariantNode.ts"
import * as VariantTarget from "./VariantTarget.ts"
import type * as VariantTree from "./VariantTree.ts"
import type * as WardDiagnostics from "./WardDiagnostics.ts"

// --- What it takes of its Environment ------------------------------------------------------

/** A word that asks for a gesture, whose code an Environment may bring later: each Environment takes some. */
export type Word = "hover" | "press" | "focus" | "inView" | "pan" | "drag"

/** Where a pointer was on its Subject: a fraction of the Subject on each axis, from `0` to `1`. */
export interface Within {
  readonly x: number
  readonly y: number
}

/** A drag's measure on each axis. */
export interface Point {
  readonly x: number
  readonly y: number
}

/**
 * What an Environment takes: the words a ward of it answers, what its pointer events carry of its own, and
 * the events of its own words.
 */
export interface Takes {
  readonly words: Word
  readonly extra: object
  readonly events: object
}

/** An Environment that takes no gesture: what a ward is typed with where its Environment says nothing more. */
export interface Base {
  readonly words: never
  readonly extra: object
  readonly events: object
}

/**
 * What an Environment tells its ward through: each event of a gesture, or of a word of its own, by its
 * name, as it happens. A gesture's event turns the ward's state where it turns one; so does a press a drag
 * or a pan took over ({@link PRESS_TAKEN_OVER}), which tells no listener.
 */
export interface Feed {
  readonly tell: (name: string, event: object) => void
}

/** A gesture's watcher on a Subject, its Environment's: it tells the gesture's events through `feed` until its stop. */
export type Watcher = (subject: object, feed: Feed, config: () => Config.SpineConfig) => () => void

/** What a Subject's setup is handed of its ward: what the Environment's own code needs of it. */
export interface SetupAt {
  /** The ward's config, read across its runes. */
  readonly config: () => Config.SpineConfig
  /** What tells the ward the events of the Environment's own words. */
  readonly feed: Feed
  /** What the binding gave the ward of the Environment's own, unread. */
  readonly given: unknown
  /** The context the ward inherits names and its default transition from: none where it inherits nothing. */
  readonly parent: VariantTree.WardicVariantContextValue | undefined
  /** The ward's gate id: what its own writes go through, a drag's. */
  readonly id: string
  /** Whether reduced motion applies to the ward, read where it's used: its tree's, else its Environment's. */
  readonly reducedMotion: () => boolean
  /** Whether the ward's animations are skipped, read where it's used: its tree's, else its Environment's. */
  readonly skipAnimations: () => boolean
  /** Its presence's record told a frame written past its spine, a drag's: nothing with no presence. */
  readonly recordFrame: (values: Values.Values) => void
  /**
   * A hold on the leave under way, the Environment's own: its `exitComplete` waits until it's released.
   * Nothing, taken while it isn't leaving.
   */
  readonly hold: () => () => void
}

/**
 * A Subject's setup, its Environment's, made at its attach: where its keys start, what its frames are
 * written through, what its spine takes of the Environment's own, and what's done once the spine is made
 * and at the detach.
 */
export interface SubjectSetup {
  /** Where each of its keys starts: its Base-value links. */
  readonly links: Spine.StartLinks
  /** What its frames are written through: the Subject alone, where none is given. */
  readonly entry?: FlushGate.FlushSink | undefined
  /** The values it's registered with, where the Environment writes its start itself. */
  readonly registered?: Readonly<Record<string, unknown>> | undefined
  /** What its spine takes of the Environment's own, passed through unread: a getter is read where it's used. */
  readonly spine?: Spine.SubjectExtras | undefined
  /** Told its spine once it's made, before its first Retarget, and what the ward resolves now: for a spine's `follow`. */
  readonly started?: ((spine: Spine.SubjectSpine, now: Spine.FollowNow) => void) | undefined
  /**
   * Told as the ward's `exiting` turns while it's on this Subject: on as its leave starts, as its
   * `exitStart` is told, and off as that leave is over, landed before its `exitComplete`, or turned round
   * as its `show` turns on again. What its Environment does with a Subject while it leaves.
   */
  readonly exiting?: ((on: boolean) => void) | undefined
  /**
   * Whether a lift holds its Subject, tracked: its `whileDrag` on while it does, as a drag has it, with its
   * translate keys still the ward's, and its followers handed the drag. A keyboard reorder's lift.
   */
  readonly lifted?: Reactivity.Accessor<boolean> | undefined
  /**
   * Whether a leave of its Subject can still turn round, read as its `show` comes back on while it leaves:
   * one past its turning runs on to its end, and its ward comes back on show then. Always, where none is given.
   */
  readonly turnable?: (() => boolean) | undefined
  /** Its undoing, at the detach. */
  readonly stop?: (() => void) | undefined
}

/**
 * A callback word of an Environment's: its key in a rune, the event it hears, and what it's called with.
 * A ward reads it from its runes as its event is told, so a callback added or replaced later is the one called.
 */
export interface Callback {
  readonly key: string
  readonly event: string
  readonly args: (event: never) => ReadonlyArray<unknown>
}

/**
 * What a ward runs on, for its Environment's Subjects: what an animation runs on, the words its runes join
 * by, each Subject's setup, its gestures' watchers, how it animates a Subject from code, what "off show"
 * means for one, and the binding's own reactivity and, in development, its checks. Each Environment's
 * layer makes it once.
 */
export interface EnvironmentShape extends Imperative.AnimateEnv {
  /** The words its runes join by: core's, and its Environment's own. */
  readonly words: Rune.Words
  /** The binding's reactivity: what a ward's reads are tracked by, and its changing keys watched through. */
  readonly reactivity: Reactivity.Reactivity
  /** Each Subject's setup at its attach. */
  readonly setup: (subject: object, at: SetupAt) => SubjectSetup
  /**
   * A gesture's watcher for a ward its binding gave `given`, tracked: none where it takes no such gesture,
   * or while its code hasn't arrived.
   */
  readonly gesture?: ((word: Word, given: unknown) => Reactivity.Accessor<Watcher | undefined>) | undefined
  /** Its own words that ask for a gesture, read as its runes change: core's `while` keys ask for theirs. */
  readonly wants?: ((config: Config.SpineConfig) => ReadonlyArray<Word>) | undefined
  /**
   * Told each target its wards run, as resolved, with what each ward's binding gave it: for an Environment
   * that brings a value's code the first time a target shows such a value.
   */
  readonly targeted?: ((values: Values.Values, given: unknown) => void) | undefined
  /** Its callback words: each called as its event is told, one that throws reported and the ward going on. */
  readonly callbacks?: ReadonlyArray<Callback> | undefined
  /** A Subject animated from code, through its ward's spine while it has one. */
  readonly animate: (subject: object, values: Values.Values, transition?: Config.WardicTransition) => Imperative.WardicPlaybackControls
  /** What "off show" means for a Subject: none, where a Subject off show is still drawn. */
  readonly leave?: ((subject: object) => void) | undefined
  /** What "on show again" means for a Subject a leave took off show. */
  readonly enter?: ((subject: object) => void) | undefined
  /** Development's checks, given there alone: a production build ships none of them. */
  readonly diagnostics?: WardDiagnostics.WardDiagnostics | undefined
}

/** A ward's Environment, as a service: what `make` reads. */
export class Environment extends Context.Service<Environment, EnvironmentShape>()("@wardic/core/unstable/Ward/Environment") {}

// --- Its events ------------------------------------------------------------------

/** What a ward's events about its Subject carry: the Subject. */
export interface SubjectEvent {
  readonly subject: object
}

/** A pointer's event on a Subject: where it was on it, and its Environment's own fields `X`. */
export type PointerEvent<X extends object = object> = SubjectEvent & { readonly within: Within } & X

/** A press's event: a pointer's, and whether a pointer or a key made it. */
export type PressEvent<X extends object = object> = PointerEvent<X> & { readonly input: "pointer" | "keyboard" }

/** A drag's or a pan's event: a pointer's, and the drag's `offset` from its start, its last `delta` and its `velocity`. */
export type DragEvent<X extends object = object> = PointerEvent<X> & { readonly offset: Point; readonly delta: Point; readonly velocity: Point }

/** A drag's or a pan's end, and how it ended: let go, taken away, or its release never came. */
export type DragEndEvent<X extends object = object> = DragEvent<X> & { readonly endedBy: "release" | "cancel" | "lost" }

/** A focus's start or end: whether it's a focus inside the Subject as well as on it, and what has the focus. */
export interface FocusEvent extends SubjectEvent {
  readonly focusedWithin: boolean
  readonly focused: object
}

/** Which gestures were on, by their words. */
export interface Gestures {
  readonly hover: boolean
  readonly press: boolean
  readonly focus: boolean
  readonly inView: boolean
  readonly drag: boolean
}

/**
 * A landing: what changed, as Motion names it (the name its `animate` changed to, else the name of a
 * gesture that came on, else its values), the values it landed on, and the gestures on as it started.
 */
export interface SettledEvent extends SubjectEvent {
  readonly definition: Spine.AnimationDefinition
  readonly target: Values.Values
  readonly gestures: Gestures
}

/**
 * A move of the focus on or inside a Subject, as its Environment tells it: a focus or a blur, whether it's
 * the Subject's own or something's inside it, whether the Environment shows it (a keyboard's, not a
 * click's), and, for a blur, whether the focus stays inside it.
 */
export interface FocusMoveEvent extends SubjectEvent {
  readonly type: "focus" | "blur"
  readonly fromTarget: boolean
  readonly visible: boolean
  readonly staysWithin: boolean
}

/** What a focus read counts: a focus inside its Subject too (`within`), and only one its Environment shows (`visible`). */
export interface FocusingOptions {
  readonly within?: boolean | undefined
  readonly visible?: boolean | undefined
}

/** What every ward tells. */
export interface CoreEvents {
  /** A change of its target landed: every key it moved is at rest. One a later change took over tells none. */
  readonly settled: SettledEvent
  /** It started to leave, as its `show` turned off. */
  readonly exitStart: SubjectEvent
  /** Its leave landed: it's off show now. */
  readonly exitComplete: SubjectEvent
  /** An animation of it, or one of its behaviours, failed: its Subject, none before an attach, and what it failed with. */
  readonly error: { readonly subject: object | undefined; readonly failure: unknown }
}

/** What each word's gesture tells, its pointer events carrying its Environment's own fields `X`. */
export interface WordEvents<X extends object> {
  readonly hover: { readonly hoverStart: PointerEvent<X>; readonly hover: PointerEvent<X>; readonly hoverEnd: PointerEvent<X> }
  readonly press: { readonly pressStart: PressEvent<X>; readonly tap: PressEvent<X>; readonly tapCancel: PressEvent<X> }
  readonly pan: { readonly panSessionStart: PointerEvent<X>; readonly panStart: DragEvent<X>; readonly pan: DragEvent<X>; readonly panEnd: DragEndEvent<X> }
  readonly drag: {
    readonly dragStart: DragEvent<X>
    readonly drag: DragEvent<X>
    readonly dragEnd: DragEndEvent<X>
    readonly directionLock: SubjectEvent & { readonly axis: "x" | "y" }
    readonly dragTransitionEnd: SubjectEvent
  }
  readonly focus: { readonly focusStart: FocusEvent; readonly focusEnd: FocusEvent; readonly focusMove: FocusMoveEvent }
  readonly inView: { readonly viewportEnter: SubjectEvent; readonly viewportLeave: SubjectEvent }
}

/** A union's members as one intersection: `unknown` for none. */
type Intersected<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never

/** What a ward of an Environment that takes `T` tells, each as an Input feed: an event's name, and what it carries. */
export type Events<T extends Takes = Base> = CoreEvents & Intersected<WordEvents<T["extra"]>[T["words"]]> & T["events"]

/** The name of one of a ward's events. */
export type EventName<T extends Takes = Base> = keyof Events<T>

/** Every event any ward may tell: what a listener named before its ward is checked against. */
export type AnyEvents = Events<{ readonly words: Word; readonly extra: object; readonly events: object }>

/** Each gesture event's word: what a listener of it asks for. */
// A copy of `@wardic/solid`'s lifecycle.ts `GESTURE_OF`, whose use by the hooks is deleted with PR 4's switch
// (#1124); the 2.x wards keep it.
const EVENT_WORD: Readonly<Record<string, Word>> = {
  hoverStart: "hover",
  hover: "hover",
  hoverEnd: "hover",
  pressStart: "press",
  tap: "press",
  tapCancel: "press",
  panSessionStart: "pan",
  panStart: "pan",
  pan: "pan",
  panEnd: "pan",
  dragStart: "drag",
  drag: "drag",
  dragEnd: "drag",
  directionLock: "drag",
  dragTransitionEnd: "drag",
  focusStart: "focus",
  focusEnd: "focus",
  focusMove: "focus",
  viewportEnter: "inView",
  viewportLeave: "inView",
}

/** Core's own keys that ask for a gesture: a `while` key wants its gesture's state. */
const CORE_ASKS: ReadonlyArray<readonly [string, Word]> = [
  ["whileHover", "hover"],
  ["whilePress", "press"],
  ["whileTap", "press"],
  ["whileFocus", "focus"],
  ["whileFocusWithin", "focus"],
  ["whileInView", "inView"],
  ["whileDrag", "drag"],
]

/**
 * What an Environment tells as a drag or a pan takes a press over: the press is over, and it's neither a
 * tap nor a cancel, so no listener hears it.
 */
export const PRESS_TAKEN_OVER = "pressTakenOver"

/** How each gesture event turns the Override stack's entries. */
const TURNS: Readonly<Record<string, (active: Spine.Active, event: object) => Spine.Active>> = {
  hoverStart: (active) => ({ ...active, hovered: true }),
  hoverEnd: (active) => ({ ...active, hovered: false }),
  pressStart: (active) => ({ ...active, pressed: true }),
  tap: (active) => ({ ...active, pressed: false }),
  tapCancel: (active) => ({ ...active, pressed: false }),
  [PRESS_TAKEN_OVER]: (active) => ({ ...active, pressed: false }),
  focusStart: (active, event) => ({ ...active, focusedWithin: true, focused: (event as FocusEvent).focused === (event as FocusEvent).subject }),
  focusEnd: (active) => ({ ...active, focusedWithin: false, focused: false }),
  viewportEnter: (active) => ({ ...active, inView: true }),
  viewportLeave: (active) => ({ ...active, inView: false }),
  dragStart: (active) => ({ ...active, dragged: true, dragging: true }),
  dragEnd: (active) => ({ ...active, dragged: false, dragging: false }),
}

// --- The data type -----------------------------------------------------------------

const TypeId = "~@wardic/core/Ward"

/** Where a ward keeps what it works with: not enumerable. */
const STATE: unique symbol = Symbol.for("@wardic/core/Ward/state")

/** The Environment a ward's type says it's of: a type's alone, never there at run time. */
declare const TakesId: unique symbol

/**
 * Any ward: what every ward has, whatever its Environment takes. Its reads are members, tracked by the
 * binding's reactivity; what does something to it is the module's (`attach`, `on`, `animate`).
 */
export interface Any extends Pipeable, Inspectable.Inspectable {
  readonly [TypeId]: typeof TypeId
  /** Whether its `show` has it shown: true with none. */
  readonly shown: () => boolean
  /** Whether it's leaving: its `show` turned off, its exit not landed yet. */
  readonly exiting: () => boolean
  /** Whether it's on show: shown, or leaving. */
  readonly mounted: () => boolean
  /** Whether a change of its target is running. */
  readonly animating: () => boolean
  /**
   * A key's value: as drawn while it has a Subject, else where it was last drawn, else where it starts (its
   * `initial`), else the key's identity.
   */
  readonly read: (key: string) => unknown
  /** A key's value as a Live value, made at once and fed once a Subject is drawn. */
  readonly atom: (key: string) => Atom.Atom<unknown>
}

/** Each gesture's read. */
interface Reads {
  /** Whether a pointer is over its Subject. */
  readonly hover: { readonly hovering: () => boolean }
  /** Whether its Subject is pressed. */
  readonly press: { readonly pressing: () => boolean }
  /**
   * Whether its Subject has the focus: any focus on it, with no options; `within: true` counts a focus inside
   * it too, a move between two places inside staying `true`; `visible: true` only a focus its Environment
   * shows, as a keyboard's is. Its first read asks for its focus.
   */
  readonly focus: { readonly focusing: (options?: FocusingOptions) => boolean }
  /** Whether its Subject is in view. */
  readonly inView: { readonly viewing: () => boolean }
  /** Whether its Subject is dragged. */
  readonly drag: { readonly dragging: () => boolean }
  readonly pan: object
}

/**
 * One run of a rune: what moves its Subject, given one by an attach, with the reads of the gestures its
 * Environment takes (`T`). An Environment's own `make` gives a ward of its type.
 */
export type Ward<T extends Takes = Base> = Any & Intersected<Reads[T["words"]]> & { readonly [TakesId]?: T }

/** What a ward's maker gives it: what only the binding knows of it. */
export interface MakeOptions {
  /** The ward it follows: whose names it takes, its stagger and its `when`, where the binding names one. */
  readonly follow?: Any | undefined
  /** Its variant parent, from the binding's tree, where it follows no ward of its own. */
  readonly parent?: VariantTree.WardicVariantContextValue | undefined
  /** Its gate id, the same on a server and a client: a count where none is given. */
  readonly id?: string | undefined
  /** The presence it's under, from the binding's tree: what holds its Subject while it leaves. */
  readonly presence?: PresenceRecord.PresenceContextValue | undefined
  /** Whether reduced motion applies to it, read at each Retarget: its tree's, where it differs from its Environment's. */
  readonly reducedMotion?: (() => boolean) | undefined
  /** Whether its animations are skipped, read at each Retarget: its tree's, where it differs from its Environment's. */
  readonly skipAnimations?: (() => boolean) | undefined
  /** What its binding gives it of its Environment's own, from its tree: handed to each Subject's setup unread. */
  readonly given?: unknown
}

/** What an attach says. */
export interface AttachOptions {
  /** Start afresh on this Subject, from its start, where the ward's motion would carry on. */
  readonly fresh?: boolean | undefined
}

/** Whether `u` is a ward. */
export const isWard = (u: unknown): u is Any => Predicate.hasProperty(u, TypeId)

/** What a ward hands the wards that follow it, for a binding to give its tree: none where it leads none. */
export const provided = (ward: Any): VariantTree.WardicVariantContextValue | undefined => stateOf(ward).node.provided

/** `ward` typed with the Environment it's of, `T`: what an Environment's own `make` hands out. */
export const typed = <T extends Takes>(ward: Any): Ward<T> => ward as unknown as Ward<T>

// --- What a ward works with --------------------------------------------------------------

/** No Animation controls: no change, ever. */
const NO_CHANGE: readonly [Reactivity.Accessor<AnimationControls.ControlsChange | undefined>, (change: AnimationControls.ControlsChange) => void] = [constUndefined, constVoid]

/** No gesture on. */
const NOTHING_ACTIVE: Spine.Active = { inView: false, focusedWithin: false, focused: false, hovered: false, pressed: false, dragged: false, dragging: false }

/** One event's listeners, each called inside the ward's own dispatch. */
type Listeners = Set<(event: unknown) => void>

/** A read made trackable: its notice, and its stop. */
interface Tracked {
  readonly trigger: Reactivity.Trigger
  readonly stop: () => void
}

/** A Subject the ward is on: its spine, what its events carry, and what undoes what the attach did. */
interface Attached {
  readonly subject: object
  /** What its events about the Subject carry: made once an attach, so telling one makes nothing. */
  readonly told: SubjectEvent
  readonly spine: Spine.SubjectSpine
  /** Its target's watch: set once the first Retarget is made. */
  stopWatch: () => void
  readonly unregister: () => void
  readonly unregisterAnimatable: () => void
  readonly release: () => void
  /** Its setup's undoing. */
  readonly stopSetup: () => void
  /** Its setup told its leave's start and its end. */
  readonly exiting: (on: boolean) => void
  /** Its presence's hold let go: a `wait` presence's, until the leaver it waits for has gone. */
  readonly unhold: () => void
  /** Its Animation controls' reach of it ended: none without them. */
  readonly unsubscribe: () => void
  /** Whether a lift holds it, tracked: its setup's, none where its setup gives none. */
  readonly lifted: Reactivity.Accessor<boolean> | undefined
  /** Told each target it runs: its Environment's `targeted`, with what its binding gave it; nothing without one. */
  readonly targeted: (values: Values.Values) => void
  /** Whether a leave of it can still turn round: its setup's, always where it gives none. */
  readonly turnable: () => boolean
  /** Each gesture it watches: its watcher's stop, with the watch on its code. */
  readonly gestures: Map<Word, () => void>
  /** Its `ref`s' undoing, while they've run: none while it's off show. */
  undoRefs: (() => void) | undefined
  /** The last target it was sent toward. */
  last: Spine.Resolution | undefined
}

interface State {
  readonly environment: EnvironmentShape
  readonly id: string
  /** The context it inherits names and its default transition from: its node's. */
  parent: VariantTree.WardicVariantContextValue | undefined
  /** Its place in variant orchestration. */
  node: VariantNode.VariantNode
  readonly presence: PresenceRecord.PresenceContextValue | undefined
  /** Whether reduced motion applies, and whether its animations are skipped: its own, else its Environment's. */
  readonly reducedMotion: () => boolean
  /**
   * Its Animation controls, read once from its joined `animate` as it's made, once its behaviours have had
   * their first say: none where it has none.
   */
  controls: Config.WardicAnimationControls | undefined
  /** The change its controls made last, its `animate` entry: tracked, none before the first. */
  change: Reactivity.Accessor<AnimationControls.ControlsChange | undefined>
  setChange: (change: AnimationControls.ControlsChange) => void
  readonly skipAnimations: () => boolean
  /** What its binding gave it of its Environment's own. */
  readonly given: unknown
  readonly parts: ReadonlyArray<object>
  readonly fills: Map<object, object>
  /** Its parts, each slot as what filled it: the runes its config is read across. */
  current: ReadonlyArray<object>
  view: Config.SpineConfig
  readonly changes: Reactivity.Trigger
  readonly failures: ReturnType<typeof Spine.variantFailuresOf>
  readonly reuse: ReturnType<typeof Spine.makeReuse>
  begun: Spine.Start
  snapshot: Spine.Snapshot
  shown: boolean
  exiting: boolean
  /** Its leaves so far, turned round or not: a hold is the leave's it's taken in. */
  leave: number
  /** Its holds on the leave under way: that leave is over once none is left. */
  holds: number
  /** Whether its own exit has landed in the leave under way: a leader's counted two frames on. */
  ownLanded: boolean
  /** Whether it comes back on show as the leave under way is over: shown again past its turning. */
  comesBack: boolean
  /** Its wait for its followers' leaves, while one is on: its stop. */
  waiting: (() => void) | undefined
  mounted: boolean
  animating: boolean
  /** The change on its way: a landing told for any other is one a later change took over. */
  flying: Spine.Resolution | undefined
  /** Its focus: on its Subject, on it or inside it, and whether the focus there is shown. */
  focus: FocusStates
  /** Whether its Environment tells its focus's moves: else its focus look's start and end say where its focus is. */
  focusRaw: boolean
  /** Which of the Override stack's entries are on: its gestures' state. */
  active: Spine.Active
  /** The gestures it watches once it has a Subject: those its runes ask for, and those its listeners have. */
  readonly wanted: Set<Word>
  /** What its Environment tells it through. */
  feed: Feed
  /** Where its leave goes: its exit laid over where it was shown, while it's off show. */
  exitTarget: unknown
  attached: Attached | undefined
  readonly listeners: Map<string, Listeners>
  /** Its Environment's callback words, by the event each hears. */
  readonly callbacks: ReadonlyMap<string, ReadonlyArray<Callback>>
  readonly reads: Map<string, Tracked>
  /** Its runtime's Atom registry: what its reads read the gate's outputs from. */
  readonly registry: ReturnType<typeof Spine.registryOf>
  hooks: Spine.AnimationHooks
  readonly stops: Array<() => void>
  /** Its behaviours' Scope, where it has any. */
  behaviours: Scope.Closeable | undefined
  /** What its behaviours run on: the context it was made with, so their services and reporters are its. */
  run: ((effect: Effect.Effect<unknown>) => Fiber.Fiber<unknown>) | undefined
  ended: boolean
}

const stateOf = (ward: Any): State => (ward as unknown as { readonly [STATE]: State })[STATE]

/** Tell `event` to every listener of `name`, then to the callbacks its runes give for it. */
const tell = (state: State, name: string, event: unknown): void => {
  const listeners = state.listeners.get(name)
  if (Predicate.isNotUndefined(listeners)) Iter.forEach(listeners, (listener) => listener(event))
  const callbacks = state.callbacks.get(name)
  if (Predicate.isUndefined(callbacks)) return
  Arr.forEach(callbacks, (callback) => called(state, callback, event))
}

/** `callback` as its runes give it now, called for `event`: one that throws is reported, and the ward goes on. */
const called = (state: State, callback: Callback, event: unknown): void => {
  // Its read too: a getter's, or an accessor's where its words read one, may throw as well as its call.
  try {
    const given = across(state, callback.key)
    if (!Predicate.isFunction(given)) return
    given(...callback.args(event as never))
  } catch (defect) {
    state.environment.runtime.runFork(Report.callbackFailed(`wardic.ward: ${callback.key} failed`, Cause.die(defect)))
  }
}

/** Its Environment's callback words, by the event each hears: made once a ward. */
const callbacksOf = (environment: EnvironmentShape): ReadonlyMap<string, ReadonlyArray<Callback>> => {
  const byEvent = new Map<string, Array<Callback>>()
  Arr.forEach(UndefinedOr.match(environment.callbacks, { onUndefined: (): ReadonlyArray<Callback> => [], onDefined: identity }), (callback) => {
    const known = byEvent.get(callback.event)
    if (Predicate.isNotUndefined(known)) {
      known.push(callback)
      return
    }
    byEvent.set(callback.event, [callback])
  })
  return byEvent
}

/** A gesture's event, told by its watcher: the Override stack turned where it turns it, its focus moved, then told. */
const turned = (state: State, name: string, event: object): void => {
  const turn = TURNS[name]
  if (Predicate.isNotUndefined(turn)) {
    state.active = turn(state.active, event)
    state.changes.notify()
  }
  focusMoved(state, name, event)
  tell(state, name, event)
}

/** Where a ward's focus is. */
interface FocusStates {
  readonly on: boolean
  readonly within: boolean
  readonly visible: boolean
}

/** No focus on it or inside it. */
const NO_FOCUS: FocusStates = { on: false, within: false, visible: false }

/**
 * Its focus after `event`, a move its Environment told: on it, its own focus's and blur's (one inside it
 * changes nothing); on it or inside it, any focus's, and a blur's that leaves it; and shown, as the focus
 * there is, a blur that leaves it taking it off. `Recognizer.focus`'s folds, `visible` and `within`, kept apart.
 */
const focusAfter = (states: FocusStates, event: FocusMoveEvent): FocusStates => {
  const on = onAfter(states, event)
  if (event.type === "focus") return { on, within: true, visible: event.visible }
  if (event.staysWithin) return { ...states, on }
  return { on, within: false, visible: false }
}

/** Whether its focus is on it after `event`: its own focus's and blur's say, and one inside it changes nothing. */
const onAfter = (states: FocusStates, event: FocusMoveEvent): boolean => {
  if (!event.fromTarget) return states.on
  return event.type === "focus"
}

/** Its focus, as `name` moves it: a move its Environment tells, else, where it tells none, its focus look's start and end. */
const focusMoved = (state: State, name: string, event: object): void => {
  if (name === "focusMove") {
    state.focusRaw = true
    state.focus = focusAfter(state.focus, event as FocusMoveEvent)
    state.changes.notify()
    return
  }
  if (state.focusRaw) return
  if (name === "focusStart") {
    const focus = event as FocusEvent
    state.focus = { on: focus.focused === focus.subject, within: true, visible: true }
    state.changes.notify()
    return
  }
  if (name !== "focusEnd") return
  state.focus = NO_FOCUS
  state.changes.notify()
}

/** `key` across the ward's runes, joined by its Environment's words. */
const across = (state: State, key: string): unknown => Rune.across(state.environment.words, state.current, key)

/** A part core reads no keys of, and no behaviour: a slot a binding fills. */
const isSlot = (part: object): boolean => {
  if (Predicate.isNotUndefined(Rune.behaviourOf(part))) return false
  return Rec.isEmptyRecord(part as Readonly<Record<string, unknown>>)
}

/** Its `animate` while it's shown: its controls' last change's entry under Animation controls, else its runes'. */
const animateOf = (state: State): unknown => {
  if (Predicate.isUndefined(state.controls)) return across(state, "animate")
  return UndefinedOr.map(state.change(), (change) => change.definition)
}

/**
 * `key` as its config reads it: its `animate` its leave's while it's off show, and its controls' change's
 * under Animation controls, which mark it controlled, so it names its own variants (Motion's
 * `isControllingVariants`).
 */
const viewKey = (state: State, key: string): unknown => {
  if (key === "animate") {
    // Off show, leaving or left, it stays where its leave goes: none for one never shown, at its `initial`.
    if (!state.shown) return state.exitTarget
    return animateOf(state)
  }
  if (key === "controlled") {
    if (Predicate.isNotUndefined(state.controls)) return true
  }
  // `followers` read into `transition`, and each variant's into its own.
  return Rune.acrossConfig(state.environment.words, state.current, key)
}

/** Whether its runes give `key` as its config reads it: `transition` given by `followers` too. */
const givesKey = (state: State, key: string): boolean => {
  if (Arr.some(state.current, (part) => Object.prototype.propertyIsEnumerable.call(part, key))) return true
  if (key !== "transition") return false
  return givesKey(state, "followers")
}

/** Its config's keys: its runes' own, and `transition` where `followers` gives it. */
const keysOf = (state: State): ReadonlyArray<string> => {
  const keys = Arr.dedupe(Arr.flatMap(state.current, (part) => Object.keys(part)))
  if (!Arr.contains(keys, "followers")) return keys
  if (Arr.contains(keys, "transition")) return keys
  return Arr.append(keys, "transition")
}

/** Its config, read across its runes at each read: {@link viewKey}'s. */
const viewOf = (state: State): Config.SpineConfig =>
  new Proxy({} as Config.SpineConfig, {
    get: (_target, key) => {
      if (!Predicate.isString(key)) return undefined
      return viewKey(state, key)
    },
    has: (_target, key) => {
      if (!Predicate.isString(key)) return false
      if (key === "controlled") {
        if (Predicate.isNotUndefined(state.controls)) return true
      }
      return givesKey(state, key)
    },
    ownKeys: () => keysOf(state),
    getOwnPropertyDescriptor: (_target, key) => {
      if (!Predicate.isString(key)) return undefined
      return { enumerable: true, configurable: true, value: viewKey(state, key) }
    },
  })

/** Its parts as its config reads them: each slot as what filled it. */
const currentOf = (state: State): ReadonlyArray<object> =>
  Arr.map(state.parts, (part) => UndefinedOr.match(state.fills.get(part), { onUndefined: () => part, onDefined: identity }))

/**
 * Its start now, read untracked, a variant that throws in it reported once: at its `animate` where
 * `blocked`, its presence holding the first render's Subjects there.
 */
const startOf = (state: State, blocked: boolean): Spine.Start => {
  const begun = Spine.startOf(state.view, state.parent, blocked, state.environment.reactivity.untrack)
  Spine.reportStart(state.failures, begun)
  return begun
}

/** Its start now, and its Snapshot from there: what a `fresh` attach begins at, from its `initial` as one after the first render's. */
const beginFresh = (state: State): void => {
  const begun = startOf(state, false)
  state.begun = begun
  state.snapshot.values = { ...begun.initialValues }
  state.snapshot.velocities = {}
  state.snapshot.drawnAt = {}
}

/**
 * Its gestures' entries, the Override stack its target resolves by: with its Subject's lift, where its setup
 * holds one, on as a drag's `whileDrag` is, its translate keys still its own. Tracked where its lift is.
 */
const activeOf = (state: State): Spine.Active => {
  const active = state.active
  if (active.dragged) return active
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return active
  const lifted = attached.lifted
  if (Predicate.isUndefined(lifted)) return active
  if (!lifted()) return active
  return { ...active, dragged: true }
}

/** Its target: its config resolved, its gestures' entries on, followed where the binding tracks. */
const targetOf = (state: State): Spine.Resolution => {
  state.changes.track()
  return Spine.keptOf(state.failures, Spine.resolutionOf(state.view, state.parent, state.begun.initialLink, activeOf(state), state.snapshot, state.change()))
}

/** Retarget toward `resolution` where it's a new target: whether it was. */
const retargetTo = (attached: Attached, resolution: Spine.Resolution): boolean => {
  const last = attached.last
  if (Predicate.isNotUndefined(last)) {
    if (Spine.sameResolution(last, resolution)) return false
  }
  attached.last = resolution
  attached.targeted(resolution.resolved)
  attached.spine.retarget(resolution)
  return true
}

/**
 * A watch of its node's `when` gate (ADR-0007): the Retarget it held, a follower's until its leader
 * settles or a leader's until its followers have, made again as the gate opens. None for a node whose
 * gate never shuts.
 */
const gateWatchOf = (state: State, start: () => void): (() => void) => {
  const canStart = state.node.canStart
  if (canStart === constTrue) return constVoid
  return state.environment.reactivity.watch(canStart, (open) => {
    if (open) start()
  })
}

/** Its `ref`s on `subject`, their undoing handed back. */
const runRefs = (state: State, subject: object): (() => void) | undefined => {
  const ref = across(state, "ref")
  if (!Predicate.isFunction(ref)) return undefined
  const undo = (ref as (subject: object) => unknown)(subject)
  if (Predicate.isFunction(undo)) return undo as () => void
  return constVoid
}

const undoRefsOf = (attached: Attached): void => {
  const undo = attached.undoRefs
  attached.undoRefs = undefined
  if (Predicate.isNotUndefined(undo)) undo()
}

/** Its Subject off show, as its Environment takes one. */
const leaveOf = (state: State, subject: object): void => {
  const leave = state.environment.leave
  if (Predicate.isNotUndefined(leave)) leave(subject)
}

/** Whether its runes have it shown now: their `show`, called, or true with none. */
const shownNow = (state: State): boolean => {
  state.changes.track()
  const show = across(state, "show")
  if (Predicate.isFunction(show)) return (show as () => boolean)() !== false
  return show !== false
}

/** Its exit, laid over where it was shown: `exit`, else `initial`, over `animate`. */
const exitTargetOf = (state: State): unknown => {
  const leave = UndefinedOr.match(across(state, "exit"), { onUndefined: () => across(state, "initial"), onDefined: identity })
  const shown = animateOf(state)
  if (Predicate.isUndefined(shown)) return leave
  return Option.getOrElse(VariantTarget.exitOver(leave as VariantTarget.Leave, shown as VariantTarget.Shown), () => leave)
}

/** Its leave over: off show, its Subject's leave told, its `ref`s undone; on show again where it came back past its turning. */
const exitLanded = (state: State, attached: Attached): void => {
  state.exiting = false
  state.mounted = false
  state.changes.notify()
  leaveOf(state, attached.subject)
  attached.exiting(false)
  tell(state, "exitComplete", attached.told)
  undoRefsOf(attached)
  if (!state.comesBack) return
  state.comesBack = false
  showTurned(state, true)
}

/** Whether it leads followers: a ward with an orchestration of its own, whose followers' leaves its own waits for. */
const leads = (state: State): boolean => Predicate.isNotUndefined(state.node.handsDown)

/** Whether its followers have all landed: true for a ward that leads none. */
const followersLanded = (state: State): boolean => {
  if (!leads(state)) return true
  return UndefinedOr.match(state.node.provided, { onUndefined: constTrue, onDefined: (own) => own.allChildrenSettled() })
}

/** Its wait for its followers' leaves, ended. */
const stopWaiting = (state: State): void => {
  const waiting = state.waiting
  state.waiting = undefined
  if (Predicate.isNotUndefined(waiting)) waiting()
}

/** A new leave, or a turn round: what held the last one lets go, and its own exit hasn't landed in this one. */
const nextLeave = (state: State): void => {
  state.leave += 1
  state.holds = 0
  state.ownLanded = false
  stopWaiting(state)
}

/**
 * Its leave over, where it is: its own exit landed, every hold let go, and its followers' leaves landed,
 * waited for as they land.
 */
const leaveOver = (state: State, attached: Attached): void => {
  if (!state.exiting) return
  if (!state.ownLanded) return
  if (state.holds > 0) return
  if (followersLanded(state)) {
    stopWaiting(state)
    exitLanded(state, attached)
    return
  }
  if (Predicate.isNotUndefined(state.waiting)) return
  state.waiting = state.environment.reactivity.watch(
    () => followersLanded(state),
    (landed) => {
      if (!landed) return
      stopWaiting(state)
      leaveOver(state, attached)
    },
  )
}

/**
 * Its own exit landed, or failed: its leave is over once its holds and its followers let it go. A leader's
 * counts two frames on, as its followers say they're moving as their spines are stepped, the frame after
 * they're told to leave: one with nothing of its own to move would go before any of them moved.
 */
const ownExitLanded = (state: State, attached: Attached): void => {
  if (state.ownLanded) return
  if (!leads(state)) {
    state.ownLanded = true
    leaveOver(state, attached)
    return
  }
  const leave = state.leave
  // Called detached, as the spine calls it: the Environment's frames.
  const { requestFrame } = state.environment.runtime.runSync(RefreshFrameSource.RefreshFrameSource)
  requestFrame(() =>
    requestFrame(() => {
      if (state.leave !== leave) return
      if (state.attached !== attached) return
      state.ownLanded = true
      leaveOver(state, attached)
    }),
  )
}

/** A hold on its leave under way, its release handed back: nothing, where it isn't leaving. */
const holdOf = (state: State): (() => void) => {
  if (!state.exiting) return constVoid
  const leave = state.leave
  state.holds += 1
  let released = false
  return () => {
    if (released) return
    released = true
    // A hold of a leave since turned round: that leave let it go.
    if (state.leave !== leave) return
    state.holds -= 1
    const attached = state.attached
    if (Predicate.isUndefined(attached)) return
    leaveOver(state, attached)
  }
}

/** Whether a leave of it would turn round now: not where its Subject's setup says it's past its turning. */
const turnsRound = (state: State): boolean => {
  if (!state.exiting) return true
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return true
  return attached.turnable()
}

/** Its `show` turned. */
const showTurned = (state: State, on: boolean): void => {
  if (!on) state.comesBack = false
  if (on === state.shown) return
  // Past its turning, its leave runs on to its end, and it comes back on show then.
  if (on) {
    if (!turnsRound(state)) {
      state.comesBack = true
      return
    }
  }
  state.shown = on
  const attached = state.attached
  if (on) {
    const wasOff = !state.mounted
    const wasLeaving = state.exiting
    if (wasLeaving) nextLeave(state)
    state.exiting = false
    state.mounted = true
    state.changes.notify()
    if (Predicate.isUndefined(attached)) return
    // Turned round as it left: its leave is over, landed or not.
    if (wasLeaving) attached.exiting(false)
    if (wasOff) {
      const enter = state.environment.enter
      if (Predicate.isNotUndefined(enter)) enter(attached.subject)
    }
    if (Predicate.isUndefined(attached.undoRefs)) attached.undoRefs = runRefs(state, attached.subject)
    return
  }
  if (Predicate.isUndefined(attached)) {
    state.mounted = false
    state.changes.notify()
    return
  }
  state.exitTarget = exitTargetOf(state)
  nextLeave(state)
  state.exiting = true
  state.changes.notify()
  tell(state, "exitStart", attached.told)
  attached.exiting(true)
  // A leave with nowhere to go, its exit where it's shown already, lands at once: nothing will settle it. One
  // still on its way there lands as that change settles.
  const moved = retargetTo(attached, state.environment.reactivity.untrack(() => targetOf(state)))
  if (moved) return
  if (state.animating) return
  ownExitLanded(state, attached)
}

/** Whether anything hears `name`: a listener, or a callback its Environment calls for it. */
const heard = (state: State, name: string): boolean => {
  const listeners = state.listeners.get(name)
  if (Predicate.isNotUndefined(listeners)) {
    if (listeners.size > 0) return true
  }
  return state.callbacks.has(name)
}

/** A landing's event, made only where it's heard. */
const landingOf = (subject: object, resolution: Spine.Resolution, previous: Spine.Resolution | undefined): SettledEvent => {
  const active = resolution.active
  return {
    subject,
    definition: Spine.definitionOf(resolution, previous),
    target: resolution.resolved,
    gestures: { hover: active.hovered, press: active.pressed, focus: active.focused, inView: active.inView, drag: active.dragged },
  }
}

/** What a ward's spine tells it: a change's start and its landing, and a failure. */
const hooksOf = (state: State): Spine.AnimationHooks => ({
  started: (resolution) => {
    state.flying = resolution
    if (state.animating) return
    state.animating = true
    state.changes.notify()
  },
  settled: (resolution, previous) => {
    // Told after its flush, a landing a later change took over is no landing.
    if (resolution !== state.flying) return
    state.flying = undefined
    state.animating = false
    state.changes.notify()
    const attached = state.attached
    if (Predicate.isUndefined(attached)) return
    if (heard(state, "settled")) tell(state, "settled", landingOf(attached.subject, resolution, previous))
    if (state.exiting) ownExitLanded(state, attached)
  },
  failed: (resolution, failure) => {
    if (resolution !== state.flying) return
    state.flying = undefined
    state.animating = false
    state.changes.notify()
    const attached = state.attached
    tell(state, "error", { subject: UndefinedOr.map(attached, (a) => a.subject), failure })
    // A leave that can't land is over all the same: its Subject goes off show (ADR-0074).
    if (Predicate.isUndefined(attached)) return
    if (state.exiting) ownExitLanded(state, attached)
  },
})

/** The wards' gate ids, counted, where a binding gives none. */
// Module state (#460, Q7): an id counter.
let wardIds = 0

// --- Its gestures ------------------------------------------------------------------

/** `word`'s watcher on its Subject, started as its code arrives and restarted as it changes, until its stop. */
const watchWord = (state: State, attached: Attached, word: Word): void => {
  const gesture = state.environment.gesture
  if (Predicate.isUndefined(gesture)) return
  if (attached.gestures.has(word)) return
  const code = gesture(word, state.given)
  let stopWatcher: () => void = constVoid
  const run = (watcher: Watcher | undefined): void => {
    stopWatcher()
    stopWatcher = constVoid
    if (Predicate.isUndefined(watcher)) return
    stopWatcher = watcher(attached.subject, state.feed, () => state.view)
  }
  run(state.environment.reactivity.untrack(code))
  const stopWatch = state.environment.reactivity.watch(code, run)
  attached.gestures.set(word, () => {
    stopWatch()
    stopWatcher()
  })
}

/** `word` wanted from now on: watched at once where the ward has a Subject. */
const ask = (state: State, word: Word): void => {
  if (state.wanted.has(word)) return
  state.wanted.add(word)
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return
  watchWord(state, attached, word)
}

/** The gestures its runes ask for as it's made: core's `while` keys, and the Environment's own words. */
const askedOf = (state: State): ReadonlyArray<Word> => {
  const core = Arr.flatMap(CORE_ASKS, ([key, word]): ReadonlyArray<Word> => {
    if (Predicate.isUndefined(across(state, key))) return []
    return [word]
  })
  const wants = state.environment.wants
  if (Predicate.isUndefined(wants)) return core
  return Arr.appendAll(core, wants(state.view))
}

// --- The prototype --------------------------------------------------------------

/** A read of `key`, made trackable at its first: noticed as its Atom's value changes. */
const trackedRead = (state: State, key: string): Tracked => {
  const known = state.reads.get(key)
  if (Predicate.isNotUndefined(known)) return known
  const trigger = state.environment.reactivity.trigger()
  const stop = state.registry().subscribe(state.environment.gate.valueOf(state.id, key), () => trigger.notify())
  const made: Tracked = { trigger, stop }
  state.reads.set(key, made)
  return made
}

/** Its gestures' states, tracked: what its node hands its followers. */
const gestureStatesOf = (state: State): VariantTree.GestureStates => {
  state.changes.track()
  const active = activeOf(state)
  return { inView: active.inView, focusedWithin: active.focusedWithin, focused: active.focused, hovered: active.hovered, pressed: active.pressed, dragged: active.dragged }
}

/** A read of its gestures' state, tracked: its first asks for `word`'s gesture, where it names one. */
const activeRead = (ward: Any, word: Word | undefined, on: (active: Spine.Active) => boolean): boolean => {
  const state = stateOf(ward)
  if (Predicate.isNotUndefined(word)) ask(state, word)
  state.changes.track()
  return on(state.active)
}

const Proto = {
  [TypeId]: TypeId,
  ...Inspectable.BaseProto,
  toJSON(this: Any) {
    const state = stateOf(this)
    return { _id: "Ward", id: state.id, attached: Predicate.isNotUndefined(state.attached), shown: state.shown, exiting: state.exiting }
  },
  pipe() {
    return pipeArguments(this, arguments)
  },
  shown(this: Any): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.shown
  },
  exiting(this: Any): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.exiting
  },
  mounted(this: Any): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.mounted
  },
  animating(this: Any): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.animating
  },
  hovering(this: Any): boolean {
    return activeRead(this, "hover", (active) => active.hovered)
  },
  pressing(this: Any): boolean {
    return activeRead(this, "press", (active) => active.pressed)
  },
  focusing(this: Any, options?: FocusingOptions): boolean {
    const state = stateOf(this)
    ask(state, "focus")
    state.changes.track()
    const focus = state.focus
    const within = UndefinedOr.match(options, { onUndefined: constFalse, onDefined: (given) => given.within === true })
    const visible = UndefinedOr.match(options, { onUndefined: constFalse, onDefined: (given) => given.visible === true })
    const has = Bool.match(within, { onTrue: () => focus.within, onFalse: () => focus.on })
    if (!visible) return has
    return Bool.and(has, focus.visible)
  },
  viewing(this: Any): boolean {
    return activeRead(this, "inView", (active) => active.inView)
  },
  // A ward drags by its own `drag`, which asks for it: a read of it brings no code.
  dragging(this: Any): boolean {
    return activeRead(this, undefined, (active) => active.dragging)
  },
  read(this: Any, key: string): unknown {
    const state = stateOf(this)
    trackedRead(state, key).trigger.track()
    const drawn = state.registry().get(state.environment.gate.valueOf(state.id, key))
    if (Predicate.isNotUndefined(drawn)) return drawn
    // Where it was last drawn: its Snapshot, carried to its next Subject, its start's values until it's drawn.
    const last = state.snapshot.values[key]
    if (Predicate.isNotUndefined(last)) return last
    return Option.getOrUndefined(BaseValue.transformIdentity(key))
  },
  atom(this: Any, key: string): Atom.Atom<unknown> {
    const state = stateOf(this)
    return state.environment.gate.valueOf(state.id, key)
  },
}

// --- Making a ward ---------------------------------------------------------------

/** Fill `part`, a slot, with `rune`, and tell its config it changed. */
const fillIn = (state: State, part: object, rune: object): void => {
  state.fills.set(part, rune)
  state.current = currentOf(state)
  state.changes.notify()
}

/** A behaviour's failure, a defect of its own ward: reported, and told as its `error`. An interruption, its ward's end, is neither. */
// ADR-0074.
const behaviourFailed = Effect.fnUntraced(function* (state: State, cause: Cause.Cause<unknown>): Effect.fn.Return<void> {
  if (Cause.hasInterruptsOnly(cause)) return
  yield* Report.failure("wardic.ward: a behaviour failed", cause)
  tell(state, "error", { subject: UndefinedOr.map(state.attached, (a) => a.subject), failure: Cause.squash(cause) })
})

/** Each behaviour among its parts run once, in its Scope, its rune filling its place as it returns. */
const runBehaviours = (ward: Any, state: State, context: Context.Context<never>): void =>
  Arr.forEach(state.parts, (part) => {
    const behaviour = Rune.behaviourOf(part)
    if (Predicate.isUndefined(behaviour)) return
    if (Predicate.isUndefined(state.behaviours)) state.behaviours = Scope.makeUnsafe()
    if (Predicate.isUndefined(state.run)) state.run = Effect.runForkWith(context)
    const run = state.run
    const fiber = run(
      behaviour(ward as Ward).pipe(
        Effect.tap((rune) => Effect.sync(() => fillIn(state, part, rune))),
        Effect.catchCause((cause) => behaviourFailed(state, cause)),
        Scope.provide(state.behaviours),
      ),
    )
    state.stops.push(() => {
      if (Predicate.isUndefined(fiber.pollUnsafe())) run(Fiber.interrupt(fiber))
    })
  })

/**
 * A ward of `rune`, made at once, with no Subject yet: `context` gives its Environment, and what its
 * behaviours need. Ended by {@link endUnsafe}, where its binding ends it. A binding's hot path's form of
 * {@link make}.
 */
// ADR-0078 decision 9: no Effect run where it has no behaviour. Effect 4 adds a finalizer to a Scope only
// through an Effect, so the unsafe form takes no Scope: its binding ends it, as `Scope.makeUnsafe`'s caller
// closes its own.
export const makeUnsafe = <A extends object>(rune: A, context: Context.Context<Environment | Rune.RequirementsOf<A>>, options: MakeOptions = {}): Ward => {
  const environment = Context.get(context as Context.Context<Environment>, Environment)
  const parts = Rune.partsOf(rune)
  const state = {
    environment,
    id: UndefinedOr.match(options.id, { onUndefined: () => `wardic-ward-${wardIds++}`, onDefined: identity }),
    parent: undefined,
    presence: options.presence,
    reducedMotion: UndefinedOr.match(options.reducedMotion, { onUndefined: () => environment.reducedMotion, onDefined: identity }),
    skipAnimations: UndefinedOr.match(options.skipAnimations, { onUndefined: () => environment.skipAnimations, onDefined: identity }),
    given: options.given,
    node: VariantNode.plain,
    controls: undefined,
    change: NO_CHANGE[0],
    setChange: NO_CHANGE[1],
    parts,
    fills: new Map(),
    current: parts,
    changes: environment.reactivity.trigger(),
    failures: Spine.variantFailuresOf(environment.runtime),
    reuse: Spine.makeReuse(),
    shown: true,
    exiting: false,
    leave: 0,
    holds: 0,
    ownLanded: false,
    comesBack: false,
    waiting: undefined,
    mounted: true,
    animating: false,
    flying: undefined,
    focus: NO_FOCUS,
    focusRaw: false,
    active: NOTHING_ACTIVE,
    wanted: new Set(),
    exitTarget: undefined,
    attached: undefined,
    listeners: new Map(),
    callbacks: callbacksOf(environment),
    reads: new Map(),
    registry: Spine.registryOf(environment.runtime),
    stops: [],
    behaviours: undefined,
    run: undefined,
    ended: false,
  } as unknown as State
  // What reads the state itself, made once it's there; its controls, its node and its start once its
  // behaviours have had their first say, since each reads the runes they fill.
  state.view = viewOf(state)
  state.hooks = hooksOf(state)
  state.feed = { tell: (name, event) => turned(state, name, event) }
  const ward = Object.create(Proto) as Ward
  Object.defineProperty(ward, STATE, { value: state })
  runBehaviours(ward, state, context as Context.Context<never>)
  // A limit (ADR-0078): a slot filled later, by a behaviour that waits or by `Ward.fill` after this, that
  // names variants or gives Animation controls isn't orchestrated by them. Its node and its controls are
  // made once, here, as its start is: a node made again would leave a follower made since, a Subject's
  // spine and its start on the one they took.
  // Its Animation controls (#433), read once: each change they make is its `animate` entry.
  const controls = AnimationControls.controlsOf(environment.reactivity.untrack(() => across(state, "animate")))
  if (Predicate.isNotUndefined(controls)) {
    const [change, setChange] = Reactivity.signalOf(environment.reactivity)<AnimationControls.ControlsChange | undefined>(undefined)
    state.controls = controls
    state.change = change
    state.setChange = setChange
  }
  // Its place among the wards it leads and follows: the ward it follows', else its tree's.
  const parent = UndefinedOr.match(options.follow, { onUndefined: () => options.parent, onDefined: (leader) => stateOf(leader).node.provided })
  state.node = VariantNode.make(environment.reactivity, {
    config: () => state.view,
    at: state.view,
    parent,
    controls: UndefinedOr.map(controls, () => state.change),
    failures: state.failures,
    leaving: () => state.exiting,
  })
  state.parent = state.node.inherited
  // What it hands its followers for its gestures follows its own: bound before any follower reads it.
  const bindGestures = state.node.bindGestures
  if (Predicate.isNotUndefined(bindGestures)) bindGestures(() => gestureStatesOf(state))
  // Under a presence holding its first render's Subjects at their `animate` (`initial={false}`), it starts there.
  state.begun = startOf(state, environment.reactivity.untrack(() => PresenceRecord.presenceBlocksInitial(options.presence)))
  state.snapshot = Spine.snapshotOf(state.begun)
  Arr.forEach(askedOf(state), (word) => state.wanted.add(word))
  // A word its runes ask for later, a slot filled or a callback given, is watched from then on.
  state.stops.push(
    environment.reactivity.watch(
      () => {
        state.changes.track()
        return Arr.join(askedOf(state), ",")
      },
      () => Arr.forEach(askedOf(state), (word) => ask(state, word)),
    ),
  )
  // Its `show`: off at the start is off with no leave.
  const on = environment.reactivity.untrack(() => shownNow(state))
  state.shown = on
  state.mounted = on
  state.stops.push(environment.reactivity.watch(() => shownNow(state), (now) => showTurned(state, now)))
  return ward
}

/** End a ward {@link makeUnsafe} made: off its Subject, its watches and its behaviours ended. */
export const endUnsafe = (ward: Any): void => {
  const state = stateOf(ward)
  if (state.ended) return
  state.ended = true
  detachFrom(state)
  Arr.forEach(state.stops, (stop) => stop())
  Iter.forEach(state.reads.values(), (read) => read.stop())
  state.node.dispose()
  const scope = state.behaviours
  const run = state.run
  if (Predicate.isUndefined(scope)) return
  if (Predicate.isUndefined(run)) return
  const closing = Scope.closeUnsafe(scope, Exit.void)
  if (Predicate.isNotUndefined(closing)) run(closing)
}

/**
 * A ward of `rune`, with no Subject yet: its Environment, and what its behaviours need, from the context;
 * ended as its Scope closes.
 *
 * @example
 * const ward = yield* Ward.make(Rune.joinAll([fadesIn, lifts]))
 * yield* Ward.attach(ward, subject)
 */
export const make = <A extends object>(rune: A, options?: MakeOptions): Effect.Effect<Ward, never, Scope.Scope | Environment | Rune.RequirementsOf<A>> =>
  Effect.acquireRelease(
    Effect.contextWith((context: Context.Context<Environment | Rune.RequirementsOf<A>>) => Effect.sync(() => makeUnsafe(rune, context, options))),
    (ward) => Effect.sync(() => endUnsafe(ward)),
  )

// --- Attaching it ------------------------------------------------------------------

/** Off its Subject: its spine and its gate registration ended, its `ref`s undone. */
const detachFrom = (state: State): void => {
  const attached = state.attached
  if (Predicate.isUndefined(attached)) return
  state.attached = undefined
  tearDown(state, attached)
  undoRefsOf(attached)
}

/** A Subject's gestures, spine, setup, watch and registrations ended: what moving and detaching both do. */
const tearDown = (state: State, attached: Attached): void => {
  Iter.forEach(attached.gestures.values(), (stop) => stop())
  attached.gestures.clear()
  attached.stopWatch()
  attached.unregisterAnimatable()
  attached.spine.dispose()
  attached.stopSetup()
  attached.unhold()
  attached.unsubscribe()
  stopWaiting(state)
  attached.unregister()
  attached.release()
  // Its lift was its Subject's: what its node hands its followers is read again without it.
  if (Predicate.isNotUndefined(attached.lifted)) state.changes.notify()
  // Its focus was that Subject's: told again by the next.
  state.focusRaw = false
  if (state.focus !== NO_FOCUS) {
    state.focus = NO_FOCUS
    state.changes.notify()
  }
  // A gesture on that Subject is over with it: no end will be told.
  if (state.active === NOTHING_ACTIVE) return
  state.active = NOTHING_ACTIVE
  state.changes.notify()
}

/** Its claim on `subject`, where its Environment checks one ward a Subject: its release. */
const claim = (state: State, ward: Any, subject: object): (() => void) => {
  const diagnostics = state.environment.diagnostics
  if (Predicate.isUndefined(diagnostics)) return constVoid
  return diagnostics.claim(subject, ward, (code, message) => state.environment.runtime.runFork(Diagnostic.report(code, message)))
}

/** The spine's options, with what its Environment's setup gives of its own laid over them: a getter stays one. */
const withExtras = (options: Spine.SubjectSpineOptions, extras: Spine.SubjectExtras | undefined): Spine.SubjectSpineOptions => {
  if (Predicate.isUndefined(extras)) return options
  return Object.defineProperties(options, Object.getOwnPropertyDescriptors(extras))
}

/** Its presence's record of `subject`, registered with it: what holds the Subject while it leaves. */
const recordOf = (state: State, presence: PresenceRecord.PresenceContextValue, subject: object, links: Spine.StartLinks): PresenceRecord.PresenceRecord => {
  const environment = state.environment
  const tree = Spine.presenceTreeOf(state.view)
  const record = Spine.presenceRecordOf(
    subject,
    state.begun,
    (custom, inherited) => Spine.exitTargetOf(Spine.exitConfigOf(state.view, state.parent), custom, state.snapshot, inherited),
    links,
    tree,
    state.snapshot,
    state.reducedMotion,
    state.skipAnimations,
    UndefinedOr.map(environment.diagnostics, (d) => d.spine),
  )
  presence.register(record)
  PresenceRecord.presenceMade(presence, subject, undefined, tree.twin)
  return record
}

/**
 * `ward` on `subject`, at once: its Environment's setup and its spine made, its gestures watched, its
 * `ref`s run while it's on show. A ward already on a Subject moves: its last Subject's spine ends, and its
 * `ref`s are undone once the new one's have run. Its motion carries on from where it is, unless `fresh`
 * says start afresh. Hands back its detach.
 */
export const attachUnsafe = (ward: Any, subject: object, options: AttachOptions = {}): (() => void) => {
  const state = stateOf(ward)
  const environment = state.environment
  const last = state.attached
  if (Predicate.isNotUndefined(last)) tearDown(state, last)
  state.attached = undefined
  if (options.fresh === true) beginFresh(state)
  const release = claim(state, ward, subject)
  // Its presence's record, once made: what a write past its spine tells.
  const recordFrame = { current: constVoid as (values: Values.Values) => void }
  const setup = environment.setup(subject, {
    config: () => state.view,
    feed: state.feed,
    given: state.given,
    parent: state.parent,
    id: state.id,
    reducedMotion: state.reducedMotion,
    skipAnimations: state.skipAnimations,
    recordFrame: (values) => recordFrame.current(values),
    hold: () => holdOf(state),
  })
  const entry: FlushGate.FlushSink = UndefinedOr.match(setup.entry, { onUndefined: () => ({ target: subject }), onDefined: identity })
  const unregister = environment.gate.register(state.id, entry, setup.registered)
  // Where it starts, written before its first frame is drawn, where its Environment writes nothing of its own.
  if (Predicate.isUndefined(last)) {
    if (Predicate.isUndefined(setup.registered)) {
      if (!Rec.isEmptyRecord(state.begun.initialValues)) environment.gate.write(state.id, state.begun.initialValues)
    }
  }
  const record = UndefinedOr.map(state.presence, (presence) => recordOf(state, presence, subject, setup.links))
  recordFrame.current = Spine.recordFrameOf(record)
  // A `wait` presence holds an entering Subject until the leaver before it has gone: its first Retarget waits.
  const waiting = { held: false, start: constVoid as () => void }
  const unhold = UndefinedOr.match(
    PresenceRecord.presenceHold(state.presence, subject, () => {
      waiting.held = false
      waiting.start()
    }),
    { onUndefined: () => constVoid, onDefined: identity },
  )
  waiting.held = unhold !== constVoid
  const canStart = state.node.canStart
  const mayStart = (): boolean => {
    if (waiting.held) return false
    return canStart()
  }
  const spine = Spine.makeSubjectSpine(
    withExtras(
      {
        runtime: environment.runtime,
        gate: environment.gate,
        id: state.id,
        subject,
        // eslint-disable-next-line wardic/layer-words -- the spine's own option, a Subject's tag for a Handoff's check, which its Environment's setup may give
        tag: undefined,
        config: () => state.view,
        parent: state.parent,
        canStart: mayStart,
        extraDelay: state.node.extraDelay,
        onFrame: state.node.onFrame,
        byName: state.node.names,
        reducedMotion: state.reducedMotion,
        leaving: () => state.exiting,
        skipAnimations: state.skipAnimations,
        positionalKeys: environment.positionalKeys,
        defaultTransition: environment.defaultTransition,
        ownValues: environment.ownValues,
        measuredPairs: environment.measuredPairs,
        variableValues: environment.variableValues,
        start: state.begun,
        snapshot: state.snapshot,
        reuse: state.reuse,
        links: setup.links,
        styleNow: undefined,
        live: undefined,
        presence: record,
        projected: false,
        dragAxis: undefined,
        handoff: undefined,
        animation: state.hooks,
        diagnostics: UndefinedOr.map(environment.diagnostics, (d) => d.spine),
      },
      setup.spine,
    ),
  )
  // Where a leaver it takes over from was drawn (#286), before its first Retarget.
  const seed = PresenceRecord.presenceSeedOf(state.presence, subject)
  if (Predicate.isNotUndefined(seed)) spine.seed(seed)
  // An animation of its Subject from code goes through its spine while it's on it.
  const unregisterAnimatable = Imperative.registerAnimatable(subject, spine)
  // Its Animation controls reach it while it's on its Subject: each change its `animate` entry.
  const unsubscribe = UndefinedOr.match(state.controls, {
    onUndefined: () => constVoid,
    onDefined: (controls) =>
      AnimationControls.subscribe(
        controls,
        AnimationControls.controlledSubject(state.setChange, { custom: () => environment.reactivity.untrack(() => state.view.custom), snapshot: state.snapshot }, spine.stop),
      ),
  })
  const attached: Attached = {
    subject,
    told: { subject },
    spine,
    stopWatch: constVoid,
    unregister,
    unregisterAnimatable,
    release,
    stopSetup: UndefinedOr.match(setup.stop, { onUndefined: () => constVoid, onDefined: identity }),
    exiting: UndefinedOr.match(setup.exiting, { onUndefined: () => constVoid, onDefined: identity }),
    unhold,
    unsubscribe,
    lifted: setup.lifted,
    targeted: UndefinedOr.match(environment.targeted, { onUndefined: () => constVoid, onDefined: (told) => (values: Values.Values) => told(values, state.given) }),
    turnable: UndefinedOr.match(setup.turnable, { onUndefined: () => constTrue, onDefined: identity }),
    gestures: new Map(),
    undoRefs: undefined,
    last: undefined,
  }
  state.attached = attached
  // A lift its setup holds: what its node hands its followers is read again with it.
  if (Predicate.isNotUndefined(setup.lifted)) state.changes.notify()
  const started = setup.started
  if (Predicate.isNotUndefined(started)) {
    started(spine, {
      resolved: () => UndefinedOr.match(attached.last, { onUndefined: () => Spine.NO_VALUES, onDefined: (resolution) => resolution.resolved }),
      dragging: () => state.active.dragging,
    })
  }
  // A Subject attached off show is off show at once.
  if (!state.mounted) leaveOf(state, subject)
  retargetTo(attached, environment.reactivity.untrack(() => targetOf(state)))
  // Held, its Retarget waits: told again as its presence lets it start.
  waiting.start = () => {
    if (state.attached !== attached) return
    attached.last = undefined
    retargetTo(attached, environment.reactivity.untrack(() => targetOf(state)))
  }
  const stopTarget = environment.reactivity.watch(
    () => targetOf(state),
    (resolution) => {
      retargetTo(attached, resolution)
    },
  )
  const stopGate = gateWatchOf(state, () => waiting.start())
  attached.stopWatch = () => {
    stopTarget()
    stopGate()
  }
  Iter.forEach(state.wanted, (word) => watchWord(state, attached, word))
  if (state.mounted) attached.undoRefs = runRefs(state, subject)
  // A moved ward's last Subject: its `ref`s undone once the new one's have run.
  if (Predicate.isNotUndefined(last)) undoRefsOf(last)
  return () => {
    if (state.attached !== attached) return
    detachFrom(state)
  }
}

/**
 * `ward` on `subject` for as long as its Scope is open: {@link attachUnsafe}, detached as the Scope closes.
 *
 * @example
 * yield* Ward.attach(ward, subject)
 */
export const attach: {
  (subject: object, options?: AttachOptions): (self: Any) => Effect.Effect<void, never, Scope.Scope>
  (self: Any, subject: object, options?: AttachOptions): Effect.Effect<void, never, Scope.Scope>
} = /*#__PURE__*/ dual(isWard, (self: Any, subject: object, options?: AttachOptions): Effect.Effect<void, never, Scope.Scope> =>
  Effect.asVoid(
    Effect.acquireRelease(
      Effect.sync(() => attachUnsafe(self, subject, options)),
      (detach) => Effect.sync(detach),
    ),
  ),
)

// --- Holding its leave -------------------------------------------------------------

/**
 * A hold on `ward`'s leave under way: its Subject stays on show and its `exitComplete` untold, its exit
 * landed or not, until the release it hands back is called. For what isn't Wardic's to run: a save, another
 * library's exit. Nothing, taken while it isn't leaving; a turn round lets every hold go, so a release from
 * an earlier leave does nothing. Releasing twice is releasing once.
 *
 * @example
 * Ward.on(ward, "exitStart", () => {
 *   const release = Ward.hold(ward)
 *   saveDraft().then(release)
 * })
 */
export const hold = (ward: Any): (() => void) => holdOf(stateOf(ward))

// --- Filling its slots -------------------------------------------------------------

/**
 * `part`, one of a ward's slots, filled with `rune`, joined in its place: a later rune still wins a key. A
 * slot is a part core reads no keys of: a binding's own rune, which the binding fills once it has the ward. A
 * part that's no slot, a behaviour among them, is left as it is.
 */
export const fill: {
  (part: object, rune: object): (self: Any) => void
  (self: Any, part: object, rune: object): void
} = /*#__PURE__*/ dual(3, (self: Any, part: object, rune: object): void => {
  if (!isSlot(part)) return
  fillIn(stateOf(self), part, rune)
})

// --- Its events --------------------------------------------------------------------

/** `f` told each `name` from now on: the gesture it's of watched from now on. Hands back its stop. */
const onUnsafe = (self: Any, name: string, f: (event: never) => void): (() => void) => {
  const state = stateOf(self)
  const known = state.listeners.get(name)
  const listeners: Listeners = UndefinedOr.match(known, {
    onUndefined: () => {
      const made: Listeners = new Set()
      state.listeners.set(name, made)
      return made
    },
    onDefined: identity,
  })
  const listener = f as (event: unknown) => void
  listeners.add(listener)
  const word = EVENT_WORD[name]
  if (Predicate.isNotUndefined(word)) ask(state, word)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * `f` told each `name` from now on, inside its dispatch: the binding's form. A gesture's event asks for its
 * gesture. Hands back its stop.
 *
 * @example
 * const stop = Ward.on(ward, "exitComplete", () => remove())
 */
export const on: {
  <E extends keyof AnyEvents>(name: E, f: (event: AnyEvents[E]) => void): <T extends Takes>(self: Ward<T>) => () => void
  <T extends Takes, E extends EventName<T>>(self: Ward<T>, name: E, f: (event: Events<T>[E]) => void): () => void
} = /*#__PURE__*/ dual(3, (self: Any, name: string, f: (event: never) => void): (() => void) => onUnsafe(self, name, f))

/** `f` told each `name` for as long as its Scope is open: a behaviour's form. */
export const listen: {
  <E extends keyof AnyEvents>(name: E, f: (event: AnyEvents[E]) => void): <T extends Takes>(self: Ward<T>) => Effect.Effect<void, never, Scope.Scope>
  <T extends Takes, E extends EventName<T>>(self: Ward<T>, name: E, f: (event: Events<T>[E]) => void): Effect.Effect<void, never, Scope.Scope>
} = /*#__PURE__*/ dual(3, (self: Any, name: string, f: (event: never) => void): Effect.Effect<void, never, Scope.Scope> =>
  Effect.asVoid(
    Effect.acquireRelease(
      Effect.sync(() => onUnsafe(self, name, f)),
      (stop) => Effect.sync(stop),
    ),
  ),
)

/** Each `name` as a Stream, for whoever wants one. */
export const events: {
  <E extends keyof AnyEvents>(name: E): <T extends Takes>(self: Ward<T>) => Stream.Stream<AnyEvents[E]>
  <T extends Takes, E extends EventName<T>>(self: Ward<T>, name: E): Stream.Stream<Events<T>[E]>
} = /*#__PURE__*/ dual(2, (self: Any, name: string): Stream.Stream<unknown> => InputFeed.toStream<unknown>((emit) => onUnsafe(self, name, emit)))

// --- Driving it --------------------------------------------------------------------

/**
 * `ward`'s Subject animated to `values` from code, on its spine: succeeds once it lands, and stops where it
 * is when interrupted. With no Subject yet it moves nothing, and succeeds at once.
 *
 * @example
 * yield* Ward.animate(ward, { x: 100 }, { type: "spring" })
 */
export const animate: {
  (values: Values.Values, transition?: Config.WardicTransition): (self: Any) => Effect.Effect<void>
  (self: Any, values: Values.Values, transition?: Config.WardicTransition): Effect.Effect<void>
} = /*#__PURE__*/ dual(
  isWard,
  Effect.fnUntraced(function* (self: Any, values: Values.Values, transition?: Config.WardicTransition): Effect.fn.Return<void> {
    const state = stateOf(self)
    const attached = state.attached
    if (Predicate.isUndefined(attached)) return
    yield* Effect.callback<void>((resume) => {
      const controls = state.environment.animate(attached.subject, values, transition)
      controls.then(
        () => resume(Effect.void),
        () => resume(Effect.void),
      )
      return Effect.sync(() => controls.stop())
    })
  }),
)
