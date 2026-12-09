/**
 * The few reactive primitives the binding-free modules take from a binding (#209): each binding gives
 * its own, over its framework's graph or, with none, over the latest config it received. A module that
 * takes one never imports a framework, so every binding runs the same code.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `reactivity.ts`, moved for the spine and its
// neighbours to take from core. Solid 1's and Solid 2's implementations stay in solid
// (`solid-reactivity.ts`, `unstable/v2/solid-reactivity.ts`); Foldkit's is getters over the latest
// delivery, with watches re-checked once a patch (ADR-0071, decision 17).
import * as Context from "effect/Context"
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"

/** A value read through a function: a signal, a memo, a getter. */
export type Accessor<A> = () => A

/**
 * A change notice: the computation that calls `track` re-runs on each `notify`. Each is called on the trigger,
 * never handed on alone: a binding's may be a method.
 */
// #1124's PR 4, the third speed pass (Q29): Solid's `notify` is a method, no closure made for each trigger.
export interface Trigger {
  readonly track: () => void
  readonly notify: () => void
}

/** A binding's reactive primitives, as the binding-free modules use them. */
export interface Reactivity {
  /** Runs `fn` without tracking what it reads. */
  readonly untrack: <A>(fn: () => A) => A
  /** A {@link Trigger}, made under the current owner. Its `notify` may be called from anywhere. */
  readonly trigger: () => Trigger
  /**
   * Calls `onChange` with each later value of `accessor`, not its first, until the returned stop.
   * In a root of its own, which no owner disposes.
   */
  readonly watch: <A>(accessor: Accessor<A>, onChange: (value: A) => void) => () => void
  /**
   * Calls `onChange` with each later value of `accessor`, not its first, for as long as the scope this
   * reactivity is made under: with no stop and no root of its own, it ends as that scope ends, and a re-run of
   * the computation it's made in leaves it. A ward made with a reactivity of its own (`Ward.MakeOptions`'
   * `reactivity`) watches what it watches for its whole life with it. Omitted, {@link watchScopedOf} makes one
   * of `watch`.
   */
  // #1124's PR 4, Q24: no root, and no stop kept, for each watch a ward ends only as it ends.
  readonly watchScoped?: ScopedWatch | undefined
  /**
   * A derived value, worked out again as what it reads changes, handed its last value, and kept where
   * `equals` says the new one is the same: a memo, read where its readers read. Omitted, {@link memoOf}
   * works it out afresh at each read.
   */
  // #1124's 3b (Q8): the variant node's, core's now, Solid 2's `createMemo` with its options.
  readonly memo?: (<A>(compute: (previous: A | undefined) => A, options?: MemoOptions<A>) => Accessor<A>) | undefined
  /**
   * A value of its own, read tracked and written from anywhere, a write seen as the binding sees one: a
   * signal. Omitted, {@link signalOf} makes one of a {@link Trigger}.
   */
  readonly signal?: (<A>(initial: A) => readonly [Accessor<A>, (value: A) => void]) | undefined
}

/** A watch that ends with the scope it's made in: `onChange` called with each later value of `accessor`. */
export type ScopedWatch = <A>(accessor: Accessor<A>, onChange: (value: A) => void) => void

/** A memo's options. */
export interface MemoOptions<A> {
  /** Whether a new value is the same as the last: the last is kept where it is. */
  readonly equals?: ((a: A, b: A) => boolean) | undefined
  /** It builds what it returns, never handing back a value it was given: a binding may skip its checks of one. */
  readonly sync?: boolean | undefined
}

/** A memo worked out afresh at each read, handed its last value, the last kept where `equals` says it's the same. */
const pulled = <A>(compute: (previous: A | undefined) => A, options: MemoOptions<A> = {}): Accessor<A> => {
  const holder: { last: A | undefined; made: boolean } = { last: undefined, made: false }
  return () => {
    const next = compute(holder.last)
    const equals = options.equals
    if (holder.made) {
      if (Predicate.isNotUndefined(equals)) {
        if (equals(holder.last as A, next)) return holder.last as A
      }
    }
    holder.last = next
    holder.made = true
    return next
  }
}

/** `reactivity`'s memo, else one worked out afresh at each read. */
export const memoOf = (reactivity: Reactivity): (<A>(compute: (previous: A | undefined) => A, options?: MemoOptions<A>) => Accessor<A>) =>
  UndefinedOr.match(reactivity.memo, { onUndefined: () => pulled, onDefined: identity })

/**
 * `reactivity`'s signal, else one made of its {@link Trigger}: read where it's read, its write seen at once,
 * and a write of the value it holds no change.
 */
export const signalOf = (reactivity: Reactivity): (<A>(initial: A) => readonly [Accessor<A>, (value: A) => void]) =>
  UndefinedOr.match(reactivity.signal, {
    onDefined: identity,
    onUndefined:
      () =>
      <A>(initial: A): readonly [Accessor<A>, (value: A) => void] => {
        const trigger = reactivity.trigger()
        const holder = { value: initial }
        return [
          () => {
            trigger.track()
            return holder.value
          },
          (value) => {
            if (value === holder.value) return
            holder.value = value
            trigger.notify()
          },
        ]
      },
  })

/**
 * `reactivity`'s scoped watch, else one made of its `watch`: each stop kept in `stops`, for whatever ends the
 * scope to call.
 */
export const watchScopedOf = (reactivity: Reactivity, stops: Array<() => void>): ScopedWatch => {
  const scoped = reactivity.watchScoped
  if (Predicate.isNotUndefined(scoped)) return scoped
  return (accessor, onChange) => {
    stops.push(reactivity.watch(accessor, onChange))
  }
}

/**
 * The binding's reactivity, as a service: what a binding provides once, for every Environment it runs, and
 * what each Environment's layer reads as it builds. Its key and its shape share this name.
 *
 * @example
 * const binding = Layer.succeed(Reactivity.Reactivity, reactivity)
 * const environment = ObjectWard.layer(runtime).pipe(Layer.provide(binding))
 */
// #1124's L1 (2026-12-08): the pieces a binding's Environments share, provided once as services.
export const Reactivity: Context.Service<Reactivity, Reactivity> = /*#__PURE__*/ Context.Service<Reactivity>("@wardic/core/unstable/Reactivity")
