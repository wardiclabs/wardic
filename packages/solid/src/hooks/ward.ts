/**
 * `ward(...parts)` (probe: hooks-first): one element's motion, made of parts, with `follow` and `show`
 * as keys of its config. A new function beside `ward(config, options)`, which it leaves as it is.
 *
 * - **One plain part** with none of the hooks' keys is today's ward on that config, with nothing
 *   between: what `ward(config)` costs.
 * - **Parts join** into one config (`part.ts`). A `part(fn)` is handed a ward before the finished one
 *   exists: a Listening ward (#398), which the finished ward then drives, as a component given a
 *   `wardRef` does (#349), so the part's `when`, `next` and `read` are the finished ward's.
 * - **`follow`** is the ward's variant parent (`ward(config, { parent })`).
 * - **`show`** (an accessor): shown, it animates to `animate` from `initial`; not shown, it animates to
 *   its `exit` (its `initial`, with none; `exit: false` leaves at once), then sets `display: none`.
 *   `mounted()` stays true until that exit has landed, and its followers', for a `<Show>` that removes
 *   it instead. It's the ward's own Retarget, run while it lives: no `<AnimatePresence>`.
 *
 * Throwaway code: `show` is wired through the config (`animate` and `style` read through it), where a
 * real one would Retarget its spine itself, as a Scene object's exit does (`stage-ward.tsx`).
 *
 * @module
 */
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo, createSignal, untrack } from "solid-js"
import { internalsOf, shareOf, type Ward, type WardConfig, type WardInternals, wardWith } from "../ward.tsx"
import { functionOf, isFunctionPart, isPlainConfig, joined, type Joined, type Part, type PartConfig, type Shown } from "./part.ts"

/** A ward made of parts: a ward, with `mounted`. */
export type HookWard = Ward & {
  /**
   * Whether its element belongs on the page: true while it's shown, and until its exit has landed.
   * Always true for a ward with no `show`. For a `<Show when={card.mounted()}>` around its element.
   */
  readonly mounted: Accessor<boolean>
}

/** `ward(...parts)`. */
export type HookWardOf = (...parts: ReadonlyArray<Part>) => HookWard

const NO_CONFIG: WardConfig = {}
const ALWAYS: Accessor<boolean> = () => true
const NAME = "ward(...parts)"
const SHOWN_SIGNAL = { ownedWrite: true } as const

const isPlain = (value: unknown): value is Readonly<Record<string, unknown>> => Predicate.isObject(value) && !Array.isArray(value) && !Predicate.isFunction(value)

/** `ward` with `mounted`: not enumerable, so a spread never sees it. */
const withMounted = (ward: Ward, mounted: Accessor<boolean>): HookWard => Object.defineProperty(ward, "mounted", { value: mounted }) as HookWard

/** A `show` ward's state: what its config reads through, and what the finished ward tells it. */
interface ShowState {
  mounted: Accessor<boolean>
  /** Whether its followers have all landed: the finished ward's, once it's made. */
  followersLanded: Accessor<boolean>
  /** Told at each of the ward's landings. */
  landed: () => void
}

/** The wiring of `show` over `parts`, and its state in `state`; none without a `show`. */
const showing =
  (state: ShowState) =>
  (parts: Joined): Shown | undefined => {
    const show = parts.show
    if (Predicate.isUndefined(show)) return undefined
    // Counts `show`'s changes, and each exit records the count it landed in: a later change of `show`
    // makes an earlier landing stale with nothing to reset (as @solid-primitives/presence does).
    const generation = createMemo<number>((previous) => {
      show()
      return (previous ?? -1) + 1
    })
    const [exitedIn, setExitedIn] = createSignal<number>(untrack(show) ? -1 : 0, SHOWN_SIGNAL)
    /** Where it goes to leave: its `exit`, else its `initial`; none with `exit: false`, or with neither. */
    const exit = (): unknown => {
      const given = parts.value("exit")
      if (given === false) return undefined
      if (Predicate.isNotUndefined(given)) return given
      const initial = parts.value("initial")
      if (initial === false) return undefined
      return initial
    }
    /** Where it rests while hidden, to enter from: its `initial`, at once, when its `exit` went elsewhere. */
    const rest = (leaving: unknown): unknown => {
      if (Predicate.isUndefined(parts.value("exit"))) return leaving
      const initial = parts.value("initial")
      if (isPlain(initial)) return { ...initial, transition: { duration: 0 } }
      if (Predicate.isUndefined(initial) || initial === false) return leaving
      return initial
    }
    const mounted = createMemo<boolean>(() => {
      if (show()) return true
      if (Predicate.isUndefined(exit())) return false
      if (exitedIn() !== generation()) return true
      return !state.followersLanded()
    })
    state.mounted = mounted
    state.landed = () => {
      if (untrack(show)) return
      setExitedIn(untrack(generation))
    }
    return {
      animate: (shown) => {
        if (show()) return shown
        const leaving = exit()
        if (Predicate.isUndefined(leaving)) return shown
        if (mounted()) return leaving
        return rest(leaving)
      },
      style: (style) => {
        if (mounted()) return style
        if (Predicate.isString(style)) return `${style};display:none`
        if (isPlain(style)) return { ...style, display: "none" }
        return { display: "none" }
      },
    }
  }

/** The first `follow` among the plain parts: a `part(fn)`'s ward is made before its config is known. */
const followOf = (parts: ReadonlyArray<Part>): PartConfig["follow"] => {
  let follow: PartConfig["follow"]
  for (const each of parts) {
    if (isFunctionPart(each)) continue
    if (Predicate.isNotUndefined(each.follow)) follow = each.follow
  }
  return follow
}

/** `ward(...parts)` for elements of `kind` (a Wardic instance's Slim elements, say). */
export const hookWardOf =
  (kind: WardInternals): HookWardOf =>
  (...parts) => {
    if (parts.length === 0) return withMounted(wardWith(NO_CONFIG, kind), ALWAYS)
    if (parts.length === 1) {
      const only = parts[0] as Part
      if (!isFunctionPart(only) && isPlainConfig(only)) return withMounted(wardWith(only as WardConfig, kind), ALWAYS)
    }
    const follow = followOf(parts)
    const options = Predicate.isUndefined(follow) ? undefined : { parent: follow }
    // A part(fn)'s ward: one that listens, which the finished ward drives.
    let handle: Ward | undefined
    const configs = parts.map((each) => {
      if (!isFunctionPart(each)) return each
      if (Predicate.isUndefined(handle)) handle = wardWith(NO_CONFIG, internalsOf(options, kind))
      return functionOf(each)(handle)
    })
    const state: ShowState = { mounted: ALWAYS, followersLanded: ALWAYS, landed: () => {} }
    const made = joined(configs, showing(state))
    let internal = internalsOf(options, kind)
    if (Predicate.isNotUndefined(handle)) internal = { ...kind, name: NAME, share: shareOf(handle) }
    const ward = wardWith(made.config, internal)
    if (Predicate.isNotUndefined(made.show)) {
      const provided = shareOf(ward)?.provided
      if (Predicate.isNotUndefined(provided)) state.followersLanded = provided.allChildrenSettled
      createEffect(ward.when("settled"), state.landed)
    }
    return withMounted(ward, state.mounted)
  }
