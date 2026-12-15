/**
 * What a ward keeps and its parts share: its state, the Subject it's on, how its events are told, and how
 * a key is read across its runes. Core's ward (`unstable/Ward.ts`) makes it; its gestures (`wardGestures.ts`)
 * and its leave's holds (`wardLeave.ts`) read and turn it.
 */
// #1124's 3b review (Q42): out of `unstable/Ward.ts`, which reads as the data type and its duals.
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import type * as Effect from "effect/Effect"
import type * as Fiber from "effect/Fiber"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import type * as Scope from "effect/Scope"
import type * as Values from "../Values.ts"
import type * as AnimationControls from "../unstable/AnimationControls.ts"
import type * as Config from "../unstable/Config.ts"
import type * as PresenceRecord from "../unstable/PresenceRecord.ts"
import type * as Reactivity from "../unstable/Reactivity.ts"
import * as Report from "../unstable/Report.ts"
import * as Rune from "../unstable/Rune.ts"
import * as Spine from "../unstable/Spine.ts"
import type * as VariantNode from "../unstable/VariantNode.ts"
import type * as VariantTree from "../unstable/VariantTree.ts"
import type { Word, Feed, Callback, EnvironmentShape, SubjectEvent, Any, Watcher } from "../unstable/Ward.ts"

/** Where a ward keeps what it works with: not enumerable. */
export const STATE: unique symbol = Symbol.for("@wardic/core/Ward/state")

/** A listener of one of a ward's events, called inside the ward's own dispatch. */
export type Listener = (event: unknown) => void

/** One event's listeners: the one alone until a second comes, then a Set of them, each called inside the ward's own dispatch. */
// #1124's PR 4, the second speed pass: most of a ward's events have one listener, its binding's, and each kept a
// Set for the ward's life.
export type Listeners = Listener | Set<Listener>

/** A read made trackable: its notice, and its stop. */
export interface Tracked {
  readonly trigger: Reactivity.Trigger
  readonly stop: () => void
}

/** A gesture a ward watches on its Subject: its Environment's code for it, tracked, and its watcher running now. */
export interface WordWatch {
  readonly code: Reactivity.Accessor<Watcher | undefined>
  watcher: Watcher | undefined
  /** Its watcher's stop: nothing while none runs. */
  stop: () => void
}

/** A Subject the ward is on: its spine, what its events carry, and what undoes what the attach did. */
export interface Attached {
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
  /** Each gesture it watches: its code, and its watcher running now. */
  readonly gestures: Map<Word, WordWatch>
  /** Its one watch of its gestures' code: made again with each word it watches. */
  stopCodes: () => void
  /** Its `ref`s' undoing, while they've run: none while it's off show. */
  undoRefs: (() => void) | undefined
  /** The last target it was sent toward. */
  last: Spine.Resolution | undefined
}

export interface State {
  readonly environment: EnvironmentShape
  /** What its memos, signals, triggers and watches are made with: its own, else its Environment's. */
  readonly reactivity: Reactivity.Reactivity
  readonly id: string
  /** The context it inherits names and its default transition from: its node's. */
  parent: VariantTree.WardicVariantContextValue | undefined
  /** Its place in variant orchestration: a plain node until its first need. */
  node: VariantNode.VariantNode
  readonly presence: PresenceRecord.PresenceContextValue | undefined
  /** Whether reduced motion applies, and whether its animations are skipped: its own, else its Environment's. */
  readonly reducedMotion: () => boolean
  /**
   * Its Animation controls, read once from its joined `animate` at its first need, what filled its slots by
   * then read with it: none where it has none.
   */
  controls: Config.WardicAnimationControls | undefined
  /** The change its controls made last, its `animate` entry: tracked, none before the first. */
  change: Reactivity.Accessor<AnimationControls.ControlsChange | undefined>
  setChange: (change: AnimationControls.ControlsChange) => void
  readonly skipAnimations: () => boolean
  /** What its binding gave it of its Environment's own. */
  readonly given: unknown
  readonly parts: ReadonlyArray<object>
  /** Whether a slot or a behaviour among its parts fills later. */
  readonly fillsLater: boolean
  /** What fills each slot filled so far: made at its first fill. */
  fills: Map<object, object> | undefined
  /** Its parts, each slot as what filled it: the runes its config is read across. */
  current: ReadonlyArray<object>
  /** The keys its parts give now, read once a list of them: a part's keys are its own as it's made (PR 4's Q20). */
  keys: ReadonlySet<string>
  view: Config.SpineConfig
  readonly changes: Reactivity.Trigger
  /**
   * Its `show`'s state, `shown`, `exiting` and `mounted`, told apart from its config's `changes`: its `show`'s
   * watch tells it, and reads its config alone, so its own write never runs it again.
   */
  readonly showing: Reactivity.Trigger
  /** Whether a change of its target is running, told apart: its spine tells it as its target's watch Retargets. */
  readonly motion: Reactivity.Trigger
  readonly failures: ReturnType<typeof Spine.variantFailuresOf>
  readonly reuse: ReturnType<typeof Spine.makeReuse>
  /** Its start and its Snapshot from there, worked out at its first need: read only past it. */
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
  /** Whether its Environment tells its drag's hold on its translate keys: else its drag's start and end are that hold. */
  holdTold: boolean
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
  /** Its Environment's callback words, by the event each hears: its Environment's own, every ward of it sharing them. */
  readonly callbacks: ReadonlyMap<string, ReadonlyArray<Callback>>
  /** Its reads made trackable: made at its first. */
  reads: Map<string, Tracked> | undefined
  /** Its runtime's Atom registry: what its reads read the gate's outputs from. */
  readonly registry: ReturnType<typeof Spine.registryOf>
  hooks: Spine.AnimationHooks
  readonly stops: Array<() => void>
  /** Its behaviours' Scope, where it has any. */
  behaviours: Scope.Closeable | undefined
  /** What its behaviours run on: the context it was made with, so their services and reporters are its. */
  run: ((effect: Effect.Effect<unknown>) => Fiber.Fiber<unknown>) | undefined
  ended: boolean
  /** Its place with the leader it joins, taken as it was made, until its node takes it at its first need. */
  joined: VariantNode.Joined | undefined
  /** Whether its presence holds its first render at `animate`, read as it's made: where its start begins. */
  blocked: boolean
  /** What its maker gave it, whose `enter` is read at its first need: a binding may give it once its slots are filled. */
  readonly entry: {
    readonly enter?: boolean | (() => boolean | undefined) | undefined
    /** The ward it follows, whose first need gives the context it joins: read where its own is. */
    readonly follow?: Any | undefined
    /** Its tree's context, where it follows no ward. */
    readonly parent?: VariantTree.WardicVariantContextValue | undefined
    /** Whether its binding reads what its first need reads where it tracks it. */
    readonly readsTracked?: boolean | undefined
    /** Its start as its binding drew it, once its slots were filled. */
    readonly start?: (() => Spine.Start | undefined) | undefined
  }
  /** Whether its controls, its node and its start have been worked out: at their first need, once. */
  settled: boolean
  /** Whether its binding has read what its first need reads where its attach is tracked (`Ward.readsAtAttach`). */
  readAtAttach: boolean
}

export const stateOf = (ward: Any): State => (ward as unknown as { readonly [STATE]: State })[STATE]

/** Tell `event` to every listener of `name`, then to the callbacks its runes give for it. */
export const tell = (state: State, name: string, event: unknown): void => {
  const listeners = state.listeners.get(name)
  if (Predicate.isNotUndefined(listeners)) toldTo(state, name, listeners, event)
  const callbacks = state.callbacks.get(name)
  if (Predicate.isUndefined(callbacks)) return
  Arr.forEach(callbacks, (callback) => called(state, callback, event))
}

/**
 * `event` told to `listeners`, `name`'s, in order. Told to the one alone, it's told to each that came as it was
 * told too, as a Set's own iteration would find them: one added beside it, or in its place.
 */
const toldTo = (state: State, name: string, listeners: Listeners, event: unknown): void => {
  if (!Predicate.isFunction(listeners)) {
    Iter.forEach(listeners, (listener) => listener(event))
    return
  }
  listeners(event)
  const now = state.listeners.get(name)
  if (Predicate.isUndefined(now)) return
  if (now === listeners) return
  if (Predicate.isFunction(now)) {
    toldTo(state, name, now, event)
    return
  }
  // A Set made as it was told, of it and those that came: told to each after it, or to each where it went.
  let first = true
  Iter.forEach(now, (listener) => {
    const told = first
    first = false
    if (told) {
      if (listener === listeners) return
    }
    listener(event)
  })
}

/** `callback` as its runes give it now, called for `event`: one that throws is reported, and the ward goes on. */
export const called = (state: State, callback: Callback, event: unknown): void => {
  // Its read too: a getter's, or an accessor's where its words read one, may throw as well as its call.
  try {
    const given = across(state, callback.key)
    if (!Predicate.isFunction(given)) return
    given(...callback.args(event as never))
  } catch (defect) {
    state.environment.runtime.runFork(Report.callbackFailed(`wardic.ward: ${callback.key} failed`, Cause.die(defect)))
  }
}

/** No callback words: an Environment's that calls none. */
const NO_CALLBACKS: ReadonlyMap<string, ReadonlyArray<Callback>> = new Map()

/** Each Environment's callback words, by the event each hears. */
// Module state (#460, Q7): a cache keyed by the Environment it's made of, held weakly. #1124's PR 4, the speed
// pass: made once a ward, a Map of its own each, before.
const CALLBACKS = new WeakMap<EnvironmentShape, ReadonlyMap<string, ReadonlyArray<Callback>>>()

/** Its Environment's callback words, by the event each hears: made once an Environment, every ward of it sharing them. */
export const callbacksOf = (environment: EnvironmentShape): ReadonlyMap<string, ReadonlyArray<Callback>> => {
  const given = environment.callbacks
  if (Predicate.isUndefined(given)) return NO_CALLBACKS
  const known = CALLBACKS.get(environment)
  if (Predicate.isNotUndefined(known)) return known
  const made = byEventOf(given)
  CALLBACKS.set(environment, made)
  return made
}

/** `callbacks` by the event each hears. */
const byEventOf = (callbacks: ReadonlyArray<Callback>): ReadonlyMap<string, ReadonlyArray<Callback>> => {
  const byEvent = new Map<string, Array<Callback>>()
  Arr.forEach(callbacks, (callback) => {
    const known = byEvent.get(callback.event)
    if (Predicate.isNotUndefined(known)) {
      known.push(callback)
      return
    }
    byEvent.set(callback.event, [callback])
  })
  return byEvent
}

/** Where a ward's focus is. */
export interface FocusStates {
  readonly on: boolean
  readonly within: boolean
  readonly visible: boolean
}

/** No focus on it or inside it. */
export const NO_FOCUS: FocusStates = { on: false, within: false, visible: false }

/** `key` across the ward's runes, joined by its Environment's words: none where none of them gives it. */
export const across = (state: State, key: string): unknown => {
  if (!state.keys.has(key)) return undefined
  return Rune.across(state.environment.words, state.current, key)
}
