/**
 * A hooks ward run by core's ward on the page's Environment (`DomWard`): what `createWard` hands out for
 * a ward that has moved onto it, the same {@link HookWard} as one `wardWith` drives.
 *
 * - **Its ward** is core's, made with `DomWard.makeUnsafe` from its runes joined, under an owner of its own,
 *   whose reactivity it's made with and whose end ends it. Its Subject is the element its spread is on,
 *   attached once that element is on the page, and moved, afresh or not, as `wardWith`'s is.
 * - **Its spread** is a ref and its `style`: the Starting style until the gate's first commit, the user's
 *   from then (`ElementStyle`), its Live values the ones its element follows (`given.live`).
 * - **Its reads and its events** are core's, handed out as accessors that stand alone, each event's payload
 *   the hooks' own (`element` for core's `subject`), its exits `undefined`, its `ready` kept once told.
 *
 * Which wards come here is `ward.ts`'s to say, as each is made.
 *
 * @module
 */
// #1124's PR 4, stage B (Q4's step 1; ADR-0078 decisions 9 to 13, 15): the hooks' own-show wards, made of
// written runes. Q35: a ward's own owner and reactivity; Q34: the binding's Live style; Q20: the two-element
// check stays Solid's, made before the attach; Q6: the hooks' payloads; HY2: `ready` kept.
import type * as Config from "@wardic/core/unstable/Config"
import type * as Renderer from "@wardic/core/Renderer"
import * as PresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as CoreRune from "@wardic/core/unstable/Rune"
import * as Spine from "@wardic/core/unstable/Spine"
import * as VariantTree from "@wardic/core/unstable/VariantTree"
import * as Ward from "@wardic/core/unstable/Ward"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import type * as Values from "@wardic/core/Values"
import * as Style from "@wardic/dom/Style"
import * as Svg from "@wardic/dom/Svg"
import * as DomWard from "@wardic/dom/unstable/DomWard"
import * as DomWords from "@wardic/dom/unstable/DomWords"
import * as DragDefaults from "@wardic/dom/unstable/DragDefaults"
import * as ElementSetup from "@wardic/dom/unstable/ElementSetup"
import { createElementStyle } from "@wardic/dom/unstable/ElementStyle"
import type * as Feature from "@wardic/dom/unstable/Feature"
import type * as WardConfig from "@wardic/dom/unstable/WardConfig"
import * as LiveStyle from "@wardic/dom/unstable/LiveStyle"
import type * as Drag from "@wardic/core/Drag"
import * as Arr from "effect/Array"
import * as Iter from "effect/Iterable"
import * as Bool from "effect/Boolean"
import { constUndefined, constVoid, identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as Atom from "effect/reactivity/Atom"
import { type JSX } from "@solidjs/web"
import { type Accessor, createComponent, createEffect, createMemo, createSignal, createUniqueId, DEV, getOwner, isPending, onCleanup, type Owner, runWithOwner, untrack } from "solid-js"
import { misuse, refuseExitWhen } from "../diagnostics.ts"
import type { WardEvents, WardPressInfo, WardSettled } from "../lifecycle.ts"
import { usePresenceContext } from "../presence.tsx"
import { useWardicReducedMotion, useWardicRenderer, useWardicRuntime, useWardicSkipAnimations, useWardicValueReads } from "../provider.tsx"
import { CLIENT_ONLY, CLIENT_ONLY_SYNC, firstCallOwnerHere, reactivityIn } from "../solid-reactivity.ts"
import { useLayoutGroupId } from "../layout.tsx"
import { useVariantContext, WardicVariantContext } from "../variant-node.ts"
import { eachOf, type Listener, onOf, type Waitable, Waiters, whenOf } from "../waiters.ts"
import { attributeKeysOf, secondElement, shareOf, spreadPropsOf, WARD, type WardProps, type WardWithProps } from "../ward.tsx"
import { useWardContext } from "../ward-context.ts"
import { useWardicConfig } from "../wardic-config.tsx"
import type { FocusingOptions } from "./reads.ts"
import { givesSettings, settingsOver } from "./settings.ts"
import { CORE_SENSED, type CoreSensed } from "./core-sensed.ts"
import type { ExitEvents, HookWard } from "./ward.ts"

/** What a hooks ward's `next`, `each`, `when` and `on` hear: a ward's events, its exits and its `ready`. */
type HookEvents = WardEvents & ExitEvents & { readonly ready: undefined }

/** What a ward keeps of a leave for what it handed on as that started: its twins' handovers, and what the page keeps of them. */
export interface Leaving {
  /** What the page keeps of it let go: as it's shown again, as it's gone, and as its ward ends. */
  readonly forget: () => void
  /** Its handovers dropped at once: as its ward ends with any still running. */
  readonly drop: () => void
}

/** A leave that handed nothing on. */
export const HANDED_NOTHING: Leaving = { forget: constVoid, drop: constVoid }

/** What a hooks ward is made with besides its runes: its own Features, a `makeWard`'s, and how it tells its element. */
export interface CoreWardOptions {
  /** Its own Features, read before the page's: a `makeWard`'s, given at once. None for `createWard`'s, whose ward brings its own. */
  readonly features?: Feature.FeatureSection | undefined
  /** Told each element it's handed, with the ward: what a leaving row finds inside its own. */
  readonly handed: (element: HTMLElement, ward: object) => void
  /** Told, in development, that an element's props read its `style`. */
  readonly styled: (ward: object) => void
  /**
   * Told as it starts to leave, with whether it's shown, how to hold its leave and the element it leaves
   * from: what leaves with it, its followers with an exit of their own and the twins inside it, each holding
   * it until it has landed. What it keeps of that leave is handed back.
   */
  readonly leaving: (ward: object, shown: Accessor<boolean>, hold: () => () => void, element: HTMLElement | undefined) => Leaving
  /** Told, in development, its own `exit` and its `animate` as it starts to leave: for the hooks' word on an exit that can't be laid over it. */
  readonly exitChecked?: ((exit: unknown, animate: unknown) => void) | undefined
  /** Its Subject's tag, where it's known as it's made: an SVG element's attribute keys start as attributes. */
  readonly tag?: string | undefined
  /** The Layout group a rune puts it in, its id joined to the one around it: the group around it where none does. */
  readonly group?: { readonly id: string | undefined } | undefined
  /** What its drag's grips give it, a ward's that drags: what its element hears of its drag, and its base style. */
  readonly drag?: CoreDrag | undefined
}

/** What a ward that drags is given of its grips: what `DomWard` hears its drag by, and its style under the user's. */
export interface CoreDrag {
  readonly given: Pick<DomWard.Given, "onDragSample" | "onLayoutHandle" | "onInput" | "dragListen" | "dragAxis">
  readonly base: (() => object | undefined) | undefined
}

/** No drag's pieces: a ward's that doesn't drag. */
const NO_DRAG: CoreDrag["given"] = {}

/** Its drag's samples, each told to its grips' site where it drags, then to each drag sensor given it (`createDrag(ward)`). */
const samplesTo = (drag: CoreDrag | undefined, sensors: ReadonlySet<(sample: Drag.Sample) => void>): ((sample: Drag.Sample) => void) => {
  const site = UndefinedOr.match(drag, { onUndefined: constUndefined, onDefined: (on) => on.given.onDragSample })
  return (sample) => {
    if (Predicate.isNotUndefined(site)) site(sample)
    Iter.forEach(sensors, (sensor) => sensor(sample))
  }
}

/** A handle's state, kept on it under {@link HELD}: what its members read. */
interface Held {
  readonly core: DomWard.DomWard
  readonly owner: Owner | null
  readonly provider: (props: { readonly children?: JSX.Element }) => JSX.Element
  readonly read: (key: string) => Accessor<unknown>
  readonly with: (own: WardWithProps) => WardProps
  readonly share: object
  /** The element its ref was last handed, followed. */
  readonly element: Accessor<HTMLElement | undefined>
  /** Its waits and listeners, made at the first, with what of core's it hears for them. */
  events: Waiters<HookEvents> | undefined
  heard: Set<string> | undefined
  stops: Array<() => void>
  gone: boolean
  /** `"ready"`: whether its first was told, and the promise kept for it, made at the first ask. */
  ready: boolean
  readyPromise: Promise<undefined> | undefined
  readyResolve: ((value: undefined) => void) | undefined
  /** Each read handed out, made at its first. */
  reads: Map<string, unknown> | undefined
  settled: Accessor<WardSettled | Failure | undefined> | undefined
  tapped: Accessor<WardPressInfo | undefined> | undefined
}

/** A failed landing, as `settled()`'s memo holds it: read, it throws its error. */
class Failure {
  readonly error: unknown
  constructor(error: unknown) {
    this.error = error
  }
}

/** Where a handle keeps its {@link Held}: on itself, not enumerable, so a spread never sees it. */
const HELD: unique symbol = Symbol("wardic.hooks.core")

/** A handle's {@link Held}. */
const heldOf = (ward: object): Held => (ward as { readonly [HELD]: Held })[HELD]

/** Whether `ward` is a hooks ward run by core's ward: what the hooks' own glue leaves alone. */
export const isCoreHookWard = (ward: unknown): boolean => Predicate.hasProperty(ward, HELD)

/** The element a hooks ward core's ward runs is on, followed: none for any other. */
export const coreElementOf = (ward: unknown): Accessor<HTMLElement | undefined> | undefined => {
  if (!isCoreHookWard(ward)) return undefined
  return heldOf(ward as object).element
}

/** The core ward a hooks ward runs on, where it runs on one. */
export const coreOf = (ward: unknown): Ward.Any | undefined => {
  if (!isCoreHookWard(ward)) return undefined
  return heldOf(ward as object).core
}

const GONE = "The ward went before its next event."

// --- Its events ---------------------------------------------------------------

/** A pointer's or a press's payload in the hooks' terms: its `point`, its `input` where it has one, and its element. */
const pointOf = (event: { readonly subject: object; readonly point: unknown }): unknown => ({ point: event.point, element: event.subject })
const pressOf = (event: { readonly subject: object; readonly point: unknown; readonly input: unknown }): unknown => ({ point: event.point, input: event.input, element: event.subject })
const dragOf = (event: { readonly subject: object; readonly point: unknown; readonly offset: unknown; readonly delta: unknown; readonly velocity: unknown }): unknown => ({
  point: event.point,
  offset: event.offset,
  delta: event.delta,
  velocity: event.velocity,
  element: event.subject,
})
const dragEndOf = (event: { readonly subject: object; readonly point: unknown; readonly offset: unknown; readonly delta: unknown; readonly velocity: unknown; readonly endedBy: unknown }): unknown => ({
  point: event.point,
  offset: event.offset,
  delta: event.delta,
  velocity: event.velocity,
  endedBy: event.endedBy,
  element: event.subject,
})
const focusOf = (event: { readonly subject: object; readonly focusedWithin: boolean; readonly focused: object }): unknown => ({ element: event.subject, within: event.focusedWithin, focused: event.focused })
const settledOf = (event: { readonly definition: unknown; readonly target: unknown; readonly gestures: unknown }): unknown => ({ definition: event.definition, target: event.target, gestures: event.gestures })
const lockOf = (event: { readonly axis: unknown }): unknown => event.axis

/** Each event's payload as the hooks hand it out, from core's: `undefined` for those that carry nothing. */
// Q6: core's payloads name no Environment's types; the hooks' name the element.
const PAYLOADS: Readonly<Record<string, (event: never) => unknown>> = {
  settled: settledOf,
  hoverStart: pointOf,
  hover: pointOf,
  hoverEnd: pointOf,
  pressStart: pressOf,
  tap: pressOf,
  tapCancel: pressOf,
  panSessionStart: pointOf,
  panStart: dragOf,
  pan: dragOf,
  panEnd: dragEndOf,
  dragStart: dragOf,
  drag: dragOf,
  dragEnd: dragEndOf,
  directionLock: lockOf,
  focusStart: focusOf,
  focusEnd: focusOf,
}

/** `name`'s payload from core's `event`, as the hooks hand it out. */
const payloadOf = (name: string, event: unknown): unknown => UndefinedOr.match(PAYLOADS[name], { onUndefined: constUndefined, onDefined: (map) => map(event as never) })

/** `f` told each of core's `name` on `core`, from now on: its stop handed back. */
const onCore = (core: DomWard.DomWard, name: string, f: (event: unknown) => void): (() => void) => Ward.on(core, name as Ward.EventName<DomWard.Takes>, f)

/** `held`'s waits and listeners, made at the first: gone at once if its ward is. */
const eventsOf = (held: Held): Waiters<HookEvents> => {
  const known = held.events
  if (Predicate.isNotUndefined(known)) return known
  const made = new Waiters<HookEvents>(GONE)
  held.events = made
  if (held.gone) made.dispose()
  return made
}

/** What of core's `name` `held` hears, from the first wait or listener for it: each told to its waits and listeners. */
const hearing = (held: Held, name: string): void => {
  if (held.gone) return
  if (name === "ready") return
  let heard = held.heard
  if (Predicate.isUndefined(heard)) {
    heard = new Set()
    held.heard = heard
  }
  if (heard.has(name)) return
  heard.add(name)
  const events = eventsOf(held)
  held.stops.push(
    onCore(held.core, name, (event) => {
      events.tell(name as keyof HookEvents, () => payloadOf(name, event) as never)
    }),
  )
  // A landing that can't land fails its waits, as `settled()` throws it.
  if (name === "settled") {
    held.stops.push(
      onCore(held.core, "error", (event) => {
        events.fail("settled", (event as Ward.CoreEvents["error"]).failure)
      }),
    )
  }
}

/** `"ready"`, kept: one promise, made at the first ask, resolved as its first is told, or at once after. */
const readyOf = (held: Held): Promise<undefined> => {
  const known = held.readyPromise
  if (Predicate.isNotUndefined(known)) return known
  const made = new Promise<undefined>((resolve) => {
    if (held.ready) {
      resolve(undefined)
      return
    }
    held.readyResolve = resolve
  })
  held.readyPromise = made
  return made
}

/** A handle's events, as `next`, `each`, `when` and `on` read them. */
const waitableOf = (held: Held): Waitable<HookEvents> => ({
  wait: (name) => {
    if (name === "ready") return readyOf(held) as Promise<never>
    hearing(held, name as string)
    return eventsOf(held).wait(name)
  },
  listen: (name, listener) => {
    if (name === "ready") {
      readyOf(held).then(() => (listener as Listener<undefined>).next(undefined), constVoid)
      return constVoid
    }
    hearing(held, name as string)
    return eventsOf(held).listen(name, listener)
  },
})

// --- Its members ---------------------------------------------------------------

/** `held`'s read `name`, made by `make` at its first ask and kept: one accessor, standing alone, wherever it's read. */
const keptRead = <A>(held: Held, name: string, make: () => A): A => {
  let reads = held.reads
  if (Predicate.isUndefined(reads)) {
    reads = new Map()
    held.reads = reads
  }
  const known = reads.get(name)
  if (Predicate.isNotUndefined(known)) return known as A
  const made = make()
  reads.set(name, made)
  return made
}

/**
 * `settled()`: its last landing, pending while a change of its target runs, a failure thrown in its reader.
 * Made at its first read, under the ward's own owner.
 */
const settledMemoOf = (held: Held): Accessor<WardSettled | Failure | undefined> => {
  const known = held.settled
  if (Predicate.isNotUndefined(known)) return known
  const core = held.core
  let last: WardSettled | Failure | undefined
  let waiting: ((value: WardSettled | Failure | undefined) => void) | undefined
  const made = runWithOwner(held.owner, () => {
    const [turn, setTurn] = createSignal(0, { ownedWrite: true })
    let running = untrack(() => core.animating())
    const told = (): void => {
      const resolve = waiting
      waiting = undefined
      if (Predicate.isNotUndefined(resolve)) resolve(last)
      setTurn((n) => n + 1)
    }
    held.stops.push(
      onCore(core, "settled", (event) => {
        last = settledOf(event as Ward.SettledEvent) as WardSettled
        running = false
        told()
      }),
      onCore(core, "error", (event) => {
        last = new Failure((event as Ward.CoreEvents["error"]).failure)
        running = false
        told()
      }),
    )
    // A change that starts is pending from a microtask, as the Lifecycle's: one starts in Solid's flush.
    createEffect(
      () => core.animating(),
      (now) => {
        if (!now) return
        if (running) return
        running = true
        queueMicrotask(() => {
          if (running) setTurn((n) => n + 1)
        })
      },
      CLIENT_ONLY,
    )
    return createMemo((): WardSettled | Failure | undefined | PromiseLike<WardSettled | Failure | undefined> => {
      turn()
      if (!running) return last
      return new Promise((resolve) => {
        waiting = resolve
      })
    }, CLIENT_ONLY)
  })
  held.settled = made
  return made
}

/** `tapped()`: its last tap, pending while a press is held. Made at its first read, which asks for the press. */
const tappedMemoOf = (held: Held): Accessor<WardPressInfo | undefined> => {
  const known = held.tapped
  if (Predicate.isNotUndefined(known)) return known
  const core = held.core
  let last: WardPressInfo | undefined
  let held$ = false
  let waiting: ((value: WardPressInfo | undefined) => void) | undefined
  const made = runWithOwner(held.owner, () => {
    const [turn, setTurn] = createSignal(0, { ownedWrite: true })
    const ended = (): void => {
      held$ = false
      const resolve = waiting
      waiting = undefined
      if (Predicate.isNotUndefined(resolve)) resolve(last)
      setTurn((n) => n + 1)
    }
    held.stops.push(
      onCore(core, "pressStart", () => {
        held$ = true
        queueMicrotask(() => {
          if (held$) setTurn((n) => n + 1)
        })
      }),
      onCore(core, "tap", (event) => {
        last = pressOf(event as never) as WardPressInfo
        ended()
      }),
      onCore(core, "tapCancel", ended),
    )
    return createMemo((): WardPressInfo | undefined | PromiseLike<WardPressInfo | undefined> => {
      turn()
      if (!held$) return last
      return new Promise((resolve) => {
        waiting = resolve
      })
    }, CLIENT_ONLY)
  })
  held.tapped = made
  return made
}

/** A member that's a getter over the handle's state: what it hands out is made at its first read and kept. */
const member = <A>(name: string, make: (held: Held, ward: object) => A): PropertyDescriptor => ({
  configurable: true,
  get(this: object): A {
    const held = heldOf(this)
    return keptRead(held, name, () => make(held, this))
  },
})

/** The members every core hooks ward shares: one prototype over `Function.prototype`, so a ward is still a ref. */
const MEMBERS: object = Object.create(Function.prototype, {
  [WARD]: {
    configurable: true,
    get(this: object): object {
      return heldOf(this).share
    },
  },
  Provider: { configurable: true, get: function (this: object) { return heldOf(this).provider } },
  read: { configurable: true, get: function (this: object) { return heldOf(this).read } },
  with: { configurable: true, get: function (this: object) { return heldOf(this).with } },
  atom: member("atom", (held) => (key: string): Atom.Atom<unknown> => held.core.atom(key)),
  shown: member("shown", (held) => (): boolean => held.core.shown()),
  mounted: member("mounted", (held) => (): boolean => held.core.mounted()),
  exiting: member("exiting", (held) => (): boolean => held.core.exiting()),
  hold: member("hold", (held) => (): (() => void) => Ward.hold(held.core as Ward.Any)),
  hovering: member("hovering", (held) => (): boolean => held.core.hovering()),
  // A press a drag took over is over from the drag's start, where core's is over at its release.
  pressing: member("pressing", (held) => (): boolean => Bool.and(held.core.pressing(), Bool.not(held.core.dragging()))),
  dragging: member("dragging", (held) => (): boolean => held.core.dragging()),
  viewing: member("viewing", (held) => (): boolean => held.core.viewing()),
  focusing: member("focusing", (held) => (options?: FocusingOptions): boolean => held.core.focusing(options)),
  settled: member("settled", (held) => (): WardSettled | undefined => {
    const value = settledMemoOf(held)()
    if (value instanceof Failure) throw value.error
    return value
  }),
  tapped: member("tapped", (held) => (): WardPressInfo | undefined => tappedMemoOf(held)()),
  animating: member("animating", (_held, ward) => (): boolean => isPending(() => (ward as HookWard).settled())),
  next: member("next", (held) => (name: string): Promise<unknown> => waitableOf(held).wait(name as keyof HookEvents)),
  each: member("each", (held) => (name: string): AsyncIterable<unknown> => eachOf(waitableOf(held), name as never)),
  when: member("when", (held) => (name: string): Accessor<unknown> => {
    refuseExitWhen(name)
    return whenOf(waitableOf(held), name as keyof HookEvents)
  }),
  on: member("on", (held) => (name: string, fn: (value: unknown) => void): (() => void) => onOf(waitableOf(held), name as keyof HookEvents, fn)),
})

// --- Its spread and its Starting style ----------------------------------------------

/** What its Starting style reads of its runes: dom's config, and its `style`. */
interface StartingConfig extends WardConfig.WardConfig {
  readonly style?: object | string | undefined
  readonly follow?: unknown
  readonly enter?: boolean | undefined
}

/** Its runes as one config, each key read across them as core reads it. */
const configOf = (parts: ReadonlyArray<object>): StartingConfig =>
  new Proxy(
    {},
    {
      get: (_target, key) => {
        if (!Predicate.isString(key)) return undefined
        return CoreRune.acrossConfig(DomWords.words, parts, key)
      },
      has: (_target, key) => Predicate.isString(key) && Predicate.isNotUndefined(CoreRune.acrossConfig(DomWords.words, parts, key)),
    },
  ) as StartingConfig

/** A style with `.with()`'s over it, key by key: as it is with none. */
const styleOver = (own: object | string | undefined, extra: object | string | undefined): object | string | undefined => {
  if (Predicate.isUndefined(extra)) return own
  return Style.over(extra as Style.Style, own as Style.Style) as object | string
}

/** Whether `other` is an element other than `el` still on the page: a ward drives one element at a time. */
const stillOn = (other: HTMLElement | undefined, el: HTMLElement): boolean => {
  if (Predicate.isUndefined(other)) return false
  return Bool.and(other !== el, other.isConnected)
}

/** Whether `value` is an element: a ref's call, where any other is a spread's. */
const isElement = (value: unknown): value is HTMLElement => Predicate.hasProperty(value, "nodeType")

/** The Config transition of its nearest `WardicConfig`, as the first of its runes: its own when none of theirs gives one. */
const withConfigTransition = (runes: ReadonlyArray<object>, config: WardicConfigValue.WardicConfigValue | undefined): ReadonlyArray<object> => {
  if (Predicate.isUndefined(config)) return runes
  return [{ transition: config.transition }, ...runes]
}

/**
 * A ward's settings: its own `reducedMotion`, `skipAnimations` and `transformPagePoint` over `around`'s, where
 * its runes give any, each read as its runes join it; else `around`'s as they are.
 */
const ownSettings = (around: WardicConfigValue.WardicConfigValue | undefined, parts: ReadonlyArray<object>, config: object): WardicConfigValue.WardicConfigValue | undefined => {
  if (!givesSettings((key) => Arr.some(parts, (part) => key in part))) return around
  return settingsOver(around, (key) => (config as Readonly<Record<string, unknown>>)[key])
}

/**
 * A hooks ward of `runes`, run by core's ward: made in its component's body, as `createWard` is. Its Subject
 * is the element its spread is on, from the first that's on the page.
 */
export const coreWardOf = (runes: ReadonlyArray<object>, options: CoreWardOptions): HookWard => {
  const { context } = useWardContext()
  const runtime = useWardicRuntime()
  const around = useWardicConfig()
  const presence = usePresenceContext()
  const valueReads = ElementSetup.valueReadsOf(useWardicValueReads())
  const { project } = useWardicRenderer()
  const layoutGroup = UndefinedOr.match(options.group, { onUndefined: useLayoutGroupId, onDefined: (group) => group.id })
  const id = createUniqueId()
  // Its own owner (Q35): what it makes lives under it, and ends with it, as its component's owner ends.
  const owner = firstCallOwnerHere()
  const reactivity = reactivityIn(owner)
  const rune = CoreRune.joinAll(withConfigTransition(runes, around))
  const parts = CoreRune.partsOf(rune)
  const config = configOf(parts)
  // Its own settings, where its runes give any, over the config around it (the scopes round's Q10).
  const wardicConfig = ownSettings(around, parts, config)
  const reducedMotion = useWardicReducedMotion(wardicConfig)
  const skipAnimations = useWardicSkipAnimations(wardicConfig)
  // The ward it follows: core's, else its names from a `wardWith` ward's, else its tree's.
  const leader = untrack(() => config.follow)
  const follow = coreOf(leader)
  const parent = UndefinedOr.match(shareOf(leader), { onUndefined: useVariantContext, onDefined: (share) => share.provided })

  // Where it starts, as core works it out: what its Starting style draws. At its `animate` with no entrance
  // (`enter: false`, Q8), or under a presence that holds its first render there.
  const enter = untrack(() => config.enter)
  const blocked = Bool.or(enter === false, PresenceRecord.presenceBlocksInitial(presence))
  // What it inherits names from, as its node will: its leader's or its tree's for a Variant child, else nothing.
  const inherited = untrack(() => VariantTree.inheritedContext(config, parent))
  const start = untrack(() => Spine.startOf(config as Config.SpineConfig, inherited, blocked, untrack))
  const template = untrack(() => config.transformTemplate)
  // An SVG element's attribute keys as attributes, by its tag: the first render's on the ward and its spread.
  const tag = options.tag
  const seedOf = (values: Values.Values): Svg.SplitPatch => Svg.splitPatchForTag(tag, project(ElementSetup.drawnAtRest(values, false, template)))
  const startingOf = (values: Values.Values): Renderer.Patch => seedOf(values).style
  const seed = seedOf(start.initialValues)
  // A drag element's defaults, under the user's style, where it drags: its `drag` read once, as `wardWith` reads it.
  const drag = options.drag
  const dragDefaults = untrack(() => DragDefaults.dragDefaultsOf(config, { dragAxis: UndefinedOr.match(drag, { onUndefined: constUndefined, onDefined: (on) => on.given.dragAxis }) }))
  const freshStarting = (): Renderer.Patch => startingOf(Spine.startOf(config as Config.SpineConfig, inherited, false, untrack).initialValues)

  // `.with()`'s props, the latest call's: its style over the runes', key by key.
  let given: WardWithProps = {}
  const [withCalls, setWithCalls] = runWithOwner(owner, () => createSignal(0, { ownedWrite: true }))
  const userStyle = (): object | string | undefined => {
    withCalls()
    return styleOver(config.style, given.style as object | string | undefined)
  }
  const live = LiveStyle.createLiveStyle({ registry: Spine.registryOf(runtime), onDroppedTransform: undefined, reactivity, ownValues: valueReads.ownValues })
  const elementStyle = createElementStyle({
    userStyle,
    starting: seed.style,
    startingWith: (routed: Values.Values): Renderer.Patch => startingOf({ ...routed, ...start.initialValues }),
    live,
    defaults: dragDefaults,
    base: UndefinedOr.match(drag, { onUndefined: constUndefined, onDefined: (on) => on.base }),
    reactivity,
  })

  // Each drag sensor given it (`createDrag(ward)`), told every sample its drag tells.
  const samples = new Set<(sample: Drag.Sample) => void>()
  const core = runWithOwner(owner, () =>
    DomWard.makeUnsafe(rune, context, {
      follow,
      parent,
      presence: presence as Ward.MakeOptions["presence"],
      enter,
      reducedMotion,
      skipAnimations,
      id,
      reactivity,
      given: {
        ...UndefinedOr.match(drag, { onUndefined: () => NO_DRAG, onDefined: (on) => on.given }),
        onDragSample: samplesTo(drag, samples),
        transformPagePoint: WardicConfigValue.transformPagePointOf(wardicConfig),
        layoutGroup,
        elementStyle,
        live,
        features: options.features,
      } satisfies DomWard.Given,
    }),
  )

  // Its element: the last its ref was handed, and the one it's attached to.
  const [element, setElement] = runWithOwner(owner, () => createSignal<HTMLElement | undefined>(undefined, { ownedWrite: true }))
  // Its presence told each element it's handed as its ref is called, with its `key` and whether it's a twin, as
  // `wardWith`'s is: a presence matches a child back under its key with its leaver as it renders, before the attach.
  const handedTo = untrack(() => Spine.madeWith(presence as Ward.MakeOptions["presence"], setElement, config as Config.SpineConfig))
  let refdLast: HTMLElement | undefined
  let refdBefore: HTMLElement | undefined
  let fresh: HTMLElement | undefined
  let attachedTo: HTMLElement | undefined
  let detach: () => void = constVoid

  // What a component given it reads (a hooks ward's word: never driven), and what a ward that follows it takes.
  const share = Object.defineProperty({ internal: { handed: options.handed }, carries: true, chosen: false, parent, layoutGroup }, "provided", {
    enumerable: true,
    get: () => Ward.provided(core as Ward.Any),
  })
  const held: Held = {
    core,
    owner,
    provider: (props) =>
      createComponent(WardicVariantContext, {
        get value() {
          return UndefinedOr.match(Ward.provided(core as Ward.Any), { onUndefined: () => null, onDefined: identity })
        },
        get children() {
          return props.children
        },
      }) as JSX.Element,
    read: (key) => keptRead(held, `read:${key}`, () => (): unknown => core.read(key)),
    with: (own) => {
      given = own
      setWithCalls((n) => n + 1)
      return spreadPropsOf({ ref: { value: withRef(own.ref, self), enumerable: true }, style: styleKey, ...attributes })
    },
    share,
    element,
    events: undefined,
    heard: undefined,
    stops: [],
    gone: false,
    ready: false,
    readyPromise: undefined,
    readyResolve: undefined,
    reads: undefined,
    settled: undefined,
    tapped: undefined,
  }

  // `"ready"`, kept from its first: a wait asked after it is resolved already (HY2).
  held.stops.push(
    onCore(core, "ready", () => {
      held.ready = true
      const resolve = held.readyResolve
      held.readyResolve = undefined
      if (Predicate.isNotUndefined(resolve)) resolve(undefined)
    }),
  )

  // What leaves with it, as it starts to leave: its followers with an exit of their own (the gap grill's Q12),
  // and the twins inside it, handed home. What it keeps of the last leave is let go as it's shown again, as
  // it's gone and as it ends; whether it's shown again is watched from its first leave that handed any on.
  let leave: Leaving = HANDED_NOTHING
  let turnsWatched = false
  const forgetLeave = (): void => leave.forget()
  const watchTurns = (): void => {
    if (Bool.or(turnsWatched, held.gone)) return
    turnsWatched = true
    runWithOwner(owner, () =>
      createEffect(
        () => core.shown(),
        (on) => {
          if (on) forgetLeave()
        },
        CLIENT_ONLY,
      ),
    )
  }
  held.stops.push(
    onCore(core, "exitStart", () => {
      const checked = options.exitChecked
      if (Predicate.isNotUndefined(checked)) untrack(() => checked(config.exit, config.animate))
      forgetLeave()
      leave = options.leaving(self, () => core.shown(), () => Ward.hold(core as Ward.Any), attachedTo)
      // Out of the effect phase its leave starts in, where Solid makes nothing.
      if (leave !== HANDED_NOTHING) queueMicrotask(watchTurns)
    }),
  )
  // Its leave landed: an element the page has taken away since is left, so it runs nothing more on it. Shown
  // again, it's on the next element it's handed, afresh. One hidden where it is stays its Subject.
  held.stops.push(
    onCore(core, "exitComplete", () => {
      forgetLeave()
      queueMicrotask(() => {
        const el = attachedTo
        if (Predicate.isUndefined(el)) return
        if (el.isConnected) return
        const off = detach
        detach = constVoid
        off()
      })
    }),
  )

  // Attached once its element is on the page, as `wardWith` mounts: a ref is called before.
  runWithOwner(owner, () =>
    createEffect(
      element,
      (el) => {
        if (Predicate.isUndefined(el)) return
        if (el === attachedTo) return
        // Another element it was spread on, or the one it's on, still on the page: one element at a time.
        if (Bool.or(stillOn(refdBefore, el), stillOn(attachedTo, el))) throw misuse("WARDIC_WARD_ON_TWO_SUBJECTS", secondElement("ward(config)"))
        refdBefore = undefined
        // One that came after the last left the page enters fresh, its Starting style back on until its first commit.
        const enters = el === fresh
        Bool.match(enters, { onTrue: () => elementStyle.restart(untrack(freshStarting)), onFalse: elementStyle.notFresh })
        attachedTo = el
        detach = untrack(() => Ward.attachUnsafe(core as Ward.Any, el, { fresh: enters }))
      },
      CLIENT_ONLY_SYNC,
    ),
  )

  runWithOwner(owner, () =>
    onCleanup(() => {
      held.gone = true
      leave.drop()
      forgetLeave()
      Arr.forEach(held.stops.splice(0), (stop) => stop())
      UndefinedOr.map(held.events, (events) => events.dispose())
      detach()
      Ward.endUnsafe(core as Ward.Any)
    }),
  )

  // Each computation that read its style: one per element it's on, so a first read is an element being made.
  const styleReaders = new WeakSet<Owner>()
  const comesFresh = (): boolean => {
    const last = refdLast
    if (Predicate.isUndefined(last)) return false
    if (attachedTo !== last) return fresh === last
    return Bool.not(last.isConnected)
  }
  const renderedStyle = (): JSX.CSSProperties => {
    const user = userStyle()
    const reader = getOwner()
    if (Predicate.isNull(reader)) return elementStyle.style(user) as JSX.CSSProperties
    if (styleReaders.has(reader)) return elementStyle.style(user) as JSX.CSSProperties
    const style = Bool.match(comesFresh(), {
      onTrue: () => elementStyle.entering(user, untrack(freshStarting)),
      onFalse: () => elementStyle.style(user),
    })
    styleReaders.add(reader)
    if (DEV) options.styled(self)
    return style as JSX.CSSProperties
  }
  const styleKey: PropertyDescriptor = { get: renderedStyle, enumerable: true }
  const attributes = attributeKeysOf(seed.attrs, Predicate.isNotUndefined(dragDefaults))

  let spread: WardProps | undefined
  const self = ((value?: unknown): WardProps | undefined => {
    if (isElement(value)) {
      options.handed(value, self)
      const last = refdLast
      if (Predicate.isNotUndefined(last)) {
        if (last !== value) {
          refdBefore = last
          if (Bool.not(last.isConnected)) fresh = value
        }
      }
      refdLast = value
      handedTo(value)
      return undefined
    }
    if (Predicate.isUndefined(spread)) spread = spreadPropsOf({ ref: { value: self, enumerable: true }, style: styleKey, ...attributes })
    return spread
  }) as HookWard
  Object.setPrototypeOf(self, MEMBERS)
  // What a sensor or a scroll given it reads: its events, with the hooks' payloads, and its element.
  const sensed: CoreSensed = {
    listen: (name, listener) => onCore(core, name, (event) => listener.next(payloadOf(name, event) as never)),
    listenSamples: (sensor) => {
      samples.add(sensor)
      return () => void samples.delete(sensor)
    },
    element,
  }
  Object.defineProperties(self, {
    [HELD]: { value: held },
    [CORE_SENSED]: { value: sensed },
    ref: { value: self, enumerable: true },
    style: styleKey,
    ...attributes,
  })
  return self
}

/** A `.with()` ref beside the ward's own: the user's first. */
const withRef = (user: WardWithProps["ref"], self: (element: HTMLElement) => void): ((element: HTMLElement) => void) => {
  if (Predicate.isUndefined(user)) return self
  const refs = Arr.ensure(user) as ReadonlyArray<(element: HTMLElement) => void>
  return (element) => {
    Arr.forEach(refs, (ref) => ref(element))
    self(element)
  }
}
