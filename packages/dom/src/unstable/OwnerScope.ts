/**
 * The Scopes a binding opens on its provider's runtime, for an element's or a hook's work: each a child
 * of the runtime's own, so one nothing closed ends with the runtime, and closed with its owner without
 * throwing into the cleanup that closes it. Every binding's.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `owner-scope.ts`, moved to dom for every DOM binding's
// elements, hooks and Features, on a Runner (PR5-Q1).
import * as Report from "../Report.ts"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"

/**
 * A Scope for one owner's work on `runtime`: a child of the runtime's, so the runtime's disposal closes
 * it if its owner hasn't. Its finalizers run in reverse order, as a Scope's do.
 */
// #618 (L1): no detached `Scope.makeUnsafe()`. A child closed first takes itself off its parent.
export const open = (runtime: { readonly scope: Scope.Scope }): Scope.Closeable => Scope.forkUnsafe(runtime.scope, "sequential")

/**
 * Closes `scope` now, synchronously, on `runtime`. A finalizer that fails is logged and reported as
 * `label` (`Report.failure`), never thrown: the rest of the binding's cleanup that closes it still runs. A
 * Scope the runtime's disposal already closed is left as it is.
 */
// #618 (decision 5): `runtime.runSync(Scope.close(…))` threw a failed finalizer's cause into Solid's
// cleanup, which skipped the rest of it. #1124's PR 4, the fourth speed pass: closed at once, its finalizers
// called as `Scope.close` calls them, and what they hand back run on `runtime`, uninterruptible, as there: a
// Scope whose one finalizer is done as it returns, a watch's finish, closes with no fiber run. The seventh
// (Q46): one whose many finalizers are each done as they return, a drag's track's, closes with none too.
export const close = <R>(runtime: WardicServices.Runner<R>, scope: Scope.Closeable, label: string): void => {
  const state = scope.state
  if (state._tag === "Closed") return
  const exit = exitOf(runtime, closing(scope, state))
  if (Exit.isFailure(exit)) runtime.runFork(Report.failure(label, exit.cause))
}

/** A Scope's finalizer, as its state keeps it: called with the Exit it closes with. */
type Finalizer = (exit: Exit.Exit<unknown, unknown>) => Effect.Effect<void>

/** An open Scope's state with no finalizers. */
const EMPTY: Scope.State.Empty = { _tag: "Empty" }

/**
 * `scope` closed now: what its close hands back to run, as `Scope.closeUnsafe`'s, an Exit where nothing is
 * left to. Many finalizers, closed in turn, are called here, as `Scope.close` calls them.
 */
const closing = (scope: Scope.Closeable, state: Scope.State.Open | Scope.State.Empty): Effect.Effect<void, unknown> | undefined => {
  if (state._tag === "Empty") return Scope.closeUnsafe(scope, Exit.void)
  const finalizers = state.finalizers
  if (Predicate.isUndefined(finalizers)) return Scope.closeUnsafe(scope, Exit.void)
  if (scope.strategy === "parallel") return Scope.closeUnsafe(scope, Exit.void)
  // Its finalizers taken, it closes with none: closed, and off its parent, as `Scope.closeUnsafe` closes a Scope,
  // before the first of them is called.
  scope.state = EMPTY
  Scope.closeUnsafe(scope, Exit.void)
  return calledFrom(Arr.fromIterable(finalizers.values()), finalizers.size - 1, Exit.void, [])
}

/**
 * `finalizers` from the `from`th down to the first, each called with `exit` as `Scope.close` calls a Scope's in
 * turn, a throw a defect, its Exit kept in `exits`: their failures one, every one called. One that hands back an
 * Effect still to run has it run, then those before it called, once it's done: an Effect, run on the runtime.
 */
// #1124's PR 4, the seventh speed pass (Q46): `Scope.close` ran a Scope of many in a fiber, each one's Exit
// awaited there. Per Subject at unmount (#540): a loop.
const calledFrom = (
  finalizers: ReadonlyArray<Finalizer>,
  from: number,
  exit: Exit.Exit<unknown, unknown>,
  exits: Array<Exit.Exit<unknown, unknown>>,
): Effect.Effect<void, unknown> => {
  for (let at = from; at >= 0; at--) {
    const handed = calledWith(finalizers[at], exit)
    if (!Exit.isExit(handed)) {
      return Effect.flatMap(Effect.exit(handed), (done) => {
        exits.push(done)
        return calledFrom(finalizers, at - 1, exit, exits)
      })
    }
    exits.push(handed)
  }
  return Exit.asVoidAll(exits)
}

/** `finalizer` called with `exit`: what it hands back, a throw a defect. */
const calledWith = (finalizer: Finalizer, exit: Exit.Exit<unknown, unknown>): Effect.Effect<void> => {
  try {
    return finalizer(exit)
  } catch (defect) {
    return Exit.die(defect)
  }
}

/** What a Scope's close handed back, run to its Exit on `runtime`, uninterruptible: an Exit as it is, nothing a success. */
const exitOf = <R>(runtime: WardicServices.Runner<R>, closing: Effect.Effect<void, unknown> | undefined): Exit.Exit<unknown, unknown> => {
  if (Predicate.isUndefined(closing)) return Exit.void
  if (Exit.isExit(closing)) return closing
  return runtime.runSyncExit(Effect.uninterruptible(closing))
}
