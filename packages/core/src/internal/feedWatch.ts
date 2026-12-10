/**
 * A watch's feeds in its Scope (#318, #379): a feed started with its handler, its finish handed back, and
 * feeds started together, their finishes the Scope's one finalizer. `InputFeed`'s watches are built on it,
 * and a press's, which watches its pointer and its focus as one.
 */
// #1124's PR 4, the fourth speed pass: out of `InputFeed.ts`, so a press's feeds close as a hover's one does, a
// Scope with one finalizer, done as it returns, closing with no fiber run (dom's `OwnerScope.close`).
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { constVoid } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import type { Handlers, InputFeed } from "../InputFeed.ts"
import { guarded } from "./guarded.ts"

/** A watch's handlers but its `on`: what its feeds' starts share. */
export type FeedHandlers = Pick<Handlers<never>, "onDefect" | "onEnd" | "onStop">

/**
 * `feed` watched from now, each event handed to the handler `make` makes, which says whether to go on: a run
 * of throws to `handlers.onDefect` at its first, else reported on `context`. Its finish handed back.
 */
export const started = <A>(feed: InputFeed<A>, make: () => (event: A) => boolean, handlers: FeedHandlers, context: Context.Context<never> | undefined): (() => void) => {
  const handle = make()
  const done = MutableRef.make(false)
  const stopFeed = MutableRef.make(constVoid)
  const finish = (): void => {
    if (MutableRef.get(done)) return
    MutableRef.set(done, true)
    MutableRef.get(stopFeed)()
    if (Predicate.isNotUndefined(handlers.onStop)) handlers.onStop()
  }
  const stop = feed(
    guarded(
      (event: A) => {
        if (MutableRef.get(done)) return
        if (Bool.not(handle(event))) finish()
      },
      handlers.onDefect,
      context,
    ),
    () => {
      if (MutableRef.get(done)) return
      UndefinedOr.map(handlers.onEnd, (onEnd) => onEnd())
    },
  )
  // Finished while the feed started (a script that ran out at once): stopped now.
  Bool.match(MutableRef.get(done), { onTrue: stop, onFalse: () => MutableRef.set(stopFeed, stop) })
  return finish
}

/** `finish` as a Scope's finalizer: called as the Scope closes, and done as it returns. */
export const finishing =
  (finish: () => void) =>
  (): Exit.Exit<void> => {
    finish()
    return Exit.void
  }

/** A feed to watch with others, started as {@link started} starts it: its finish handed back. */
export type FeedStart = (handlers: FeedHandlers, context: Context.Context<never> | undefined) => () => void

/** `feed`, its handler made by `make` at each start, to watch with others. */
export const feedStart =
  <A>(feed: InputFeed<A>, make: () => (event: A) => boolean): FeedStart =>
  (handlers, context) =>
    started(feed, make, handlers, context)

/** Feeds started together: their finishes, and whether their Scope has closed. */
interface Together {
  readonly finishes: Array<() => void>
  closed: boolean
}

/**
 * `starts` watched from now, in order, their finishes the Scope's one finalizer, added before the first
 * starts and all started in one step: an interrupt finds none started or every one kept. As the Scope closes
 * each is finished in reverse, as a finalizer of its own would be: one that throws leaves the rest finished,
 * and fails the close. Started in a Scope closed already, each is finished as it starts; one whose start
 * throws leaves those before it to the Scope.
 */
export const watchingTogether = (starts: ReadonlyArray<FeedStart>, handlers: FeedHandlers, context: Context.Context<never> | undefined): Effect.Effect<void, never, Scope.Scope> =>
  Effect.flatMap(Scope.Scope, (scope) => {
    const together: Together = { finishes: [], closed: false }
    return Effect.andThen(
      Scope.addFinalizerExit(scope, finisherOf(together)),
      Effect.sync(() => Arr.forEach(starts, (start) => startedIn(together, start(handlers, context)))),
    )
  })

/** `together`'s finalizer: made apart, so it keeps them alone, not the starts and handlers they were made with. */
const finisherOf =
  (together: Together) =>
  (): Exit.Exit<void> =>
    finishedAll(together)

/** `finish`, its feed's, kept to finish as its Scope closes: at once, where it has. */
const startedIn = (together: Together, finish: () => void): void => {
  if (together.closed) {
    finish()
    return
  }
  together.finishes.push(finish)
}

/** Every finish, last first, each one's throw kept: what a Scope's close of a finalizer each gives. */
const finishedAll = (together: Together): Exit.Exit<void> => {
  together.closed = true
  return Exit.asVoidAll(Arr.map(Arr.reverse(together.finishes), finishedOne))
}

/** `finish` called: its throw a defect. */
const finishedOne = (finish: () => void): Exit.Exit<void> => {
  try {
    finish()
    return Exit.void
  } catch (defect) {
    return Exit.die(defect)
  }
}
