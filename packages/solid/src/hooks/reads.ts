/**
 * A hook ward's reads (probe: hooks-first): its gestures and its motion as state, on the ward itself.
 *
 * ```tsx
 * const card = createWard({ whileHover: lift })
 * <article {...card}>{card.hovering() ? "Over" : "Away"}</article>
 * ```
 *
 * - `hovering()`, `pressing()`, `dragging()`, `viewing()` and `focusing()` are the gestures: each is
 *   what the sensor of that gesture reads when it's given the ward (`createHover(card)` and the rest),
 *   reached from the ward. The sensors stay, for an element with no ward and for a drag's samples.
 * - `animating()` is whether an animation of its own is on its way: `isPending(() => card.settled())`.
 *
 * **Nothing is made until one is first read.** Each is a getter, the same function for every ward. At
 * its first read it makes one signal and listens to the ward's own events, as a sensor given the ward
 * does, so nothing listens to its element twice; and each but `dragging()` asks for its gesture's Feature, as
 * a first listener does, so a ward that brings what its config uses reads `hovering()` with no `whileHover`.
 * `dragging()` asks for nothing: a ward drags by its `drag` alone, and one that never drags reads `false`.
 * The accessor is kept, so `const over = card.hovering` is the same one read anywhere.
 *
 * On a server each is `false`.
 *
 * The six getters are on the prototype every client ward shares, where `settled` and `tapped` are
 * (`SHARED`, `ward.ts`), and a ward carries nothing for them. A ward with no state of its own, a
 * server's or a Stage's, is given them as its own.
 *
 * @module
 */
import { isServer } from "@solidjs/web"
import type * as Recognizer from "@wardic/core/Recognizer"
import type * as Feature from "@wardic/dom/unstable/Feature"
import * as Keys from "@wardic/dom/unstable/features/Keys"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
import * as OwnerScope from "@wardic/dom/unstable/OwnerScope"
import * as Report from "@wardic/dom/Report"
import type * as Cause from "effect/Cause"
import { constFalse, constVoid, identity } from "effect/Function"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import { type Accessor, createEffect, createMemo, createSignal, isPending, type Owner, runWithOwner } from "solid-js"
import type { Lifecycle } from "../lifecycle.ts"
import { useInstanceFeatures, useWardicRuntime } from "../provider.tsx"
import { CLIENT_ONLY, onSettledClientOnly } from "../solid-reactivity.ts"
import type { Listener } from "../waiters.ts"
import { type AnyWard, keepsState, lifecycleOf, sensedOf, type Ward } from "../ward.tsx"
import type { AutoFeature } from "./auto.ts"
import { keptFor } from "./kept.ts"

/** The reads a hook ward has, by name. */
export interface WardReads {
  /** `true` while the pointer is over its element (`createHover(ward)`'s reading). A touch never hovers. */
  readonly hovering: Accessor<boolean>
  /**
   * `true` while a press is held on its element, a pointer's or the keyboard's, until its tap, its
   * cancel, or a drag taking it over (`createPress(ward)`'s reading).
   */
  readonly pressing: Accessor<boolean>
  /** `true` from a drag's start to its release. Its samples are `createDrag(ward)`'s. */
  readonly dragging: Accessor<boolean>
  /** `true` while its element is in view, by its own `viewport`. */
  readonly viewing: Accessor<boolean>
  /**
   * `true` while its element has the focus (`createFocus(ward)`'s reading): any focus on it, with no options.
   * `within: true` counts a focus on anything inside it too, as CSS's `:focus-within` does, a move between two
   * elements inside staying `true`; `visible: true` only a focus the browser shows, as a keyboard's is, not a
   * click's. `focusing({ within: true, visible: true })` is when `whileFocusWithin` applies.
   */
  readonly focusing: (options?: FocusingOptions) => boolean
  /** `true` while an animation of its own is on its way: `isPending(() => ward.settled())`. */
  readonly animating: Accessor<boolean>
}

type Read = keyof WardReads

/** What `focusing` counts: a focus inside the element too (`within`), and only one the browser shows (`visible`). */
// #1110.
export interface FocusingOptions {
  readonly within?: boolean | undefined
  readonly visible?: boolean | undefined
}

/** What a read needs of the ward the hooks made: how it asks for a Feature, its own Features, and its owner. */
interface ReadsOf {
  readonly ask: (name: AutoFeature) => void
  readonly instance: Feature.InstanceFeatures
  readonly owner: Owner | null
}

/**
 * What `ward`'s reads go by, of what the hooks keep of it (`kept.ts`): none for a ward they didn't
 * make, or one with no Features of its own: a Stage's, with no state of its own, among them.
 */
const readsOf = (ward: object): ReadsOf | undefined => {
  if (!keepsState(ward)) return undefined
  const kept = keptFor(ward)
  if (Predicate.isUndefined(kept)) return undefined
  const ask = kept.ask
  const instance = kept.instance
  if (Predicate.isUndefined(ask) || Predicate.isUndefined(instance)) return undefined
  return { ask, instance, owner: kept.owner }
}

// Module state (#460, Q7): each ward's reads made so far, held weakly by the ward.
const MADE = new WeakMap<object, Partial<Record<Read, Accessor<boolean>>>>()

// Module state (#460, Q7): the finished ward each function rune's ward is part of, held weakly by the rune's.
const DRIVEN = new WeakMap<object, AnyWard>()

/**
 * Says which ward a function rune's ward is part of. The two share a lifecycle, so the rune's hears
 * every event; what it isn't told is the element, which is the finished ward's alone, and `focusing`
 * watches the element.
 */
export const drivenBy = (rune: object, ward: AnyWard): void => {
  DRIVEN.set(rune, ward)
}

/** The ward whose element `ward` reads, and whose leave it holds: the one it's part of, or itself. */
export const onOf = (ward: AnyWard): AnyWard => {
  const by = DRIVEN.get(ward)
  if (Predicate.isUndefined(by)) return ward
  return by
}

/** The element `ward` is on: its own, or the one the ward it's part of is on. Read where it's tracked. */
const elementOf = (ward: AnyWard): HTMLElement | undefined => {
  const sensed = sensedOf(onOf(ward))
  if (Predicate.isUndefined(sensed)) return undefined
  return sensed.element()
}

/** A ward event's listener for a read: each told as `on` has it, the ward's end ending nothing more. */
const heard = <E>(on: (event: E) => void): Listener<E> => ({ next: on, error: constVoid })

/** `ward`'s `name`, made by `make` the first time it's read and kept. */
const kept = (ward: object, name: Read, make: () => Accessor<boolean>): Accessor<boolean> => {
  const known = MADE.get(ward)
  if (Predicate.isNotUndefined(known)) {
    const read = known[name]
    if (Predicate.isNotUndefined(read)) return read
  }
  const read = make()
  MADE.set(ward, { ...known, [name]: read })
  return read
}

/**
 * A gesture's read over the ward's own events: `false` until `listen` says otherwise. Listening to the
 * ward's lifecycle starts its recognizer, as `when` would, and `feature` is asked for as a listener asks.
 */
const gesture = (ward: AnyWard, name: Read, feature: AutoFeature | undefined, listen: (lifecycle: Lifecycle, set: (now: boolean) => void) => void): Accessor<boolean> => {
  // A build-time flag: a server's ward has no lifecycle, and rests at `false`.
  if (isServer) return constFalse
  return kept(ward, name, () => {
    // A Stage's ward too: its gestures come through its scene's input, on no element.
    const lifecycle = lifecycleOf(ward)
    if (Predicate.isUndefined(lifecycle)) return constFalse
    const of = readsOf(ward)
    if (Predicate.isNotUndefined(of) && Predicate.isNotUndefined(feature)) of.ask(feature)
    const [value, setValue] = createSignal(false)
    listen(lifecycle, (now) => void setValue(now))
    return value
  })
}

/**
 * `focusing`: its element is watched by the Focus gesture of the ward's own Features, with `options`, once that
 * Feature and the element are both there, and again on another element.
 */
const focus = (ward: AnyWard, of: ReadsOf, options: Recognizer.FocusOptions): Accessor<boolean> => {
  of.ask("focus")
  const [value, setValue] = createSignal(false)
  runWithOwner(of.owner, () => {
    const runtime = useWardicRuntime()
    const own = useInstanceFeatures(of.instance)
    const onDefect = (cause: Cause.Cause<never>): void => {
      runtime.runFork(Report.failure("wardic.createWard: its focus read failed", cause))
    }
    // Its gesture through a memo: an effect runs again whenever what it reads does, the same answer
    // or not, and its ward's services change as each of its other Features arrives. Watched again
    // then, it began at `false` with the focus still on its element.
    const watching = createMemo(() => GestureFeatures.serviceIn(own.services(), Keys.FocusGesture), CLIENT_ONLY)
    // Begun at the settle, as what needs an element on the page is: a function rune may take the read
    // off its ward before the ward it's part of exists, and whose element it reads is known by then
    // (`drivenBy`, which nothing follows). Begun as the read was made, it looked the element up on its
    // own ward, and found the right one only when its services happened to change afterwards.
    onSettledClientOnly(() => {
      runWithOwner(of.owner, () => {
        createEffect(
          () => ({ element: elementOf(ward), watch: watching() }),
          ({ element, watch }) => {
            if (Predicate.isUndefined(element)) return undefined
            if (Predicate.isUndefined(watch)) return undefined
            const scope = OwnerScope.open(runtime)
            runtime.runSync(watch.watch(element, options, { on: (now) => void setValue(now), onDefect }).pipe(Scope.provide(scope)))
            // Its cleanup: before the next element's watch, and as the ward ends.
            return () => {
              OwnerScope.close(runtime, scope, "wardic.createWard: its focus read's finalizer failed")
              setValue(false)
            }
          },
          CLIENT_ONLY,
        )
      })
    })
  })
  return value
}

// Each getter is one function for every ward: `this` is the ward it's read on.

function hovering(this: AnyWard): Accessor<boolean> {
  return gesture(this, "hovering", "hover", (lifecycle, set) => {
    lifecycle.listen("hoverStart", heard(() => set(true)))
    lifecycle.listen("hoverEnd", heard(() => set(false)))
  })
}

function pressing(this: AnyWard): Accessor<boolean> {
  return gesture(this, "pressing", "press", (lifecycle, set) => {
    lifecycle.listen("pressStart", heard(() => set(true)))
    lifecycle.listen("tap", heard(() => set(false)))
    lifecycle.listen("tapCancel", heard(() => set(false)))
    // A press a drag took over tells neither of the two above.
    lifecycle.listen("dragStart", heard(() => set(false)))
  })
}

function dragging(this: AnyWard): Accessor<boolean> {
  // Nothing is asked for: a ward drags by its config's `drag`, which brought the Feature.
  return gesture(this, "dragging", undefined, (lifecycle, set) => {
    lifecycle.listen("dragStart", heard(() => set(true)))
    lifecycle.listen("dragEnd", heard(() => set(false)))
  })
}

function viewing(this: AnyWard): Accessor<boolean> {
  return gesture(this, "viewing", "inView", (lifecycle, set) => {
    lifecycle.listen("viewportEnter", heard(() => set(true)))
    lifecycle.listen("viewportLeave", heard(() => set(false)))
  })
}

// Module state (#460, Q7): each ward's focus reads by their options (#1110), held weakly by the ward.
const FOCUS_READS = new WeakMap<object, Map<string, Accessor<boolean>>>()

/** `ward`'s focus read with `options`, made at its first read: a watch each pair of options. */
const focusReadOf = (ward: AnyWard, options: FocusingOptions | undefined): Accessor<boolean> => {
  const within = UndefinedOr.match(options, { onUndefined: constFalse, onDefined: (given) => given.within === true })
  const visible = UndefinedOr.match(options, { onUndefined: constFalse, onDefined: (given) => given.visible === true })
  const reads = focusReadsOf(ward)
  const key = `${within} ${visible}`
  const known = reads.get(key)
  if (Predicate.isNotUndefined(known)) return known
  const made = focusMade(ward, { within, visible })
  reads.set(key, made)
  return made
}

/** `ward`'s focus reads made so far, by their options: begun at the first. */
const focusReadsOf = (ward: AnyWard): Map<string, Accessor<boolean>> =>
  UndefinedOr.match(FOCUS_READS.get(ward), {
    onDefined: identity,
    onUndefined: () => {
      const made = new Map<string, Accessor<boolean>>()
      FOCUS_READS.set(ward, made)
      return made
    },
  })

/** A focus read made: none for a ward the hooks didn't make, or one with no Features of its own to ask (a Reorder's row). */
const focusMade = (ward: AnyWard, options: Recognizer.FocusOptions): Accessor<boolean> => {
  if (Predicate.isUndefined(sensedOf(ward))) return constFalse
  const of = readsOf(ward)
  if (Predicate.isUndefined(of)) return constFalse
  return focus(ward, of, options)
}

function focusing(this: AnyWard): (options?: FocusingOptions) => boolean {
  if (isServer) return constFalse
  const ward = this
  return kept(this, "focusing", () => (options?: FocusingOptions) => focusReadOf(ward, options)())
}

function animating(this: AnyWard): Accessor<boolean> {
  if (isServer) return constFalse
  return kept(this, "animating", () => {
    const ward = this as unknown as Ward
    return () => isPending(() => ward.settled())
  })
}

/**
 * The six reads, as getters: shared by every client ward (`SHARED`, `ward.ts`), and a ward's own
 * properties where it has no state to share them by. Not enumerable, so a spread never sees them.
 */
export const READS: { readonly [K in Read]: PropertyDescriptor } = {
  hovering: { get: hovering, configurable: true },
  pressing: { get: pressing, configurable: true },
  dragging: { get: dragging, configurable: true },
  viewing: { get: viewing, configurable: true },
  focusing: { get: focusing, configurable: true },
  animating: { get: animating, configurable: true },
}
