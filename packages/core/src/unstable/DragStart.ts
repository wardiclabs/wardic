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
import type * as Scope from "effect/Scope"
import type * as Drag from "../Drag.ts"
import * as DragActivity from "../DragActivity.ts"
import type * as DragRecognizer from "../DragRecognizer.ts"
import type * as InputFeed from "../InputFeed.ts"
import type * as InputSource from "../InputSource.ts"
import { dragFeedOf, dragOf, endsOf, mapPointOf, panOf } from "../internal/dragRecognizer.ts"
import { addNow, finishing, startFeed as startHandled } from "../internal/feedWatch.ts"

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
): DragRecognizer.AdoptableDrag => {
  const drag = dragOf(target, options, handlers, Context.get(context, DragActivity.DragActivity), context)
  // Added first, so it runs last: after the feed has stopped.
  addNow(scope, finishing(drag.release))
  startHandled(dragFeedOf(input, target, drag.adoptable), drag.make, handlers, context, scope)
  return endsOf(drag, scope)
}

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
