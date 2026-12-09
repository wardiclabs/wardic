/**
 * `createAnimate()` on Solid 2 (#433, Motion's `useAnimate`): the Solid 1 binding's, its **Animation
 * scope** with an async value of its own, `scope.settled()` (#433's Q8): pending while any animation
 * it started is in flight, so `isPending(() => scope.settled())` reads "animating", as a ward's
 * `settled()` does (ADR-0046).
 *
 * @module
 */
import { isServer } from "@solidjs/web"
import * as Bool from "effect/Boolean"
import { constFalse } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { DEV, onCleanup, untrack } from "solid-js"
import * as Imperative from "@wardic/dom/unstable/Imperative"
import { useWardicDefaultTransition, useWardicGate, useWardicValueReads, useWardicPositionalKeys, useWardicReducedMotion, useWardicRuntime, useWardicSkipAnimations } from "./provider.tsx"
import * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import { report } from "./diagnostics.ts"
import { flightsOf } from "./flights.ts"
import { isSceneSubject, isStageWard, RUN_ON_THE_PAGE } from "./stage-on-the-page.ts"
import type { HookWard } from "./hooks/ward.ts"
import { sensedOf } from "./ward.tsx"
import { coreSensedOf } from "./hooks/core-sensed.ts"

/**
 * What `animate` animates on Solid 2: an element, a selector looked up inside the scope, a list of
 * elements, or a ward, a `createWards` row included, its Subject as the run starts (the 3.0 bar's Q4).
 * Motion's `ElementOrSelector`.
 */
export type WardicAnimationSubject = Imperative.WardicAnimationSubject | HookWard

/** A Segment of elements on Solid 2, `[subject, target, options?]`: its subject a {@link WardicAnimationSubject}, a ward too. Motion's. */
export type WardicElementSegment = Imperative.WardicElementSegment<HookWard>

/** One step of a sequence on Solid 2: a label, a Segment of elements (a ward's too), a function Segment, or a Segment of a Batch. */
export type WardicSegment = Imperative.WardicSegment<HookWard>

/**
 * A sequence on Solid 2: Segments played one after another, unless an `at` says where one starts, and
 * labels to start them at, a ward a Segment's subject too. `animate(sequence, options)` plays it.
 * Motion's `AnimationSequence`.
 *
 * @example
 * animate([
 *   [title, { opacity: 1 }],
 *   ["li", { x: [-20, 0] }, { delay: stagger(0.05), at: "-0.1" }],
 * ])
 * @see https://wardic.dev/reference/solid/animation/sequences
 */
export type WardicAnimationSequence = Imperative.WardicAnimationSequence<HookWard>

/**
 * A scope's `animate` on Solid 2: `animate(subject, target, options?)` animates the subject's elements,
 * a ward's Subject among them, to `target`, and `animate(sequence, options?)` plays a sequence. Either
 * returns its playback controls. Motion's `animate`, as `useAnimate` gives it.
 */
export type WardicAnimate = Imperative.WardicAnimate<HookWard>

/** A scope's landing: the animation that landed last, as `scope.settled()` gives it. */
// #433's Q8: held in an object, as the controls are awaitable, which an async value would wait on
// rather than hold.
export interface WardicScopeLanding {
  readonly animation: Imperative.WardicPlaybackControls
}

/** An animation scope on Solid 2: Solid 1's, with `settled()`. */
// #433.
export interface WardicAnimationScopeV2<T extends Element = HTMLElement> extends Imperative.WardicAnimationScope<T> {
  /**
   * Its last landing, `undefined` before the first: an async value, pending while any animation it
   * started is in flight, as a ward's `settled()` is, so `isPending(() => scope.settled())` reads
   * "animating". One stopped or cancelled ends its flight without landing.
   */
  readonly settled: () => WardicScopeLanding | undefined
}

/** `scope.settled()` (#433's Q8): its animations in flight, counted, made reactive at its first read. */
const settledOf = (): { readonly watch: Imperative.AnimationWatch; readonly read: () => WardicScopeLanding | undefined } => {
  const flights = flightsOf<WardicScopeLanding>()
  const watch: Imperative.AnimationWatch = {
    started: () => flights.started(),
    ended: (controls, landed) => flights.ended(Bool.match(landed, { onTrue: () => ({ animation: controls }), onFalse: () => undefined })),
  }
  return { watch, read: flights.read }
}

const RUN_WITHOUT_SUBJECT =
  "animate: the ward has no Subject to animate: it isn't rendered yet, its `show` hides it, or it's gone, so the run starts nothing and resolves at once. Start the run once its Subject is on the page: from an event on it, in `onSettled`, or from an effect over what shows it."

/** The wards a run was given with no Subject, reported once each (the 3.0 bar's Q8). */
// Module state (#460, Q7): each ward reported, held weakly, so one report a ward however many scopes run it.
const REPORTED = new WeakSet<object>()

/** A run given `ward` with no Subject (Q8): reported once for it, in development. */
const reportRunWithoutSubject = (ward: object): void => {
  if (REPORTED.has(ward)) return
  REPORTED.add(ward)
  report("WARDIC_RUN_WITHOUT_SUBJECT", RUN_WITHOUT_SUBJECT)
}

/** Whether `ward` is leaving now: a hook ward's `exiting()`. A ward no hook shows never leaves. */
const leaving = (ward: object): boolean =>
  Bool.match(Predicate.hasProperty(ward, "exiting"), { onFalse: constFalse, onTrue: () => untrack((ward as HookWard).exiting) })

/**
 * The element a ward is on, while it's on the page: none before it's rendered, while its `show` hides it,
 * or once it's gone, though a ward keeps the last element it was given.
 */
const onThePage = (sensed: OnElement): Option.Option<HTMLElement> => Option.filter(Option.fromUndefinedOr(untrack(sensed.element)), (element) => element.isConnected)

/** What a run reads of a ward: the element it's on. */
interface OnElement {
  readonly element: () => HTMLElement | undefined
}

/** What a run reads of `given`, a ward: a `wardWith` ward's, or a hooks ward's core's ward runs. None for anything else. */
// #1124's PR 4: a hooks ward on core's ward has no `wardWith` state.
const onElementOf = (given: unknown): OnElement | undefined =>
  UndefinedOr.match(sensedOf(given), {
    onDefined: (sensed): OnElement | undefined => sensed,
    onUndefined: () => UndefinedOr.map(coreSensedOf(given), (core) => ({ element: core.element })),
  })

/**
 * The element a ward is on as a run starts (the 3.0 bar's Q4): what `animate` takes a ward for. None while
 * it's leaving (Q5), or while it has none on the page (Q5, Q8: reported); `undefined` for anything that
 * isn't a ward, which `animate` then reads as it reads any subject.
 */
const wardSubjectsOf = (given: unknown): ReadonlyArray<Element> | undefined => {
  if (DEV) reportStageRun(given)
  return wardElementsOf(given)
}

/**
 * A run given a scene's Subject (an object with an `is…` flag, as three.js's are) or a Stage's ward (the
 * Stage round's Q21), which resolves to nothing here: reported once for it, in development, pointing at
 * the Stage's `animate`.
 */
const reportStageRun = (given: unknown): void => {
  if (!Bool.or(isSceneSubject(given), isStageWard(given))) return
  if (REPORTED.has(given as object)) return
  REPORTED.add(given as object)
  report("WARDIC_STAGE_SUBJECT_ON_THE_PAGE", RUN_ON_THE_PAGE)
}

/** {@link wardSubjectsOf}'s elements. */
const wardElementsOf = (given: unknown): ReadonlyArray<Element> | undefined =>
  UndefinedOr.map(onElementOf(given), (sensed): ReadonlyArray<Element> =>
    Bool.match(leaving(given as object), {
      onTrue: () => [],
      onFalse: () =>
        Option.match(onThePage(sensed), {
          onNone: () => {
            reportRunWithoutSubject(given as object)
            return []
          },
          onSome: (element) => [element],
        }),
    }),
  )

/**
 * Animates elements from code, Wardic's and plain ones alike: returns a scope, given to an element's
 * `ref`, and `animate`. `animate(subject, target, options?)` animates an element, a ward's Subject, the
 * elements a selector finds inside the scope, or a list; `animate(sequence)` plays a sequence. Each
 * returns its playback controls, which can be awaited. `scope.settled()` is pending while its animations
 * are in flight. Call it in a component: it takes a `WardicProvider`'s settings above it, else the
 * page's, and the component's cleanup stops its animations. Motion's `useAnimate`.
 *
 * @example
 * const [scope, animate] = createAnimate()
 * const reveal = () => animate("li", { opacity: [0, 1] }, { delay: stagger(0.05) })
 * <button disabled={isPending(() => scope.settled())} onClick={reveal}>Reveal</button>
 * <ul ref={scope}>…</ul>
 * @see https://wardic.dev/reference/solid/animation/create-animate
 */
// #433, as Solid 1's; `settled()` is #433's Q8, as a ward's (ADR-0046).
export function createAnimate<T extends Element = HTMLElement>(): readonly [WardicAnimationScopeV2<T>, WardicAnimate] {
  const settled = settledOf()
  const made = Imperative.scopeOf<T>(settled.watch)
  const scope = Object.defineProperty(made.scope, "settled", { value: settled.read }) as WardicAnimationScopeV2<T>
  // A server animates nothing (#433's defaults).
  if (isServer) return [scope, Imperative.serverAnimate] as const
  const env: Imperative.AnimateEnv = {
    runtime: useWardicRuntime(),
    gate: useWardicGate(),
    reducedMotion: useWardicReducedMotion(),
    skipAnimations: useWardicSkipAnimations(),
    positionalKeys: useWardicPositionalKeys(),
    defaultTransition: useWardicDefaultTransition(),
    ...ElementSetup.valueReadsOf(useWardicValueReads()),
  }
  onCleanup(made.stopAll)
  return [scope, Imperative.scopedAnimate<HookWard>(env, () => scope.current, made.watch, wardSubjectsOf)] as const
}
