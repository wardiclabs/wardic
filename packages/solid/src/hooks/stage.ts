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
 * - **A Subject is a rune's `subject`,** or given first. A row's is a function of the row, since each
 *   item has its own: `createWards(list, (row) => ({ subject: row.item.mesh }), config)`.
 * - **What doesn't:** `follow` (a Stage's variants pass down its scene's graph, and its ward takes no
 *   parent), `pop` and hiding (the page's CSS), and a function rune (`createRune(fn)`).
 * - **Its types say which:** a Stage's rune is the keys of Wardic's its ward carries, its drag and its
 *   Subject ({@link StageRune}). A rune written for the page fits when every key it has is one of
 *   those; a key that isn't, a focus's or a view's or one of the page's own, is an error where the
 *   rune is given, as most are errors already when the ward is made.
 * - **A presence takes runes here, not a ward.** A Stage's ward moves its Subject from the moment it's
 *   made, with no element to wait to be given, so one made only to be a pattern would move it too.
 * - **A rune's `ref` is handed its Subject** while that's on show (`refs.ts`), as on the page: at
 *   once, the ward having it from the start, and again for each one an accessor gives.
 *
 * @module
 */
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect } from "solid-js"
import type { Stage, StageDragConfig, StageSubject, StageWardConfig } from "../stage.ts"
import type { Ward } from "../ward.tsx"
import { type FitRune, type GivenRune, isFunctionRune, joined, type MadeRune, type Rune, type RuneConfig, type RuneRef, type RunesTaken, type WardicKeys } from "./rune.ts"
import { attending, runeRefsOf } from "./refs.ts"
import { type HookWard, type HookWardOf, showing, type ShowState, showState, withMounted } from "./ward.ts"
import { type HookWardsOf, hookWardsOf, oneAtATime, type RowRune, type RowRunesGiven, type RowWard, type StagePresenceSource } from "./wards.ts"

/** What of a Stage its hooks need: what makes its wards, and what tells a Subject from a rune. */
export type HookStage = Pick<Stage, "ward" | "isSubject">

/**
 * Wardic's keys a Stage's ward carries: all but a focus's and a view's, which no scene tells of, and
 * `follow` with `followers`, since a scene's variants pass down its graph. With a Stage's own they're
 * the keys its ward takes (`stage-ward.tsx`'s), and the three the hooks read for it: `exit`, `show`
 * and `enter`.
 */
type CarriedKey = Exclude<keyof WardicKeys, "whileFocus" | "whileInView" | "follow" | "followers">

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

/** A rune's config on a Stage: the keys of Wardic's its ward carries, and a Stage's own. */
export interface StageRune extends Pick<WardicKeys, CarriedKey>, StageKeys {}

/** What a function rune is told where a Stage's ward is given one, as its `createWard` throws for one. */
export type NoFunctionRune = "a function rune (`createRune(fn)`) isn't carried on a Stage"

/** What a ward on a Stage takes: a Stage's rune, and no function rune. */
export interface OnAStage extends RunesTaken {
  readonly config: StageRune
  readonly whose: "a ward on a Stage"
  readonly functionRune: NoFunctionRune
}

/**
 * `createRune(config)` on a Stage: a rune of a Stage's keys, checked where it's written, its type the
 * keys it has. It takes no function of its ward: a Stage's ward carries none.
 */
export type StageRuneOf = <P extends object>(config: GivenRune<P, OnAStage>) => MadeRune<P, OnAStage>

/** The config itself, as the page's `createRune(config)` is: only its type is a Stage's. */
const stageRune = ((config: object): object => config) as StageRuneOf

/**
 * What a Stage's ward is given first: its Subject as it is, else a rune. Not an accessor of its
 * Subject, which is a rune's `subject`: a Stage tells a Subject from a rune (`isSubject`), and a
 * function is neither to it.
 */
type SubjectOrFit<X> = X extends StageSubject ? X : FitRune<X, OnAStage>

/**
 * What a Stage's ward is given, each rune checked as a Stage's ward takes one (`FitRune`). A rune's
 * type is the keys it has, so one written for the page with a key that's only the page's is an error
 * here that names it.
 */
type StageGiven<A extends ReadonlyArray<unknown>> = { readonly [I in keyof A]: I extends "0" | 0 ? SubjectOrFit<A[I]> : FitRune<A[I], OnAStage> }

/**
 * `createWard(subject, ...runes)` on a Stage: its Subject first, or as a rune's `subject`, so it's
 * given one thing at least. One signature for both, so an error is the rune's own: with one overload
 * for each, the checker told only the last one's, which blamed the Subject for a rune's key.
 */
export type StageWardOf = <A extends readonly [object, ...ReadonlyArray<object>]>(...given: StageGiven<A>) => HookWard

/** `createWards(list, ...runes)` on a Stage: its rows' runes checked as its ward's are, key by key. */
export type StageWardsOf = HookWardsOf<OnAStage>

/**
 * `createPresence(value, ...runes)` on a Stage: the ward of the value there, the one leaving until it
 * has gone. Its runes are a row's, checked as a list's are.
 */
export type StagePresenceOf = <T, A extends ReadonlyArray<unknown>>(source: Accessor<T> | StagePresenceSource<T>, ...runes: RowRunesGiven<NonNullable<T>, A, OnAStage>) => Accessor<RowWard<NonNullable<T>> | undefined>

/** The keys a Stage's ward doesn't take, which the hooks read for it: where a `show` ward leaves to. */
const OMITTED: ReadonlySet<string> = new Set(["exit"])

const NO_SUBJECT = "createWard on a Stage: give it its Subject, first (`createWard(mesh, …)`) or as a rune's `subject`."
const NO_FOLLOW = "createWard on a Stage: `follow` isn't carried there. A Stage's variants pass down its scene's graph, to the ward nearest above a Subject."
const NO_FUNCTION_RUNE = "createWard on a Stage: a function rune (`createRune(fn)`) isn't carried there in this probe."

/**
 * A Stage ward's Subject while it's on show, followed: the one it was given, or what its accessor
 * gives now, and none once its exit has landed. What its runes' `ref`s go by (`refs.ts`). A Subject
 * is told from an accessor of one as the Stage's ward tells them, a function being an accessor.
 */
const subjectOnShow =
  (given: unknown, state: ShowState) =>
  (): object | undefined => {
    if (!state.mounted()) return undefined
    if (Predicate.isFunction(given)) return (given as Accessor<object | undefined>)()
    return given as object
  }

/** `createWard(...runes)` over `stage`'s own ward, a rune's `subject` its Subject. */
const stageWardOf =
  (stage: HookStage): HookWardOf =>
  (...runes) => {
    if (runes.some(isFunctionRune)) throw new Error(NO_FUNCTION_RUNE)
    const state = showState()
    // `show`'s wiring without the page's half: a Stage's Subject has no style to hide by.
    const made = joined(
      runes as ReadonlyArray<RuneConfig>,
      (all) => {
        const wiring = showing(state)(all)
        if (Predicate.isUndefined(wiring)) return undefined
        return { animate: wiring.animate }
      },
      OMITTED,
    )
    if (Predicate.isNotUndefined(made.follow)) throw new Error(NO_FOLLOW)
    const subject = made.own("subject")
    if (Predicate.isUndefined(subject)) throw new Error(NO_SUBJECT)
    const ward = stage.ward(subject, made.config as StageWardConfig) as unknown as Ward
    if (Predicate.isNotUndefined(made.show)) createEffect(ward.when("settled"), state.landed)
    // Each rune's `ref`, handed its Subject while that's on show.
    attending(runeRefsOf(runes), subjectOnShow(subject, state))
    return withMounted(ward, state.mounted, state.shown)
  }

/** The hooks whose wards are `stage`'s. */
export const stageHooksOf = (stage: HookStage): { readonly createRune: StageRuneOf; readonly createWard: StageWardOf; readonly createWards: StageWardsOf; readonly createPresence: StagePresenceOf } => {
  const raw = stageWardOf(stage)
  // Its Subject first, as `ward(subject, config)` takes it: read as the rune that gives it. What's
  // given after it are runes, a Stage's by their types, and joined as every rune is, by their keys.
  const createWard = (...given: ReadonlyArray<object>): HookWard => {
    const [first, ...rest] = given
    const runes = rest as ReadonlyArray<Rune>
    if (stage.isSubject(first)) return raw({ subject: first }, ...runes)
    return raw(first as Rune, ...runes)
  }
  // Its rows' runes are a Stage's by their types too: the list's own helpers join them by their keys.
  const createPresence = <T>(source: Accessor<T> | StagePresenceSource<T>, ...runes: ReadonlyArray<unknown>): Accessor<RowWard<NonNullable<T>> | undefined> => {
    const rows = oneAtATime(raw, source, runes as ReadonlyArray<RowRune<NonNullable<T>>>)
    return () => rows()[0]
  }
  return { createRune: stageRune, createWard, createWards: hookWardsOf<OnAStage>(raw), createPresence }
}
