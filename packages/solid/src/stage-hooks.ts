/**
 * A Stage's hooks alone (#927): a scene's `createBatch`, with none of the page's Batch, and the watches
 * `@wardic/solid`'s own sensors run on a Stage's Subject. `@wardic/solid`'s own `createBatch` takes a
 * page's elements or a scene's objects, so it carries the page's half too; this one takes only what the
 * Stage in context makes, and an Environment's entry re-exports it under the hook's own name
 * (`@wardic/solid/three`'s `createBatch`), so a scene that has no page Batch carries none of the page's.
 *
 * A scene's ward and its gestures are wards first (`hooks/scene.ts`): the hooks alone that were here for
 * them, `wardOnStage` and a Stage's `createHover`, `createPress` and `createDrag`, went with
 * `@wardic/three/solid` (the Stage API rethink's Q21).
 *
 * @module
 */
// #927 (ADR-0073, *Amendment (#885)*, #927's note): the Complete ward's module brings every DOM Feature, so
// a Stage's hooks are exported apart, and the full sensors' Stage forms run the watches here.
import type * as Drag from "@wardic/core/Drag"
import type * as InputFeed from "@wardic/core/InputFeed"
import type * as InputSource from "@wardic/core/InputSource"
import * as Recognizer from "@wardic/core/Recognizer"
import type * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import { type CreateDragOptions, watchDragSamples } from "./drag-samples.ts"
import type { StageBatch, StageCountBatchConfig, StageKeyedBatchConfig } from "./stage.ts"
import { stageBatchOf } from "./stage-batch.ts"

/** A watch of a Stage's Subject on its input: what a sensor reads. */
type StageWatch<A> = (subject: unknown, handlers: InputFeed.Handlers<A>) => Effect.Effect<void, never, Scope.Scope | InputSource.InputSource>

/** `createHover`'s watch of a Stage's Subject: whether the pointer is over it in the scene. */
export const watchHoverOnStage: StageWatch<boolean> = (subject, { on, onDefect }) => Recognizer.watchHover(subject, { on: (edge) => on(edge.active), onDefect })

/** `createPress`'s watch of a Stage's Subject: whether a pointer is pressed on it in the scene. A scene's object takes no focus, so no keys. */
export const watchPressOnStage: StageWatch<boolean> = (subject, { on, onDefect }) =>
  Recognizer.watchPress(subject, { on: (press) => on(press.phase === "start"), onDefect }, { keys: false })

/** `createDrag`'s watch of a Stage's Subject with `options`: its drags' pointer samples. */
export const watchDragOnStage =
  (options: CreateDragOptions | undefined): StageWatch<Drag.Sample | null> =>
  (subject, handlers) =>
    watchDragSamples(subject, { ...options }, handlers)

/**
 * A scene's Batch, under a `<WardicStage>` whose Stage makes them: `@wardic/solid`'s `createBatch` given
 * `object` or `instances`, with none of the page's Batch.
 *
 * @see https://wardic.dev/reference/solid/provider/wardic-stage
 */
export function createBatchOnStage<T>(config: StageKeyedBatchConfig<T>): StageBatch
export function createBatchOnStage(config: StageCountBatchConfig): StageBatch
// `object`: a keyed config of `T` isn't one of `unknown`'s, its functions taking `T`.
export function createBatchOnStage(config: object): StageBatch {
  return stageBatchOf(config as StageKeyedBatchConfig<unknown> | StageCountBatchConfig)
}
