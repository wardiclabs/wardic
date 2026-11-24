/**
 * `createWard(...parts)` (probe: hooks-first): one element's motion, made of parts, with `follow` and
 * `show` as keys of its config. A new function beside `ward(config, options)`, which it leaves as it is.
 *
 * - **One plain part** with none of the hooks' keys is today's ward on that config, with nothing
 *   between: what `ward(config)` costs.
 * - **Parts join** into one config (`part.ts`). A `createPart(fn)` is handed a ward before the finished one
 *   exists: a Listening ward (#398), which the finished ward then drives, as a component given a
 *   `wardRef` does (#349), so the part's `when`, `next` and `read` are the finished ward's.
 * - **`follow`** is the ward's variant parent (`ward(config, { parent })`).
 * - **`show`** (an accessor): shown, it animates to `animate` from `initial`; not shown, it animates to
 *   its `exit` (its `initial`, with none; `exit: false` leaves at once), then sets `display: none`.
 *   `mounted()` stays true until that exit has landed, and its followers', for a `<Show>` that removes
 *   it instead. It's the ward's own Retarget, run while it lives: no `<AnimatePresence>`.
 * - **`pop`** takes a `show` ward out of the flow as it starts to leave, pinned where it was with the
 *   presence's own measure (dom's `popBoxOf` and `pin`), by its top left or the corner it names, and
 *   puts it back when it's shown again. Whatever its mode, the layout projection is told as it comes, pops and goes, so a `layout`
 *   element beside it animates into or out of the space.
 *
 * Throwaway code: `show` is wired through the config (`animate` and `style` read through it), where a
 * real one would Retarget its spine itself, as a Scene object's exit does (`stage-ward.tsx`).
 *
 * @module
 */
import { isServer } from "@solidjs/web"
import { constVoid, identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo, createSignal, untrack } from "solid-js"
import { pin, type PopAnchors, type PopBox, popBoxOf } from "@wardic/dom/unstable/PresenceController"
import { useBuiltProjection } from "../provider.tsx"
import { internalsOf, sensedOf, shareOf, SLIM, type Ward, type WardConfig, type WardInternals, wardWith } from "../ward.tsx"
import { asking, type AutoFeature, featureOfEvent, wantedBy } from "./auto.ts"
import { functionOf, isFunctionPart, isPlainConfig, joined, type Joined, type Part, type PartConfig, type Shown } from "./part.ts"

/** A ward made of parts: a ward, with `mounted`. */
export type HookWard = Ward & {
  /**
   * Whether its element belongs on the page: true while it's shown, and until its exit has landed.
   * Always true for a ward with no `show`. For a `<Show when={card.mounted()}>` around its element.
   */
  readonly mounted: Accessor<boolean>
  /**
   * Whether it's shown: its `show`, false from the moment it starts to leave (Motion's `useIsPresent`).
   * Always true for a ward with no `show`. For what a leaving ward's own content should do meanwhile.
   */
  readonly shown: Accessor<boolean>
}

/** `createWard(...parts)`. */
export type HookWardOf = (...parts: ReadonlyArray<Part>) => HookWard

const NO_CONFIG: WardConfig = {}
const ALWAYS: Accessor<boolean> = () => true
const NAME = "createWard(...parts)"
const SHOWN_SIGNAL = { ownedWrite: true } as const

const isPlain = (value: unknown): value is Readonly<Record<string, unknown>> => Predicate.isObject(value) && !Array.isArray(value) && !Predicate.isFunction(value)

/** Where a ward keeps the parts it was made of. */
const PARTS = Symbol("wardic.hooks.parts")

/** `ward` with `mounted`, `shown` and the parts it was made of: not enumerable, so a spread never sees them. */
export const withMounted = (ward: Ward, parts: ReadonlyArray<Part>, mounted: Accessor<boolean>, shown: Accessor<boolean> = ALWAYS): HookWard =>
  Object.defineProperties(ward, { mounted: { value: mounted }, shown: { value: shown }, [PARTS]: { value: parts } }) as HookWard

/**
 * The parts a `createWard` made `ward` of, `undefined` for a ward it didn't make: what a `createPresence`
 * makes each of its own wards from, so the motion is said once, where the ward is.
 */
export const partsOf = (ward: object): ReadonlyArray<Part> | undefined => (ward as { readonly [PARTS]?: ReadonlyArray<Part> })[PARTS]

/** A `show` ward's state: what its config reads through, and what the finished ward tells it. */
export interface ShowState {
  /** Whether it's shown, as a memo of its `show`: what changes only when the answer does. */
  shown: Accessor<boolean>
  mounted: Accessor<boolean>
  /** Whether it has somewhere to leave to: with none, it's gone at once, and nothing is popped. */
  leaves: Accessor<boolean>
  /** Whether its followers have all landed: the finished ward's, once it's made. */
  followersLanded: Accessor<boolean>
  /** Told at each of the ward's landings. */
  landed: () => void
}

/** A ward's state before any `show` is wired: always shown, always there. */
export const showState = (): ShowState => ({ shown: ALWAYS, mounted: ALWAYS, leaves: ALWAYS, followersLanded: ALWAYS, landed: () => {} })

/** The wiring of `show` over `parts`, and its state in `state`; none without a `show`. */
export const showing =
  (state: ShowState) =>
  (parts: Joined): Shown | undefined => {
    const given = parts.show
    if (Predicate.isUndefined(given)) return undefined
    // Its value, through a memo: an accessor such as `() => open().has(id)` runs again whenever what
    // it reads changes, with the same answer most times, and only a new answer is a change here.
    const show = createMemo<boolean>(() => given() === true)
    state.shown = show
    // Counts `show`'s changes, and each exit records the count it landed in: a later change of `show`
    // makes an earlier landing stale with nothing to reset (as @solid-primitives/presence does).
    const generation = createMemo<number>((previous) => {
      show()
      return (previous ?? -1) + 1
    })
    const [exitedIn, setExitedIn] = createSignal<number>(untrack(show) ? -1 : 0, SHOWN_SIGNAL)
    /** Where it goes to leave: its `exit`, else its `initial`; none with `exit: false`, or with neither. */
    const exit = (): unknown => {
      const own = parts.value("exit")
      if (own === false) return undefined
      if (Predicate.isNotUndefined(own)) return own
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
    state.leaves = () => Predicate.isNotUndefined(exit())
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

/** What `pin` sets on a popped element, taken off again when it comes back or has gone. */
const PINNED = ["position", "width", "height", "top", "bottom", "left", "right", "pointer-events"] as const

/** A popped element back in the flow: every property its pin set, removed. */
const unpin = (el: HTMLElement): void => {
  for (const property of PINNED) el.style.removeProperty(property)
}

/** The edges a ward's `pop` pins it by: its top left for `true`, the corner it names, and none without one. */
const popAnchorsOf = (pop: unknown): PopAnchors | undefined => {
  if (pop === true || pop === "top-left") return { x: "left", y: "top" }
  if (pop === "top-right") return { x: "right", y: "top" }
  if (pop === "bottom-left") return { x: "left", y: "bottom" }
  if (pop === "bottom-right") return { x: "right", y: "bottom" }
  return undefined
}

// Module state (#460, Q7): each popping ward's anchors, held weakly by the ward, for a list to measure it by.
const POPS = new WeakMap<object, PopAnchors>()

/** The edges `ward` is pinned by as it leaves, when it pops: what `createWards` measures a leaving row with. */
export const popAnchorsFor = (ward: object): PopAnchors | undefined => POPS.get(ward)

/** One ward to pop: its element, its anchors, and what pins it and tells the projection once it's measured. */
interface Pop {
  readonly el: HTMLElement
  readonly anchors: PopAnchors
  readonly pinAt: (box: PopBox | undefined) => void
  readonly told: () => void
}

// Module state (#460, Q7): the wards leaving in this flush, popped together once its effects have run.
const leavingNow: Array<Pop> = []

/**
 * Pops every ward that asked in this flush, in two passes: each one measured where it is, then each
 * one pinned. One at a time, a pin takes its ward out of the flow before the next is measured, which
 * then reads as having moved into its place: several leaving together all ended where the first was.
 */
const popAll = (): void => {
  const pops = leavingNow.splice(0)
  const boxes = pops.map((pop) => popBoxOf(pop.el, pop.anchors, undefined))
  pops.forEach((pop, at) => {
    pop.pinAt(boxes[at])
    pop.told()
  })
}

/** `pop`, with whatever else leaves in this flush: after its effects, before the browser paints. */
const popTogether = (pop: Pop): void => {
  if (leavingNow.length === 0) queueMicrotask(popAll)
  leavingNow.push(pop)
}

/**
 * A `show` ward's place in the layout: popped out of the flow as it starts to leave, when its `pop`
 * says so, and the layout projection told as it comes, pops and goes (a presence tells it the same,
 * `PresenceController`'s `projection.notify()`). Nothing with no `layout` Feature built, or on a server.
 */
const popping = (ward: Ward, made: Joined, state: ShowState): void => {
  if (Predicate.isUndefined(made.show)) return
  const show = state.shown
  const sensed = sensedOf(ward)
  const projection = useBuiltProjection()
  const told = (): void => {
    projection()?.notify()
  }
  const anchors = popAnchorsOf(made.own("pop"))
  if (Predicate.isNotUndefined(anchors)) POPS.set(ward, anchors)
  let pinned: HTMLElement | undefined
  const back = (): void => {
    if (Predicate.isUndefined(pinned)) return
    unpin(pinned)
    pinned = undefined
  }
  // Its first run is its mount, which the projection hears of itself.
  let first = true
  createEffect(show, (shown) => {
    if (first) {
      first = false
      return
    }
    if (shown) back()
    else if (Predicate.isNotUndefined(anchors) && untrack(state.leaves)) {
      // Read where it's used, not followed: an effect's callback doesn't track.
      const el = untrack(() => sensed?.element())
      if (Predicate.isNotUndefined(el)) {
        // Where it was before the change, when a list measured it then (`createWards`); else where it is,
        // measured with every other ward leaving in this flush, before any of them is pinned.
        const ahead = (made.own("popBox") as (() => PopBox | undefined) | undefined)?.()
        const pinAt = (box: PopBox | undefined): void => {
          if (Predicate.isUndefined(box)) return
          if (untrack(show)) return
          pin(box)
          pinned = el
        }
        if (Predicate.isNotUndefined(ahead)) pinAt(ahead)
        else popTogether({ el, anchors, pinAt, told })
        return told()
      }
    }
    told()
  })
  // Gone: hidden by its `style`, so its pin comes off, and what's beside it closes up if it wasn't popped.
  let wasMounted = untrack(state.mounted)
  createEffect(state.mounted, (mounted) => {
    if (mounted === wasMounted) return
    wasMounted = mounted
    if (mounted) return
    back()
    told()
  })
}

/** The first `follow` among the plain parts: a `createPart(fn)`'s ward is made before its config is known. */
const followOf = (parts: ReadonlyArray<Part>): PartConfig["follow"] => {
  let follow: PartConfig["follow"]
  for (const each of parts) {
    if (isFunctionPart(each)) continue
    if (Predicate.isNotUndefined(each.follow)) follow = each.follow
  }
  return follow
}

/**
 * Where one ward's Features come from: its internals, what's told its config before it's made, and
 * what's done to each ward made with them.
 */
export interface Begun {
  readonly kind: WardInternals
  readonly config: (config: WardConfig) => void
  readonly made: (ward: Ward) => Ward
}

/** A ward's Features from `kind`, the same for every ward: a `makeWard` given its Features. */
export const fixed = (kind: WardInternals): (() => Begun) => {
  const begun: Begun = { kind, config: constVoid, made: identity }
  return () => begun
}

/** A ward that asks for a gesture's Feature as one of its events is first listened to. */
const askingOnListen = (ward: Ward, ask: (name: AutoFeature) => void): Ward => {
  // The members every ward shares (#525), read at each call: a ward that never listens makes none of them.
  const shared = Object.getPrototypeOf(ward) as object
  const listening = (member: "when" | "next" | "each") => ({
    value: (event: string): unknown => {
      const feature = featureOfEvent(event)
      if (Predicate.isNotUndefined(feature)) ask(feature)
      return (Reflect.get(shared, member, ward) as (event: string) => unknown)(event)
    },
  })
  // Its own, over the shared ones: not enumerable, so a spread never sees them.
  return Object.defineProperties(ward, { when: listening("when"), next: listening("next"), each: listening("each") })
}

/** A ward's Features read from its own config (`auto.ts`): each loaded the first time one is asked for. */
export const auto = (): Begun => {
  const features = asking()
  return {
    kind: { ...SLIM, instance: features.instance },
    config: (config) => features.want(wantedBy(config as Readonly<Record<string, unknown>>)),
    // A server's ward hears nothing: its `when` is left as it is.
    made: (ward) => {
      if (isServer) return ward
      return askingOnListen(ward, features.ask)
    },
  }
}

/** What a ward `createWard` hands out forwards to: the ward it made, until a `createPresence` says another. */
type Forward = (() => void) & { to: () => Ward }

// Module state (#460, Q7): each handed-out ward's forward, held weakly by the ward handed out.
const FORWARDS = new WeakMap<object, Forward>()

/**
 * A handed-out ward's every read, passed to the ward it forwards to now, as that ward would answer it:
 * its spread's keys, its members, and a call of it as a ref.
 */
const FORWARDING: ProxyHandler<Forward> = {
  get: (target, key) => {
    const ward = target.to()
    return Reflect.get(ward, key, ward)
  },
  has: (target, key) => Reflect.has(target.to(), key),
  ownKeys: (target) => Reflect.ownKeys(target.to()),
  // Each key as the ward has it, and configurable: a proxy can't say otherwise of a key its target lacks.
  getOwnPropertyDescriptor: (target, key) => {
    const descriptor = Reflect.getOwnPropertyDescriptor(target.to(), key)
    if (Predicate.isUndefined(descriptor)) return undefined
    return { ...descriptor, configurable: true }
  },
  apply: (target, _self, given) => Reflect.apply(target.to() as unknown as (...given: ReadonlyArray<unknown>) => unknown, undefined, given),
}

/**
 * `ward` as `createWard` hands it out: a ward that forwards to it, and can be told to forward to
 * another. What lets `createPresence(panel, tab)` be given a ward already made: `panel` is spread, and
 * what's on the page is the ward of the value showing.
 */
const handedOut = (ward: HookWard): HookWard => {
  const forward: Forward = Object.assign(() => {}, { to: () => ward })
  const out = new Proxy(forward, FORWARDING) as unknown as HookWard
  FORWARDS.set(out, forward)
  return out
}

/**
 * Points a ward `createWard` handed out at `current`'s ward, the one it made when there's none: false
 * for a ward it didn't hand out.
 */
export const redirect = (ward: object, current: () => Ward | undefined): boolean => {
  const forward = FORWARDS.get(ward)
  if (Predicate.isUndefined(forward)) return false
  const made = forward.to()
  forward.to = () => current() ?? made
  return true
}

/** `createWard(...parts)` as an app calls it: `raw`'s wards, handed out so a `createPresence` can be given one. */
export const hookWardOf =
  (raw: HookWardOf): HookWardOf =>
  (...parts) =>
    handedOut(raw(...parts))

/** `createWard(...parts)`, each ward's Features from `begin`: {@link fixed}'s, or {@link auto}. */
export const rawWardOf =
  (begin: () => Begun): HookWardOf =>
  (...parts) => {
    const begun = begin()
    const kind = begun.kind
    if (parts.length === 0) return withMounted(begun.made(wardWith(NO_CONFIG, kind)), parts, ALWAYS)
    if (parts.length === 1) {
      const only = parts[0] as Part
      if (!isFunctionPart(only) && isPlainConfig(only)) {
        begun.config(only as WardConfig)
        return withMounted(begun.made(wardWith(only as WardConfig, kind)), parts, ALWAYS)
      }
    }
    const follow = followOf(parts)
    const options = Predicate.isUndefined(follow) ? undefined : { parent: follow }
    // A createPart(fn)'s ward: one that listens, which the finished ward drives.
    let handle: Ward | undefined
    const configs = parts.map((each) => {
      if (!isFunctionPart(each)) return each
      if (Predicate.isUndefined(handle)) handle = begun.made(wardWith(NO_CONFIG, internalsOf(options, kind)))
      return functionOf(each)(handle)
    })
    const state = showState()
    const made = joined(configs, showing(state))
    begun.config(made.config)
    let internal = internalsOf(options, kind)
    if (Predicate.isNotUndefined(handle)) internal = { ...kind, name: NAME, share: shareOf(handle) }
    const ward = begun.made(wardWith(made.config, internal))
    if (Predicate.isNotUndefined(made.show)) {
      const provided = shareOf(ward)?.provided
      if (Predicate.isNotUndefined(provided)) state.followersLanded = provided.allChildrenSettled
      createEffect(ward.when("settled"), state.landed)
      popping(ward, made, state)
    }
    return withMounted(ward, parts, state.mounted, state.shown)
  }
