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
 * - **A presence takes parts here, not a ward.** A Stage's ward moves its Subject from the moment it's
 *   made, with no `ref` to wait for, so one made only to be a pattern would move it too.
 *
 * @module
 */
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect } from "solid-js"
import type { Stage, StageWardConfig } from "../stage.ts"
import type { Ward } from "../ward.tsx"
import { isFunctionPart, joined, type Part, type PartConfig } from "./part.ts"
import { type HookWard, type HookWardOf, showing, showState, withMounted } from "./ward.ts"
import { type HookWardsOf, hookWardsOf, oneAtATime, type RowPart, type RowWard, type StagePresenceSource } from "./wards.ts"

/** What of a Stage its hooks need: what makes its wards, and what tells a Subject from a part. */
export type HookStage = Pick<Stage, "ward" | "isSubject">

/** `createWard(subject, ...parts)` on a Stage: its Subject first, or as a part's `subject`. */
export type StageWardOf = (first: unknown, ...parts: ReadonlyArray<Part>) => HookWard

/** `createPresence(value, ...parts)` on a Stage: the ward of the value there, the one leaving until it has gone. */
export type StagePresenceOf = <T>(source: Accessor<T> | StagePresenceSource<T>, ...parts: ReadonlyArray<RowPart<NonNullable<T>>>) => Accessor<RowWard<NonNullable<T>> | undefined>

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
export const stageHooksOf = (stage: HookStage): { readonly createWard: StageWardOf; readonly createWards: HookWardsOf; readonly createPresence: StagePresenceOf } => {
  const raw = stageWardOf(stage)
  return {
    // Its Subject first, as `ward(subject, config)` takes it: read as the part that gives it.
    createWard: (first, ...parts) => {
      if (stage.isSubject(first)) return raw({ subject: first }, ...parts)
      return raw(first as Part, ...parts)
    },
    createWards: hookWardsOf(raw),
    createPresence: (source, ...parts) => {
      const rows = oneAtATime(raw, source, parts)
      return () => rows()[0]
    },
  }
}
