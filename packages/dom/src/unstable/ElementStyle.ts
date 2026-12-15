/**
 * The `style` a page binding renders an element with while a ward drives it. The flush gate commits
 * every frame onto the element, so `style` carries Wardic's values only until the first commit:
 *
 * - until then, the user's style with the Starting style on top: what a server renders, what
 *   hydration keeps, and what the element shows before its first frame;
 * - from the first commit, the fallback: the user's style without the keys the gate holds on the
 *   element. Wardic writes those while it drives them; a key the gate lets go of comes back.
 *
 * The gate switches it through the sink's hooks, outside its commits: `beforeFirstCommit`, and
 * `onHeld` whenever the keys it holds change. Only a change to a key the element's own style
 * sets re-runs `style`, so a frame never does. A ward's element that comes after the last one left
 * the page enters fresh: `restart` puts a Starting style back on until its first commit. Its
 * element reads its style before that, as it's made: seen coming, it reads `entering` then, the
 * same Starting style, and `restart` re-runs every read but that one, which has it.
 *
 * The user's routed keys, its Live values and transform keys, are never the binding's to render:
 * the Starting style carries their values, and from mount the gate holds them. Each style the
 * user gives is seen by the element's {@link LiveStyle} here, where it's read reactively.
 *
 * Its state is plain, and a trigger of the binding's reactivity re-runs `style`, so it reads the
 * same under any binding, one whose signal's read lags its write until the flush among them.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Moved from `@wardic/solid` (its `element-style.ts`) in #1124's 3b, for `DomWard` and each page binding.
// ADR-0021 decision 6 and ADR-0034: a `createWard` spread's style and a `wardic.create(Component)` wrap's;
// #414: an element entering fresh; #130 and ADR-0043: the routed keys; #209: free of any framework.
import type * as Renderer from "@wardic/core/Renderer"
import type * as Values from "@wardic/core/Values"
import type * as FlushGate from "../FlushGate.ts"
import * as Style from "../Style.ts"
import * as Bool from "effect/Boolean"
import * as Equivalence from "effect/Equivalence"
import { constUndefined } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import type * as LiveStyle from "./LiveStyle.ts"
import type * as Reactivity from "@wardic/core/unstable/Reactivity"

/** What {@link createElementStyle} reads. */
export interface ElementStyleOptions {
  /** The user's current style, read when the keys the gate holds change. */
  readonly userStyle: () => object | string | undefined
  /** The element's Starting style, with no routed key. */
  readonly starting: Renderer.Patch
  /** The element's Starting style with its routed keys at `routed`. */
  readonly startingWith: (routed: Values.Values) => Renderer.Patch
  /** The element's routed `style` keys. */
  readonly live: LiveStyle.LiveStyle
  /** A drag element's defaults, under the user's style. */
  readonly defaults: Style.DragDefaults | undefined
  /** A `<Reorder>` item's base style, under the user's style. */
  readonly base?: (() => object | undefined) | undefined
  /** The binding's reactivity. */
  readonly reactivity: Reactivity.Reactivity
}

/** An element's `style` and the sink hooks that switch it. */
export interface ElementStyle {
  /** The element's style, given the user's: reactive, read where the binding renders the element. */
  readonly style: (user: object | string | undefined) => Style.Style
  /**
   * The style of an element seen coming that enters fresh, read before {@link restart} has
   * begun its entry: `starting` over the user's, whatever the gate has committed. Reactive, as
   * `style` is. A `restart` with the same Starting style doesn't re-run what read this, which has
   * the entry's style already; it re-runs every read made through `style`.
   */
  readonly entering: (user: object | string | undefined, starting: Renderer.Patch) => Style.Style
  /** The hooks the element's flush sink carries. */
  readonly hooks: Required<Pick<FlushGate.Sink, "beforeFirstCommit" | "onHeld">>
  /**
   * Put `starting` on as the Starting style again, until the gate's next first commit: a new
   * element entering fresh, its sink registered after this call.
   */
  readonly restart: (starting: Renderer.Patch) => void
  /**
   * An element mounted that doesn't enter fresh: what took it for one that does, reading through
   * {@link entering}, is run again. Nothing otherwise.
   */
  readonly notFresh: () => void
}

/** Whether two Starting styles draw the same: key by key. */
const sameStarting: Equivalence.Equivalence<Renderer.Patch> = Rec.makeEquivalence(Equivalence.strictEqual<unknown>())

/** An element's `style`, switched by its flush sink's hooks: made where its binding's reactivity makes a trigger. */
export const createElementStyle = (options: ElementStyleOptions): ElementStyle => {
  const { userStyle, startingWith, live, defaults, base = constUndefined, reactivity } = options
  const { untrack } = reactivity
  // The Starting style: the element's first, or a fresh entry's (#414).
  let starting = options.starting
  // Whether the gate has committed: `style` re-runs once, at the first commit.
  let committed = false
  // Every key the gate holds, current whenever `style` runs. A change that touches the
  // element's own style re-runs it; any other change waits for the next run.
  let held: ReadonlyArray<string> = []
  const changed = reactivity.trigger()
  // What re-runs a read made through `entering` (#414): an element's, seen coming and given its
  // entry's Starting style before `restart` began it. Its own trigger, apart from `changed`, so a
  // restart to the style those reads were given re-runs every other read and none of them. Made at
  // the first such read: most elements are the only one their ward is ever on, and have none.
  let entered: Reactivity.Trigger | undefined
  // The Starting style those reads were given since the last restart, and whether each was given
  // the same one.
  let expected: Renderer.Patch | undefined
  let agreed = true
  const trackEntered = (): void => {
    if (Predicate.isUndefined(entered)) entered = reactivity.trigger()
    entered.track()
  }
  /** Re-runs every read of the style, however it was made. */
  const tellAll = (): void => {
    expected = undefined
    agreed = true
    changed.notify()
    if (Predicate.isNotUndefined(entered)) entered.notify()
  }

  // `from` as the Starting style, with the routed keys' values now: read before the first commit only.
  const startingNow = (from: Renderer.Patch): Renderer.Patch => {
    const routed = live.values()
    return Bool.match(Rec.isEmptyRecord(routed), { onTrue: () => from, onFalse: () => startingWith(routed) })
  }
  // The style until the first commit: the Starting style on top of the user's.
  const uncommitted = (from: Renderer.Patch, css: object | string | undefined): Style.Style =>
    Style.over(Style.over(Style.over(startingNow(from), css), base()), defaults)

  const style = (user: object | string | undefined): Style.Style => {
    changed.track()
    const css = live.css(user)
    return Bool.match(committed, {
      onFalse: () => uncommitted(starting, css),
      onTrue: () => Style.without(Style.over(Style.over(css, base()), defaults), held),
    })
  }

  /** Whether every read through `entering` since the last restart was given `next`. */
  const allGiven = (next: Renderer.Patch): boolean => {
    if (Predicate.isUndefined(expected)) return false
    return Bool.and(agreed, sameStarting(expected, next))
  }
  const entering = (user: object | string | undefined, next: Renderer.Patch): Style.Style => {
    trackEntered()
    // One given another Starting style than the last was: the restart re-runs them all.
    if (Predicate.isNotUndefined(expected)) agreed = allGiven(next)
    expected = next
    return uncommitted(next, live.css(user))
  }

  const onHeld = (next: ReadonlyArray<string>): void => {
    const prev = held
    held = next
    if (!committed) return
    const style = Style.over(Style.over(live.css(untrack(userStyle)), untrack(base)), defaults)
    if (Style.heldTouches(style, prev, next)) tellAll()
  }

  const beforeFirstCommit = (): void => {
    committed = true
    tellAll()
  }

  /** Re-runs every read made through `style`: one made through `entering` keeps what it was given. */
  const tellOthers = (): void => {
    expected = undefined
    changed.notify()
  }

  const restart = (next: Renderer.Patch): void => {
    // What was given this Starting style as it was made has it: every other read is told, as ever.
    const given = allGiven(next)
    starting = next
    committed = false
    Bool.match(given, { onTrue: tellOthers, onFalse: tellAll })
  }

  const notFresh = (): void => {
    if (Predicate.isUndefined(expected)) return
    tellAll()
  }

  return { style, entering, hooks: { beforeFirstCommit, onHeld }, restart, notFresh }
}
