/**
 * The hooks over a Stage (probe: hooks-first): `createWard`, `createWards` and `createPresence` whose
 * wards are a Stage's, on its Subjects, where the page's are on elements. What says the hooks aren't
 * the DOM's alone: a second Environment gets the same hooks by handing them the thing that makes its
 * wards. Nothing here is the page's: no element, no style, no Feature, no server render.
 *
 *     const { createWard, createWards } = stageHooksOf(stage)
 *     const crate = createWard(mesh, lift, { animate: { x: 2 } })
 *
 * - **What carries over as it is:** runes and how they join, `show` with its exit and `mounted()`,
 *   `enter: false`, a list's rows kept until their exit lands, and one value at a time.
 * - **A function rune** (`createRune((ward) => config)`) is called with a Stage's ward, whose `drag`
 *   has `onSample` and `onPress` alone (the Stage round's Q14).
 * - **Its ward is a type of its own** ({@link StageHookWard}): the reads of the gestures a scene's
 *   Subject has, its own state, and its exits told beside its Stage's events.
 * - **A Subject is a rune's `subject`,** or given first. A row's is a function of the row, since each
 *   item has its own: `createWards(list, (row) => ({ subject: row.item.mesh }), config)`.
 * - **What doesn't:** `follow` (a Stage's variants pass down its scene's graph, and its ward takes no
 *   parent), `pop` and hiding (the page's CSS), and `props`
 *   (a Subject is its app's own object, with no markup to spread into: a rune's `ref` sets what it
 *   sets on one).
 * - **Its types say which:** a Stage's rune is the keys of Wardic's its ward carries, its drag and its
 *   Subject ({@link StageRune}). A rune written for the page fits when every key it has is one of
 *   those; a key that isn't, a focus's or a view's or one of the page's own, is an error where the
 *   rune is given, as most are errors already when the ward is made.
 * - **A target names what its Subject takes.** Its values are its Environment's, by their names,
 *   each with what it takes: a material's `roughness`, a light's `intensity`, and no element's
 *   `width`. An Environment's package says what each Subject takes (`StageTargetValues`, in the
 *   Stage's own types) and every name at once (`StageValues`). A ward given its Subject is checked
 *   by that Subject's own ({@link SubjectValues}): one that may be either of two kinds takes what
 *   both do, and one no Environment says anything of takes any name. A rune written alone may name
 *   what any Stage's Subject takes, and is checked again by the ward it's given to. An editor
 *   offers a ward's Subject's own names inside a target; in what a function of a row gives, every
 *   Stage's, though a name its row's Subject hasn't is still an error there.
 * - **A presence takes runes here, not a ward.** A Stage's ward moves its Subject from the moment it's
 *   made, with no element to wait to be given, so one made only to be a pattern would move it too.
 * - **A rune's `ref` is handed its Subject** while that's on show (`refs.ts`), as on the page: at
 *   once, the ward having it from the start, and again for each one an accessor gives.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constUndefined, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, createSignal, DEV, getOwner, onCleanup, untrack } from "solid-js"
import type * as Drag from "@wardic/core/Drag"
import type * as Config from "@wardic/core/unstable/Config"
import {
  isSequence,
  type WardicAnimateOptions,
  type WardicFunctionSegment,
  type WardicPlaybackControls,
  type WardicSegmentOptions,
  type WardicSegmentTarget,
  type WardicSequenceLabel,
  type WardicSequenceOptions,
} from "@wardic/core/unstable/Imperative"
import type { Stage, StageDragConfig, StageEvent, StageEvents, StageSubject, StageSubjectOf, StageTargetValues, StageValues, StageWard, StageWardConfig } from "../stage.ts"
import { lifecycleOf, type Ward } from "../ward.tsx"
import { GRIPS, markLeaving } from "../stage-ward.tsx"
import type { Lifecycle } from "../lifecycle.ts"
import type { Drags } from "./drag.ts"
import { report } from "../diagnostics.ts"
import { type FrameEffectOf, stageFrameEffect } from "../frame-effect.tsx"
import type { WardReads } from "./reads.ts"
import {
  type ApiFor,
  type CarriedRune,
  createRune,
  createRuneWith,
  type DragsGiven,
  fixedRunes,
  type FitRune,
  functionOf,
  type FunctionRuneFor,
  type GivenRune,
  isFunctionRune,
  joined,
  type MadeRune,
  type Rune,
  type RuneConfig,
  type RuneRef,
  type RunesGiven,
  type RunesTaken,
  type RuneWard,
  type RuneWith,
  type TransitionKey,
  type WardicKeys,
} from "./rune.ts"
import { attending, runeRefsOf } from "./refs.ts"
import { type ExitEvent, type ExitEvents, type HookWardOf, showing, type ShowState, showState, tellingExits, type WardMaker, withMounted } from "./ward.ts"
import { hookWardsOf, oneAtATime, type Row, type RowDragsGiven, type RowRune, type RowRunesGiven, type StagePresenceSource, type WardsSource, type WardsValue } from "./wards.ts"

/** What of a Stage its hooks need: what makes its wards, and what tells a Subject from a rune. */
export type HookStage = Pick<Stage, "ward" | "isSubject">

/**
 * Wardic's keys a Stage's ward carries: all but a focus's and a view's, which no scene tells of, and
 * `follow` with `followers`, since a scene's variants pass down its graph. With a Stage's own they're
 * the keys its ward takes (`stage-ward.tsx`'s), and the three the hooks read for it: `exit`, `show`
 * and `enter`.
 */
type CarriedKey = Exclude<keyof WardicKeys, "whileFocus" | "whileFocusWithin" | "whileInView" | "follow" | "followers">

/**
 * A Stage's own keys, beside Wardic's: a scene's drag and how that's set, in the page's place, with
 * what its Environment adds to them (`@wardic/three/solid`'s `dragPlane`), and its Subject.
 */
export interface StageKeys extends Pick<StageWardConfig, keyof StageDragConfig> {
  /** The Subject it moves, or an accessor of it: a mesh, an object, what its Environment draws. */
  readonly subject?: StageSubject | Accessor<StageSubject | undefined> | undefined
  /** What this rune does to its Subject beside moving it (`RuneRef`): on a Stage, what its Environment draws. */
  readonly ref?: RuneRef<StageSubject> | undefined
}

/** Each of a union's members, as one: `{ a } | { b }` as `{ a } & { b }`. */
type Intersected<U> = (U extends unknown ? (each: U) => void : never) extends (all: infer I) => void ? I : never

/** Any name at all: the values of a Subject nothing says anything of. */
type AnyValues = Readonly<Record<string, unknown>>

/** What the Environments say one kind of Subject takes in a target, as one (`StageTargetValues`). */
type Declared<S> = [keyof StageTargetValues<S>] extends [never] ? {} : Intersected<StageTargetValues<S>[keyof StageTargetValues<S>]>

/** One kind of Subject's values: what's said of it, and any name where nothing is. */
type KindValues<S> = [keyof Declared<S>] extends [never] ? AnyValues : Declared<S>

/** Each kind's values, of a Subject that may be one of several. */
type EachKind<S> = S extends unknown ? KindValues<S> : never

/** What each kind takes for one name, each held apart: a kind's own choice of two isn't taken apart with the kinds'. */
type HeldFor<S, Name extends PropertyKey> = S extends unknown ? readonly [KindValues<S>[Name & keyof KindValues<S>]] : never

/**
 * What a Stage's Subject `S` takes in a target, by name: what its Environment says of it. Given a
 * Subject that may be one of several kinds, only the names every kind takes, each with only what
 * every kind takes for it: a ward moves whichever it's handed. Any name where no Environment says
 * anything of it.
 */
export type SubjectValues<S, Name extends PropertyKey = keyof EachKind<S>> = {
  readonly [N in Name]: Intersected<HeldFor<S, N>> extends infer Every ? Every[0 & keyof Every] : never
}

/**
 * Every name some Stage's Subject takes, each with what it takes (`StageValues`): what a rune
 * written with no Subject may name. Any name where no Environment has said.
 */
export type EveryStageValue = [keyof StageValues] extends [never] ? AnyValues : StageValues

/** A value, or an accessor of it: how a ward's config gives each key. */
type OrAccessor<T> = T | Accessor<T>

/** A target's values over `V`, what each name takes: each a value or its Keyframes. */
type TargetValues<V> = { readonly [K in keyof V]?: V[K] | Config.WardicKeyframes<Exclude<V[K], undefined>> }

/** An entry under any name: a transition's, for a Subject that takes any name. What's under one is checked where it's written (`rune.ts`'s `CheckedTransition`). */
type AnyEntry = { readonly [name: string]: unknown }

/**
 * A transition with an entry for each of `V`'s names, and `default`. Not for a name that's one of a
 * transition's own keys: an inertia has a `power`, as a three.js light has, and in a transition
 * it's the inertia's. Where `V` is any name, any entry: typed as one for every name, it was one
 * for a transition's own keys too.
 */
type TransitionOver<V> = string extends keyof V
  ? Config.WardicTransitionWith<{ readonly default?: Config.WardicValueTransition }> & AnyEntry
  : Config.WardicTransitionWith<Config.WardicValueEntries<Exclude<keyof V & string, TransitionKey>>>

/** A target on a Stage, over the values `V`: each under its name, the transition it runs on, and its Transition end. */
export type StageTarget<V> = TargetValues<V> & {
  readonly transition?: (TransitionOver<V> & Config.WardicInherit) | undefined
  readonly transitionEnd?: { readonly [K in keyof V]?: V[K] } | undefined
}

/**
 * One variant on a Stage: a target, or a function of `custom` that gives one, or another's name. As
 * core's `WardicVariantResolver`, over a Stage's values.
 */
// `custom` is `any` as core's and Motion's is: a resolver declares its own (`(angle: number) => …`).
export type StageVariant<V> = StageTarget<V> | ((custom: any, current: Readonly<Record<string, number | string>>, velocity: Readonly<Record<string, number>>) => StageTarget<V> | string)

/** A target, or the name of a variant, or a list of them. */
type TargetOrNames<V> = StageTarget<V> | Config.WardicVariantLabels

/**
 * Wardic's keys that name values, as a Stage's ward takes them: each target's names are its
 * Subject's, `V`, where the page's are an element's.
 */
interface StageValued<V> {
  readonly initial?: OrAccessor<TargetOrNames<V> | false | undefined> | undefined
  readonly animate?: OrAccessor<TargetOrNames<V> | Config.WardicAnimationControls | undefined> | undefined
  readonly exit?: OrAccessor<TargetOrNames<V> | undefined> | undefined
  readonly whileHover?: OrAccessor<TargetOrNames<V> | undefined> | undefined
  readonly whileTap?: OrAccessor<TargetOrNames<V> | undefined> | undefined
  readonly whileDrag?: OrAccessor<TargetOrNames<V> | undefined> | undefined
  readonly transition?: OrAccessor<TransitionOver<V> | undefined> | undefined
  readonly variants?: Readonly<Record<string, StageVariant<V>>> | undefined
}

/**
 * A rune's config on a Stage, over the values `V` its Subject takes: the keys of Wardic's its ward
 * carries, those that name values typed by `V`, and a Stage's own.
 */
export interface StageRuneWith<V> extends StageValued<V>, Pick<WardicKeys, Exclude<CarriedKey, keyof StageValued<unknown>>>, StageKeys {}

/** A rune's config on a Stage, written with no Subject: it may name what any Stage's Subject takes. */
export type StageRune = StageRuneWith<EveryStageValue>

/**
 * What a Stage function rune's ward hears of its drag (the Stage round's Q14): the two of the page's
 * `ward.drag` a scene's Subject has. A Subject in a scene takes no keys or focus, and has no layout box.
 */
export interface StageWardDrag {
  /** Each sample of the ward's drag, its Stage's (`stageDrag`), as the drag delivers it. Until the owner it's made under ends. */
  readonly onSample: (listener: (sample: Drag.Sample) => void) => void
  /** A press on its Subject, its primary pointer's down, through the scene's raycast. Until the owner it's made under ends. */
  readonly onPress: (listener: () => void) => void
}

/**
 * A Stage function rune's ward (the Stage round's Q14): the ward it's given to, read as it is wherever it's
 * read where it's followed (a target's accessor, a memo, an effect, a listener), and its `drag`. It's made
 * of its runes once they've given their config, so a read as the rune is called, in its body, is an error.
 */
export type StageRuneWard<S = StageSubject> = StageHookWard<S> & { readonly drag: StageWardDrag }

/** What a ward on a Stage takes, over the values `V` its Subject does: a Stage's rune, and a function rune (Q14). */
interface OnAStageWith<V extends object, EveryName extends PropertyKey> extends RunesTaken {
  readonly config: StageRuneWith<V>
  readonly whose: "a ward on a Stage"
  readonly functionRune: true
  readonly values: V
  readonly everyName: EveryName
}

/** What a ward on a Stage takes where its Subject isn't known: a rune written alone, checked by every Stage's values. */
export type OnAStage = OnAStageWith<EveryStageValue, never>

/** Every Stage value's name, for telling one a Subject hasn't from one no Stage has; none where any name goes. */
type EveryStageName = string extends keyof EveryStageValue ? never : keyof EveryStageValue

/** What a ward on a Stage takes where its Subject is `S`: its runes checked by what `S` takes. */
export type OnAStageOf<S> = OnAStageWith<SubjectValues<S>, EveryStageName>

/**
 * `createRune(config)` on a Stage: a rune of a Stage's keys, checked where it's written, its type the
 * keys it has. `createRune((ward) => config)` (the Stage round's Q14): a function rune, given its ward,
 * a {@link StageRuneWard}, its config checked as one written alone is.
 */
export interface StageRuneOf {
  <G extends object>(make: (ward: StageRuneWard) => GivenRune<G, OnAStage>): FunctionRuneFor<G, OnAStage["whose"]>
  // Last, since past one overload TypeScript reports only the last one's error: a misspelt key names its key.
  <P extends object>(config: GivenRune<P, OnAStage>): MadeRune<P, OnAStage>
}

/** The page's own, a config fixed once made and a function kept to be called: only its type is a Stage's. */
const stageRune = createRune as unknown as StageRuneOf

/**
 * `createRuneWith(rune, api)` on a Stage (the rune-with grill's Q14): a rune of a Stage's keys, checked where
 * it's written, carrying an API, its members named like none of a Stage's rune keys. A config alone, as yet.
 */
export type StageRuneWithApiOf = <P extends object, A extends object>(rune: GivenRune<P, OnAStage>, api: ApiFor<A, OnAStage>) => RuneWith<MadeRune<P, OnAStage>, A> & CarriedRune

/** The page's own: only its type is a Stage's. */
const stageRuneWithApi = createRuneWith as unknown as StageRuneWithApiOf

/**
 * What a Stage's ward is given first: its Subject as it is, else a rune. Not an accessor of its
 * Subject, which is a rune's `subject`: a Stage tells a Subject from a rune (`isSubject`), and a
 * function is neither to it.
 */
type SubjectOrFit<X, Taken extends RunesTaken> = X extends StageSubject ? X : FitRune<X, Taken>

/** The Subject a rune gives as its `subject`: itself, or what an accessor of it gives. None for a rune with no `subject`. */
type SubjectIn<X> = X extends { readonly subject: infer Given } ? NonNullable<StageSubjectOf<Given>> : never

/** The Subject a ward is given: first, as it is; else as one of its runes' `subject`. */
type SubjectGiven<A extends ReadonlyArray<unknown>> = A extends readonly [infer First, ...ReadonlyArray<unknown>]
  ? First extends StageSubject
    ? First
    : { readonly [I in keyof A]: SubjectIn<A[I]> }[number]
  : never

/** What a ward on a Stage takes, given its Subject: that Subject's values, and every Stage's where it has none in its types. */
type TakenBy<Subject> = [Subject] extends [never] ? OnAStage : OnAStageOf<Subject>

/** A ward's Subject, as its type reads it: the one it's given, or any Stage's where nothing says. */
type WardSubject<Subject> = [Subject] extends [never] ? StageSubject : Subject

/** An event a Stage's hook ward tells: its Stage's, and the exits of one a hook shows. */
export type StageHookEvent = StageEvent | ExitEvent

/** Each {@link StageHookEvent}'s info. */
export type StageHookEvents = StageEvents & ExitEvents

/**
 * A ward the Stage's hooks made (the Stage round's Q9): a Stage's ward on its Subject `S`, with the
 * reads of the gestures a Subject in a scene has, and what a hook that shows it tells.
 *
 * - **Its reads:** `hovering`, `pressing`, `dragging` and `animating`, as on the page. A scene's
 *   Subject takes no focus and has no viewport, so it has no `focusing` or `viewing`.
 * - **Its own state:** `mounted`, `shown` and `exiting`, as a page's ward has them.
 * - **Its events:** its Stage's, by `next`, `each` and `when`, and `exitStart` and `exitComplete` for
 *   one a hook shows (`show`, a list's row, a presence's value).
 */
export interface StageHookWard<S = StageSubject> extends Omit<StageWard<StageWardConfig, S>, "next" | "each" | "when" | "on">, Pick<WardReads, "hovering" | "pressing" | "dragging" | "animating"> {
  /** Whether its Subject is on show: true while it's shown, and until its exit has landed. Always true for a ward with no `show`. */
  readonly mounted: Accessor<boolean>
  /** Whether it's shown: its `show`, false from the moment it starts to leave. Always true for a ward with no `show`. */
  readonly shown: Accessor<boolean>
  /** Whether it's leaving: from the moment it starts to leave until it has gone, or is shown again. */
  readonly exiting: Accessor<boolean>
  /** The next `name`: its Stage's event, or its exit's. */
  readonly next: <E extends StageHookEvent>(name: E) => Promise<StageHookEvents[E]>
  /** Every `name` from now on, for a `for await`. */
  readonly each: <E extends StageHookEvent>(name: E) => AsyncIterable<StageHookEvents[E]>
  /** Every `name` but its exits, as a memo for an effect: an effect over an exit ends with its component, which a leave outlasts. */
  readonly when: <E extends StageEvent>(name: E) => Accessor<StageEvents[E]>
  /** Every `name` from the call on, to `fn` as it's told, its exits too: wherever the ward is, until the stop it returns. */
  readonly on: <E extends StageHookEvent>(name: E, fn: (value: StageHookEvents[E]) => void) => () => void
}

/** One row's ward: a Stage's list's, or its presence's value's. */
export type StageRowWard<T, S = StageSubject> = StageHookWard<S> & Row<T>

/**
 * `createWard(subject, ...runes)` on a Stage: its Subject first, or as a rune's `subject`, so it's
 * given one thing at least. One signature for both, so an error is the rune's own: with one overload
 * for each, the checker told only the last one's, which blamed the Subject for a rune's key.
 *
 * What's given first is a type of its own, apart from the runes after it: an editor asked what a
 * target may name knows the Subject by then, and offers that Subject's values. With the Subject and
 * its runes one list, the list wasn't known until the rune being written was, and every Stage's
 * values were offered for any Subject.
 */
export type StageWardOf = <First extends object, Rest extends ReadonlyArray<object>>(
  first: SubjectOrFit<First, TakenBy<SubjectGiven<readonly [First, ...Rest]>>>,
  ...runes: RunesGiven<Rest, TakenBy<SubjectGiven<readonly [First, ...Rest]>>>
) => StageHookWard<WardSubject<SubjectGiven<readonly [First, ...Rest]>>> & DragsGiven<readonly [First, ...Rest]>

/**
 * The Subject a list's rows are given: a rune's own `subject`, or the one in what a function of the
 * row gives. None where neither says, and the rows take what any Stage's Subject does.
 */
type RowSubject<A extends ReadonlyArray<unknown>> = { readonly [I in keyof A]: A[I] extends (...args: never) => infer Gives ? SubjectIn<Gives> : SubjectIn<A[I]> }[number]

/**
 * `createWards(list, ...runes)` on a Stage: its rows' runes checked as its ward's are, key by key,
 * and the values they name by their rows' Subject.
 */
export type StageWardsOf = <T, A extends ReadonlyArray<unknown>>(
  source: Accessor<ReadonlyArray<T>> | WardsSource<T> | WardsValue<T>,
  ...runes: RowRunesGiven<T, A, TakenBy<RowSubject<A>>>
) => Accessor<ReadonlyArray<StageRowWard<T, WardSubject<RowSubject<A>>> & RowDragsGiven<A>>>

/**
 * `createPresence(value, ...runes)` on a Stage: the ward of the value there, the one leaving until it
 * has gone. Its runes are a row's, checked as a list's are.
 */
export type StagePresenceOf = <T, A extends ReadonlyArray<unknown>>(
  source: Accessor<T> | StagePresenceSource<T>,
  ...runes: RowRunesGiven<NonNullable<T>, A, TakenBy<RowSubject<A>>>
) => Accessor<(StageRowWard<NonNullable<T>, WardSubject<RowSubject<A>>> & RowDragsGiven<A>) | undefined>

/**
 * A Segment of a sequence on a Stage (the Stage round's Q12): `[subject, target, options?]`, its subject a
 * Subject, a list of them, or a Stage's hook ward, its Subject as the sequence starts.
 */
export type StageSubjectSegment = readonly [subject: object, target: WardicSegmentTarget] | readonly [subject: object, target: WardicSegmentTarget, options: WardicSegmentOptions]

/** A sequence on a Stage: labels, function Segments, and Segments of its Subjects or its hook wards, played as the page's are. */
export type StageSequence = ReadonlyArray<WardicSequenceLabel | WardicFunctionSegment | StageSubjectSegment>

/**
 * The Stage's `animate` (the Stage round's Q12): `animate(subject, target, options?)` animates a Subject,
 * a list of them, or a hook ward's Subject, to a target checked by that Subject's values;
 * `animate(sequence, options?)` plays a sequence, a ward a Segment's subject too. Either returns its
 * playback controls. As the page's `animate(ward, …)`: a run reads a ward's Subject as it starts, and
 * holds the keys it moves until the ward's own target for them changes; a ward that's leaving, or has no
 * Subject on show, starts nothing, its controls resolving at once.
 */
export interface StageAnimateOf {
  (sequence: StageSequence, options?: WardicSequenceOptions): WardicPlaybackControls
  // Last, since past one overload TypeScript reports only the last one's error: a misspelt key names its key.
  <S extends object>(subject: S | StageHookWard<S> | ReadonlyArray<S>, target: StageTarget<SubjectValues<S>>, options?: WardicAnimateOptions): WardicPlaybackControls
}

/** The keys a Stage's ward doesn't take, which the hooks read for it: where a `show` ward leaves to. */
const OMITTED: ReadonlySet<string> = new Set(["exit"])

const NO_SUBJECT = "createWard on a Stage: give it its Subject, first (`createWard(mesh, …)`) or as a rune's `subject`."
const NO_FOLLOW = "createWard on a Stage: `follow` isn't carried there. A Stage's variants pass down its scene's graph, to the ward nearest above a Subject."
const NOT_MADE_YET =
  "createWard on a Stage: a function rune read its ward as it was called, before the ward was made of its runes. Read it where it's followed: in a target's accessor, a memo, an effect, or its `drag`'s listeners."
const NO_PROPS = "createWard on a Stage: `props` isn't carried there. A Stage's Subject is its app's own object, with nothing to spread into: a rune sets what it sets on one in its `ref`."
const NO_TAG = "createWard on a Stage: `tag` isn't carried there. It names the element a page's ward is spread on, and a Stage's Subject is no element."

/**
 * A Stage ward's Subject while it's on show, followed: the one it was given, or what its accessor
 * gives now, and none once its exit has landed. What its runes' `ref`s go by (`refs.ts`). A Subject
 * is told from an accessor of one as the Stage's ward tells them, a function being an accessor.
 */
export const subjectOnShow =
  (given: unknown, state: ShowState) =>
  (): object | undefined => {
    if (!state.mounted()) return undefined
    if (Predicate.isFunction(given)) return (given as Accessor<object | undefined>)()
    return given as object
  }

/** What a Stage function rune's ward stands in front of: nothing of its own. */
const STAND_IN = Object.freeze({})

/**
 * What a Stage function rune's ward reads while that ward is being made of its runes (Q14), as its setup
 * reads a target's accessor: its gestures' reads at rest, and whether it's shown, from its `show`. Each
 * read follows `ready`, so what read it reads again once the ward is made, and follows the ward's own.
 */
const earlyReadsOf = (state: ShowState, ready: Accessor<boolean>): Readonly<Record<PropertyKey, () => boolean>> => {
  const atRest = (): boolean => {
    ready()
    return false
  }
  return {
    hovering: atRest,
    pressing: atRest,
    dragging: atRest,
    animating: atRest,
    mounted: () => state.mounted(),
    shown: () => state.shown(),
    // Its mounted read only once it's hidden, so a shown ward's `exiting` doesn't track it.
    exiting: () => {
      if (state.shown()) return false
      return state.mounted()
    },
  }
}

/**
 * A Stage function rune's ward (Q14): its `drag` its own, and every other member the finished ward's, as
 * it's read, a function bound to it. Before that ward is made, its reads are `early`'s; anything else
 * read then, as the rune is called, is an error.
 */
const stageRuneWardOf = (finished: () => object | undefined, drag: StageWardDrag, early: Readonly<Record<PropertyKey, () => boolean>>): StageRuneWard =>
  new Proxy(STAND_IN, {
    get: (_, key) => {
      if (key === "drag") return drag
      const to = finished()
      if (Predicate.isUndefined(to)) {
        if (Predicate.hasProperty(early, key)) return early[key]
        throw new Error(NOT_MADE_YET)
      }
      const value: unknown = Reflect.get(to, key, to)
      if (Predicate.isFunction(value)) return value.bind(to)
      return value
    },
    has: (_, key) => {
      if (key === "drag") return true
      return UndefinedOr.match(finished(), { onUndefined: () => Predicate.hasProperty(early, key), onDefined: (to) => Reflect.has(to, key) })
    },
  }) as unknown as StageRuneWard

/**
 * A Stage function rune's `ward.drag` (Q14), and where its listeners start: on the finished ward's
 * lifecycle, once `attach` is handed it, a listener given before then waiting for it. Each ends with the
 * owner it's given under (the behaviour-runes grill's Q18): its drag's samples (`listenSamples`), and the
 * presses on its Subject (`pressStart`, whose listening starts the ward's press recognizer).
 */
const stageDragOf = (): { readonly api: StageWardDrag; readonly attach: (lifecycle: Lifecycle | undefined) => void } => {
  let lifecycle: Lifecycle | undefined
  const waiting: Array<(on: Lifecycle) => void> = []
  const listening = (start: (on: Lifecycle) => () => void): void => {
    let stop: (() => void) | undefined
    let ended = false
    if (Predicate.isNotNull(getOwner())) {
      onCleanup(() => {
        ended = true
        UndefinedOr.map(stop, (then) => then())
      })
    }
    const begin = (on: Lifecycle): void => {
      if (!ended) stop = start(on)
    }
    UndefinedOr.match(lifecycle, { onUndefined: () => void waiting.push(begin), onDefined: begin })
  }
  return {
    api: {
      onSample: (listener) => listening((on) => on.listenSamples(listener)),
      onPress: (listener) => listening((on) => on.listen("pressStart", { next: () => listener(), error: constVoid })),
    },
    attach: (given) => {
      lifecycle = given
      UndefinedOr.map(given, (on) => Iter.forEach(waiting.splice(0), (begin) => begin(on)))
    },
  }
}

/** A ward's runes with its function runes called, and what they need once it's made. */
interface CalledRunes {
  readonly runes: ReadonlyArray<RuneConfig>
  /** Hands the function runes' stand-in the finished ward, `hooked`, and starts their `drag`'s listeners on `ward`'s lifecycle. */
  readonly finish: (ward: Ward, hooked: Ward) => void
}

/** A ward with no function rune: its runes as they are, and nothing to finish. */
const uncalled = (fixed: ReadonlyArray<Rune>): CalledRunes => ({ runes: fixed as ReadonlyArray<RuneConfig>, finish: constVoid })

/**
 * A ward's function runes (Q14), called before the ward is made of its runes, with a stand-in for it:
 * each one's config fixed as a written one is, its `drag`'s listeners started once the ward is made.
 * With none, its runes as they are.
 */
const calledRunes = (fixed: ReadonlyArray<Rune>, state: ShowState): CalledRunes => {
  if (Bool.not(Arr.some(fixed, isFunctionRune))) return uncalled(fixed)
  const site = stageDragOf()
  let finished: Ward | undefined
  // Written once the ward is made, in the component that makes it (`ownedWrite`).
  const [ready, readyNow] = createSignal(false, { ownedWrite: true })
  // eslint-disable-next-line solid/reactivity -- the accessor itself is handed on, read by the early reads where their target's memo tracks them
  const given = stageRuneWardOf(() => finished, site.api, earlyReadsOf(state, ready))
  const runes = Arr.map(fixed, (each): RuneConfig => {
    if (!isFunctionRune(each)) return each
    return fixedRunes([functionOf(each)(given as unknown as RuneWard)])[0] as RuneConfig
  })
  return {
    runes,
    finish: (ward, hooked) => {
      finished = hooked
      readyNow(true)
      site.attach(lifecycleOf(ward))
    },
  }
}

/**
 * A ward's runes joined as a Stage's ward takes them: `show`'s wiring without the page's half, a Stage's
 * Subject having no style to hide by, and what a Stage doesn't carry refused. Shared with the ward made
 * before its Stage (`scene.ts`).
 */
export const joinedOnStage = (runes: ReadonlyArray<RuneConfig>, state: ShowState): ReturnType<typeof joined> => {
  const made = joined(
    runes,
    (all) => {
      const wiring = showing(state)(all)
      if (Predicate.isUndefined(wiring)) return undefined
      return { animate: wiring.animate }
    },
    OMITTED,
  )
  if (Predicate.isNotUndefined(made.follow)) throw new Error(NO_FOLLOW)
  if (made.has("props")) throw new Error(NO_PROPS)
  if (made.has("tag")) throw new Error(NO_TAG)
  // Whether it's leaving, read by its spine as each target is run (#1108): here, so a ward made before its
  // Stage carries it as a Stage's own does.
  if (Predicate.isNotUndefined(made.show)) markLeaving(made.config, () => state.leaving())
  return made
}

/** `createWard(...runes)` over `stage`'s own ward, a rune's `subject` its Subject. */
const stageWardOf =
  (stage: HookStage): WardMaker =>
  (...written) => {
    // Each rune fixed as the ward is made of it, as the page's are.
    const fixed = fixedRunes(written) as ReadonlyArray<Rune>
    const state = showState()
    const called = calledRunes(fixed, state)
    const runes = called.runes
    const made = joinedOnStage(runes, state)
    const subject = made.own("subject")
    if (Predicate.isUndefined(subject)) throw new Error(NO_SUBJECT)
    const ward = stage.ward(subject, made.config as StageWardConfig) as unknown as Ward
    if (Predicate.isNotUndefined(made.show)) {
      createEffect(ward.when("settled"), state.landed)
      // Its exits, told as a page's ward tells them (the Stage round's Q9): a list's rows and a
      // presence's values are shown by a `show` of their own, so theirs are told here too.
      tellingExits(ward, state)
    }
    // Each rune's `ref`, handed its Subject while that's on show, and the Stage's `animate` too (Q12).
    const onShow = subjectOnShow(subject, state)
    attending(runeRefsOf(runes), onShow)
    const hooked = Object.defineProperty(withMounted(ward, state.mounted, state.shown), ON_SHOW, { value: onShow })
    // Its function runes' stand-in reads it from now, what read it early reads again, and their `drag`'s
    // listeners start on its lifecycle.
    called.finish(ward, hooked)
    return hooked
  }

/** Where a Stage's hook ward keeps its Subject while that's on show: what the Stage's `animate` takes the ward for (the Stage round's Q12). */
export const ON_SHOW: unique symbol = Symbol("wardic.onShow")

/** A hook ward, with where it keeps its Subject while that's on show. */
type OnShowWard = StageHookWard & { readonly [ON_SHOW]: Accessor<object | undefined> }

const RUN_WITHOUT_SUBJECT =
  "stage.animate: the ward has no Subject to animate: its accessor gives none yet, or its `show` hides it and its exit has landed, so the run starts nothing and resolves at once. Start the run once it has one: from an event on it, or from an effect over what shows it."

/** The wards a run was given with no Subject, reported once each, as the page's are (the 3.0 bar's Q8). */
// Module state, as the page's: each ward held weakly, so one report a ward however many Stages run it.
const REPORTED = new WeakSet<object>()

/**
 * The Subjects `given` stands for as a run starts, a hook ward's (Q12, as the page's Q4, Q5 and Q8): its
 * Subject while that's on show, none while it's leaving, and none while it has none on show, reported once
 * for it. `undefined` for anything that isn't a hook ward, which the Stage's `animate` reads as it reads any.
 */
const wardSubjectsOf = (given: unknown): ReadonlyArray<object> | undefined => {
  if (!Predicate.hasProperty(given, ON_SHOW)) return undefined
  const ward = given as OnShowWard
  return untrack((): ReadonlyArray<object> => {
    if (ward.exiting()) return []
    const subject = ward[ON_SHOW]()
    if (Predicate.isNotUndefined(subject)) return [subject]
    if (!REPORTED.has(ward)) {
      REPORTED.add(ward)
      report("WARDIC_RUN_WITHOUT_SUBJECT", RUN_WITHOUT_SUBJECT)
    }
    return []
  })
}

/** A sequence's step with a hook ward for its subject, given its Subjects in the ward's place; any other as it is. */
const segmentOf = (segment: unknown): unknown => {
  if (!Arr.isArray(segment)) return segment
  return UndefinedOr.match(wardSubjectsOf(segment[0]), { onUndefined: (): ReadonlyArray<unknown> => segment, onDefined: (subjects) => Arr.prepend(Arr.drop(segment, 1), subjects) })
}

/**
 * `stage`'s `animate` (Q12): its Environment's own, given a hook ward's Subjects in the ward's place, as a
 * subject and as a Segment's. Its Environment's is read once, as the member is made, so the member may
 * take its place on the Stage.
 */
export const animateOf = (stage: Pick<Stage, "animate">): StageAnimateOf => {
  const own = stage.animate as unknown as (first: unknown, second?: unknown, third?: unknown) => WardicPlaybackControls
  return ((first: unknown, second?: unknown, third?: unknown): WardicPlaybackControls => {
    if (isSequence(first)) return own(Arr.map(first, segmentOf), second)
    return own(UndefinedOr.match(wardSubjectsOf(first), { onUndefined: () => first, onDefined: identity }), second, third)
  }) as StageAnimateOf
}

/**
 * The members every Stage has (the Stage round's Q10, Q12, Q19): its own `createWard`, `createFrameEffect`
 * and `animate`, plain functions that make what they make under their caller's owner, so one taken off
 * its Stage works.
 */
export interface StageMembers {
  readonly createWard: StageWardOf
  readonly createFrameEffect: FrameEffectOf
  readonly animate: StageAnimateOf
}

/** The members a Stage's lists feature brings (the Stage round's Q19): its own `createWards` and `createPresence`. */
export interface StageListMembers {
  readonly createWards: StageWardsOf
  readonly createPresence: StagePresenceOf
}

/** The page's maker's type over `stage`'s wards, so the list's own helpers take it: what it makes is a Stage's hook ward, which each hook says by its own type. */
const rawOf = (stage: HookStage): HookWardOf => stageWardOf(stage) as HookWardOf

/** `stage`'s `createWard`: its Subject first, as `ward(subject, config)` takes it, read as the rune that gives it. */
const createWardOf = (stage: HookStage): StageWardOf => {
  const raw = rawOf(stage)
  // What's given after its Subject are runes, a Stage's by their types, and joined as every rune is, by their keys.
  return ((...given: ReadonlyArray<object>) => {
    const [first, ...rest] = given
    const runes = rest as ReadonlyArray<Rune>
    if (stage.isSubject(first)) return raw({ subject: first }, ...runes)
    return raw(first as Rune, ...runes)
  }) as unknown as StageWardOf
}

/** The members every Stage has, over `stage`: what an Environment's Stage gives as its own. */
export const stageMembersOf = (stage: HookStage & Pick<Stage, "frameEffects" | "animate">): StageMembers => ({
  createWard: createWardOf(stage),
  createFrameEffect: stageFrameEffect(stage),
  animate: animateOf(stage),
})

/** A Stage's lists, over `stage`: what its lists feature gives. Apart from {@link stageMembersOf}, so a scene without lists carries none of their code. */
export const stageListsOf = (stage: HookStage): StageListMembers => {
  const raw = rawOf(stage)
  // Its rows' runes are a Stage's by their types too: the list's own helpers join them by their keys.
  const createPresence = (<T>(source: Accessor<T> | StagePresenceSource<T>, ...runes: ReadonlyArray<unknown>) => {
    const rows = oneAtATime(raw, source, runes as ReadonlyArray<RowRune<NonNullable<T>>>)
    return () => rows()[0]
  }) as unknown as StagePresenceOf
  // The list's own hook, its rows' runes typed by their Subject where the page's are by the page. Its
  // rows don't pop, so it measures none, and carries none of the page's measuring.
  return { createWards: hookWardsOf<OnAStage>(raw, constUndefined) as unknown as StageWardsOf, createPresence }
}

/** A Stage's grip, as a rune (the Stage round's Q15): its Subject, while that's on show, one its row's drag starts from. */
export interface StageGripRune {
  readonly ref?: RuneRef<StageSubject> | undefined
}

/**
 * `createGrip(row)` on a Stage (Q15): a rune for the grip's own ward, as the page's is. A press on its
 * Subject starts `row`'s drag, and while it's on show `row` drags from its grips alone. Its Subject is
 * `row`'s or below it in the scene's graph, so a press on it is one on `row`'s too: a child mesh, a handle.
 * Ends with the owner its ward is made under.
 *
 * @example
 * const crate = stage.createWard(mesh, { drag: "x" })
 * stage.createWard(handle, stage.createGrip(crate))
 */
export type StageGripOf = (row: StageHookWard & Drags) => StageGripRune

/** The members a Stage's drag feature brings (the Stage round's Q19): its `createGrip`. */
export interface StageGripMembers {
  readonly createGrip: StageGripOf
}

/** What development says of a Stage's grip of a ward that doesn't drag (Q15, as the page's Q14). */
const STAGE_GRIP_STILL = "stage.createGrip(row): row doesn't drag; give it `drag`, or a function rune that does."

/** What development says of a Stage's grip whose Subject isn't its row's or below it (Q15). */
const STAGE_GRIP_OUTSIDE =
  "stage.createGrip(row): this grip's Subject isn't its row's or below it: a press on it can't reach the row's drag, and while it's on show the row drags from its grips alone, so it can't be dragged. Make the grip's Subject a child of the row's."

/** The grip of a ward that doesn't drag: it drives nothing. */
const NO_STAGE_GRIP: StageGripRune = Object.freeze({})

/** Where `row` keeps its grips on show: a Stage ward given a `drag` keeps them, any other none. */
const gripsOf = (row: object): Set<object> | undefined => {
  if (!Predicate.hasProperty(row, GRIPS)) return undefined
  return row[GRIPS] as Set<object>
}

/** In development: what's said of a grip on `subject` that isn't `row`'s Subject or below it, by `stage`'s drag. */
const checkUnder = (stage: Pick<Stage, "drag">, row: object, subject: object): void =>
  UndefinedOr.map(stage.drag, (drag) => {
    const under = untrack(() => (row as OnShowWard)[ON_SHOW]())
    if (Predicate.isUndefined(under)) return
    if (Bool.not(drag.within(subject, under))) report("WARDIC_GRIP_OUTSIDE_ROW", STAGE_GRIP_OUTSIDE)
  })

/** A Stage's grips, over `stage`: what its drag feature gives. Apart from {@link stageMembersOf}, so a scene that drags nothing carries none of it. */
export const stageGripsOf = (stage: Pick<Stage, "drag">): StageGripMembers => ({
  createGrip: (row) => {
    const grips = gripsOf(row)
    if (Predicate.isUndefined(grips)) {
      if (DEV) report("WARDIC_GRIP_ROW_DOESNT_DRAG", STAGE_GRIP_STILL)
      return NO_STAGE_GRIP
    }
    return {
      ref: (subject) => {
        if (DEV) checkUnder(stage, row, subject)
        grips.add(subject)
        return () => void grips.delete(subject)
      },
    }
  },
})

/** A Stage's own `createRune`, its keys a Stage's ward takes: imported, not a member (the Stage round's Q2). */
export const createRuneOnStage: StageRuneOf = stageRune

/** A Stage's own `createRuneWith`, a rune carrying an API, checked by a Stage's keys. */
export const createRuneWithOnStage: StageRuneWithApiOf = stageRuneWithApi

/** The hooks whose wards are `stage`'s, every one at once: the probe's, for a Stage with no members of its own (`@wardic/object`'s). */
export const stageHooksOf = (
  stage: HookStage,
): {
  readonly createRune: StageRuneOf
  readonly createRuneWith: StageRuneWithApiOf
  readonly createWard: StageWardOf
} & StageListMembers => ({ createRune: stageRune, createRuneWith: stageRuneWithApi, createWard: createWardOf(stage), ...stageListsOf(stage) })
