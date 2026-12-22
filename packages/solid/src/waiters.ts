/**
 * `next(name)`, `each(name)`, `when(name)` and `on(name, fn)` on Solid 2 (#257, ADR-0046): the waits
 * and listeners a ward's lifecycle, a presence handle and a Reorder group hand over, by event name.
 *
 * - A wait resolves with the next `name` told after it.
 * - A failure of `name` (#257 item 4: an animation that can't land) rejects its waits with the
 *   failure's error, and an `each` of it throws it, ending there.
 * - Disposal rejects every wait with a `DOMException` named `"AbortError"`, as Web Animations'
 *   `finished` does on a cancel, and any wait asked after it at once.
 * - An `each` is a wait per step, so an event that comes while its loop's body runs is missed, as a
 *   wait asked later would miss it; disposal ends it, rather than rejecting.
 * - A `when` (#355) is a browser-only memo of every `name` for an effect, through a listener that
 *   hears each one as it's told: see {@link whenOf}.
 * - An `on` calls a function with every `name` as it's told, each call with no owner, so it can write
 *   the app's state, and what it returns as that call's cleanup: see {@link onOf}.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constUndefined, constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
// eslint-disable-next-line solid/removed-api -- Solid 2 rc.18 exports `from` and documents it (`solid-js/types/from.d.ts`); the plugin's list predates it
import { type Accessor, createMemo, from, runWithOwner } from "solid-js"
import * as Report from "@wardic/core/unstable/Report"
import * as Cause from "effect/Cause"

interface Waiter {
  readonly resolve: (value: never) => void
  readonly reject: (reason: unknown) => void
}

/**
 * A listener to every `name` (#355): each one as it's told, and a failure; the source's end where it
 * asks to be told (`end`), as an `on`'s does. A `when` asks not: it keeps its last value, or stays
 * pending, until its owner is disposed.
 */
export interface Listener<A> {
  readonly next: (value: A) => void
  readonly error: (error: unknown) => void
  /** Told once the source has gone, where a listener keeps something until then (an `on`'s, {@link onOf}). */
  readonly end?: (() => void) | undefined
}

/**
 * What can be waited on by name: {@link Waiters}, or a source that does more at a wait or a listen
 * (a ward starts a recognizer).
 */
export interface Waitable<Events> {
  readonly wait: <E extends keyof Events>(name: E) => Promise<Events[E]>
  /** Hear every `name` from now on (#355) until the returned stop or a failure. */
  readonly listen: <E extends keyof Events>(name: E, listener: Listener<Events[E]>) => () => void
}

/** The waits for a source's events, by name: see the module. `gone` is the `AbortError`'s message. */
export class Waiters<Events> implements Waitable<Events> {
  // The waits, by name, made at the first; the listeners (#355), made at the first; and whether the
  // source is gone.
  private waits: Map<keyof Events, Array<Waiter>> | undefined = undefined
  private listeners: Map<keyof Events, Set<Listener<never>>> | undefined = undefined
  private disposed = false
  private readonly gone: string

  constructor(gone: string) {
    this.gone = gone
  }

  /** A promise of the next `name` told after the call. */
  readonly wait = <E extends keyof Events>(name: E): Promise<Events[E]> =>
    new Promise<Events[E]>((resolve, reject) => {
      if (this.disposed) return reject(this.aborted())
      if (Predicate.isUndefined(this.waits)) this.waits = new Map()
      const waits = this.waits
      const waiter: Waiter = { resolve: resolve as (value: never) => void, reject }
      UndefinedOr.match(waits.get(name), {
        onUndefined: () => waits.set(name, [waiter]),
        onDefined: (waiting) => waiting.push(waiter),
      })
    })

  /**
   * Hear every `name` from the call on (#355), until the returned stop or a failure of `name`. A
   * source that's gone hears nothing more.
   */
  readonly listen = <E extends keyof Events>(name: E, listener: Listener<Events[E]>): (() => void) => {
    if (this.disposed) return constVoid
    if (Predicate.isUndefined(this.listeners)) this.listeners = new Map()
    const listeners = this.listeners
    const heard = listener as Listener<never>
    UndefinedOr.match(listeners.get(name), {
      onUndefined: () => listeners.set(name, new Set([heard])),
      onDefined: (set) => set.add(heard),
    })
    return () => {
      UndefinedOr.map(listeners.get(name), (set) => set.delete(heard))
    }
  }

  /** Resolve the waits for `name` and tell its listeners, with `value()`, made once there are any. */
  tell<E extends keyof Events>(name: E, value: () => Events[E]): void {
    const due = this.takeWaits(name)
    const listening = this.listening(name)
    if (Bool.and(Predicate.isUndefined(due), Predicate.isUndefined(listening))) return
    const told = value() as never
    if (Predicate.isNotUndefined(due)) Arr.forEach(due, (waiter) => waiter.resolve(told))
    if (Predicate.isUndefined(listening)) return
    // Those listening as it's told: one a listener adds meanwhile hears from the next, where a Set's
    // `forEach` would visit it now too.
    let left = listening.size
    listening.forEach((listener) => {
      if (left === 0) return
      left -= 1
      listener.next(told)
    })
  }

  /** `name` failed (#257 item 4): its waits are rejected with `error`, and its listeners end with it. */
  fail<E extends keyof Events>(name: E, error: unknown): void {
    UndefinedOr.map(this.takeWaits(name), (due) => Arr.forEach(due, (waiter) => waiter.reject(error)))
    UndefinedOr.map(this.listeners, (listeners) => {
      const listening = listeners.get(name)
      listeners.delete(name)
      UndefinedOr.map(listening, (set) => set.forEach((listener) => listener.error(error)))
    })
  }

  /** The source is gone: every wait is rejected, and any asked later at once; its listeners let go, told so. */
  dispose(): void {
    this.disposed = true
    const listeners = this.listeners
    this.listeners = undefined
    UndefinedOr.map(listeners, (all) => all.forEach((set) => set.forEach((listener) => UndefinedOr.map(listener.end, (end) => end()))))
    const waits = this.waits
    if (Predicate.isUndefined(waits)) return
    this.waits = undefined
    waits.forEach((due) => Arr.forEach(due, (waiter) => waiter.reject(this.aborted())))
  }

  /** `name`'s listeners, if it has any: a plain read, as `tell` runs at each drag sample. */
  private listening<E extends keyof Events>(name: E): Set<Listener<never>> | undefined {
    const listeners = this.listeners
    if (Predicate.isUndefined(listeners)) return undefined
    const set = listeners.get(name)
    if (Predicate.isUndefined(set)) return undefined
    if (set.size === 0) return undefined
    return set
  }

  /** The waits for `name`, taken: they're due now. */
  private takeWaits<E extends keyof Events>(name: E): Array<Waiter> | undefined {
    const waits = this.waits
    if (Predicate.isUndefined(waits)) return undefined
    const due = waits.get(name)
    waits.delete(name)
    return due
  }

  private aborted(): DOMException {
    return new DOMException(this.gone, "AbortError")
  }
}

/** Whether a wait's rejection is its source's disposal: the `AbortError` {@link Waiters} rejects with. */
const isDisposal = (reason: unknown): boolean => Bool.and(reason instanceof DOMException, (reason as DOMException).name === "AbortError")

/** The end of an `each`. */
const ENDED: IteratorReturnResult<undefined> = { value: undefined, done: true }

/** What an `each` steps by: a wait for each `name` in turn. */
export type Waits<Events> = Pick<Waitable<Events>, "wait">

/** Every `name` from `source` after the call, as an async iterable: see the module. */
export const eachOf = <Events, E extends keyof Events>(source: Waits<Events>, name: E): AsyncIterable<Events[E]> => ({
  [Symbol.asyncIterator]: () => new Each(source, name),
})

/** An `each`'s iterator: each step the next `name`, the end once its source is disposed. */
class Each<Events, E extends keyof Events> implements AsyncIterator<Events[E], undefined> {
  private readonly source: Waits<Events>
  private readonly name: E

  constructor(source: Waits<Events>, name: E) {
    this.source = source
    this.name = name
  }

  next(): Promise<IteratorResult<Events[E], undefined>> {
    // Its source's disposal (its AbortError) ends the iteration; a failure (#257 item 4) is thrown.
    return this.source.wait(this.name).then(
      (value): IteratorResult<Events[E], undefined> => ({ value, done: false }),
      (reason: unknown) => Bool.match(isDisposal(reason), { onTrue: () => ENDED, onFalse: () => Promise.reject(reason) }),
    )
  }

  /** A `break` out of the loop: nothing waits between steps, so nothing is left behind. */
  return(): Promise<IteratorResult<Events[E], undefined>> {
    return Promise.resolve(ENDED)
  }
}

/**
 * `when(name)` (#355): every `name` from `source`, as a memo for an effect to act on.
 *
 * - **In the browser:** pending until the first `name`, so an effect over it runs at each one and
 *   never before; nothing else waits on it. It listens through Solid's `from`, each `name` held until
 *   it's read (`heldInTurn`), so none is lost between steps, as `each`'s waits can lose one:
 *   several in one flush run its effect once, with the latest. `equals: false`, so an event with no
 *   value runs it each time.
 * - **On a server** ({@link serverWhen}): a browser-only memo (`ssrSource: "client"`), so nothing of
 *   it is serialized for the browser's to adopt, with a provisional `undefined` (`loadingValue`):
 *   Solid's server runs an effect's compute, never its function, and a browser-only memo read there
 *   outside a `<Loading>` is an error. No effect sees it.
 * - A failure of `name` (#257 item 4) errors it: an effect over it gets it in its `error` arm, or,
 *   with none, Solid logs it and skips the run. The source's end leaves it at its last value, or
 *   pending.
 *
 * Read it in an effect, not in JSX: a read in the ward's own markup waits on a gesture its region
 * holds back. Made where it's called, as `createMemo` is: call it in a component's body.
 */
export const whenOf = <Events, E extends keyof Events>(source: Waitable<Events>, name: E): Accessor<Events[E]> =>
  createMemo<Events[E]>(() => from<Events[E]>(heldInTurn(source, name)), { equals: false })

/** How a `name` told to {@link heldInTurn} is read: its value, or its failure. */
type Step<A> = () => Promise<IteratorResult<A>>

/**
 * Every `name` from `source`, in turn, for Solid's `from` to read: each held until it's read, a read
 * waiting for none given the next as it's told. A failure is read in its turn, after those held before
 * it, as the listener's last. Solid's `return`, as the memo reading it is disposed, stops listening.
 */
// #1163 (Q2): `from` given a subscribe function settles each value a microtask on from Solid 2.0.4, and
// merges those told before then into the latest; given an async iterable, it reads each as it's given.
// A step, not a held rejected promise, so a failure nothing has read yet isn't an unhandled rejection.
const heldInTurn = <Events, E extends keyof Events>(source: Waitable<Events>, name: E): AsyncIterable<Events[E]> => ({
  [Symbol.asyncIterator]: (): AsyncIterator<Events[E]> => {
    const told: Array<Step<Events[E]>> = []
    let reading: ((step: Step<Events[E]>) => void) | undefined
    const give = (step: Step<Events[E]>): void => {
      const waiting = reading
      reading = undefined
      if (Predicate.isUndefined(waiting)) {
        told.push(step)
        return
      }
      waiting(step)
    }
    const stop = source.listen(name, {
      next: (value) => give(() => Promise.resolve({ value, done: false })),
      error: (error) => give(() => Promise.reject(error)),
    })
    return {
      next: () => {
        const step = told.shift()
        if (Predicate.isNotUndefined(step)) return step()
        return new Promise((resolve) => {
          reading = (given) => resolve(given())
        })
      },
      return: () => {
        stop()
        told.length = 0
        return Promise.resolve(ENDED)
      },
    }
  },
})

/** What a call returned, as its cleanup: a function it returned, else nothing to run. */
const cleanupOf = (returned: unknown): (() => void) => {
  if (Predicate.isFunction(returned)) return returned as () => void
  return constVoid
}

/**
 * `on(name, fn)`: `fn` called with each `name` from `source` as it's told, from the call on, until the
 * returned stop or the source's end; a failure of `name` ends it too. What `fn` throws is reported, out of
 * the way of what told it.
 *
 * - **No owner:** each call runs with none, as an event handler does, so it can write the app's state,
 *   wherever the event is told from. A function it returns is its cleanup, run as the next call begins,
 *   and once the listener ends, as an effect's is before its next run. A call is never ended while it
 *   runs: stopped from inside it, it ends as it returns, and a `name` told again meanwhile is called once
 *   it has.
 * - **Its timing:** as the event is told, each one, none lost between steps and none batched.
 */
// #1115: Solid 2 refuses a write under an owner (REACTIVE_WRITE_IN_OWNED_SCOPE), and a scope that writes
// makes nothing; #1105's owner per call, which owned what a call made, refused every write.
export const onOf = <Events, E extends keyof Events>(source: Waitable<Events>, name: E, fn: (value: Events[E]) => void): (() => void) => {
  let ended = false
  let running = false
  // Told again while a call ran: each called in turn once it has returned. None until one is.
  let later: Array<Events[E]> | undefined
  let lastCleanup: () => void = constVoid
  /** Runs the last call's cleanup, with no owner too: what it throws is reported, out of the way. */
  const endLast = (): void => {
    const cleanup = lastCleanup
    lastCleanup = constVoid
    try {
      runWithOwner(null, cleanup)
    } catch (error) {
      failed(error)
    }
  }
  const run = (value: Events[E]): void => {
    // Running from the last call's cleanup on: a `name` it tells waits its turn, and a stop it makes
    // means this call never comes.
    running = true
    endLast()
    if (!ended) {
      try {
        lastCleanup = cleanupOf(runWithOwner(null, (): unknown => fn(value)))
      } catch (error) {
        failed(error)
      }
    }
    running = false
  }
  const call = (value: Events[E]): void => {
    if (ended) return
    if (running) {
      if (Predicate.isUndefined(later)) later = []
      later.push(value)
      return
    }
    run(value)
    drain()
  }
  /** What was told while a call ran, each called in turn once the one before has returned; ended, its last call ends. */
  const drain = (): void => {
    if (ended) {
      endLast()
      return
    }
    if (Predicate.isUndefined(later) || later.length === 0) return
    run(UndefinedOr.getOrThrow(later.shift()))
    drain()
  }
  const end = (): void => {
    if (ended) return
    ended = true
    later = undefined
    // Mid-call, it ends as that call returns ({@link call}).
    if (running) return
    endLast()
  }
  const stop = source.listen(name, {
    next: call,
    // A failure of `name` ends it: the failure is reported where it happened.
    error: end,
    end,
  })
  return () => {
    stop()
    end()
  }
}

/**
 * What an `on` listener's function, or a cleanup it made, threw: reported as an app's function that threw
 * (`WARDIC_CALLBACK_THREW`), off the path that told the event, so the ward's other listeners and its exits go on.
 */
// The binding's other callbacks' failures are reported so (ADR-0074, #979): its own, none other's.
const failed = (defect: unknown): void => Report.callbackFailedOn(undefined, "wardic.on: a listener's function failed", Cause.die(defect))

/** A server's `on`: nothing is told there. */
export const NO_ON = (): (() => void) => constVoid

/** A server's `when` (#355): the browser-only memo, with a provisional `undefined` no effect sees. */
export const serverWhen = <A,>(): Accessor<A> => createMemo<A>(constUndefined as () => A, { ssrSource: "client", loadingValue: undefined as A })

/** A server's `next`: nothing happens there, and nothing disposes it. */
export const neverLands = (): Promise<never> => new Promise<never>(() => {})

/** A server's `each`: nothing happens there, so it ends at once. */
export const NO_EVENTS: AsyncIterable<never> = {
  [Symbol.asyncIterator]: () => ({ next: () => Promise.resolve(ENDED) }),
}
