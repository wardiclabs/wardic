/**
 * Wards: what moves a Subject. A ward is made from a rune before it has a Subject, and an attach gives it
 * one, one at a time: a ward is one run of its rune, as a Fiber is one run of an Effect.
 *
 * - **Made** (`make`, or `makeUnsafe` with the same code run at once): the rune's parts joined, its
 *   start, its `show`, its reads' values at rest, and its behaviours, each run once for the ward.
 * - **Attached** (`attach`, `attachUnsafe`): its Subject's spine, which draws it, and each rune's
 *   `ref`. Attaching another moves the ward, its motion carried on unless the attach says `fresh`.
 * - **Read** through members (`ward.shown()`, `ward.read("x")`), tracked by the binding's
 *   reactivity; **heard** through its events (`on`, `listen`, `events`); **driven** with `animate`.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise. Each binding gives its own ward
 * over it.
 *
 * @module
 */
// ADR-0078 decisions 1, 6, 9 to 13 (#1124's 3a; PR 3's grill P1 to P10). The Stage's ward (`@wardic/solid`'s
// `stage-ward.tsx`) is its pattern: a ward on core's spine over `Imperative.AnimateEnv`, its framework's parts
// (signals, an owner, a lifecycle) here the binding's Reactivity, a Scope or an end, and Input feeds.
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { constVoid, identity } from "effect/Function"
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
import * as InputFeed from "../InputFeed.ts"
import type * as Values from "../Values.ts"
import { dual } from "../internal/dual.ts"
import type * as Config from "./Config.ts"
import * as Diagnostic from "./Diagnostic.ts"
import * as Imperative from "./Imperative.ts"
import type * as Reactivity from "./Reactivity.ts"
import * as Report from "./Report.ts"
import * as Rune from "./Rune.ts"
import * as Spine from "./Spine.ts"
import * as VariantTarget from "./VariantTarget.ts"
import type * as VariantTree from "./VariantTree.ts"
import type * as WardDiagnostics from "./WardDiagnostics.ts"

// --- Its Environment -------------------------------------------------------------

/**
 * What a ward runs on, for its Environment's Subjects: what an animation runs on, the words its runes join
 * by, where a Subject's keys start, how it animates one from code, what "off show" means for one, and the
 * binding's own reactivity and, in development, its checks. Each binding makes it once, from its
 * Environment's constructor.
 */
export interface EnvironmentShape extends Imperative.AnimateEnv {
  /** The words its runes join by: core's, and its Environment's own. */
  readonly words: Rune.Words
  /** The binding's reactivity: what a ward's reads are tracked by, and its changing keys watched through. */
  readonly reactivity: Reactivity.Reactivity
  /** Where each key of a Subject starts: its Environment's Base-value links. */
  readonly startLinksOf: (subject: object) => Spine.StartLinks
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

/** What a ward tells, each as an Input feed: an event's name, and what it carries. */
export interface Events {
  /** A change of its target landed: every key it moved is at rest. */
  readonly settled: SubjectEvent
  /** It started to leave, as its `show` turned off. */
  readonly exitStart: SubjectEvent
  /** Its leave landed: it's off show now. */
  readonly exitComplete: SubjectEvent
  /** An animation of it, or one of its behaviours, failed: its Subject, none before an attach, and what it failed with. */
  readonly error: { readonly subject: object | undefined; readonly failure: unknown }
}

/** The name of one of a ward's events. */
export type EventName = keyof Events

// --- The data type -----------------------------------------------------------------

const TypeId = "~@wardic/core/Ward"

/** Where a ward keeps what it works with: not enumerable. */
const STATE: unique symbol = Symbol.for("@wardic/core/Ward/state")

/**
 * One run of a rune: what moves its Subject, given one by an attach. Its reads are members, tracked by the
 * binding's reactivity; what does something to it is the module's (`attach`, `on`, `animate`).
 */
export interface Ward extends Pipeable, Inspectable.Inspectable {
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

/** What a ward's maker gives it: what only the binding knows of it. */
export interface MakeOptions {
  /** Its variant parent: the leader whose names it takes, from the binding's tree. */
  readonly parent?: VariantTree.WardicVariantContextValue | undefined
  /** Its gate id, the same on a server and a client: a count where none is given. */
  readonly id?: string | undefined
}

/** What an attach says. */
export interface AttachOptions {
  /** Start afresh on this Subject, from its start, where the ward's motion would carry on. */
  readonly fresh?: boolean | undefined
}

/** Whether `u` is a ward. */
export const isWard = (u: unknown): u is Ward => Predicate.hasProperty(u, TypeId)

// --- What a ward works with --------------------------------------------------------------

// No gesture yet: the gestures come with the page's ward (#1124's 3b).
const NOTHING_ACTIVE: Spine.Active = { inView: false, focusedWithin: false, focused: false, hovered: false, pressed: false, dragged: false, dragging: false }

/** One event's listeners, each called inside the ward's own dispatch. */
type Listeners<A> = Set<(event: A) => void>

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
  /** Its `ref`s' undoing, while they've run: none while it's off show. */
  undoRefs: (() => void) | undefined
  /** The last target it was sent toward. */
  last: Spine.Resolution | undefined
}

interface State {
  readonly environment: EnvironmentShape
  readonly id: string
  readonly parent: VariantTree.WardicVariantContextValue | undefined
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
  mounted: boolean
  animating: boolean
  /** Where its leave goes: its exit laid over where it was shown, while it's off show. */
  exitTarget: unknown
  attached: Attached | undefined
  readonly listeners: { readonly [E in EventName]: Listeners<Events[E]> }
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

const stateOf = (ward: Ward): State => (ward as unknown as { readonly [STATE]: State })[STATE]

/** Tell `event` to every listener of `name`. */
const tell = <E extends EventName>(state: State, name: E, event: Events[E]): void => {
  Iter.forEach(state.listeners[name], (listener) => listener(event))
}

/** `key` across the ward's runes, joined by its Environment's words. */
const across = (state: State, key: string): unknown => Rune.across(state.environment.words, state.current, key)

/** A part core reads no keys of, and no behaviour: a slot a binding fills. */
const isSlot = (part: object): boolean => {
  if (Predicate.isNotUndefined(Rune.behaviourOf(part))) return false
  return Rec.isEmptyRecord(part as Readonly<Record<string, unknown>>)
}

/** Its config, read across its runes at each read, its `animate` its leave's while it's off show. */
const viewOf = (state: State): Config.SpineConfig =>
  new Proxy({} as Config.SpineConfig, {
    get: (_target, key) => {
      if (!Predicate.isString(key)) return undefined
      // Off show, leaving or left, it stays where its leave goes: none for one never shown, at its `initial`.
      if (key === "animate") {
        if (!state.shown) return state.exitTarget
      }
      return across(state, key)
    },
    has: (_target, key) => {
      if (!Predicate.isString(key)) return false
      return Arr.some(state.current, (part) => Object.prototype.propertyIsEnumerable.call(part, key))
    },
    ownKeys: () => Arr.dedupe(Arr.flatMap(state.current, (part) => Object.keys(part))),
    getOwnPropertyDescriptor: (_target, key) => {
      if (!Predicate.isString(key)) return undefined
      return { enumerable: true, configurable: true, value: across(state, key) }
    },
  })

/** Its parts as its config reads them: each slot as what filled it. */
const currentOf = (state: State): ReadonlyArray<object> =>
  Arr.map(state.parts, (part) => UndefinedOr.match(state.fills.get(part), { onUndefined: () => part, onDefined: identity }))

/** Its start now, read untracked, a variant that throws in it reported once. */
const startOf = (state: State): Spine.Start => {
  const begun = Spine.startOf(state.view, state.parent, false, state.environment.reactivity.untrack)
  Spine.reportStart(state.failures, begun)
  return begun
}

/** Its start now, and its Snapshot from there: what a `fresh` attach begins at. */
const beginFresh = (state: State): void => {
  const begun = startOf(state)
  state.begun = begun
  state.snapshot.values = { ...begun.initialValues }
  state.snapshot.velocities = {}
  state.snapshot.drawnAt = {}
}

/** Its target: its config resolved, followed where the binding tracks. */
const targetOf = (state: State): Spine.Resolution => {
  state.changes.track()
  return Spine.keptOf(state.failures, Spine.resolutionOf(state.view, state.parent, state.begun.initialLink, NOTHING_ACTIVE, state.snapshot, undefined))
}

/** Retarget toward `resolution` where it's a new target: whether it was. */
const retargetTo = (attached: Attached, resolution: Spine.Resolution): boolean => {
  const last = attached.last
  if (Predicate.isNotUndefined(last)) {
    if (Spine.sameResolution(last, resolution)) return false
  }
  attached.last = resolution
  attached.spine.retarget(resolution)
  return true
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
  const shown = across(state, "animate")
  if (Predicate.isUndefined(shown)) return leave
  return Option.getOrElse(VariantTarget.exitOver(leave as VariantTarget.Leave, shown as VariantTarget.Shown), () => leave)
}

/** Its leave landed: off show, its Subject's leave told, its `ref`s undone. */
const exitLanded = (state: State, attached: Attached): void => {
  state.exiting = false
  state.mounted = false
  state.changes.notify()
  leaveOf(state, attached.subject)
  tell(state, "exitComplete", attached.told)
  undoRefsOf(attached)
}

/** Its `show` turned. */
const showTurned = (state: State, on: boolean): void => {
  if (on === state.shown) return
  state.shown = on
  const attached = state.attached
  if (on) {
    const wasOff = !state.mounted
    state.exiting = false
    state.mounted = true
    state.changes.notify()
    if (Predicate.isUndefined(attached)) return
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
  state.exiting = true
  state.changes.notify()
  tell(state, "exitStart", attached.told)
  // A leave with nowhere to go, its exit where it's shown already, lands at once: nothing will settle it. One
  // still on its way there lands as that change settles.
  const moved = retargetTo(attached, state.environment.reactivity.untrack(() => targetOf(state)))
  if (moved) return
  if (state.animating) return
  exitLanded(state, attached)
}

/** What a ward's spine tells it: a change's start and its landing, and a failure. */
const hooksOf = (state: State): Spine.AnimationHooks => ({
  started: () => {
    if (state.animating) return
    state.animating = true
    state.changes.notify()
  },
  settled: () => {
    state.animating = false
    state.changes.notify()
    const attached = state.attached
    if (Predicate.isUndefined(attached)) return
    tell(state, "settled", attached.told)
    if (state.exiting) exitLanded(state, attached)
  },
  failed: (_resolution, failure) => {
    state.animating = false
    state.changes.notify()
    const attached = state.attached
    tell(state, "error", { subject: UndefinedOr.map(attached, (a) => a.subject), failure })
    // A leave that can't land is over all the same: its Subject goes off show (ADR-0074).
    if (Predicate.isUndefined(attached)) return
    if (state.exiting) exitLanded(state, attached)
  },
})

/** The wards' gate ids, counted, where a binding gives none. */
// Module state (#460, Q7): an id counter.
let wardIds = 0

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

const Proto = {
  [TypeId]: TypeId,
  ...Inspectable.BaseProto,
  toJSON(this: Ward) {
    const state = stateOf(this)
    return { _id: "Ward", id: state.id, attached: Predicate.isNotUndefined(state.attached), shown: state.shown, exiting: state.exiting }
  },
  pipe() {
    return pipeArguments(this, arguments)
  },
  shown(this: Ward): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.shown
  },
  exiting(this: Ward): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.exiting
  },
  mounted(this: Ward): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.mounted
  },
  animating(this: Ward): boolean {
    const state = stateOf(this)
    state.changes.track()
    return state.animating
  },
  read(this: Ward, key: string): unknown {
    const state = stateOf(this)
    trackedRead(state, key).trigger.track()
    const drawn = state.registry().get(state.environment.gate.valueOf(state.id, key))
    if (Predicate.isNotUndefined(drawn)) return drawn
    // Where it was last drawn: its Snapshot, carried to its next Subject, its start's values until it's drawn.
    const last = state.snapshot.values[key]
    if (Predicate.isNotUndefined(last)) return last
    return Option.getOrUndefined(BaseValue.transformIdentity(key))
  },
  atom(this: Ward, key: string): Atom.Atom<unknown> {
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

/** A behaviour's failure, a defect of its own ward (ADR-0074): reported, and told as its `error`. An interruption, its ward's end, is neither. */
const behaviourFailed = Effect.fnUntraced(function* (state: State, cause: Cause.Cause<unknown>): Effect.fn.Return<void> {
  if (Cause.hasInterruptsOnly(cause)) return
  yield* Report.failure("wardic.ward: a behaviour failed", cause)
  tell(state, "error", { subject: UndefinedOr.map(state.attached, (a) => a.subject), failure: Cause.squash(cause) })
})

/** Each behaviour among its parts run once, in its Scope, its rune filling its place as it returns. */
const runBehaviours = (ward: Ward, state: State, context: Context.Context<never>): void =>
  Arr.forEach(state.parts, (part) => {
    const behaviour = Rune.behaviourOf(part)
    if (Predicate.isUndefined(behaviour)) return
    if (Predicate.isUndefined(state.behaviours)) state.behaviours = Scope.makeUnsafe()
    if (Predicate.isUndefined(state.run)) state.run = Effect.runForkWith(context)
    const run = state.run
    const fiber = run(
      behaviour(ward).pipe(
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
    parent: options.parent,
    parts,
    fills: new Map(),
    current: parts,
    changes: environment.reactivity.trigger(),
    failures: Spine.variantFailuresOf(environment.runtime),
    reuse: Spine.makeReuse(),
    shown: true,
    exiting: false,
    mounted: true,
    animating: false,
    exitTarget: undefined,
    attached: undefined,
    listeners: { settled: new Set(), exitStart: new Set(), exitComplete: new Set(), error: new Set() },
    reads: new Map(),
    registry: Spine.registryOf(environment.runtime),
    stops: [],
    behaviours: undefined,
    run: undefined,
    ended: false,
  } as unknown as State
  // What reads the state itself, made once it's there; its start once its behaviours have had their first
  // say, since a start reads the runes they fill.
  state.view = viewOf(state)
  state.hooks = hooksOf(state)
  const ward = Object.create(Proto) as Ward
  Object.defineProperty(ward, STATE, { value: state })
  runBehaviours(ward, state, context as Context.Context<never>)
  state.begun = startOf(state)
  state.snapshot = Spine.snapshotOf(state.begun)
  // Its `show`: off at the start is off with no leave.
  const on = environment.reactivity.untrack(() => shownNow(state))
  state.shown = on
  state.mounted = on
  state.stops.push(environment.reactivity.watch(() => shownNow(state), (now) => showTurned(state, now)))
  return ward
}

/** End a ward {@link makeUnsafe} made: off its Subject, its watches and its behaviours ended. */
export const endUnsafe = (ward: Ward): void => {
  const state = stateOf(ward)
  if (state.ended) return
  state.ended = true
  detachFrom(state)
  Arr.forEach(state.stops, (stop) => stop())
  Iter.forEach(state.reads.values(), (read) => read.stop())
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
  tearDown(attached)
  undoRefsOf(attached)
}

/** A Subject's spine, watch and registrations ended: what moving and detaching both do. */
const tearDown = (attached: Attached): void => {
  attached.stopWatch()
  attached.unregisterAnimatable()
  attached.spine.dispose()
  attached.unregister()
  attached.release()
}

/** Its claim on `subject`, where its Environment checks one ward a Subject: its release. */
const claim = (state: State, ward: Ward, subject: object): (() => void) => {
  const diagnostics = state.environment.diagnostics
  if (Predicate.isUndefined(diagnostics)) return constVoid
  return diagnostics.claim(subject, ward, (code, message) => state.environment.runtime.runFork(Diagnostic.report(code, message)))
}

/**
 * `ward` on `subject`, at once: its spine made, its `ref`s run while it's on show. A ward already on a
 * Subject moves: its last Subject's spine ends, and its `ref`s are undone once the new one's have run. Its
 * motion carries on from where it is, unless `fresh` says start afresh. Hands back its detach.
 */
export const attachUnsafe = (ward: Ward, subject: object, options: AttachOptions = {}): (() => void) => {
  const state = stateOf(ward)
  const environment = state.environment
  const last = state.attached
  if (Predicate.isNotUndefined(last)) tearDown(last)
  state.attached = undefined
  if (options.fresh === true) beginFresh(state)
  const release = claim(state, ward, subject)
  const unregister = environment.gate.register(state.id, { target: subject })
  // Where it starts, written before its first frame is drawn.
  if (Predicate.isUndefined(last)) {
    if (!Rec.isEmptyRecord(state.begun.initialValues)) environment.gate.write(state.id, state.begun.initialValues)
  }
  const spine = Spine.makeSubjectSpine({
    runtime: environment.runtime,
    gate: environment.gate,
    id: state.id,
    subject,
    // eslint-disable-next-line wardic/layer-words -- the spine's own option, a Subject's tag for a Handoff's check, which no ward here has
    tag: undefined,
    config: () => state.view,
    parent: state.parent,
    canStart: undefined,
    extraDelay: undefined,
    onFrame: undefined,
    reducedMotion: environment.reducedMotion,
    leaving: () => state.exiting,
    skipAnimations: environment.skipAnimations,
    positionalKeys: environment.positionalKeys,
    defaultTransition: environment.defaultTransition,
    ownValues: environment.ownValues,
    measuredPairs: environment.measuredPairs,
    variableValues: environment.variableValues,
    start: state.begun,
    snapshot: state.snapshot,
    reuse: state.reuse,
    links: environment.startLinksOf(subject),
    styleNow: undefined,
    live: undefined,
    presence: undefined,
    projected: false,
    dragAxis: undefined,
    handoff: undefined,
    animation: state.hooks,
    diagnostics: UndefinedOr.map(environment.diagnostics, (d) => d.spine),
  })
  // An animation of its Subject from code goes through its spine while it's on it.
  const unregisterAnimatable = Imperative.registerAnimatable(subject, spine)
  const attached: Attached = {
    subject,
    told: { subject },
    spine,
    stopWatch: constVoid,
    unregister,
    unregisterAnimatable,
    release,
    undoRefs: undefined,
    last: undefined,
  }
  state.attached = attached
  // A Subject attached off show is off show at once.
  if (!state.mounted) leaveOf(state, subject)
  retargetTo(attached, environment.reactivity.untrack(() => targetOf(state)))
  attached.stopWatch = environment.reactivity.watch(
    () => targetOf(state),
    (resolution) => {
      retargetTo(attached, resolution)
    },
  )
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
  (subject: object, options?: AttachOptions): (self: Ward) => Effect.Effect<void, never, Scope.Scope>
  (self: Ward, subject: object, options?: AttachOptions): Effect.Effect<void, never, Scope.Scope>
} = /*#__PURE__*/ dual(isWard, (self: Ward, subject: object, options?: AttachOptions): Effect.Effect<void, never, Scope.Scope> =>
  Effect.asVoid(
    Effect.acquireRelease(
      Effect.sync(() => attachUnsafe(self, subject, options)),
      (detach) => Effect.sync(detach),
    ),
  ),
)

// --- Filling its slots -------------------------------------------------------------

/**
 * `part`, one of a ward's slots, filled with `rune`, joined in its place: a later rune still wins a key. A
 * slot is a part core reads no keys of: a binding's own rune, which the binding fills once it has the ward. A
 * part that's no slot, a behaviour among them, is left as it is.
 */
export const fill: {
  (part: object, rune: object): (self: Ward) => void
  (self: Ward, part: object, rune: object): void
} = /*#__PURE__*/ dual(3, (self: Ward, part: object, rune: object): void => {
  if (!isSlot(part)) return
  fillIn(stateOf(self), part, rune)
})

// --- Its events --------------------------------------------------------------------

/**
 * `f` told each `name` from now on, inside its dispatch: the binding's form. Hands back its stop.
 *
 * @example
 * const stop = Ward.on(ward, "exitComplete", () => remove())
 */
export const on: {
  <E extends EventName>(name: E, f: (event: Events[E]) => void): (self: Ward) => () => void
  <E extends EventName>(self: Ward, name: E, f: (event: Events[E]) => void): () => void
} = /*#__PURE__*/ dual(3, <E extends EventName>(self: Ward, name: E, f: (event: Events[E]) => void): (() => void) => {
  const listeners = stateOf(self).listeners[name]
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
})

/** `f` told each `name` for as long as its Scope is open: a behaviour's form. */
export const listen: {
  <E extends EventName>(name: E, f: (event: Events[E]) => void): (self: Ward) => Effect.Effect<void, never, Scope.Scope>
  <E extends EventName>(self: Ward, name: E, f: (event: Events[E]) => void): Effect.Effect<void, never, Scope.Scope>
} = /*#__PURE__*/ dual(3, <E extends EventName>(self: Ward, name: E, f: (event: Events[E]) => void): Effect.Effect<void, never, Scope.Scope> =>
  Effect.asVoid(
    Effect.acquireRelease(
      Effect.sync(() => on(self, name, f)),
      (stop) => Effect.sync(stop),
    ),
  ),
)

/** Each `name` as a Stream, for whoever wants one. */
export const events: {
  <E extends EventName>(name: E): (self: Ward) => Stream.Stream<Events[E]>
  <E extends EventName>(self: Ward, name: E): Stream.Stream<Events[E]>
} = /*#__PURE__*/ dual(2, <E extends EventName>(self: Ward, name: E): Stream.Stream<Events[E]> =>
  InputFeed.toStream<Events[E]>((emit) => on(self, name, emit)),
)

// --- Driving it --------------------------------------------------------------------

/**
 * `ward`'s Subject animated to `values` from code, on its spine: succeeds once it lands, and stops where it
 * is when interrupted. With no Subject yet it moves nothing, and succeeds at once.
 *
 * @example
 * yield* Ward.animate(ward, { x: 100 }, { type: "spring" })
 */
export const animate: {
  (values: Values.Values, transition?: Config.WardicTransition): (self: Ward) => Effect.Effect<void>
  (self: Ward, values: Values.Values, transition?: Config.WardicTransition): Effect.Effect<void>
} = /*#__PURE__*/ dual(
  isWard,
  Effect.fnUntraced(function* (self: Ward, values: Values.Values, transition?: Config.WardicTransition): Effect.fn.Return<void> {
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
