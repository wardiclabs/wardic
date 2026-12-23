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
import { type Pipeable, pipeArguments } from "effect/Pipeable"
import { constFalse, constTrue, constUndefined, constVoid, identity } from "effect/Function"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Inspectable from "effect/Inspectable"
import * as Iter from "effect/Iterable"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import type * as Atom from "effect/reactivity/Atom"
import * as Rec from "effect/Record"
import * as Scope from "effect/Scope"
import type * as Stream from "effect/Stream"
import * as UndefinedOr from "effect/UndefinedOr"
import * as BaseValue from "../BaseValue.ts"
import * as InputFeed from "../InputFeed.ts"
import type * as Values from "../Values.ts"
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
import * as VariantTree from "./VariantTree.ts"
import type * as WardDiagnostics from "./WardDiagnostics.ts"
import { dual } from "../internal/dual.ts"
import { EVENT_WORD, CORE_ASKS, turned, activeOf, gestureStatesOf, activeRead, restartWord, startWord, watchCodes, ask, askedOf } from "../internal/wardGestures.ts"
import { stopWaiting, nextLeave, ownExitLanded, holdOf, turnsRound } from "../internal/wardLeave.ts"
import { STATE, type Listener, type Tracked, type Attached, NO_FOCUS, type State, stateOf, tell, callbacksOf, across } from "../internal/wardState.ts"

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
 * name, as it happens. A gesture's event turns the ward's state where it turns one; so do a press a drag
 * or a pan took over ({@link PRESS_TAKEN_OVER}), its own focus beside a focus within it
 * ({@link OWN_FOCUS}), its drag's hold on its translate keys through its release ({@link DRAG_HELD}), and a
 * drag its controls cancelled ({@link DRAG_CANCELLED}), which tell no listener.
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
  /** The ward's reactivity: what the setup's own watches of the ward are made with, so they end with it. */
  readonly reactivity: Reactivity.Reactivity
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
  /**
   * The gestures the ward asks for: its runes', its reads' and its listeners', growing as they ask. What
   * an Environment that brings a gesture's code late waits for, its own words aside.
   */
  readonly asked: ReadonlySet<Word>
  /**
   * Whether a slot or a behaviour among its runes fills later, giving keys not known yet. A part's keys are
   * its own as it's made, each value read live: a key none gives (`key in config()` false) comes with a fill
   * alone.
   */
  readonly fillsLater: boolean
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
  /**
   * The values it's registered with, where what rendered it drew its start, its binding or its Environment: its
   * ward then writes none. Where none are given, its ward writes its start before its first frame.
   */
  // #1124's PR 4, Q35: whoever renders the Subject writes its start; the ward writes it only where nothing did.
  readonly registered?: Readonly<Record<string, unknown>> | undefined
  /**
   * What its spine takes of the Environment's own, passed through unread: what changes after the spine is
   * made is a function, read where it's used.
   */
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
  /**
   * The binding's reactivity: what a ward's reads are tracked by, and its changing keys watched through,
   * where its maker gives it none of its own.
   */
  readonly reactivity: Reactivity.Reactivity
  /** Each Subject's setup at its attach. */
  readonly setup: (subject: object, at: SetupAt) => SubjectSetup
  /**
   * A gesture's watcher for a ward its binding gave `given`, its runes read through `config`, tracked: none
   * where it takes no such gesture, while its code hasn't arrived, or while `config` gives the gesture
   * nothing it could start, an Environment's own key that starts it being off.
   */
  // #1124's PR 4, Q55: a `whileDrag` asks for its drag, as an Environment that drags with no key of its own watches
  // it by (`@wardic/object`'s); the page's drags by its `drag` alone, so it answers that ask only where `drag` drags.
  readonly gesture?: ((word: Word, given: unknown, config: Config.SpineConfig) => Reactivity.Accessor<Watcher | undefined>) | undefined
  /**
   * Whether a gesture's code for a ward its binding gave `given`, its runes read through `config`, is settled,
   * read untracked: its watcher now is the one it keeps, nothing that would change it on its way. A ward
   * watches the code of no word whose code is settled. Every word's is watched where none is given.
   */
  readonly gestureSettled?: ((word: Word, given: unknown, config: Config.SpineConfig) => boolean) | undefined
  /** Its own words that ask for a gesture, read as its runes change: core's `while` keys ask for theirs. */
  readonly wants?: ((config: Config.SpineConfig) => ReadonlyArray<Word>) | undefined
  /**
   * The keys its `wants` reads, each with the word it may ask for. A ward whose runes give none of them, or
   * give them with their words asked already, and fill no slot later, asks for nothing more as its runes
   * change, and watches none of them. Every ward watches its asks where `wants` is given and these aren't.
   */
  readonly wantsKeys?: ReadonlyArray<readonly [string, Word]> | undefined
  /**
   * Told each target its wards run, as resolved, with what each ward's binding gave it: for an Environment
   * that brings a value's code the first time a target shows such a value.
   */
  readonly targeted?: ((values: Values.Values, given: unknown) => void) | undefined
  /** Its callback words: each called as its event is told, one that throws reported and the ward going on. */
  readonly callbacks?: ReadonlyArray<Callback> | undefined
  /** A Subject animated from code, through its ward's spine while it has one. */
  readonly animate: (subject: object, values: Values.Values, transition?: Config.WardicTransition) => Imperative.WardicPlaybackControls
  /**
   * A key's value at rest, from a ward's config: what a read gives before anything is drawn, past its
   * `initial` and before the key's identity. `@wardic/dom`'s is its `style`. None, where none is given.
   */
  readonly restOf?: ((key: string, config: Config.SpineConfig) => unknown) | undefined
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

/** Its Subject's own focus, come or gone, told beside a focus within it that its focus look follows. */
export interface OwnFocusEvent extends SubjectEvent {
  readonly on: boolean
}

/** Its drag's hold on its Subject's translate keys, taken or handed back. */
export interface DragHeldEvent extends SubjectEvent {
  readonly on: boolean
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
 * click's), and, for a blur, whether the focus stays inside it. A focus it didn't show is told again, shown,
 * once the Environment comes to show it while the focus stays: at a key pressed after a click, say.
 */
// #1126.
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

// What an Environment tells as a drag or a pan takes a press over, as its Subject's own focus turns beside a
// focus within it, as its drag takes its translate keys and hands them back, and as its drag's controls cancel
// it: its gestures' module's.
export { DRAG_CANCELLED, DRAG_HELD, OWN_FOCUS, PRESS_TAKEN_OVER } from "../internal/wardGestures.ts"

// --- The data type -----------------------------------------------------------------

const TypeId = "~@wardic/core/Ward"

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
   * `initial`), else its value at rest as its Environment gives it (`@wardic/dom`'s, its `style`), else the key's identity.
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
  /** Whether its Subject is dragged: from its drag's start to its end, not through the release after it. */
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
  /**
   * Its own reactivity: what its memos, its signals and its watches are made with, its setups' too, so what
   * it made ends with it, as its binding's own scope for it ends. Its Environment's where none is given.
   */
  readonly reactivity?: Reactivity.Reactivity | undefined
  /**
   * `false`: it has no entrance. Its first Subject starts where its `animate` is, as one a presence holds at
   * its first render does, with its `initial` still where it leaves to and enters from as it's shown again.
   * A `fresh` attach starts from its `initial`. Read at its first need, as its start is worked out, so a
   * binding may give it from what fills its slots: a function is called then.
   */
  // #1124's PR 4, the speed pass: a function where a binding gave a getter, which gave each ward's options a
  // shape of its own, kept for the ward's life.
  readonly enter?: boolean | (() => boolean | undefined) | undefined
  /**
   * Whether its binding reads what its first need reads where it tracks it, with {@link readsAtAttach}, before any
   * ward that follows its leader is attached: it takes its place with its leader there, not as it's made, so a value
   * it reads still loading holds that computation, never the render it's made in.
   */
  // #1124's PR 4, Q63: Solid's hooks, whose wards are made in a component's body.
  readonly readsTracked?: boolean | undefined
  /**
   * Its start as its binding worked it out to draw its Subject at, once it filled its slots: taken at its first need
   * as its start there, so it isn't worked out twice from the same runes. Worked out afresh there where its runes may
   * read otherwise: a behaviour among them, which fills its slot later, Animation controls, or its `show` off. None,
   * a function's `undefined` among it, and its start is worked out there.
   */
  // #1124's PR 4, the ninth speed pass (Q78): the hooks drew their Starting style from a start of their own, and
  // core's first need worked out the same one again.
  readonly start?: (() => Spine.Start | undefined) | undefined
}

/** What an attach says. */
export interface AttachOptions {
  /** Start afresh on this Subject, from its start, where the ward's motion would carry on. */
  readonly fresh?: boolean | undefined
}

/** Whether `u` is a ward. */
export const isWard = (u: unknown): u is Any => Predicate.hasProperty(u, TypeId)

/**
 * What a ward hands the wards that follow it, for a binding to give its tree: none where it leads none.
 * Its first call is the ward's first need of its variant node, worked out then.
 */
export const provided = (ward: Any): VariantTree.WardicVariantContextValue | undefined => {
  const state = stateOf(ward)
  settle(state)
  return state.node.provided
}

/**
 * What its first need reads of its config that its maker doesn't read as it makes it, its `while` keys, which tell its
 * node whether it names its own variants and the names it hands its followers, read now where its binding tracks it:
 * in the computation that attaches it, a value still loading holds that computation until it lands, and it's attached
 * with what landed. Its place with its leader is taken here, where it isn't yet: its leader's first need, which gives
 * the context it joins, the binding's to have read as it's made. Read once it has a Subject to attach to; nothing
 * once its first need is past.
 */
// #1124's PR 4, Q63: read untracked as it was attached, in an effect's apply, a key still loading halted Solid; read
// in its component's body as it was made, it held the render, or made its own async source again at each render. Read
// before its Subject was there, a value landing with its Subject ran the computation twice (EFFECT_RELAY_TEAR); its
// `animate` read here too, given as a function, a first Retarget ran the computation again; read by its node's
// `handDownOf`, they allocated 0.6 KB a ward. `whilePress` is read with them: core's keys that ask.
export const readsAtAttach = (ward: Any): void => {
  const state = stateOf(ward)
  if (state.settled) return
  Arr.forEach(CORE_ASKS, (ask) => void across(state, ask[0]))
  // A follower takes its place with its leader before any of them is attached, so its leader counts it from its first
  // Retarget, as it would a ward whose node was made then: a Variant child alone, which has variants.
  if (Predicate.isUndefined(state.joined)) state.joined = VariantNode.join(state.view, joiningOf(state))
  state.readAtAttach = true
}

/**
 * What its node hands its followers, read before its first need makes anything, where it has variants or names of its
 * own: its `while` keys' names, which its node works out where it tracks them and its attach then reads, so a name
 * still loading stops its first need there, not once it's made a node that can't be read. Its node's own choices stop
 * it before it's made anything themselves.
 */
const nodeReads = (state: State): void => {
  const view = state.view
  if (VariantTree.hasOwnVariants(view)) VariantTree.handDownOf(view, VariantTree.NO_GESTURE_STATES, VariantTree.NO_HAND_DOWN)
}

/** Whether a part of it gives its `exit` as a function: read live. */
// Per read of its view's `exit`: a predicate made once, so a read allocates nothing.
const givesExitLive = (state: State): boolean => Arr.some(state.current, givesExitAsFunction)

/** Whether `part` gives its `exit` as a function. */
const givesExitAsFunction = (part: object): boolean => Predicate.isFunction((part as Readonly<Record<string, unknown>>).exit)

/** The context it joins: the ward it follows', which is that ward's first need, else its tree's. */
// #1124's PR 4, Q63: worked out where it's needed, not as it's made, so a leader's first need isn't read in its
// follower's component's body.
const joiningOf = (state: State): VariantTree.WardicVariantContextValue | undefined => {
  const follow = state.entry.follow
  if (Predicate.isUndefined(follow)) return state.entry.parent
  return provided(follow)
}

/** `ward` typed with the Environment it's of, `T`: what an Environment's own `make` hands out. */
export const typed = <T extends Takes>(ward: Any): Ward<T> => ward as unknown as Ward<T>

// --- What a ward works with --------------------------------------------------------------

/** No Animation controls: no change, ever. */
const NO_CHANGE: readonly [Reactivity.Accessor<AnimationControls.ControlsChange | undefined>, (change: AnimationControls.ControlsChange) => void] = [constUndefined, constVoid]

/** No gesture on. */
const NOTHING_ACTIVE: Spine.Active = { inView: false, focusedWithin: false, focused: false, hovered: false, pressed: false, dragged: false, dragging: false }

/** A part core reads no keys of, and no behaviour: a slot a binding fills. */
const isSlot = (part: object): boolean => {
  if (Predicate.isNotUndefined(Rune.behaviourOf(part))) return false
  return Rec.isEmptyRecord(part as Readonly<Record<string, unknown>>)
}

/** A part whose place a rune fills later: a slot, or a behaviour, as it returns. */
const fillsLater = (part: object): boolean => {
  if (Predicate.isNotUndefined(Rune.behaviourOf(part))) return true
  return Rec.isEmptyRecord(part as Readonly<Record<string, unknown>>)
}

/** Whether `ask`'s key may ask for its word later: a rune gives it, its value read live, and its word isn't asked yet. */
const unasked = (state: State, ask: readonly [string, Word]): boolean => {
  if (state.wanted.has(ask[1])) return false
  return givesKey(state, ask[0])
}

/**
 * Whether its runes may ask for a word later than its make: a slot or a behaviour fills, or a key that asks
 * is given with its word not asked yet, its value read live (an accessor's, a getter's, a store's). A part's
 * keys are its own as it's made (PR 4's Q20): a key no part gives never asks.
 */
// #1124's PR 4, the speed pass (F3, Q19): its asks' watch, made only where it can ask for anything, at its make.
// Per Subject at mount (#540): statements.
const asksLater = (state: State): boolean => {
  if (state.fillsLater) return true
  if (Arr.some(CORE_ASKS, (ask) => unasked(state, ask))) return true
  if (Predicate.isUndefined(state.environment.wants)) return false
  const keys = state.environment.wantsKeys
  if (Predicate.isUndefined(keys)) return true
  return Arr.some(keys, (ask) => unasked(state, ask))
}

/** Its `animate` while it's shown: its controls' last change's entry under Animation controls, else its runes'. */
const animateOf = (state: State): unknown => {
  if (Predicate.isUndefined(state.controls)) return across(state, "animate")
  return UndefinedOr.map(state.change(), (change) => change.definition)
}

/**
 * `key` as its config reads it: its `animate` its leave's while it's off show, and its controls' change's
 * under Animation controls, which mark it controlled, so it names its own variants (Motion's
 * `isControllingVariants`). An `exit` given as a function reads none: it's read where the ward leaves, its own leave
 * ({@link showOf}) and a presence's ({@link presenceExitOf}), not where its choices are worked out.
 */
const viewKey = (state: State, key: string): unknown => {
  // #1124's PR 4, Q65 (b): read as its node, its place with its leader, its presence's record and its Environment's
  // setup worked out whether it names its own variants, an exit still loading halted Solid at its attach.
  if (key === "exit") {
    if (givesExitLive(state)) return undefined
  }
  if (key === "animate") {
    // Off show, leaving or left, it stays where its leave goes: none for one never shown, at its `initial`.
    // Heard as its `show` turns, by whatever reads it: its node hands its followers its leave's names.
    state.showing.track()
    if (!state.shown) return state.exitTarget
    return animateOf(state)
  }
  if (key === "controlled") {
    if (Predicate.isNotUndefined(state.controls)) return true
  }
  // A key none of its runes gives reads none: a part's keys are its own as it's made (PR 4's Q20).
  if (!Rune.configGives(state.keys, key)) return undefined
  // `followers` read into `transition`, and each variant's into its own.
  return Rune.acrossConfig(state.environment.words, state.current, key)
}

/** Whether its runes give `key` as its config reads it: `transition` given by `followers` too. */
const givesKey = (state: State, key: string): boolean => Rune.configGives(state.keys, key)

/** Its config's keys: its runes' own, and `transition` where `followers` gives it. */
const keysOf = (state: State): ReadonlyArray<string> => {
  const keys = Arr.fromIterable(state.keys)
  if (!state.keys.has("followers")) return keys
  if (state.keys.has("transition")) return keys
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

/** Its parts as its config reads them: each slot as what `fills` has filled it with. */
const currentOf = (state: State, fills: Map<object, object>): ReadonlyArray<object> =>
  Arr.map(state.parts, (part) => UndefinedOr.match(fills.get(part), { onUndefined: () => part, onDefined: identity }))

/**
 * Its start now, read untracked, a variant that throws in it reported once: at its `animate` where
 * `blocked`, its presence holding the first render's Subjects there.
 */
const startOf = (state: State, blocked: boolean): Spine.Start => {
  const begun = Spine.startOf(state.view, state.parent, blocked, state.reactivity.untrack)
  Spine.reportStart(state.failures, begun)
  return begun
}

/** Whether its presence holds the first render's Subjects at their `animate`, read untracked: where its first start is. */
const blockedAtMake = (options: MakeOptions, reactivity: Reactivity.Reactivity): boolean =>
  reactivity.untrack(() => PresenceRecord.presenceBlocksInitial(options.presence))

/** Its start now, and its Snapshot from there: what a `fresh` attach begins at, from its `initial` as one after the first render's. */
const beginFresh = (state: State): void => {
  const begun = startOf(state, false)
  state.begun = begun
  state.snapshot.values = { ...begun.initialValues }
  state.snapshot.velocities = {}
  state.snapshot.drawnAt = {}
}

/** Its target: its config resolved, its gestures' entries on, followed where the binding tracks. */
const targetOf = (state: State): Spine.Resolution => {
  state.changes.track()
  // Off show, it goes where its leave goes (`viewKey`).
  state.showing.track()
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
  return state.reactivity.watch(canStart, (open) => {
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
  state.showing.notify()
  leaveOf(state, attached.subject)
  attached.exiting(false)
  tell(state, "exitComplete", attached.told)
  undoRefsOf(attached)
  if (!state.comesBack) return
  state.comesBack = false
  showTurned(state, true)
}

/**
 * Its `show` now, read where its watch tracks it; turned off where it leaves from a Subject, the exit it leaves by is
 * worked out there too, before its change reads it: one still loading holds the watch, and its leave waits for it to
 * land. Read nowhere else.
 */
// #1124's PR 4, Q65 (b): worked out in the watch's change, untracked, an exit still loading halted Solid
// (PENDING_ASYNC_UNTRACKED_READ, then REACTIVITY_HALTED), and the element stayed. Per turn of its `show`.
const showOf = (state: State): boolean => {
  const on = shownNow(state)
  if (on) return on
  if (!state.shown) return on
  if (Predicate.isUndefined(state.attached)) return on
  state.exitTarget = exitTargetOf(state)
  return on
}

/** Its `show` turned: off, by the exit its watch worked out, where it leaves from a Subject. */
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
    state.showing.notify()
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
    state.showing.notify()
    return
  }
  nextLeave(state)
  state.exiting = true
  state.showing.notify()
  tell(state, "exitStart", attached.told)
  attached.exiting(true)
  // A leave with nowhere to go, its exit where it's shown already, lands at once: nothing will settle it. One
  // still on its way there lands as that change settles.
  const moved = retargetTo(attached, state.reactivity.untrack(() => targetOf(state)))
  if (moved) return
  if (state.animating) return
  ownExitLanded(state, attached, exitLanded)
}

/** Whether anything hears `name`: a listener, or a callback its Environment calls for it. */
const heard = (state: State, name: string): boolean => {
  const listeners = state.listeners.get(name)
  if (Predicate.isNotUndefined(listeners)) {
    if (Predicate.isFunction(listeners)) return true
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
    state.motion.notify()
  },
  settled: (resolution, previous) => {
    // Told after its flush, a landing a later change took over is no landing.
    if (resolution !== state.flying) return
    state.flying = undefined
    state.animating = false
    state.motion.notify()
    const attached = state.attached
    if (Predicate.isUndefined(attached)) return
    if (heard(state, "settled")) tell(state, "settled", landingOf(attached.subject, resolution, previous))
    if (state.exiting) ownExitLanded(state, attached, exitLanded)
  },
  failed: (resolution, failure) => {
    if (resolution !== state.flying) return
    state.flying = undefined
    state.animating = false
    state.motion.notify()
    const attached = state.attached
    tell(state, "error", { subject: UndefinedOr.map(attached, (a) => a.subject), failure })
    // A leave that can't land is over all the same: its Subject goes off show (ADR-0074).
    if (Predicate.isUndefined(attached)) return
    if (state.exiting) ownExitLanded(state, attached, exitLanded)
  },
})

/** The wards' gate ids, counted, where a binding gives none. */
// Module state (#460, Q7): an id counter.
let wardIds = 0

// --- The prototype --------------------------------------------------------------

/** A read of `key`, made trackable at its first: noticed as its Atom's value changes. */
const trackedRead = (state: State, key: string): Tracked => {
  // Made at its first read (#1124's PR 4, the speed pass): most wards read none.
  let reads = state.reads
  if (Predicate.isUndefined(reads)) {
    reads = new Map()
    state.reads = reads
  }
  const known = reads.get(key)
  if (Predicate.isNotUndefined(known)) return known
  const trigger = state.reactivity.trigger()
  const stop = state.registry().subscribe(state.environment.gate.valueOf(state.id, key), () => trigger.notify())
  const made: Tracked = { trigger, stop }
  reads.set(key, made)
  return made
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
    state.showing.track()
    return state.shown
  },
  exiting(this: Any): boolean {
    const state = stateOf(this)
    state.showing.track()
    return state.exiting
  },
  mounted(this: Any): boolean {
    const state = stateOf(this)
    state.showing.track()
    return state.mounted
  },
  animating(this: Any): boolean {
    const state = stateOf(this)
    state.motion.track()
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
  // A ward drags by its own `drag`, which asks for it: a read of it brings no code. Its drag from its start to its
  // end, as `whileDrag` follows it: a release that holds its translate keys on is no drag (#1124's PR 4).
  dragging(this: Any): boolean {
    return activeRead(this, undefined, (active) => active.dragged)
  },
  read(this: Any, key: string): unknown {
    const state = stateOf(this)
    // Its first read is a first need of its start.
    settle(state)
    trackedRead(state, key).trigger.track()
    const drawn = state.registry().get(state.environment.gate.valueOf(state.id, key))
    if (Predicate.isNotUndefined(drawn)) return drawn
    // Where it was last drawn: its Snapshot, carried to its next Subject, its start's values until it's drawn.
    const last = state.snapshot.values[key]
    if (Predicate.isNotUndefined(last)) return last
    // Never drawn: its value at rest, as its Environment gives it (the page's `style`), else its identity.
    const restOf = state.environment.restOf
    if (Predicate.isNotUndefined(restOf)) {
      const rest = restOf(key, state.view)
      if (Predicate.isNotUndefined(rest)) return rest
    }
    return Option.getOrUndefined(BaseValue.transformIdentity(key))
  },
  atom(this: Any, key: string): Atom.Atom<unknown> {
    const state = stateOf(this)
    return state.environment.gate.valueOf(state.id, key)
  },
}

// --- Making a ward ---------------------------------------------------------------

/**
 * Fill `part`, a slot, with `rune`, and tell its config it changed. Before its first need, its `show` is read
 * again at once, as at its make: off there is off with no leave, whenever its watch of it next runs.
 */
// #1124's PR 4, step 3: a Solid function rune fills its slot in its component's body, and the binding's watch
// of its `show` may run after its first attach, which would start a leave from a `show` it never had.
const fillIn = (state: State, part: object, rune: object): void => {
  // Made at its first fill (#1124's PR 4, the speed pass): most wards fill none.
  let fills = state.fills
  if (Predicate.isUndefined(fills)) {
    fills = new Map()
    state.fills = fills
  }
  fills.set(part, rune)
  state.current = currentOf(state, fills)
  state.keys = Rune.keysGiven(state.current)
  state.changes.notify()
  if (!state.settled) startsShown(state)
}

/** Its `show` as its runes give it now, taken with no leave: before its first need, where it starts. */
const startsShown = (state: State): void => {
  const on = state.reactivity.untrack(() => shownNow(state))
  if (on === state.shown) return
  state.shown = on
  state.mounted = on
  state.showing.notify()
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
 * Its Animation controls, its variant node and its start, worked out once, at their first need: its first
 * read, its first attach, or the first ward to follow it. What filled its slots before then, a behaviour
 * that returned or `fill`, is part of them; what fills one after isn't.
 */
// #1124's PR 4, Q2 (ADR-0078's Limits): Solid's function runes fill their slots after the make and before
// the attach. Past the first need, a node made again would leave a follower made since, a Subject's spine
// and its start on the one they took.
const settle = (state: State): void => {
  if (state.settled) return
  state.reactivity.untrack(() => settleNow(state))
}

/** Its maker's `enter`, read now: a function's called. */
const enterOf = (state: State): boolean | undefined => {
  const enter = state.entry.enter
  if (Predicate.isFunction(enter)) return enter()
  return enter
}

const settleNow = (state: State): void => {
  const reactivity = state.reactivity
  // Its Animation controls (#433), read once: each change they make is its `animate` entry.
  const controls = AnimationControls.controlsOf(across(state, "animate"))
  // What it reads to work out its node, and its leader's first need, read before it makes anything: a value still
  // loading stops it here, settled at its next need (#1124's PR 4, Q63). Where its binding read them where its attach
  // is tracked, they're there, and its maker reads the rest as it makes it.
  if (!state.readAtAttach) nodeReads(state)
  const parent = joiningOf(state)
  state.settled = true
  if (Predicate.isNotUndefined(controls)) {
    const [change, setChange] = Reactivity.signalOf(reactivity)<AnimationControls.ControlsChange | undefined>(undefined)
    state.controls = controls
    state.change = change
    state.setChange = setChange
  }
  // With no entrance (#1124's PR 4, Q8), its first start is at its `animate`, as a presence's blocked first
  // render's: its maker's word read now, so one its function runes give, filled after the make, counts (step 3).
  if (enterOf(state) === false) state.blocked = true
  // Its place among the wards it leads and follows, joined with the place it took as it was made.
  const joined = state.joined
  state.joined = undefined
  state.node = VariantNode.make(reactivity, {
    config: () => state.view,
    at: state.view,
    parent,
    controls: UndefinedOr.map(controls, () => state.change),
    failures: state.failures,
    leaving: () => state.exiting,
    joined,
    enters: !state.blocked,
    namesAsItLeaves: givesExitLive(state),
  })
  state.parent = state.node.inherited
  // What it hands its followers for its gestures follows its own: bound before any follower reads it.
  const bindGestures = state.node.bindGestures
  if (Predicate.isNotUndefined(bindGestures)) bindGestures(() => gestureStatesOf(state))
  state.begun = begunOf(state)
  state.snapshot = Spine.snapshotOf(state.begun)
}

/** Its start at its first need: the one its binding drew its Subject at, where it's still its start, else worked out now. */
// Per Subject at mount (#540): statements.
const begunOf = (state: State): Spine.Start => {
  const drawn = drawnStartOf(state)
  if (Predicate.isUndefined(drawn)) return startOf(state, state.blocked)
  Spine.reportStart(state.failures, drawn)
  return drawn
}

/**
 * The start its binding drew its Subject at, where its runes read as they did as it was worked out: none where a
 * behaviour fills a slot later, where its `animate` reads as its Animation controls' change, or off show, as its leave's.
 */
// #1124's PR 4, the ninth speed pass (Q78). Per Subject at mount (#540): statements.
const drawnStartOf = (state: State): Spine.Start | undefined => {
  const drawn = state.entry.start
  if (Predicate.isUndefined(drawn)) return undefined
  if (Predicate.isNotUndefined(state.behaviours)) return undefined
  if (Predicate.isNotUndefined(state.controls)) return undefined
  if (!state.shown) return undefined
  return drawn()
}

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
  // Its own, where its binding gives one, so what it makes ends with it (#1124's PR 4, Q35).
  const reactivity = UndefinedOr.match(options.reactivity, { onUndefined: () => environment.reactivity, onDefined: identity })
  const parts = Rune.partsOf(rune)
  const state = {
    environment,
    reactivity,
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
    fillsLater: Arr.some(parts, fillsLater),
    fills: undefined,
    current: parts,
    keys: Rune.keysGiven(parts),
    changes: reactivity.trigger(),
    showing: reactivity.trigger(),
    motion: reactivity.trigger(),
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
    holdTold: false,
    active: NOTHING_ACTIVE,
    wanted: new Set(),
    exitTarget: undefined,
    attached: undefined,
    listeners: new Map(),
    callbacks: callbacksOf(environment),
    reads: undefined,
    registry: Spine.registryOf(environment.runtime),
    stops: [],
    behaviours: undefined,
    run: undefined,
    ended: false,
    joined: undefined,
    blocked: false,
    entry: options,
    settled: false,
    readAtAttach: false,
  } as unknown as State
  // What reads the state itself, made once it's there. Its controls, its node and its start wait for their
  // first need (`settle`), since each reads the runes its behaviours and its binding fill.
  state.view = viewOf(state)
  state.hooks = hooksOf(state)
  state.feed = { tell: (name, event) => turned(state, name, event) }
  const ward = Object.create(Proto) as Ward
  Object.defineProperty(ward, STATE, { value: state })
  runBehaviours(ward, state, context as Context.Context<never>)
  // Under a presence holding its first render's Subjects at their `animate` (`initial={false}`), it starts
  // there: read now, in the render it's made in, for its start whenever that's worked out.
  state.blocked = blockedAtMake(options, reactivity)
  // What its runes ask for now, by the keys they give: no value read in the render it's made in (#1124's PR 4, Q58,
  // Q63).
  Arr.forEach(askedOf(state), (word) => state.wanted.add(word))
  // A follower takes its place with its leader now, so its leader counts it from its first Retarget, as it would a ward
  // whose node was made now: where its binding reads what its first need reads where it tracks it, there instead.
  if (options.readsTracked !== true) state.joined = reactivity.untrack(() => VariantNode.join(state.view, joiningOf(state)))
  const own = Predicate.isNotUndefined(options.reactivity)
  // A word its runes ask for later, a slot filled or a callback given, is watched from then on: where one can be.
  if (asksLater(state)) {
    watchForLife(
      state,
      own,
      () => {
        state.changes.track()
        return Arr.join(askedOf(state), ",")
      },
      () => Arr.forEach(askedOf(state), (word) => ask(state, word)),
    )
  }
  // Its `show`: off at the start is off with no leave.
  const on = reactivity.untrack(() => shownNow(state))
  state.shown = on
  state.mounted = on
  watchForLife(state, own, () => showOf(state), (now) => showTurned(state, now))
  return ward
}

/**
 * A watch for its whole life: its own reactivity's scoped watch, which ends with it, where its maker gave it
 * one (`own`); else a watch its end stops. Its Environment's reactivity outlives it, and so would a scoped
 * watch of that.
 */
// #1124's PR 4, Q24: no root, and no stop kept, for its `show`'s and its asks' watches on the hooks. Per ward at
// make: statements.
const watchForLife = <A>(state: State, own: boolean, accessor: Reactivity.Accessor<A>, onChange: (value: A) => void): void => {
  if (own) {
    Reactivity.watchScopedOf(state.reactivity, state.stops)(accessor, onChange)
    return
  }
  state.stops.push(state.reactivity.watch(accessor, onChange))
}

/** End a ward {@link makeUnsafe} made: off its Subject, its watches and its behaviours ended. */
export const endUnsafe = (ward: Any): void => {
  const state = stateOf(ward)
  if (state.ended) return
  state.ended = true
  // Its listeners go with it, first: nothing is told past its end, nor as it's taken off its Subject.
  state.listeners.clear()
  detachFrom(state)
  Arr.forEach(state.stops, (stop) => stop())
  UndefinedOr.map(state.reads, (reads) => Iter.forEach(reads.values(), (read) => read.stop()))
  state.node.dispose()
  // A place it took with its leader as it was made, its node never worked out.
  UndefinedOr.map(state.joined, ({ registration }) => registration.dispose())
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
  attached.stopCodes()
  Iter.forEach(attached.gestures.values(), (watching) => watching.stop())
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
  // Its focus and its drag's hold were that Subject's: told again by the next.
  state.focusRaw = false
  state.holdTold = false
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
  return diagnostics.claim(subject, ward, reportOf(state))
}

/** How its Environment's checks tell what they find: on its runtime's reporter. */
const reportOf =
  (state: State): WardDiagnostics.Report =>
  (code, message) =>
    void state.environment.runtime.runFork(Diagnostic.report(code, message))

/** No spine options of an Environment's own. */
const NO_EXTRAS: Spine.SubjectExtras = {}

/** What its Environment's setup gives its spine of its own: none where it gives none. */
// #1124's PR 4, the speed pass (F1).
// Per Subject at mount (#540): statements.
const extrasOf = (setup: SubjectSetup): Spine.SubjectExtras => {
  const extras = setup.spine
  if (Predicate.isUndefined(extras)) return NO_EXTRAS
  return extras
}

/**
 * What a presence above it leaves it by: its exit config, with no `exit` of its own where it has a `show` of
 * its own, which it leaves by alone, or where its exit is still loading as it leaves. A name its leader hands
 * down is still its to take.
 */
// #1124's PR 4: the hooks' `show` wards, which a boundary above runs no exit for (their HP30).
const presenceExitOf = (state: State): Spine.ExitConfig => {
  let exit: unknown = undefined
  if (Predicate.isUndefined(across(state, "show"))) {
    if (exitLandedOf(state)) exit = across(state, "exit")
  }
  return { ...Spine.exitConfigOf(state.view, state.parent), exit: exit as Spine.ExitConfig["exit"] }
}

/**
 * Whether its exit can be read as its presence leaves it: read where a watch made then tracks it, where a part gives
 * it as a function. One still loading can't be waited for: what its binding made it with may end as its presence takes
 * it, so it may never land, and one that would can't be told from it. Its checks are told, in development.
 */
// #1124's PR 4, Q70: read in its presence's effect, a value still loading halted Solid there (Q68's case). Per leave.
// Watched on its Environment's reactivity, not its own (`MakeOptions.reactivity`, ADR-0078 decision 13), which the
// review of PR 4 asked for (Q72): its own is made under the scope its binding gave it, which a presence's take has
// ended by now (Solid's owner, ended with its component), and a watch made on it there is made under an ended scope
// (Solid 2's RUN_WITH_DISPOSED_OWNER: XL8, XL12 and XL13 fail). Like an Environment's own loads, it outlives the ward.
const exitLandedOf = (state: State): boolean => {
  if (!givesExitLive(state)) return true
  let read = false
  state.environment.reactivity.watch(() => {
    void across(state, "exit")
    read = true
  }, constVoid)()
  if (!read) UndefinedOr.map(state.environment.diagnostics, exitStillLoadingTold)
  return read
}

/** Its checks told its exit was still loading as its presence took it: the binding's to say so. */
const exitStillLoadingTold = (diagnostics: WardDiagnostics.WardDiagnostics): void => {
  UndefinedOr.map(diagnostics.exitStillLoading, (told) => told())
}

/** Its presence's record of `subject`, registered with it: what holds the Subject while it leaves. */
const recordOf = (state: State, presence: PresenceRecord.PresenceContextValue, subject: object, links: Spine.StartLinks): PresenceRecord.PresenceRecord => {
  const environment = state.environment
  const tree = Spine.presenceTreeOf(state.view)
  const record = Spine.presenceRecordOf(
    subject,
    state.begun,
    // Read as its presence resolves its leave, in an effect's apply: untracked, as its own reads there are.
    (custom, inherited) => state.reactivity.untrack(() => Spine.exitTargetOf(presenceExitOf(state), custom, state.snapshot, inherited)),
    links,
    tree,
    state.snapshot,
    state.reducedMotion,
    state.skipAnimations,
    UndefinedOr.map(environment.diagnostics, (d) => d.spine),
  )
  presence.register(record)
  // Its `key`, read as it's attached, as a Subject's ref tells it (`Spine.madeWith`): what a child back under
  // that key takes over from.
  PresenceRecord.presenceMade(presence, subject, state.reactivity.untrack(() => state.view.key), tree.twin)
  return record
}

/**
 * `ward` on `subject`, at once: its Environment's setup and its spine made, its gestures watched, its
 * `ref`s run while it's on show. A ward already on a Subject moves: its last Subject's spine ends, and its
 * `ref`s are undone once the new one's have run. Its motion carries on from where it is, unless `fresh`
 * says start afresh. Hands back its detach.
 *
 * What it reads of itself as it's attached is read untracked; its `ref`s run as its binding's reactivity
 * finds them, a read in one theirs to say.
 */
export const attachUnsafe = (ward: Any, subject: object, options: AttachOptions = {}): (() => void) => {
  const state = stateOf(ward)
  const { attached, last } = state.reactivity.untrack(() => attachOn(state, ward, subject, options))
  if (state.mounted) attached.undoRefs = runRefs(state, subject)
  // A moved ward's last Subject: its `ref`s undone once the new one's have run.
  if (Predicate.isNotUndefined(last)) undoRefsOf(last)
  return () => {
    if (state.attached !== attached) return
    detachFrom(state)
  }
}

/** {@link attachUnsafe} up to its `ref`s: its Subject's setup, spine, watches and gestures, and the Subject it was on. */
const attachOn = (state: State, ward: Any, subject: object, options: AttachOptions): { readonly attached: Attached; readonly last: Attached | undefined } => {
  // Its first attach is a first need of its controls, its node and its start.
  settle(state)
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
    reactivity: state.reactivity,
    parent: state.parent,
    id: state.id,
    reducedMotion: state.reducedMotion,
    skipAnimations: state.skipAnimations,
    recordFrame: (values) => recordFrame.current(values),
    hold: () => holdOf(state, exitLanded),
    asked: state.wanted,
    fillsLater: state.fillsLater,
  })
  const entry: FlushGate.FlushSink = UndefinedOr.match(setup.entry, { onUndefined: () => ({ target: subject }), onDefined: identity })
  const unregister = environment.gate.register(state.id, entry, setup.registered)
  // Where it starts, written before its first frame is drawn, where nothing that rendered it drew it (Q35).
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
  // One record, what its Environment gives of its own laid in, its drag's reads as functions: with no getter,
  // its shape is every ward's (#1124's PR 4, the speed pass).
  const extras = extrasOf(setup)
  const spine = Spine.makeSubjectSpine({
    runtime: environment.runtime,
    gate: environment.gate,
    id: state.id,
    subject,
    // eslint-disable-next-line wardic/layer-words -- the spine's own option, a Subject's tag for a Handoff's check, which its Environment's setup may give
    tag: extras.tag,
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
    styleNow: extras.styleNow,
    live: extras.live,
    builtFeatures: extras.builtFeatures,
    presence: record,
    projected: extras.projected,
    dragAxis: extras.dragAxis,
    drag: extras.drag,
    handoff: extras.handoff,
    animation: state.hooks,
    diagnostics: UndefinedOr.map(environment.diagnostics, (d) => d.spine),
  })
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
        AnimationControls.controlledSubject(state.setChange, { custom: () => state.reactivity.untrack(() => state.view.custom), snapshot: state.snapshot }, spine.stop),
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
    stopCodes: constVoid,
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
  // Its first target is its watch's first read, where its binding reads it as the watch is made, as Solid's does:
  // worked out once for its watch and its first Retarget. Else it's read now.
  // #1124's PR 4, the second speed pass: it was worked out twice.
  let taking = true
  let firstTarget: Spine.Resolution | undefined
  const stopTarget = state.reactivity.watch(
    () => {
      const resolution = targetOf(state)
      if (taking) firstTarget = resolution
      return resolution
    },
    (resolution) => {
      retargetTo(attached, resolution)
    },
  )
  taking = false
  const target = UndefinedOr.match(firstTarget, { onUndefined: () => state.reactivity.untrack(() => targetOf(state)), onDefined: identity })
  firstTarget = undefined
  retargetTo(attached, target)
  // Held, its Retarget waits: told again as its presence lets it start.
  waiting.start = () => {
    if (state.attached !== attached) return
    attached.last = undefined
    retargetTo(attached, state.reactivity.untrack(() => targetOf(state)))
  }
  const stopGate = gateWatchOf(state, () => waiting.start())
  attached.stopWatch = () => {
    stopTarget()
    stopGate()
  }
  Iter.forEach(state.wanted, (word) => startWord(state, attached, word))
  watchCodes(state, attached)
  return { attached, last }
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
export const hold = (ward: Any): (() => void) => holdOf(stateOf(ward), exitLanded)

/**
 * `word`'s gesture watch on `ward`'s Subject started again: for a binding once something its Environment's watcher
 * reads as it starts has changed. Nothing where the ward has no Subject, or doesn't watch `word` on it.
 *
 * @example
 * Ward.rewatch(row, "drag")
 */
// #1129: a hooks row's drag, restarted once its first grip is made after the drag started.
export const rewatch = (ward: Any, word: Word): void => restartWord(stateOf(ward), word)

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

/** `f` told each `name` from now on: the gesture it's of watched from now on, a drag's aside. Hands back its stop. */
const onUnsafe = (self: Any, name: string, f: (event: never) => void): (() => void) => {
  const state = stateOf(self)
  const listener = f as Listener
  listenerOn(state, name, listener)
  const word = EVENT_WORD[name]
  if (Predicate.isNotUndefined(word)) ask(state, word)
  return () => listenerOff(state, name, listener)
}

/** `listener` among `name`'s: the one alone where it's the first, a Set of them from the second (a listener given twice is one). */
const listenerOn = (state: State, name: string, listener: Listener): void => {
  const known = state.listeners.get(name)
  if (Predicate.isUndefined(known)) {
    state.listeners.set(name, listener)
    return
  }
  if (!Predicate.isFunction(known)) {
    known.add(listener)
    return
  }
  if (known === listener) return
  const made: Set<Listener> = new Set()
  made.add(known)
  made.add(listener)
  state.listeners.set(name, made)
}

/** `listener` no longer among `name`'s. */
const listenerOff = (state: State, name: string, listener: Listener): void => {
  const known = state.listeners.get(name)
  if (known === listener) {
    state.listeners.delete(name)
    return
  }
  if (Predicate.isUndefined(known)) return
  if (Predicate.isFunction(known)) return
  known.delete(listener)
}

/**
 * `f` told each `name` from now on, inside its dispatch: the binding's form. A gesture's event asks for its
 * gesture, a drag's aside: a ward drags by its own keys, and a drag's listener hears what they turned on. Hands
 * back its stop.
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
