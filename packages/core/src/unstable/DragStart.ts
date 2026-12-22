/**
 * A drag's or a pan's watch started now, in a Scope its caller gives, with no Effect run, as `DragRecognizer`'s
 * watches start them. Each is handed the gestures' input and the runtime's context, which the Drag activity is
 * read from, and opens no span and writes no log: where the runtime is quiet (`Quiet.quietOn`), it does all its
 * watch does. For a binding, which starts its Subjects' drags so.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #1124's PR 4, the fifth and sixth speed passes (Q33, Q39), moved out of
// `DragRecognizer` by the review's Q73 (#957's rule: plumbing in `unstable/`), each start's options before its
// handlers. Apart from `WatchStart`, as `DragRecognizer` is from `Recognizer` (#548), so an app that doesn't drag
// ships none of a drag's fold.
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Scope from "effect/Scope"
import type * as Drag from "../Drag.ts"
import * as DragActivity from "../DragActivity.ts"
import type * as DragRecognizer from "../DragRecognizer.ts"
import type * as InputFeed from "../InputFeed.ts"
import * as InputSource from "../InputSource.ts"
import { DRAG_ATTRIBUTES, dragFeedOf, dragOf, type DragWatch, endsNowOf, endsOf as endsIfAdoptable, mapPointOf, panOf } from "../internal/dragRecognizer.ts"
import { addNow, finishing, startFeed as startHandled } from "../internal/feedWatch.ts"
import { watchFeed } from "../internal/watch.ts"

/**
 * A drag's watch that its binding can end from outside its pointer once it asks, by {@link endsOf}, as Drag
 * controls end theirs: a watch whose ends are never asked for makes none. Started by {@link startEndable} or
 * {@link watchEndable}.
 */
// #1129: a hooks grip's `stop` and `cancel` of a drag its row's own presses started, where #539 gave a plain watch none.
export interface Endable {
  readonly [EndableTypeId]: typeof EndableTypeId
}

declare const EndableTypeId: unique symbol

/** `drag`, a watch {@link dragOf} made, as the {@link Endable} its binding holds. */
const endableOf = (drag: DragWatch): Endable => drag as unknown as Endable

/**
 * Watches drags on `target` while `scope` is open, as {@link startDrag} does, and gives back the watch, whose gesture
 * {@link endsOf} ends from outside its pointer, made at the first call.
 */
export const startEndable = (
  target: unknown,
  options: DragRecognizer.DragOptions,
  handlers: InputFeed.Handlers<Drag.Sample>,
  input: InputSource.InputSource["Service"],
  context: Context.Context<never>,
  scope: Scope.Scope,
): Endable => {
  const drag = dragOf(target, options, handlers, Context.get(context, DragActivity.DragActivity), context)
  // Added first, so it runs last: after the feed has stopped.
  addNow(scope, finishing(drag.release))
  startHandled(dragFeedOf(input, target, drag.adoptable), drag.make, handlers, context, scope)
  return endableOf(drag)
}

/**
 * Watches drags on `target` while the Scope is open, as `DragRecognizer.watchDrag` does, with its span and its log,
 * and gives back the watch, whose gesture {@link endsOf} ends from outside its pointer, made at the first call.
 */
export const watchEndable: (target: unknown, options: DragRecognizer.DragOptions, handlers: InputFeed.Handlers<Drag.Sample>) => Effect.Effect<Endable, never, Scope.Scope | InputSource.InputSource> =
  /*#__PURE__*/ Effect.fnUntraced(function* (target: unknown, options: DragRecognizer.DragOptions, handlers: InputFeed.Handlers<Drag.Sample>) {
    const input = yield* InputSource.InputSource
    const scope = yield* Scope.Scope
    // The context, to log a Stale gesture's end inside its event.
    const context = yield* Effect.context<never>()
    const drag = dragOf(target, options, handlers, Context.get(context, DragActivity.DragActivity), context)
    // Added first, so it runs last: after the feed has stopped.
    addNow(scope, finishing(drag.release))
    yield* watchFeed("wardic.drag", DRAG_ATTRIBUTES, dragFeedOf(input, target, drag.adoptable), drag.make, handlers)
    return endableOf(drag)
  })

/**
 * The ends of `endable`'s gesture from outside its pointer, as an `AdoptableDrag`'s: `stop` a release, `cancel` an end
 * where it is, each doing nothing with no gesture on, and nothing once `scope`, the watch's, has started closing.
 */
export const endsOf = (endable: Endable, scope: Scope.Scope): DragRecognizer.AdoptableDrag => endsNowOf(endable as unknown as DragWatch, scope)

/**
 * Watches drags on `target` while `scope` is open, as `DragRecognizer.watchDrag` does, started now with no Effect
 * run: over `input`, its Drag activity read from `context`, the runtime's, which a throw with no `onDefect` is
 * reported on and a Stale gesture's end logged on, and with no span and no log of its watch. Where the runtime is
 * quiet (`Quiet.quietOn`) it does all `watchDrag` does.
 */
export const startDrag = (
  target: unknown,
  options: DragRecognizer.DragOptions,
  handlers: InputFeed.Handlers<Drag.Sample>,
  input: InputSource.InputSource["Service"],
  context: Context.Context<never>,
  scope: Scope.Scope,
): DragRecognizer.AdoptableDrag => endsIfAdoptable(startEndable(target, options, handlers, input, context, scope) as unknown as DragWatch, scope)

/**
 * Watches pans on `target` while `scope` is open, as `DragRecognizer.watchPan` does, started now with no Effect
 * run: over `input`, its Drag activity read from `context`, the runtime's, which a throw with no `onDefect` is
 * reported on, and with no span and no log. Where the runtime is quiet (`Quiet.quietOn`) it does all `watchPan`
 * does.
 */
export const startPan = (
  target: unknown,
  options: DragRecognizer.PanOptions | undefined,
  handlers: InputFeed.Handlers<DragRecognizer.PanSample>,
  input: InputSource.InputSource["Service"],
  context: Context.Context<never>,
  scope: Scope.Scope,
): void => {
  const pan = panOf(Context.get(context, DragActivity.DragActivity), handlers, mapPointOf(options))
  // Added first, so it runs last: after the feed has stopped.
  addNow(scope, finishing(pan.release))
  startHandled(input.pointer(target), pan.make, handlers, context, scope)
}
