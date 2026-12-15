/**
 * A scene's ward, made before its Stage (the Stage API rethink's grills of 2026-12-06, Q1 to Q43): a
 * ward of its runes with no Stage and no Subject, as a page's is, which a Stage's `attach` gives both.
 *
 *     const vase = createWard(lifts)
 *     const stage = createStage({ renderer, scene, camera })
 *     stage.attach(vase, piece)
 *
 * - **Its lifecycle is its own from the start.** `next`, `each`, `when` and `on` wait on it before it has
 *   a Subject, and its Stage's ward tells it from the moment it's attached (`stage-ward.tsx`'s `LATE`).
 * - **Before it's attached (Q1, Q28):** nothing moves; a read gives its runes' `initial` for that name,
 *   else the key's identity (1 for a scale, 0 for the other transform keys), else `undefined`; and
 *   `animate(ward, …)` starts nothing, resolves at once and says so once in development.
 * - **What it's made in reads it as it is (Q24).** A component has no owner of its own on Solid's
 *   production build, so a read in its body before the attach was followed by what renders it, and the
 *   attach's write ran the component again. Everything else that reads it follows the attach.
 * - **A function rune is called as the ward is made (Q13),** with the ward itself: its `when`, `on`, `next`,
 *   `read` and `stage()` taken there, and its `drag`'s listeners on the ward's own lifecycle.
 * - **Attached (Q2):** its runes join as a Stage's ward takes them, each `ref` handed its Subject and its
 *   Stage (Q4), until the owner it's attached under ends. One Subject a ward, and one ward a Subject.
 *
 * Nothing here names an Environment: what a Subject is, where it joins a scene and how it's hidden are its
 * Stage's (`../three/stage.ts`).
 *
 * @module
 */
import * as BaseValue from "@wardic/core/BaseValue"
import type * as Drag from "@wardic/core/Drag"
import {
  finishedControls,
  isSequence,
  type WardicAnimateOptions,
  type WardicFunctionSegment,
  type WardicPlaybackControls,
  type WardicSegmentOptions,
  type WardicSegmentTarget,
  type WardicSequenceLabel,
  type WardicSequenceOptions,
} from "@wardic/core/unstable/Imperative"
import * as Arr from "effect/Array"
import { constUndefined, constVoid, identity } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, createSignal, DEV, getObserver, getOwner, NotReadyError, onCleanup, untrack } from "solid-js"
import { misuse, refuseExitWhen, report } from "../diagnostics.ts"
import { LIFECYCLE, Lifecycle } from "../lifecycle.ts"
import type { Stage, StageSubject, StageWard as BoundWard, StageWardConfig } from "../stage.ts"
import { LATE, type LateWard } from "../stage-ward.tsx"
import type { Ward } from "../ward.tsx"
import { attending, runeRefsOf } from "./refs.ts"
import {
  type ApiFor,
  type CarriedRune,
  type DragsGiven,
  type FitRune,
  fixedRunes,
  type FunctionRuneFor,
  type FunctionRuneOf,
  functionOf,
  type GivenRune,
  isFunctionRune,
  type MadeRune,
  type AnyRune,
  type RuneConfig,
  type RunesGiven,
  type RunesTaken,
  type RuneWith,
} from "./rune.ts"
import {
  animateOf,
  joinedOnStage,
  ON_SHOW,
  type OnAStage,
  type OnAStageOf,
  type StageHookWard,
  type StageRuneWard,
  type StageTarget,
  type StageWardDrag,
  subjectOnShow,
  type SubjectValues,
} from "./stage.ts"
import { showState, tellingExits, withMounted } from "./ward.ts"

/** What `attach` needs of a Stage: what makes its wards and runs them. */
export type AttachStage = Pick<Stage, "ward" | "animate" | "frameEffects" | "drag">

/** Type-only: the runes a scene's ward was made of, so the line that attaches it checks them by its Subject (Q9). */
declare const RUNES: unique symbol

/** A rune's `ref` in a scene (Q4): its Subject while that's on show, then its Stage. What it returns undoes it. */
export type SceneRef<St> = (subject: StageSubject, stage: St) => void | (() => void)

/** Where an attach puts its ward's Subject in the scene: its Stage's to say, an Environment's own (three's joins its graph). */
export interface AttachPlace {
  /**
   * Joins its Subject to the scene, and returns what takes it out. Run as its Subject comes on show, after
   * its runes' `ref`s, what it returns run as that goes. For a ward on show from the start it's run at the
   * call too, before its Stage's ward is made: a Subject with nowhere to join is refused on the line that
   * attaches it, and its `ref` finds it joined and keeps its leave.
   */
  readonly join: (subject: unknown) => () => void
  /**
   * The parent `subject` joins, before it has: a Subject that comes on show later joins after its ward
   * mounts it, and a ward that follows the one above its Subject looks here to find it from its start.
   */
  readonly under: (subject: object) => object | undefined
}

/** What a scene's ward takes: a Stage's rune, its `ref` handed its Stage too, and no `subject` (Q2: `attach` gives it). */
export type OnAScene<Taken extends RunesTaken, St> = Omit<Taken, "config"> & {
  readonly config: Omit<Taken["config"], "ref" | "subject"> & { readonly ref?: SceneRef<St> | undefined }
}

/**
 * A scene's ward (Q1, Q4): a Stage's hook ward, read and waited on before it has a Subject, and
 * `stage()`, its Stage once it's attached.
 */
export type SceneWard<A extends ReadonlyArray<unknown>, St> = StageHookWard & {
  /** Its Stage: `undefined` until it's attached. */
  readonly stage: Accessor<St | undefined>
  readonly [RUNES]?: A
}

/** A function rune's ward in a scene (Q13): the ward it's part of, and its `drag`. */
export type SceneRuneWard<St> = StageRuneWard & { readonly stage: Accessor<St | undefined> }

/** `createWard(...runes)` in a scene: its runes checked as ones written alone, and by its Subject where it's attached. */
export type SceneWardOf<St> = <A extends ReadonlyArray<object>>(...runes: RunesGiven<A, OnAScene<OnAStage, St>>) => SceneWard<A, St> & DragsGiven<A>

/** `createRune` in a scene: a config, or a function of its ward. */
export interface SceneRuneOf<St> {
  <G extends object>(make: (ward: SceneRuneWard<St>) => GivenRune<G, OnAScene<OnAStage, St>>): FunctionRuneFor<G, OnAStage["whose"]>
  // Last, since past one overload TypeScript reports only the last one's error: a misspelt key names its key.
  <P extends object>(config: GivenRune<P, OnAScene<OnAStage, St>>): MadeRune<P, OnAScene<OnAStage, St>>
}

/**
 * `createRuneWith(rune, api)` in a scene: a rune carrying an API, its keys a scene's ward's: no `subject`,
 * and a `ref` handed its Stage. Its API's members are named like none of its rune's keys.
 */
export type SceneRuneWithOf<St> = <P extends object, A extends object>(
  rune: GivenRune<P, OnAScene<OnAStage, St>>,
  api: ApiFor<A, OnAStage>,
) => RuneWith<MadeRune<P, OnAScene<OnAStage, St>>, A> & CarriedRune

/**
 * What a rune's check tells of a name its Subject doesn't take, found in the check's own type (`fit`) by
 * the rune's shape (`X`): the text in a value's place, through a target given as an accessor too.
 */
type Refusal<Fit, X> = [Fit] extends [string] ? (string extends Fit ? never : [X] extends [string] ? never : Fit) : never

/** What a target's check tells of its names, each value's {@link Refusal}: a target written as it is, or given by an accessor. */
type ToldIn<Fit, X> = X extends (...args: never) => infer Given
  ? Fit extends (...args: never) => infer Checked
    ? ToldIn<Checked, Given>
    : never
  : X extends object
    ? { readonly [K in keyof X & keyof Fit]: Refusal<Fit[K], X[K]> }[keyof X & keyof Fit]
    : never

/** What a rune's check tells, each of its keys' targets' together. */
type Told<Fit, X> = X extends object ? { readonly [K in keyof X & keyof Fit]: ToldIn<Fit[K], X[K]> }[keyof X & keyof Fit] : never

/** What rune `X`'s check by `Taken` tells: a written rune's, and a function rune's by the config its function gives (Q26). */
export type ToldBy<X, Taken extends RunesTaken> = X extends FunctionRuneOf<infer Gives> ? Told<GivenRune<Gives, Taken>, Gives> : Told<FitRune<X, Taken>, X>

/** What the runes `A` are told by `Taken`, each one's together: nothing where every name is taken. */
type ToldOf<A extends ReadonlyArray<unknown>, Taken extends RunesTaken> = { readonly [I in keyof A]: ToldBy<A[I], Taken> }[number]

/**
 * A ward's runes checked by what the Subject `S` takes (Q9, Q26): the text of a name it doesn't take in
 * the ward's place, so the error on the attach line is that text; any other misfit by the runes' own
 * check. Nothing to check for a ward whose type has forgotten its runes (one held as a bare ward).
 */
type CheckedBy<A extends ReadonlyArray<unknown>, S, St> = number extends A["length"]
  ? unknown
  : [ToldOf<A, OnAScene<OnAStageOf<S>, St>>] extends [never]
    ? { readonly [RUNES]?: RunesGiven<A, OnAScene<OnAStageOf<S>, St>> }
    : ToldOf<A, OnAScene<OnAStageOf<S>, St>>

/** A ward as the line that attaches it to `S` takes it (Q9): its runes checked by what `S` takes. */
export type WardFor<A extends ReadonlyArray<unknown>, S, St> = SceneWard<A, St> & CheckedBy<A, S, St>

/** A ward attached: its Stage, the ward that Stage made on its lifecycle, and its Subject while that's on show. */
interface Bound {
  readonly stage: AttachStage
  readonly ward: BoundWard
  readonly onShow: Accessor<object | undefined>
}

/** What a scene's ward keeps for `attach` and for what follows it. */
export interface SceneInternal {
  /** Its binding as it is now. */
  readonly now: () => Bound | undefined
  /** Attaches it: on `stage`, to `subject` (or what gives it), its Subject put in the scene as `place` says, left where it is with none. */
  readonly attach: (stage: AttachStage, subject: unknown, place: AttachPlace | undefined) => void
  /** `run` once it's attached: now where it is, in the order asked otherwise. */
  readonly whenAttached: (run: (bound: Bound) => void) => void
  /** A rune added to it after it was made, before it's attached: a presence's `show`. */
  readonly add: (rune: RuneConfig) => void
  /** Takes what's told once it's gone, its exit landed and nothing holding it, in that same write: a presence's cue for its next value. */
  readonly onGone: (told: () => void) => void
  /** Whether its Subject comes and goes: it has a `show`. */
  readonly comesAndGoes: () => boolean
}

/** Where a scene's ward keeps its {@link SceneInternal}. */
export const INTERNAL: unique symbol = Symbol("wardic.scene")

/** Where a ward's own accessor keeps the ward it reads: what a Frame effect finds its Stage by (Q7). */
export const WARD_OF: unique symbol = Symbol("wardic.scene.wardOf")

// A scene's misuses are coded in development alone: there each is `misuse`'s, on Solid's channel with its code;
// in production its message alone, as it was before it had one. Written as a throw under `if (DEV)` inside its
// check, not as one helper given the code, so a production bundle drops that throw and its code's name with
// it: a helper's argument stayed, and took the scene's apps past budgets a tenth of a KB wide. Whether a
// scene's production errors should carry their codes, as the page's do, is the owner's to say (the Stage API
// rethink's step 9).
const NOT_A_WARD = "attach(ward, subject): give it a ward `createWard` made, or the rows `createWards` gave, then where each goes."
const ATTACHED_TWICE = "attach(ward, subject): this ward has a Subject already. A ward moves one Subject at a time: make another ward for another Subject."
const SUBJECT_TAKEN = "attach(ward, subject): this Subject has a ward already. Two wards on one Subject would move the same values: give that ward the runes of both."
const SUBJECT_KEY = "createWard: a scene's ward takes no `subject`. Its Stage gives it one: `stage.attach(ward, subject)`."
const NO_ATOM = "ward.atom(name): this ward isn't attached yet, so it has no Subject whose value to hold. Read it once `stage.attach` has given it one."
const RUN_BEFORE_ATTACH =
  "animate(ward, …): the ward isn't attached, so it has no Subject to animate: the run starts nothing and resolves at once. Start it after `stage.attach(ward, subject)`, or give the ward the target as a rune's `animate`."
const NOT_A_SCENE_WARD =
  "animate(ward, …): give it a ward `createWard` made, as a sequence's step too. A Subject that's only animated this way gets one: `const lid = createWard()`, then `stage.attach(lid, subject)`."

/** A scene's ward's reads of its gestures and its motion: what its Subject has, with no focus and no viewport. */
const GESTURE_READS = ["hovering", "pressing", "dragging", "animating"] as const

/** The {@link SceneInternal} of `value`, a scene's ward; `undefined` for anything else. */
export const internalOf = (value: unknown): SceneInternal | undefined => {
  if (!Predicate.hasProperty(value, INTERNAL)) return undefined
  return value[INTERNAL] as SceneInternal
}

/** The wards a compute reads as it's run once to find its Stage (Q7): none while no Frame effect is being made. */
// Module state (#460, Q7): held only for the one synchronous run that fills it.
let collecting: Array<SceneInternal> | undefined

/**
 * `read`, the wards it reads collected: one run of a Frame effect's compute (`scene-frame.ts`). A wait
 * with nothing told yet ends the run, its ward read before it waited. Any other throw with no ward read
 * is the compute's own, and thrown on.
 */
export const collectingBy = (read: () => void): ReadonlyArray<SceneInternal> => {
  const found: Array<SceneInternal> = []
  let thrown: { readonly error: unknown } | undefined
  collecting = found
  try {
    read()
  } catch (error) {
    thrown = { error }
  } finally {
    collecting = undefined
  }
  if (Arr.isReadonlyArrayEmpty(found) && Predicate.isNotUndefined(thrown) && !(thrown.error instanceof NotReadyError)) throw thrown.error
  return Arr.dedupe(found)
}

/**
 * A change everything follows but what was running as this was made (Q24). On Solid's production build a
 * component has no owner of its own, so a read in its body is followed by what renders it: that read
 * takes what's there as it is, where a change it followed ran the component again.
 */
export const followedButByMaker = (): { readonly follow: () => void; readonly changed: () => void } => {
  const maker = getObserver()
  // Written where its attach is called and where that ends, in a component's body or its cleanup (`ownedWrite`).
  const [followed, write] = createSignal(0, { ownedWrite: true })
  let changes = 0
  return {
    follow: () => {
      if (Predicate.isNull(maker) || getObserver() !== maker) followed()
    },
    changed: () => {
      changes++
      write(changes)
    },
  }
}

/** Each Subject's ward, held weakly: one ward a Subject (Q2). */
// Module state (#460, Q7): each Subject a ward is on, held weakly by the Subject, until its attach ends.
const TAKEN = new WeakSet<object>()

/** The wards a run was given before they were attached, reported once each (Q1). */
// Module state (#460, Q7): each ward held weakly, so one report a ward however many runs it's given.
const REPORTED = new WeakSet<object>()

/** A rune's `initial`, where it's written as a target. */
const initialOf = (config: object): Readonly<Record<string, unknown>> | undefined => {
  const initial = (config as { readonly initial?: unknown }).initial
  if (Predicate.isFunction(initial) || !Predicate.isObject(initial)) return undefined
  return initial as Readonly<Record<string, unknown>>
}

/**
 * What `key` reads as before its ward has a Subject (Q28): its runes' `initial` for it, the last given
 * winning as runes join, else a transform key's identity, else nothing. A page's ward at rest, less its style.
 */
const startOf = (configs: ReadonlyArray<object>, key: string): unknown =>
  Arr.reduce(configs, Option.getOrUndefined(BaseValue.transformIdentity(key)) as unknown, (start, config) => {
    const initial = initialOf(config)
    if (Predicate.isUndefined(initial) || !(key in initial)) return start
    return initial[key]
  })

/** A function rune's `drag` in a scene (Q13): its listeners on the ward's own lifecycle, each until the owner it's given under ends. */
const dragOn = (lifecycle: Lifecycle): StageWardDrag => {
  const owned = (stop: () => void): void => {
    if (Predicate.isNotNull(getOwner())) onCleanup(stop)
  }
  return {
    onSample: (listener: (sample: Drag.Sample) => void) => owned(lifecycle.listenSamples(listener)),
    onPress: (listener) => owned(lifecycle.listen("pressStart", { next: () => listener(), error: constVoid })),
  }
}

/** `subject` taken, one ward a Subject (Q2), until the owner that attached it ends. An accessor's Subjects aren't counted. */
const claim = (subject: unknown): void => {
  if (Predicate.isFunction(subject) || !Predicate.isObject(subject)) return
  if (TAKEN.has(subject)) {
    if (DEV) throw misuse("WARDIC_SUBJECT_HAS_A_WARD", SUBJECT_TAKEN)
    throw new Error(SUBJECT_TAKEN)
  }
  TAKEN.add(subject)
  onCleanup(() => void TAKEN.delete(subject))
}

/**
 * `createWard(...runes)` in a scene (Q1, Q2): a ward of its runes with no Stage and no Subject. See the module.
 */
export const createSceneWard = (...written: ReadonlyArray<object>): object => {
  const fixed = fixedRunes(written) as ReadonlyArray<AnyRune>
  const state = showState()
  const owner = getOwner()
  /** What starts a gesture's recognizer once a wait asks for it: its Stage's ward's, while it's on one. */
  let start: () => void = constVoid
  const lifecycle = new Lifecycle(owner, () => start())
  if (Predicate.isNotNull(owner)) onCleanup(() => lifecycle.dispose())
  /** Takes what starts a gesture's recognizer: its Stage's ward's, while it's on one. */
  const onWant = (given: () => void): void => {
    start = given
  }

  // Its binding: followed by what reads it, but for what it was made in (Q24).
  const binding = followedButByMaker()
  let bound: Bound | undefined
  const waiting: Array<(bound: Bound) => void> = []
  /** A read of this ward: counted for a Frame effect finding its Stage (Q7), and following its binding. */
  const readNow = (): void => {
    if (Predicate.isNotUndefined(collecting)) collecting.push(internal)
    binding.follow()
  }
  /** Its binding, as what reads it follows it. */
  const boundNow = (): Bound | undefined => {
    readNow()
    return bound
  }
  /** `accessor`, known as this ward's: what a Frame effect given it finds its Stage by. */
  const own = <F extends object>(accessor: F): F => Object.defineProperty(accessor, WARD_OF, { value: () => internal })

  // Its runes, each function rune called: those written as configs until its function runes have been, below.
  let called: ReadonlyArray<RuneConfig> = Arr.filter(fixed, (rune): rune is RuneConfig => !isFunctionRune(rune))
  const reads = new Map<string, Accessor<unknown>>()

  const internal: SceneInternal = {
    now: () => bound,
    comesAndGoes: () => Arr.some(called, (config) => "show" in config),
    add: (rune) => {
      called = Arr.append(called, rune)
    },
    onGone: (told) => {
      state.gone = told
    },
    whenAttached: (run) => {
      if (Predicate.isUndefined(bound)) return void waiting.push(run)
      run(bound)
    },
    attach: (stage, subject, place) => {
      if (Predicate.isNotUndefined(bound)) {
        if (DEV) throw misuse("WARDIC_WARD_ATTACHED_TWICE", ATTACHED_TWICE)
        throw new Error(ATTACHED_TWICE)
      }
      claim(subject)
      const made = joinedOnStage(called, state)
      if (made.has("subject")) {
        if (DEV) throw misuse("WARDIC_SCENE_KEY_NOT_CARRIED", SUBJECT_KEY)
        throw new Error(SUBJECT_KEY)
      }
      const onShow = subjectOnShow(subject, state)
      // On show from the start, its Subject joins the scene at the call, before its Stage's ward is made
      // (`AttachPlace`'s `join`): its Subject as it is now, an accessor's read untracked.
      if (Predicate.isNotUndefined(place) && untrack(state.shown)) place.join(untrack(onShow))
      // Its lifecycle, made before its Stage, and where its Subject joins, handed to its Stage's ward.
      const real = stage.ward(subject, made.config as StageWardConfig, { [LATE]: { lifecycle, onWant, joinsUnder: UndefinedOr.map(place, (at) => at.under) } satisfies LateWard } as never)
      if (Predicate.isNotUndefined(made.show)) {
        createEffect(lifecycle.when("settled"), state.landed)
        // Its exits, told as a page's ward tells them.
        tellingExits(ward as unknown as Ward, state)
      }
      // Each rune's `ref`, then its Stage's own, handed its Subject while that's on show, and its Stage (Q4).
      const refs = runeRefsOf(called) as unknown as ReadonlyArray<SceneRef<AttachStage>>
      const all = UndefinedOr.match(place, { onUndefined: () => refs, onDefined: (at) => Arr.append(refs, at.join) })
      const handed = Arr.map(all, (ref) => (given: StageSubject) => ref(given, stage))
      attending(handed as never, onShow)
      const to: Bound = { stage, ward: real, onShow }
      bound = to
      binding.changed()
      // Its end, before what waited for it runs: one of those that throws leaves the ward as an attach does.
      onCleanup(() => {
        bound = undefined
        binding.changed()
      })
      // What waited for it, each in the order asked: the first throw thrown on once every one has run.
      let failed: { readonly error: unknown } | undefined
      Arr.forEach(waiting.splice(0), (run) => {
        try {
          run(to)
        } catch (error) {
          if (Predicate.isUndefined(failed)) failed = { error }
        }
      })
      if (Predicate.isNotUndefined(failed)) throw failed.error
    },
  }

  const base = {
    get held() {
      return UndefinedOr.map(untrack(boundNow), (to) => to.ward.held)
    },
    settled: () => lifecycle.read(),
    tapped: () => lifecycle.tapped(),
    next: (name: never) => lifecycle.wait(name),
    each: (name: never) => lifecycle.each(name),
    // A ward's `when` takes no exits: an effect over one ends with its owner, which its exits outlive.
    when: (name: string) => {
      refuseExitWhen(name)
      const told = lifecycle.when(name as never)
      return own(() => {
        readNow()
        return told()
      })
    },
    on: (name: never, fn: never) => lifecycle.on(name, fn),
    // Its value for `key`: its Stage's ward's once it's attached, its start before (Q28). One accessor a key.
    read: (key: string) => {
      const known = reads.get(key)
      if (Predicate.isNotUndefined(known)) return known
      let from: Bound | undefined
      let real: Accessor<unknown> = constUndefined
      // eslint-disable-next-line solid/reactivity -- an accessor, handed on to be read where it's followed
      const made = own((): unknown => {
        const to = boundNow()
        if (Predicate.isUndefined(to)) return startOf(called, key)
        if (to !== from) {
          from = to
          real = (to.ward.read as unknown as (key: string) => Accessor<unknown>)(key)
        }
        return real()
      })
      reads.set(key, made)
      return made
    },
    atom: (key: string) => {
      const to = untrack(boundNow)
      if (Predicate.isUndefined(to)) {
        if (DEV) throw misuse("WARDIC_ATOM_BEFORE_ATTACH", NO_ATOM)
        throw new Error(NO_ATOM)
      }
      return (to.ward.atom as unknown as (key: string) => unknown)(key)
    },
    stage: () => UndefinedOr.map(boundNow(), (to) => to.stage),
  }
  Object.defineProperties(base, {
    [LIFECYCLE]: { value: lifecycle },
    [INTERNAL]: { value: internal },
    // Its Subject while that's on show, for a run: none before it's attached.
    [ON_SHOW]: { value: () => UndefinedOr.match(boundNow(), { onUndefined: constUndefined, onDefined: (to) => to.onShow() }) },
  })
  // Whether it's shown and on show: its `show`'s to say once its runes have joined, as it's attached, so each
  // is a read of its binding first, and what read it before the attach reads it again after.
  const ward = withMounted(
    base as unknown as Ward,
    () => {
      readNow()
      return state.mounted()
    },
    () => {
      readNow()
      return state.shown()
    },
  )
  // Its gestures' reads, each a read of this ward too, so a Frame effect over one finds its Stage (Q7). Each
  // is made the first time it's asked for, as a ward's is: asking starts its recognizer.
  Arr.forEach(GESTURE_READS, (name) => {
    const ask = UndefinedOr.map(Object.getOwnPropertyDescriptor(ward, name), (asked) => asked.get as (() => Accessor<boolean>) | undefined)
    if (Predicate.isUndefined(ask)) return
    let counted: Accessor<boolean> | undefined
    Object.defineProperty(ward, name, {
      configurable: true,
      get: (): Accessor<boolean> => {
        if (Predicate.isNotUndefined(counted)) return counted
        const read = ask.call(ward)
        const made = (): boolean => {
          readNow()
          return read()
        }
        counted = made
        return made
      },
    })
  })

  // Its function runes, called as it's made (Q13), with the ward itself and its `drag`.
  const runeWard = Object.create(ward as object, { drag: { value: dragOn(lifecycle), enumerable: true } }) as object
  called = Arr.map(fixed, (rune): RuneConfig => {
    if (!isFunctionRune(rune)) return rune
    const [config] = fixedRunes([(functionOf(rune) as unknown as (ward: object) => RuneConfig)(runeWard)] as const)
    return config
  })
  return ward
}

/**
 * `attach`'s own half (Q2): `ward` attached on `stage` to `subject`, its Subject put in the scene as `place`
 * says, left where it is with none. At once, until the owner it's called under ends.
 */
export const attachWard = (stage: AttachStage, ward: unknown, subject: unknown, place?: AttachPlace): void => {
  const internal = internalOf(ward)
  if (Predicate.isUndefined(internal)) {
    if (DEV) throw misuse("WARDIC_NOT_A_SCENE_WARD", NOT_A_WARD)
    throw new Error(NOT_A_WARD)
  }
  internal.attach(stage, subject, place)
}

/** Where a list's rows keep how they're attached (`scene-lists.ts`): here, so a Stage attaches rows with none of the lists' code. */
export const ROWS: unique symbol = Symbol("wardic.scene.rows")

/** How a list's rows are attached: each row's ward to what `subjectOf` gives for it, by `attachOne`, as the row is made. */
export type AttachingRows = (subjectOf: (row: never) => unknown, attachOne: (ward: object, subject: unknown) => void) => void

/** Whether `attached` is a list's rows, which `createWards` gave: what `attach` tells from a ward. */
export const isRows = (attached: unknown): boolean => Predicate.hasProperty(attached, ROWS)

/**
 * `attach`'s own half for a list's rows (Q6): each row's ward attached to what `subjectOf` gives for it by
 * `attachOne`, its Stage's own attach of a ward. At once, until the owner it's called under ends.
 */
export const attachRows = (rows: unknown, subjectOf: (row: never) => unknown, attachOne: (ward: object, subject: unknown) => void): void => {
  ;(rows as { readonly [ROWS]: AttachingRows })[ROWS](subjectOf, attachOne)
}

/** Whether what's attached comes and goes, by a `show`: its Stage hides it as it goes (Q5). */
export const comesAndGoes = (ward: unknown): boolean => UndefinedOr.match(internalOf(ward), { onUndefined: () => false, onDefined: (internal) => internal.comesAndGoes() })

/** A step of a scene's sequence that moves something (Q8): `[ward, target, options?]`, its subject a ward. */
export type SceneWardSegment =
  | readonly [ward: SceneWard<ReadonlyArray<unknown>, unknown>, target: WardicSegmentTarget]
  | readonly [ward: SceneWard<ReadonlyArray<unknown>, unknown>, target: WardicSegmentTarget, options: WardicSegmentOptions]

/** A scene's sequence (Q8): labels, function Segments, and Segments whose subjects are wards. */
export type SceneSequence = ReadonlyArray<WardicSequenceLabel | WardicFunctionSegment | SceneWardSegment>

/** `animate`'s signatures in a scene (Q8): a ward, or a sequence whose steps are wards. */
export interface SceneAnimateOf {
  (sequence: SceneSequence, options?: WardicSequenceOptions): WardicPlaybackControls
  // Last, since past one overload TypeScript reports only the last one's error: a misspelt key names its key.
  <A extends ReadonlyArray<unknown>, St>(ward: SceneWard<A, St>, target: StageTarget<SubjectValues<StageSubject>>, options?: WardicAnimateOptions): WardicPlaybackControls
}

/** The ward `given` is, for a run: anything else is refused, a Subject as it is among it (Q8). */
const wardGiven = (given: unknown): SceneInternal => {
  const ward = internalOf(given)
  if (Predicate.isUndefined(ward)) {
    if (DEV) throw misuse("WARDIC_NOT_A_SCENE_WARD", NOT_A_SCENE_WARD)
    throw new Error(NOT_A_SCENE_WARD)
  }
  return ward
}

/** The Stage `ward`'s run is on, as the run starts: none before it's attached, said once for it in development (Q1). */
const runStageOf = (ward: SceneInternal): AttachStage | undefined => {
  const to = ward.now()
  if (Predicate.isNotUndefined(to)) return to.stage
  if (!REPORTED.has(ward)) {
    REPORTED.add(ward)
    report("WARDIC_RUN_WITHOUT_SUBJECT", RUN_BEFORE_ATTACH)
  }
  return undefined
}

/** Whether `segment` is a step that moves something: `[subject, …]`, where a function Segment starts with its callback. */
const movesSomething = (segment: unknown): segment is ReadonlyArray<unknown> => Arr.isArray(segment) && !Predicate.isFunction(segment[0])

/** The Stage a sequence's run is on: its first attached ward's. Each of its steps' subjects is a ward, or refused. */
const sequenceStageOf = (sequence: ReadonlyArray<unknown>): AttachStage | undefined =>
  Arr.reduce(Arr.map(Arr.filter(sequence, movesSomething), (segment) => runStageOf(wardGiven(segment[0]))), undefined as AttachStage | undefined, (found, stage) =>
    UndefinedOr.match(found, { onUndefined: () => stage, onDefined: identity }),
  )

/**
 * `animate(ward, target, options?)` in a scene (Q8): the ward's Subject to `target`, on its Stage, as the
 * Stage's own `animate` takes a ward; `animate(sequence, options?)`, each step a ward. A ward that isn't
 * attached starts nothing (Q1), and anything that isn't a ward is refused.
 */
export const sceneAnimate = ((first: unknown, second?: unknown, third?: unknown): WardicPlaybackControls => {
  if (isSequence(first)) {
    const stage = sequenceStageOf(first)
    if (Predicate.isUndefined(stage)) return finishedControls()
    return (animateOf(stage) as unknown as (sequence: unknown, options: unknown) => WardicPlaybackControls)(first, second)
  }
  const stage = runStageOf(wardGiven(first))
  if (Predicate.isUndefined(stage)) return finishedControls()
  return (animateOf(stage) as unknown as (subject: unknown, target: unknown, options: unknown) => WardicPlaybackControls)(first, second, third)
}) as SceneAnimateOf
