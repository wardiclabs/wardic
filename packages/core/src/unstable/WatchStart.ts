/**
 * A watch started now, in a Scope its caller gives, with no Effect run: a recognizer's (hover's, a press's,
 * focus's and in view's), as `Recognizer`'s watches start them, and a plain Input feed's, as `InputFeed.watch`
 * starts one. Each is handed the gestures' input and the runtime's context, which the services its watch reads
 * are read from, and opens no span and writes no log: where the runtime is quiet (`Quiet.quietOn`), it does all
 * its watch does. For a binding, which starts its Subjects' gestures so. A drag's and a pan's are `DragStart`'s.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #1124's PR 4, the fifth and sixth speed passes (Q33, Q39): each gesture's start
// was a fiber run on the page's runtime, 2 to 3 µs a word of the hooks page's mount past the watch itself. Moved out
// of `Recognizer` and `InputFeed` by the review's Q73 (#957's rule: plumbing in `unstable/`, so the release that
// brings it stays a patch), each start's options before its handlers. Apart from `DragStart`, as `Recognizer` is
// from `DragRecognizer` (#548), so an app that doesn't drag ships none of a drag's fold.
import * as Context from "effect/Context"
import type * as Scope from "effect/Scope"
import * as DragActivity from "../DragActivity.ts"
import type * as InputFeed from "../InputFeed.ts"
import type * as InputSource from "../InputSource.ts"
import * as PressClaims from "../PressClaims.ts"
import * as Probe from "../Probe.ts"
import type * as Recognizer from "../Recognizer.ts"
import { reportingOn, startFeed as startHandled } from "../internal/feedWatch.ts"
import { booleanFold, edgesOf, focusFeedOf, focusFoldOf, hoverHandle, intersecting, intersectionOf, pressIn, statesOf, viewEdgeOf } from "../internal/recognizer.ts"

/**
 * Watches hover on `target` while `scope` is open, as `Recognizer.watchHover` does, started now with no Effect
 * run: over `input`, its Drag activity read from `context`, the runtime's, and with no span and no log. Where
 * the runtime is quiet (`Quiet.quietOn`) it does all `watchHover` does.
 */
export const startHover = (
  target: unknown,
  handlers: Recognizer.HoverHandlers,
  input: InputSource.InputSource["Service"],
  context: Context.Context<never>,
  scope: Scope.Scope,
): void => startHandled(input.pointer(target), hoverHandle(Context.get(context, DragActivity.DragActivity), handlers), handlers, context, scope)

/**
 * Watches presses on `target` while `scope` is open, as `Recognizer.watchPress` does, started now with no Effect
 * run: over `input`, its Drag activity and Press claims read from `context`, the runtime's, which a throw with no
 * `onDefect` is reported on, and with no span and no log. Where the runtime is quiet (`Quiet.quietOn`) it does
 * all `watchPress` does.
 */
export const startPress = (
  target: unknown,
  options: Recognizer.PressOptions | undefined,
  handlers: InputFeed.Handlers<Recognizer.PressEvent>,
  input: InputSource.InputSource["Service"],
  context: Context.Context<never>,
  scope: Scope.Scope,
): void =>
  pressIn(input, Context.get(context, DragActivity.DragActivity), Context.get(context, PressClaims.PressClaims), target, handlers, options, reportingOn(handlers.onDefect, context), scope)

/**
 * Watches focus on `target` while `scope` is open, as `Recognizer.watchFocus` does, started now with no Effect
 * run: over `input`, a throw with no `onDefect` reported on `context`, the runtime's, and with no span and no
 * log. Where the runtime is quiet (`Quiet.quietOn`) it does all `watchFocus` does.
 */
export const startFocus = (
  target: unknown,
  options: Recognizer.FocusOptions,
  handlers: InputFeed.Handlers<boolean>,
  input: InputSource.InputSource["Service"],
  context: Context.Context<never>,
  scope: Scope.Scope,
): void => startHandled(focusFeedOf(input, target), statesOf(focusFoldOf(options.visible === true, options.within === true), handlers.on, false), handlers, context, scope)

/**
 * Watches `target`'s view while `scope` is open, as `Recognizer.watchInView` does, started now with no Effect
 * run: over the Probe `context`, the runtime's, gives, which a throw with no `onDefect` is reported on, and with
 * no span and no log. Where the runtime is quiet (`Quiet.quietOn`) it does all `watchInView` does.
 */
export const startInView = (
  target: unknown,
  options: Recognizer.InViewOptions,
  handlers: InputFeed.Handlers<Recognizer.ViewEdge>,
  context: Context.Context<Probe.Probe>,
  scope: Scope.Scope,
): void =>
  startHandled(
    Context.get(context, Probe.Probe).observeIntersection(target, intersectionOf(options)),
    edgesOf(booleanFold(intersecting), viewEdgeOf, handlers.on, options.once === true),
    handlers,
    context,
    scope,
  )

/**
 * Watches `feed` while `scope` is open, as `InputFeed.watch` does, started now with no Effect run: a throw with no
 * `onDefect` reported on `context`, the runtime's. For a binding's own input, a drag track's grabs: where the
 * runtime is quiet (`Quiet.quietOn`) it does all `watch` does.
 */
// #1124's PR 4, the sixth speed pass (Q39): `InputFeed.start` until the review's Q73.
export const startFeed = <A>(feed: InputFeed.InputFeed<A>, handlers: InputFeed.Handlers<A>, context: Context.Context<never>, scope: Scope.Scope): void => {
  const on = handlers.on
  startHandled(
    feed,
    () => (event) => {
      on(event)
      return true
    },
    handlers,
    context,
    scope,
  )
}
