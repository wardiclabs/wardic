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
 * - **A presence takes the ward itself** (`createPresence(ward, value)`, `wards.ts`): the one ward leaves
 *   and comes back, on a new element for each value. A ward `createWard` hands out is made ready for
 *   one: its `animate` is read through a wiring that does nothing until a presence takes it, and then
 *   is `show`'s, the presence's word in `show`'s place. One with a `show` of its own, or a row's, isn't.
 *
 * Throwaway code: `show` is wired through the config (`animate` and `style` read through it), where a
 * real one would Retarget its spine itself, as a Scene object's exit does (`stage-ward.tsx`).
 *
 * @module
 */
import { isServer } from "@solidjs/web"
import * as Arr from "effect/Array"
import { constVoid, identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import { type Accessor, createEffect, createMemo, createSignal, onCleanup, untrack } from "solid-js"
import { pin, type PopAnchors, type PopBox, popBoxOf } from "@wardic/dom/unstable/PresenceController"
import * as RefreshFrameSource from "@wardic/core/RefreshFrameSource"
import { useBuiltProjection, useWardicRuntime } from "../provider.tsx"
import { onSettledClientOnly } from "../solid-reactivity.ts"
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
const NEVER: Accessor<boolean> = () => false
const AT_ONCE = (count: () => void): void => count()
const NAME = "createWard(...parts)"
const SHOWN_SIGNAL = { ownedWrite: true } as const

const isPlain = (value: unknown): value is Readonly<Record<string, unknown>> => Predicate.isObject(value) && !Array.isArray(value) && !Predicate.isFunction(value)

/** `ward` with `mounted` and `shown`: not enumerable, so a spread never sees them. */
export const withMounted = (ward: Ward, mounted: Accessor<boolean>, shown: Accessor<boolean>): HookWard =>
  Object.defineProperties(ward, { mounted: { value: mounted }, shown: { value: shown } }) as HookWard

/** A `show` ward's state: what its config reads through, and what the finished ward tells it. */
export interface ShowState {
  /** Whether it's shown, as a memo of its `show`: what changes only when the answer does. */
  shown: Accessor<boolean>
  mounted: Accessor<boolean>
  /** Whether it has somewhere to leave to: with none, it's gone at once, and nothing is popped. */
  leaves: Accessor<boolean>
  /** Whether its followers have all landed: the finished ward's, once it's made. */
  followersLanded: Accessor<boolean>
  /**
   * How its landing is counted: at once, or a frame on for a ward that hands its variants' names down,
   * whose followers are told to leave in the flush it lands in. The Environment's frame (ADR-0031).
   */
  counted: (count: () => void) => void
  /** Told at each of the ward's landings. */
  landed: () => void
  /**
   * How many things keep it on the page beside its own exit: the handover of the `layoutId` twins it
   * gave back as it started to leave. Not reactive: it's read as a landing or a release is told.
   */
  holds: number
  /** Told as one of those lets go. */
  released: () => void
  /** Told once it's gone: its exit has landed and nothing holds it. A presence's cue for its next value. */
  gone: () => void
}

/** A ward's state before any `show` is wired: always shown, always there. */
export const showState = (): ShowState => ({ shown: ALWAYS, mounted: ALWAYS, leaves: ALWAYS, followersLanded: ALWAYS, counted: AT_ONCE, landed: constVoid, holds: 0, released: constVoid, gone: constVoid })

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
    // The change of `show` its exit last landed in: it's gone once that's this one, and nothing holds it.
    let landedIn = -1
    const finish = (): void => {
      if (untrack(show)) return
      const now = untrack(generation)
      if (landedIn !== now) return
      if (state.holds > 0) return
      setExitedIn(now)
      // Read as it's told: a presence that took the ward says what follows, in this same write.
      state.gone()
    }
    state.landed = () => {
      if (untrack(show)) return
      landedIn = untrack(generation)
      // A leader's landing counts a frame on. One with nothing of its own to animate lands as it's told
      // to leave, in the flush its followers are told in, before any of them reads as moving: counted
      // then, it was gone with its followers' exits not yet begun, some runs and not others.
      state.counted(finish)
    }
    state.released = finish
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

// Module state (#460, Q7): the element of each hook ward that has a `layoutId`, read as a ward leaves, which finds the twins inside its own element among them. Each is taken out as its ward's owner is disposed.
const TWINS = new Set<() => HTMLElement | undefined>()

/** Whether any of a ward's configs gives it a `layoutId`: a twin, which a leaving ward that holds it hands to its other. */
const hasLayoutId = (configs: ReadonlyArray<PartConfig>): boolean => Arr.some(configs, (config) => "layoutId" in config)

/** `ward` kept among the twins while its owner lives. Nothing on a server, where nothing leaves. */
const asTwin = (ward: Ward): void => {
  if (isServer) return
  const sensed = sensedOf(ward)
  if (Predicate.isUndefined(sensed)) return
  const element = (): HTMLElement | undefined => untrack(() => sensed.element())
  TWINS.add(element)
  onCleanup(() => {
    TWINS.delete(element)
  })
}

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
  // The `layoutId` twins inside its element, handed to their other twins as it starts to leave: each
  // is told to the projection as leaving while its node is live, which makes its twin the Lead and
  // flies that one home (ADR-0010's `handleLeave`, its live branch). A presence's `handBackWithin` is
  // for a child its framework has disposed already, its DOM kept; here the wards inside live until
  // the element goes. It stays on the page until every handover ends, as until its own exit lands.
  let leaves = 0
  const handBack = (el: HTMLElement): void => {
    const system = projection()
    if (Predicate.isUndefined(system)) return
    leaves += 1
    const leave = leaves
    const release = (): void => {
      // A handover from a leave it has since turned round from: nothing of this one to let go.
      if (leave !== leaves) return
      state.holds -= 1
      state.released()
    }
    TWINS.forEach((element) => {
      const twin = element()
      if (Predicate.isUndefined(twin)) return
      if (twin === el) return
      if (!el.contains(twin)) return
      if (system.handleLeave(twin, release)) state.holds += 1
    })
  }
  /** It's shown again: what still held it lets go. The projection finishes each handover as it would. */
  const takeBack = (): void => {
    leaves += 1
    state.holds = 0
  }
  /** The element it's on now, read where it's used and not followed: an effect's callback doesn't track. */
  const elementNow = (): HTMLElement | undefined => {
    if (Predicate.isUndefined(sensed)) return undefined
    return untrack(() => sensed.element())
  }
  // Its first run is its mount, which the projection hears of itself.
  let first = true
  createEffect(show, (shown) => {
    if (first) {
      first = false
      return
    }
    if (shown) takeBack()
    if (!shown && untrack(state.leaves)) {
      const leaving = elementNow()
      // The projection reads each twin's options as it hands it over, once, as at a mount: untracked, so said.
      if (Predicate.isNotUndefined(leaving)) untrack(() => handBack(leaving))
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

/** A ward a presence may take: on the page until one says otherwise, and `show`'s wiring made when one does. */
interface Latent {
  /** Whether its presence has it on the page: true until it has heard one. */
  readonly present: Accessor<boolean>
  /** Gives it its presence's word: the one write, made once the page has settled. */
  readonly hear: (shown: Accessor<boolean>) => void
  /** `show`'s wiring over its parts, once a presence has taken it. */
  built: Shown | undefined
  /** Whether the next element it's given enters afresh, from its `initial`. */
  fresh: boolean
}

const HEARD_SIGNAL = { ownedWrite: true } as const

/**
 * A ward a presence may take, as it's made. Its `animate` is read as it's made, by the ward's own
 * target, before any presence exists: so it reads a signal of whose word it goes by, none at first,
 * and what read it then hears the presence it's later given.
 */
const latentOf = (): Latent => {
  const [heard, setHeard] = createSignal<Accessor<boolean> | undefined>(undefined, HEARD_SIGNAL)
  const present = (): boolean => {
    const by = heard()
    if (Predicate.isUndefined(by)) return true
    return by()
  }
  return { present, hear: (shown) => void setHeard(() => shown), built: undefined, fresh: false }
}

/** A latent ward's wiring: its parts' own `animate` until a presence takes it, then `show`'s. */
const latentWiring = (latent: Latent): Shown => ({
  animate: (shown) => {
    // Heard from the start: what read it before a presence took the ward hears that presence's word.
    latent.present()
    const built = latent.built
    if (Predicate.isUndefined(built)) return shown
    return built.animate(shown)
  },
  reenters: () => latent.fresh,
})

/**
 * What a presence takes a ward by (`createPresence(ward, value)`): how it gives the ward its word on
 * whether its value is on the page, and the ward's state as a `show` ward's. The ward is the one
 * `createWard` made, driven where it is: a sensor or a listener made on it hears every value's element.
 */
export interface Taken {
  /**
   * Gives the ward its presence's word, an accessor: called once, as the presence is made. The word is
   * derived, and nothing is written as it's made: a ward read before its presence was hears of it once
   * the page has settled, by its one write.
   */
  readonly drive: (shown: Accessor<boolean>) => void
  /** The ward's state: whether it's shown, whether it leaves by an exit, and what's told as that lands. */
  readonly state: ShowState
  /** Says that the next element it's given enters from its `initial`: its value came after the page opened. */
  readonly fresh: () => void
}

/** Where a ward `createWard` made keeps how a presence takes it. */
const TAKE = Symbol("wardic.hooks.take")

const TAKEN_TWICE = "createPresence(ward, value): this ward already has a presence. Make a ward for each."

/**
 * Takes `ward` for a presence, once: `undefined` for a ward that isn't one `createWard` handed out (a
 * row's, another library's), or that has a `show` of its own and comes and goes by that.
 */
export const takenOf = (ward: object): Taken | undefined => {
  const take = (ward as { readonly [TAKE]?: () => Taken })[TAKE]
  if (Predicate.isUndefined(take)) return undefined
  return take()
}

/** `ward` with how a presence takes it: `take`, called once. Not enumerable, so a spread never sees it. */
const takeable = (ward: HookWard, take: () => Taken): HookWard => {
  let taken = false
  const once = (): Taken => {
    if (taken) throw new Error(TAKEN_TWICE)
    taken = true
    return take()
  }
  return Object.defineProperty(ward, TAKE, { value: once })
}

/** A ward with nowhere to leave to, taken: on the page while its presence says so, and gone at once. */
const takenAtOnce = (state: ShowState) => (): Taken => {
  state.leaves = NEVER
  return {
    // Nothing of its own reads its presence's word, so it's given at once, with nothing written.
    drive: (shown) => {
      state.shown = shown
      state.mounted = shown
    },
    state,
    fresh: constVoid,
  }
}

/** The key a ward's exit is told through: with none in its parts, it leaves at once, and nothing is wired. */
const animates = (configs: ReadonlyArray<PartConfig>): boolean => Arr.some(configs, (config) => "animate" in config)

/** `createWard(...parts)`, each ward's Features from `begin`; `open` for one a presence may take. */
const wardOf =
  (begin: () => Begun, open: boolean): HookWardOf =>
  (...parts) => {
    const begun = begin()
    const kind = begun.kind
    const state = showState()
    // Read late: a presence that takes the ward gives it a state of its own.
    const mounted = (): boolean => state.mounted()
    const shown = (): boolean => state.shown()
    /** A ward with nothing wired, as it's handed out: taken, it leaves at once. */
    const plain = (ward: Ward): HookWard => {
      const made = withMounted(ward, mounted, shown)
      if (open) return takeable(made, takenAtOnce(state))
      return made
    }
    if (parts.length === 0) return plain(begun.made(wardWith(NO_CONFIG, kind)))
    if (parts.length === 1) {
      const only = parts[0] as Part
      // One plain part is the ward's config as it is, unless a presence may have its `animate` to wire.
      if (!isFunctionPart(only) && isPlainConfig(only) && !(open && animates([only]))) {
        begun.config(only as WardConfig)
        const lone = begun.made(wardWith(only as WardConfig, kind))
        if (hasLayoutId([only])) asTwin(lone)
        return plain(lone)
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
    // What a presence would drive it by: made only for a ward one may take, with no `show` of its own.
    let latent: Latent | undefined
    const made = joined(configs, (all) => {
      const own = showing(state)(all)
      if (Predicate.isNotUndefined(own)) return own
      if (!open) return undefined
      if (!animates(configs)) return undefined
      latent = latentOf()
      return latentWiring(latent)
    })
    begun.config(made.config)
    let internal = internalsOf(options, kind)
    if (Predicate.isNotUndefined(handle)) internal = { ...kind, name: NAME, share: shareOf(handle) }
    const waiting = latent as Latent | undefined
    if (Predicate.isNotUndefined(waiting)) internal = { ...internal, entersFresh: () => waiting.fresh }
    const ward = begun.made(wardWith(made.config, internal))
    if (hasLayoutId(configs)) asTwin(ward)
    /** `show`'s other half, once the ward is made: its followers' landings and its own, and its place in the layout. */
    const wire = (parts: Joined): void => {
      const provided = shareOf(ward)?.provided
      if (Predicate.isNotUndefined(provided)) {
        state.followersLanded = provided.allChildrenSettled
        // In a browser alone: nothing lands on a server.
        if (!isServer) {
          const runtime = useWardicRuntime()
          state.counted = (count) => {
            // Called detached, as core calls it: the web's is `requestAnimationFrame` itself.
            const { requestFrame } = runtime.runSync(RefreshFrameSource.RefreshFrameSource)
            requestFrame(count)
          }
        }
      }
      // Read at each landing: a presence that takes the ward adds what it's told to.
      createEffect(ward.when("settled"), () => {
        state.landed()
      })
      popping(ward, parts, state)
    }
    if (Predicate.isNotUndefined(made.show)) {
      wire(made)
      return withMounted(ward, mounted, shown)
    }
    if (!open) return withMounted(ward, mounted, shown)
    if (Predicate.isUndefined(waiting)) return plain(ward)
    // Taken: `show`'s wiring over its parts, its `show` the presence's word, made where the presence is.
    return takeable(withMounted(ward, mounted, shown), () => {
      const driven: Joined = { ...made, show: waiting.present }
      waiting.built = showing(state)(driven)
      wire(driven)
      return {
        // In a browser alone: a server's ward animates nothing, and the settled effect is client-only
        // code's, which takes a hydration id on a server and none in a browser. Called on both, every
        // element after a presence missed its key.
        drive: (shown) => {
          if (isServer) return
          onSettledClientOnly(() => waiting.hear(shown))
        },
        state,
        fresh: () => {
          waiting.fresh = true
        },
      }
    })
  }

/** `createWard(...parts)` as a list's rows are made, each ward's Features from `begin`: {@link fixed}'s, or {@link auto}. */
export const rawWardOf = (begin: () => Begun): HookWardOf => wardOf(begin, false)

/** `createWard(...parts)` as an app calls it: a ward a `createPresence` may be given. */
export const hookWardOf = (begin: () => Begun): HookWardOf => wardOf(begin, true)
