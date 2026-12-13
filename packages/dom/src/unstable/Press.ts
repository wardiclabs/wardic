/**
 * A Wardic element's press (#427, ADR-0056): watched with its **Keyboard presses**, the element made
 * focusable for them first, as Motion's press makes it, and kept from its pressable ancestors when its
 * `propagate` says so (#439). Every DOM binding's elements and its `createPress` watch through it.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `press.ts`, moved to dom for every DOM binding's press.
import type * as InputFeed from "@wardic/core/InputFeed"
import type * as InputSource from "@wardic/core/InputSource"
import * as Recognizer from "@wardic/core/Recognizer"
import * as WatchStart from "@wardic/core/unstable/WatchStart"
import * as KeyboardPress from "../KeyboardPress.ts"
import * as Bool from "effect/Boolean"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constTrue, type LazyArg } from "effect/Function"
import type * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as WardConfig from "./WardConfig.ts"

/** Whether an element's taps reach its pressable ancestors (#439): unless its `propagate` says `tap: false`. */
export const tapPropagates = (propagate: WardConfig.WardicPropagate | undefined): boolean =>
  UndefinedOr.match(propagate, { onUndefined: constTrue, onDefined: (p) => p.tap !== false })

/**
 * Watch the presses on `element` (#427): a pointer's, and its **Keyboard presses**, the element made
 * focusable first. `keysTaken`: its Enter and Space are someone else's (a Reorder item's, which lift
 * it, ADR-0037), so it hears no keys, and is left as it is. `propagates`: whether its presses reach its
 * pressable ancestors (#439), read at each press's start. `focusable`: whether the watch makes it focusable;
 * `false` where its binding gives its tab stop itself (a ward whose press look decides it).
 */
// `focusable`: the review of #1124's PR 4, Q75.
export const watchPressOn = (
  element: unknown,
  handlers: InputFeed.Handlers<Recognizer.PressEvent>,
  keysTaken = false,
  propagates: LazyArg<boolean> = constTrue,
  focusable = true,
): Effect.Effect<void, never, Scope.Scope | InputSource.InputSource> =>
  Effect.andThen(
    Effect.sync(() => focusableOn(element, keysTaken, focusable)),
    Recognizer.watchPress(element, handlers, { keys: Bool.not(keysTaken), propagate: propagates }),
  )

/** `element` made focusable for its keys, where its watch makes it so and its keys are its own. */
const focusableOn = (element: unknown, keysTaken: boolean, focusable: boolean): void => {
  if (!focusable) return
  if (Bool.not(keysTaken)) KeyboardPress.makeFocusable(element)
}

/**
 * {@link watchPressOn}'s watch started now in `scope`, with no Effect run (`WatchStart.startPress`): over
 * `input`, the gestures' input, its services read from `context`, its runtime's. For a binding whose runtime
 * is quiet (`Quiet.quietOn`), where it does all `watchPressOn` does.
 */
// #1124's PR 4, the fifth speed pass (Q33).
export const startPressOn = (
  element: unknown,
  handlers: InputFeed.Handlers<Recognizer.PressEvent>,
  keysTaken: boolean,
  propagates: LazyArg<boolean>,
  focusable: boolean,
  input: InputSource.InputSource["Service"],
  context: Context.Context<never>,
  scope: Scope.Scope,
): void => {
  focusableOn(element, keysTaken, focusable)
  WatchStart.startPress(element, { keys: Bool.not(keysTaken), propagate: propagates }, handlers, input, context, scope)
}
