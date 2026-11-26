/**
 * The hooks over a Stage (probe: hooks-first): `createWard`, `createWards` and `createPresence` whose
 * wards are a Stage's, on its Subjects, where the page's are on elements. What says the hooks aren't
 * the DOM's alone: a second Environment gets the same hooks by handing them the thing that makes its
 * wards. Nothing here is the page's: no element, no style, no Feature, no server render.
 *
 *     const { createWard, createWards } = stageHooksOf(stage)
 *     const crate = createWard(mesh, lift, { animate: { x: 2 } })
 *
 * - **What carries over as it is:** parts and how they join, `show` with its exit and `mounted()`,
 *   `enter: false`, a list's rows kept until their exit lands, and one value at a time.
 * - **A Subject is a part's `subject`,** or given first. A row's is a function of the row, since each
 *   item has its own: `createWards(list, (row) => ({ subject: row.item.mesh }), config)`.
 * - **What doesn't:** `follow` (a Stage's variants pass down its scene's graph, and its ward takes no
 *   parent), `pop` and hiding (the page's CSS), and a function part (`createPart(fn)`).
 * - **Its types say which:** a scene's part is the words of Wardic's its ward carries, its drag and its
 *   Subject ({@link ScenePart}). A part written for the page fits when every word it says is one of
 *   those; a word that isn't, a focus's or a view's or one of the page's own, is an error where the
 *   part is given, as most are errors already when the ward is made.
 * - **A presence takes parts here, not a ward.** A Stage's ward moves its Subject from the moment it's
 *   made, with no `ref` to wait for, so one made only to be a pattern would move it too.
 *
 * @module
 */
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect } from "solid-js"
import type { PerKeyApart } from "../config-view.ts"
import type { Stage, StageDragConfig, StageSubject, StageWardConfig, StageWardConfigValues } from "../stage.ts"
import type { Ward, WardCallbackKey } from "../ward.tsx"
import { type FunctionPart, type GivenPart, isFunctionPart, joined, type Part, type PartConfig, type WardicWords, type WrittenPart } from "./part.ts"
import { type HookWard, type HookWardOf, showing, showState, withMounted } from "./ward.ts"
import { type HookWardsOf, hookWardsOf, oneAtATime, type RowPart, type RowWard, type StagePresenceSource } from "./wards.ts"

/** What of a Stage its hooks need: what makes its wards, and what tells a Subject from a part. */
export type HookStage = Pick<Stage, "ward" | "isSubject">

/**
 * Wardic's words a Stage's ward carries: all but a focus's and a view's, which no scene tells of, and
 * `follow` with `followers`, since a scene's variants pass down its graph.
 */
type SceneWord = Exclude<keyof WardicWords, "whileFocus" | "whileInView" | "follow" | "followers">

/**
 * A scene's own words, beside Wardic's: its drag and how that's set, in the page's place, with what
 * its Environment adds to them (`@wardic/three/solid`'s `dragPlane`), and its Subject. Each a value or
 * a function of it written out, as a part's words on the page are, for an editor's sake.
 */
export interface SceneWords extends Pick<PerKeyApart<StageWardConfigValues, WardCallbackKey>, keyof StageDragConfig> {
  /** The Subject it moves, or an accessor of it: a mesh, an object, what its Environment draws. */
  readonly subject?: StageSubject | Accessor<StageSubject | undefined> | undefined
}

/** A part's config on a Stage: the words of Wardic's its ward carries, and a scene's own. */
export interface ScenePart extends Pick<WardicWords, SceneWord>, SceneWords {}

/** What a word that isn't a scene's is told. */
export type OnAStage = "a ward on a Stage"

/**
 * `createPart(config)` on a Stage: a part of a scene's words, checked where it's written, which keeps
 * the type of what it says. It takes no function of its ward: a Stage's ward carries none.
 */
export type ScenePartOf = <C extends ScenePart>(config: WrittenPart<C, ScenePart, OnAStage>) => C

/** The config itself, as the page's `createPart(config)` is: only its type is a scene's. */
const scenePart = ((config: object): object => config) as ScenePartOf

/** What a function part is told where a Stage's ward is given one, as its `createWard` throws for one. */
export type NoFunctionPart = "a function part (`createPart(fn)`) isn't carried on a Stage"

/** One part a Stage's ward is given: a scene's part, each word it says checked against a scene's. No function part: its ward carries none. */
type SceneFit<X> = X extends FunctionPart ? NoFunctionPart : GivenPart<X, ScenePart, OnAStage>

/**
 * What a Stage's ward is given first: its Subject as it is, else a part. Not an accessor of its
 * Subject, which is a part's `subject`: a Stage tells a Subject from a part (`isSubject`), and a
 * function is neither to it.
 */
type SubjectOrFit<X> = X extends StageSubject ? X : SceneFit<X>

/**
 * What a Stage's ward is given, each part checked as {@link SceneFit}. A part keeps the type of what it
 * says, so one written for the page with a word that's only the page's is an error here that names it.
 */
type SceneGiven<A extends ReadonlyArray<unknown>> = { readonly [I in keyof A]: I extends "0" | 0 ? SubjectOrFit<A[I]> : SceneFit<A[I]> }

/**
 * `createWard(subject, ...parts)` on a Stage: its Subject first, or as a part's `subject`. One
 * signature for both, so an error is the part's own: with one overload for each, the checker told only
 * the last one's, which blamed the Subject for a part's word.
 */
export type StageWardOf = <A extends ReadonlyArray<object>>(...given: SceneGiven<A>) => HookWard

/** `createWards(list, ...parts)` on a Stage: its rows' parts a scene's. */
export type StageWardsOf = HookWardsOf<ScenePart>

/** `createPresence(value, ...parts)` on a Stage: the ward of the value there, the one leaving until it has gone. */
export type StagePresenceOf = <T>(source: Accessor<T> | StagePresenceSource<T>, ...parts: ReadonlyArray<RowPart<NonNullable<T>, ScenePart>>) => Accessor<RowWard<NonNullable<T>> | undefined>

/** The keys a Stage's ward doesn't take, which the hooks read for it: where a `show` ward leaves to. */
const OMITTED: ReadonlySet<string> = new Set(["exit"])

const NO_SUBJECT = "createWard on a Stage: give it its Subject, first (`createWard(mesh, …)`) or as a part's `subject`."
const NO_FOLLOW = "createWard on a Stage: `follow` isn't carried there. A Stage's variants pass down its scene's graph, to the ward nearest above a Subject."
const NO_FUNCTION_PART = "createWard on a Stage: a function part (`createPart(fn)`) isn't carried there in this probe."

/** `createWard(...parts)` over `stage`'s own ward, a part's `subject` its Subject. */
const stageWardOf =
  (stage: HookStage): HookWardOf =>
  (...parts) => {
    if (parts.some(isFunctionPart)) throw new Error(NO_FUNCTION_PART)
    const state = showState()
    // `show`'s wiring without the page's half: a Stage's Subject has no style to hide by.
    const made = joined(
      parts as ReadonlyArray<PartConfig>,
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
    return withMounted(ward, state.mounted, state.shown)
  }

/** The hooks whose wards are `stage`'s. */
export const stageHooksOf = (stage: HookStage): { readonly createPart: ScenePartOf; readonly createWard: StageWardOf; readonly createWards: StageWardsOf; readonly createPresence: StagePresenceOf } => {
  const raw = stageWardOf(stage)
  // Its Subject first, as `ward(subject, config)` takes it: read as the part that gives it. Its parts
  // are a scene's by their types, and joined as every part is, by their keys.
  const createWard = (...given: ReadonlyArray<object>): HookWard => {
    const [first, ...parts] = given as ReadonlyArray<Part>
    if (stage.isSubject(first)) return raw({ subject: first }, ...parts)
    return raw(first as Part, ...parts)
  }
  // Its rows' parts are a scene's by their types too: the list's own helpers join them by their keys.
  const createPresence = <T>(source: Accessor<T> | StagePresenceSource<T>, ...parts: ReadonlyArray<RowPart<NonNullable<T>, ScenePart>>): Accessor<RowWard<NonNullable<T>> | undefined> => {
    const rows = oneAtATime(raw, source, parts as ReadonlyArray<RowPart<NonNullable<T>>>)
    return () => rows()[0]
  }
  return { createPart: scenePart, createWard, createWards: hookWardsOf(raw) as StageWardsOf, createPresence }
}
