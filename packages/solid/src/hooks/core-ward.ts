/**
 * A hooks ward run by core's ward on the page's Environment (`DomWard`): what `createWard` hands out for
 * a ward that has moved onto it, the same {@link HookWard} as one `wardWith` drives.
 *
 * - **Its ward** is core's, made with `DomWard.makeUnsafe` from its runes joined, under an owner of its own,
 *   whose reactivity it's made with and whose end ends it. Its Subject is the element its spread is on,
 *   attached once that element is on the page, and moved, afresh or not, as `wardWith`'s is.
 * - **Its spread** is a ref and its `style`: the Starting style until the gate's first commit, the user's
 *   from then (`ElementStyle`), its Live values the ones its element follows (`given.live`). Its start is
 *   drawn there, so its ward writes none of its own (`given.rendersStart`).
 * - **Its reads and its events** are core's, handed out as accessors that stand alone, each event's payload
 *   the hooks' own (`element` for core's `subject`), its exits `undefined`, its `ready` kept once told.
 * - **On a server** no ward is made: its look is `DomWard.starting`'s, written into the markup, which the
 *   browser's ward hydrates over.
 *
 * Every ward `createWard` and `createWards` make comes here (`ward.ts`); a `w.<tag>` element's and the components'
 * Reorder's stay `wardWith`'s.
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
import * as DomRenderer from "@wardic/dom/DomRenderer"
import * as OwnValues from "@wardic/dom/OwnValues"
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
import { constFalse, constTrue, constUndefined, constVoid, identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as Option from "effect/Option"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Atom from "effect/reactivity/Atom"
import * as Rec from "effect/Record"
import { type JSX, useHead } from "@solidjs/web"
import { type Accessor, createComponent, createEffect, createMemo, createSignal, createUniqueId, DEV, getOwner, isHydrating, isPending, latest, NotReadyError, onCleanup, type Owner, runWithOwner, untrack } from "solid-js"
import * as AppearAnimations from "@wardic/dom/unstable/AppearAnimations"
import { misuse, refuseExitWhen } from "../diagnostics.ts"
import type { WardEvents, WardPressInfo, WardSettled } from "../lifecycle.ts"
import { usePresenceContext } from "../presence.tsx"
import { appearStyle, useWardicAppear, useWardicNoscript, useWardicReducedMotion, useWardicRenderer, useWardicRuntime, useWardicSkipAnimations, useWardicValueReads } from "../provider.tsx"
import { CLIENT_ONLY, CLIENT_ONLY_SYNC, endableOwnerHere, reactivityIn } from "../solid-reactivity.ts"
import { useLayoutGroupId } from "../layout.tsx"
import { useVariantContext, WardicVariantContext } from "../variant-node.ts"
import { eachOf, type Listener, neverLands, NO_EVENTS, NO_ON, onOf, serverWhen, type Waitable, Waiters, whenOf } from "../waiters.ts"
import { attributeKeysOf, droppedTransformWarning, secondElement, shareOf, spreadPropsOf, WARD, type WardProps, type WardWithProps } from "../ward.tsx"
import { useWardContext } from "../ward-context.ts"
import { useWardicConfig } from "../wardic-config.tsx"
import type { FocusingOptions } from "./reads.ts"
import { givesSettings, runeGivesSettings, settingsOver } from "./settings.ts"
import { CORE_SENSED, type CoreSensed } from "./core-sensed.ts"
import { isLabels, isPlain, namesGesture, targetOf } from "./rune.ts"
import type { ExitEvents, HookWard } from "./ward.ts"

/** What a hooks ward's `next`, `each`, `when` and `on` hear: a ward's events, its exits and its `ready`. */
type HookEvents = WardEvents & ExitEvents & { readonly ready: undefined }

/** What a ward keeps of a leave for what it handed on as that started: its twins' handovers, and what the page keeps of them. */
export interface Leaving {
  /** What the page keeps of it let go: as it's shown again, as it's gone, and as its ward ends. */
  readonly forget: () => void
  /** Its handovers dropped at once: as its ward ends with any still running. */
  readonly drop: () => void
  /** What it handed on holds it no more: the handovers run on, and a twin that comes later isn't its to wait for. */
  readonly letGo: () => void
}

/** A leave that handed nothing on. */
export const HANDED_NOTHING: Leaving = { forget: constVoid, drop: constVoid, letGo: constVoid }

/** What a hooks ward is made with besides its runes: its own Features, a `makeWard`'s, and how it tells its element. */
export interface CoreWardOptions {
  /** Its own Features, read before the page's: a `makeWard`'s, given at once. None for `createWard`'s, whose ward brings its own. */
  readonly features?: Feature.FeatureSection | undefined
  /**
   * The loads it brings a Feature it uses by, one the page doesn't give: `createWard`'s. None for a `makeWard`'s,
   * which has its own Features alone, and says in development what it lacks.
   */
  // #1124's PR 4, Q16 (b).
  readonly loads?: DomWard.Loads | undefined
  /** Told each element it's handed, with the ward: what a leaving row finds inside its own. */
  readonly handed: (element: HTMLElement, ward: object) => void
  /** Told, in development, that an element's props read its `style`. */
  readonly styled: (ward: object) => void
  /**
   * Told as it starts to leave, with whether it's shown, how to hold its leave, the element it leaves from
   * and the presence that took it, where one has: what leaves with it, its followers with an exit of their
   * own, the twins inside it and, a presence's value, the wards inside it, each holding it until it has
   * landed. What it keeps of that leave is handed back.
   */
  readonly leaving: (ward: object, shown: Accessor<boolean>, hold: () => () => void, element: HTMLElement | undefined, by: TakenState | undefined) => Leaving
  /** Told as it goes on the page shown, where what took it says its mount pushes what's beside it: a list's row that comes after its first. */
  readonly moved?: (() => void) | undefined
  /** Told, in development, its own `exit` and its `animate` as it starts to leave: for the hooks' word on an exit that can't be laid over it. */
  readonly exitChecked?: ((exit: unknown, animate: unknown) => void) | undefined
  /** The Layout group a rune puts it in, its id joined to the one around it: the group around it where none does. */
  readonly group?: { readonly id: string | undefined } | undefined
  /**
   * Whether a presence may take it, as its runes are written: none gives it a `show` of its own. A presence
   * that takes it gives it `createPresence`'s word, or a leaving row's or value's it's inside, read through a
   * part of its runes it carries from the start, which gives none until then.
   */
  readonly takeable?: boolean | undefined
  /**
   * Called once, with the ward, as soon as it's made: its function runes called with it, each filling its slot
   * among its runes through `fill`, and what's read of its runes then handed back. Everything it reads of its
   * runes from then on, its start and its Starting style among them, reads them filled.
   */
  readonly finish: (ward: HookWard, fill: (slot: object, rune: object) => void) => CoreWardFinished
}

/** What a hooks ward's runes say once its function runes have filled their slots. */
export interface CoreWardFinished {
  /** Its Subject's tag, where it's known as it's made: an SVG element's attribute keys start as attributes. */
  readonly tag?: string | undefined
  /** What its drag's grips give it, a ward's that drags: what its element hears of its drag, and its base style. */
  readonly drag?: CoreDrag | undefined
  /** Whether a presence may still take it: none of its runes, its function runes' among them, gives it a `show`. */
  readonly takeable: boolean
}

/**
 * What a presence that takes a ward tells it of, read as each happens: the presence's word on whether it's
 * shown and mounted, what's told once it has gone, and what the presence says of what it leaves by.
 */
export interface TakenState {
  readonly shown: Accessor<boolean>
  readonly mounted: Accessor<boolean>
  readonly gone: () => void
  readonly sweeps: boolean
  readonly inert: boolean
  readonly affectsLayout: boolean
  /** Whether its leave can't turn round: it ended the twins it handed home, and comes back on a new element. */
  committed: boolean
  /** Whether its mount pushes what's beside it, told to the page's layout as it goes on the page: a list's row that comes after its first. */
  readonly mountMoves?: boolean | undefined
}

/** How a presence takes a ward with no `show` of its own: its word given to the part of its runes that carries it. */
interface Take {
  /** The part of its runes, last, whose `show` is its presence's word: none until it's given. */
  readonly part: object
  readonly drive: (word: Accessor<boolean>) => void
  /** Whether its runes give it an `animate` or an `exit`: somewhere to leave by, once its function runes have run. */
  leaves: boolean
  /** The presence that took it, where one has. */
  by: TakenState | undefined
  /** Whether its reads of whether it's shown and mounted are that presence's: `createPresence`'s are. */
  reads: boolean
  /**
   * What its ward gives `DomWard`, once it's made: told `leavesWith` as a leaving row or presence value it's inside
   * takes it, whose element goes with that one's. None on a server.
   */
  given: { leavesWith?: boolean | undefined } | undefined
}

/** What a ward that drags is given of its grips: what `DomWard` hears its drag by, and its style under the user's. */
export interface CoreDrag {
  readonly given: Pick<DomWard.Given, "onDragSample" | "onLayoutHandle" | "onInput" | "dragListen" | "dragAxis" | "controllable">
  readonly base: (() => object | undefined) | undefined
}

/** No drag's pieces: a ward's that doesn't drag. */
const NO_DRAG: CoreDrag["given"] = {}

/** Its drag's samples, each told to its grips' site where it drags, then to each drag sensor given it (`createDrag(ward)`). */
const samplesTo = (drag: CoreDrag | undefined, sensors: () => ReadonlySet<(sample: Drag.Sample) => void> | undefined): ((sample: Drag.Sample) => void) => {
  const site = UndefinedOr.match(drag, { onUndefined: constUndefined, onDefined: (on) => on.given.onDragSample })
  return (sample) => {
    if (Predicate.isNotUndefined(site)) site(sample)
    UndefinedOr.map(sensors(), (given) => Iter.forEach(given, (sensor) => sensor(sample)))
  }
}

/**
 * What a presence or a list reads of a hooks ward core's ward runs, on a server as in a browser: how it's
 * taken, the list whose row it is, and what it holds of its leave. Kept on it under {@link HELD}.
 */
interface Place {
  /** Its core ward: none on a server, where no ward is made (ADR-0078 decision 9). */
  readonly core: DomWard.DomWard | undefined
  /** The element its ref was last handed, followed: none on a server, where no ref is called. */
  readonly element: Accessor<HTMLElement | undefined>
  /** How a presence takes it, a ward with no `show` of its own: none for one with a `show`, its function runes' among them. */
  take: Take | undefined
  /** The list whose row it is, which its `show` is: what's told of its leave is told to it, as to a presence that took it. */
  row: TakenState | undefined
  /** What it was handed on its last leave: let go of as one at its list's word. */
  readonly letGo: () => void
  /** Whether the next element it's handed enters afresh, from its `initial`: its presence said so, or its value went. */
  freshNext: boolean
  /** Whether it's on an element now. */
  readonly attached: () => boolean
  /** Whether it has an exit of its own to leave by, tracked: its `exit`, else its `initial`; none with `exit: false`. */
  readonly exits: () => boolean
  /** Its `when` of its own exits, for the presence that took it: pending on a server, where nothing leaves. */
  readonly exitsWhen: (name: "exitStart" | "exitComplete") => Accessor<unknown>
  /** Ends it now, its element kept: a `layoutId` twin's, as the leaving ward that holds it hands it home. Nothing on a server. */
  readonly end: () => void
}

/** A handle's state in a browser, kept on it under {@link HELD}: what its members read. */
interface Held extends Place {
  readonly core: DomWard.DomWard
  readonly owner: Owner | null
  readonly provider: (props: { readonly children?: JSX.Element }) => JSX.Element
  readonly read: (key: string) => Accessor<unknown>
  readonly with: (own: WardWithProps) => WardProps
  readonly share: object
  /** Its waits and listeners, made at the first, with what of core's it hears for them. */
  events: Waiters<HookEvents> | undefined
  heard: Set<string> | undefined
  gone: boolean
  /** `"ready"`: whether its first was told, and the promise kept for it, made at the first ask. */
  ready: boolean
  readyPromise: Promise<undefined> | undefined
  readyResolve: ((value: undefined) => void) | undefined
  /** Each read handed out, made at its first. */
  reads: Map<string, unknown> | undefined
  settled: Accessor<WardSettled | Failure | undefined> | undefined
  tapped: Accessor<WardPressInfo | undefined> | undefined
  /** What it hears of its child's leave from the presence it was made under: one a presence may take, made under one. */
  watched: Watched | undefined
}

/**
 * What a ward made under a presence (`<Presence>`) with no leave of its own hears of its child's leave from that
 * presence, kept past its owner's end, which comes with its child's: whether its child is still there and whether
 * it has gone, and the presence's hold on the leave under way. Its exits are told to its own waiters, which its
 * owner's end leaves while the watch is on. Its own until a presence of the hooks' takes it (`createPresence`, a
 * leaving row's or value's).
 */
interface Watched {
  readonly present: Accessor<boolean>
  readonly ended: Accessor<boolean>
  /** The presence's hold on the leave under way, from the leave to its end: none before or after. */
  late: (() => () => void) | undefined
  /** Whether it still hears of its child: until it has gone. */
  on: boolean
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

/** A handle's {@link Held}: a browser's, whose members read it. */
const heldOf = (ward: object): Held => (ward as { readonly [HELD]: Held })[HELD]

/** A handle's {@link Place}, on a server as in a browser. */
const placeOf = (ward: object): Place => (ward as { readonly [HELD]: Place })[HELD]

/** Whether `ward` is a hooks ward run by core's ward, a server's among them: what the hooks' own glue leaves alone. */
export const isCoreHookWard = (ward: unknown): boolean => Predicate.hasProperty(ward, HELD)

/** The element a hooks ward core's ward runs is on, followed: none for any other. */
export const coreElementOf = (ward: unknown): Accessor<HTMLElement | undefined> | undefined => {
  if (!isCoreHookWard(ward)) return undefined
  return placeOf(ward as object).element
}

/** The core ward a hooks ward runs on, where it runs on one: none on a server. */
export const coreOf = (ward: unknown): Ward.Any | undefined => {
  if (!isCoreHookWard(ward)) return undefined
  return placeOf(ward as object).core
}

/** `row`'s drag started again on its Subject, where it runs on core's ward: what a grip made late asks (#1129). */
export const rewatchCoreDrag = (row: object): void => void UndefinedOr.map(coreOf(row), (core) => Ward.rewatch(core, "drag"))

/** How a presence takes `ward`, a hooks ward core's ward runs with no `show` of its own, not taken yet: none for any other. */
const takeOf = (ward: object): Take | undefined => {
  if (!isCoreHookWard(ward)) return undefined
  const take = placeOf(ward).take
  if (Predicate.isUndefined(take)) return undefined
  if (Predicate.isNotUndefined(take.by)) return undefined
  return take
}

/** Whether a presence may still take `ward`, a hooks ward core's ward runs: one with no `show` of its own, not taken yet. */
export const coreTakeable = (ward: object): boolean => Predicate.isNotUndefined(takeOf(ward))

/** Whether `ward`, one a presence may take, has somewhere to leave by: its runes give an `animate` or an `exit`. */
export const coreLeaves = (ward: object): boolean => UndefinedOr.match(takeOf(ward), { onUndefined: constFalse, onDefined: (take) => take.leaves })

/** Whether a presence took `ward`, a hooks ward core's ward runs, and how: none where none has. */
export const coreTakenBy = (ward: object): TakenState | undefined => {
  if (!isCoreHookWard(ward)) return undefined
  return byOf(placeOf(ward).take)
}

/** The presence that took a ward by `take`, where one has. */
const byOf = (take: Take | undefined): TakenState | undefined => {
  if (Predicate.isUndefined(take)) return undefined
  return take.by
}

/** What `held`'s leave is told to: the presence that took it, else the list whose row it is; none for any other. */
const takerOf = (held: Place): TakenState | undefined => UndefinedOr.match(byOf(held.take), { onUndefined: () => held.row, onDefined: identity })

/**
 * Makes `ward`, a hooks ward core's ward runs, a list's row: what's told of its leave is told to `row`, as to a
 * presence that took it, its `gone` as its leave lands. False for any other ward.
 */
// #1124's PR 4, Q4's step 4: `createWards`' rows, whose `show` is their list's.
export const coreRow = (ward: object, row: TakenState): boolean => {
  if (!isCoreHookWard(ward)) return false
  placeOf(ward).row = row
  return true
}

/** `ward`, a hooks ward core's ward runs, leaves by its own exit alone from here on: what it handed on, and what it took to leave with it, hold it no more. */
export const coreLetGo = (ward: object): void => {
  if (!isCoreHookWard(ward)) return
  placeOf(ward).letGo()
}

/**
 * Takes `ward`, a hooks ward core's ward runs with no `show` of its own, for a presence: its `show` from now
 * on `word`, and what's told of its leave told to `by`. With `reads`, `createPresence`'s, its own `shown()`,
 * `mounted()` and `exiting()` are the presence's, and each value's element is a new one, entered afresh.
 * False where it can't be taken: it has a `show`, or a presence has it already.
 */
export const coreTake = (ward: object, word: Accessor<boolean>, by: TakenState, reads: boolean): boolean => {
  const take = takeOf(ward)
  if (Predicate.isUndefined(take)) return false
  take.by = by
  take.reads = reads
  take.drive(word)
  return true
}

/**
 * Takes `ward` as {@link coreTake} does, for a leaving row or presence value it's inside: its element goes with
 * that one's, so as it leaves it stays drawn where its own exit left it, never off show. False where it can't be taken.
 */
// The storefront's /layout/browse (owner, 2026-12-14): a leaving card's pieces were off show (`display: none`) as it
// began to leave, so it faded with nothing in it drawn; `wardWith`'s stayed, as what took them went.
export const coreTakeInside = (ward: object, word: Accessor<boolean>, by: TakenState): boolean => {
  const take = takeOf(ward)
  if (Predicate.isUndefined(take)) return false
  const given = take.given
  if (Predicate.isNotUndefined(given)) given.leavesWith = true
  return coreTake(ward, word, by, false)
}

/** Whether `ward`, a hooks ward core's ward runs, is on an element now: what a presence's value waits on as it leaves. */
export const coreAttached = (ward: object): boolean => {
  if (!isCoreHookWard(ward)) return false
  return placeOf(ward).attached()
}

/** Whether `ward`, a hooks ward core's ward runs, has an exit of its own to leave by, tracked: none for any other. */
export const coreExits = (ward: object): boolean => {
  if (!isCoreHookWard(ward)) return false
  return placeOf(ward).exits()
}

/**
 * `ward`, a hooks ward core's ward runs that's on no element, leaves at once as its list lets it go: its
 * `exitStart`, then its `exitComplete`, told together, as a ward's with nothing to move. Its ward ends with its row.
 */
// #1124's PR 4, Q13 (b): a `createWards` row whose item left before it was ever on the page.
export const coreLeftAtOnce = (ward: object): void => {
  if (!isCoreHookWard(ward)) return
  const held = heldOf(ward)
  if (held.gone) return
  const events = held.events
  if (Predicate.isUndefined(events)) return
  events.tell("exitStart", constUndefined)
  events.tell("exitComplete", constUndefined)
}

/** Ends `ward`, a hooks ward core's ward runs, now, its element kept: a `layoutId` twin's, as the leaving ward that holds it hands it home. */
export const coreEnd = (ward: object): void => {
  if (!isCoreHookWard(ward)) return
  placeOf(ward).end()
}

/** Says the next element `ward`, a hooks ward core's ward runs, is handed enters afresh, from its `initial`. */
export const coreFresh = (ward: object): void => {
  if (!isCoreHookWard(ward)) return
  placeOf(ward).freshNext = true
}

/** A hooks ward's `when` of its own exits, core's ward running it, for the presence that took it: its own `when` takes none. */
export const coreExitsWhen =
  (ward: object) =>
  <E extends "exitStart" | "exitComplete">(name: E): Accessor<HookEvents[E]> =>
    placeOf(ward).exitsWhen(name) as Accessor<HookEvents[E]>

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

/** `held`'s waits and listeners, made at the first: gone at once if its ward is, and no presence it watches is still to tell its exits. */
const eventsOf = (held: Held): Waiters<HookEvents> => {
  const known = held.events
  if (Predicate.isNotUndefined(known)) return known
  const made = new Waiters<HookEvents>(GONE)
  held.events = made
  if (Bool.and(held.gone, Predicate.isUndefined(watchingNow(held)))) made.dispose()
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
  onCore(held.core, name, (event) => {
    events.tell(name as keyof HookEvents, () => payloadOf(name, event) as never)
  })
  // A landing that can't land fails its waits, as `settled()` throws it.
  if (name === "settled") {
    onCore(held.core, "error", (event) => {
      events.fail("settled", (event as Ward.CoreEvents["error"]).failure)
    })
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

/** What `held` heard of its child's leave from the presence it was made under, while no presence of the hooks' has taken it: what its reads read. */
const watchOf = (held: Held): Watched | undefined => {
  if (Predicate.isNotUndefined(byOf(held.take))) return undefined
  return held.watched
}

/** {@link watchOf}, while it still hears of its child: until its child has gone. */
const watchingNow = (held: Held): Watched | undefined => {
  const watched = watchOf(held)
  if (Predicate.isUndefined(watched)) return undefined
  if (!watched.on) return undefined
  return watched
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
    onCore(core, "settled", (event) => {
      last = settledOf(event as Ward.SettledEvent) as WardSettled
      running = false
      told()
    })
    onCore(core, "error", (event) => {
      last = new Failure((event as Ward.CoreEvents["error"]).failure)
      running = false
      told()
    })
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
    onCore(core, "pressStart", () => {
      held$ = true
      queueMicrotask(() => {
        if (held$) setTurn((n) => n + 1)
      })
    })
    onCore(core, "tap", (event) => {
      last = pressOf(event as never) as WardPressInfo
      ended()
    })
    onCore(core, "tapCancel", ended)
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

/** The presence whose word `held`'s reads of whether it's shown and mounted are: `createPresence`'s, once it has taken it. */
const readsBy = (held: Place): TakenState | undefined => {
  const take = held.take
  if (Predicate.isUndefined(take)) return undefined
  if (!take.reads) return undefined
  return take.by
}

/** `shown()`: its presence's word, where one gives its reads, else its child still there, under a presence it watches, else its ward's. */
const shownOf = (held: Held): boolean => {
  const by = readsBy(held)
  if (Predicate.isNotUndefined(by)) return by.shown()
  return UndefinedOr.match(watchOf(held), { onUndefined: () => held.core.shown(), onDefined: (watched) => watched.present() })
}

/** `mounted()`: its presence's value on the page, where one gives its reads, else its child not gone yet, under a presence it watches, else its ward's. */
const mountedOf = (held: Held): boolean => {
  const by = readsBy(held)
  if (Predicate.isNotUndefined(by)) return by.mounted()
  return UndefinedOr.match(watchOf(held), { onUndefined: () => held.core.mounted(), onDefined: (watched) => Bool.not(watched.ended()) })
}

/** `exiting()`: on the page and not shown, by its presence's word where one gives its reads, or the one it watches, else its ward's. */
const exitingOf = (held: Held): boolean => {
  const by = readsBy(held)
  if (Predicate.isUndefined(by)) {
    if (Predicate.isUndefined(watchOf(held))) return held.core.exiting()
    if (shownOf(held)) return false
    return mountedOf(held)
  }
  if (by.shown()) return false
  return by.mounted()
}

/** `hold()`: the presence's hold on its child's leave under way, under a presence it watches, else its ward's. */
const holdOf = (held: Held): (() => void) => {
  const watched = watchOf(held)
  if (Predicate.isUndefined(watched)) return Ward.hold(held.core as Ward.Any)
  const late = watched.late
  if (Predicate.isUndefined(late)) return constVoid
  return late()
}

/**
 * `pressing()`: pressed, and no drag has taken the press over. Its drag read only while it's pressed, so the memo
 * follows no drag while it isn't: a statement, as `Bool.and` reads both (#460, Q8).
 */
const pressingOf = (held: Held): boolean => {
  if (!held.core.pressing()) return false
  return !held.core.dragging()
}

/**
 * A gesture's read, `read` as a memo under its ward's owner: a change of its ward's state that leaves the
 * answer as it was tells no reader, as `wardWith`'s reads, each a signal, tell none.
 */
const memoRead = (held: Held, read: () => boolean): Accessor<boolean> => runWithOwner(held.owner, () => createMemo(read, CLIENT_ONLY_SYNC))

/** `focusing(options)`: a memo for each count of a focus it's asked for, made at its first. */
const focusReadsOf = (held: Held): ((options?: FocusingOptions) => boolean) => {
  const reads = new Map<string, Accessor<boolean>>()
  return (options) => {
    const key = UndefinedOr.match(options, { onUndefined: () => "", onDefined: (counted) => `${counted.within === true} ${counted.visible === true}` })
    const known = reads.get(key)
    if (Predicate.isNotUndefined(known)) return known()
    const made = memoRead(held, () => held.core.focusing(options))
    reads.set(key, made)
    return made()
  }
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
  shown: member("shown", (held) => (): boolean => shownOf(held)),
  mounted: member("mounted", (held) => (): boolean => mountedOf(held)),
  exiting: member("exiting", (held) => (): boolean => exitingOf(held)),
  hold: member("hold", (held) => (): (() => void) => holdOf(held)),
  hovering: member("hovering", (held) => memoRead(held, () => held.core.hovering())),
  // A press a drag took over is over from the drag's start, where core's is over at its release.
  pressing: member("pressing", (held) => memoRead(held, () => pressingOf(held))),
  dragging: member("dragging", (held) => memoRead(held, () => held.core.dragging())),
  viewing: member("viewing", (held) => memoRead(held, () => held.core.viewing())),
  focusing: member("focusing", (held) => focusReadsOf(held)),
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
  readonly show?: unknown
}

/** Its runes now, each slot as what filled it, and the keys they give, read once a list of them (PR 4's Q20). */
interface Parts {
  readonly parts: ReadonlyArray<object>
  readonly keys: ReadonlySet<string>
}

/** `parts` and the keys they give. */
const partsWith = (parts: ReadonlyArray<object>): Parts => ({ parts, keys: CoreRune.keysGiven(parts) })

/** `key` across `now`'s parts as core reads it: none, read at once, where none of them gives it. */
const configKey = (now: Parts, key: string): unknown => {
  if (!CoreRune.configGives(now.keys, key)) return undefined
  return CoreRune.acrossConfig(DomWords.words, now.parts, key)
}

/** Its runes as one config, each key read across them as core reads it: `parts` as they are now, each slot as what filled it. */
const configOf = (parts: () => Parts): StartingConfig =>
  new Proxy(
    {},
    {
      get: (_target, key) => {
        if (!Predicate.isString(key)) return undefined
        return configKey(parts(), key)
      },
      has: (_target, key) => Predicate.isString(key) && Predicate.isNotUndefined(configKey(parts(), key)),
    },
  ) as StartingConfig

/**
 * `config` as a ward's making reads it, as `wardWith`'s setup reads its config: each key untracked, with no
 * reader, and in flight (`latest`). One still loading reads as none, and is noted in `pending`: a read with
 * an owner would halt Solid, and one with none just throws.
 */
/** The keys still loading as a ward was made: made at the first. */
interface Pending {
  keys: Set<string> | undefined
}

const atMaking = (config: StartingConfig, pending: Pending, parts: () => Parts): StartingConfig =>
  new Proxy(
    {},
    {
      get: (_target, key) => {
        if (!Predicate.isString(key)) return undefined
        return readAtMaking(config, key, pending, parts)
      },
      has: (_target, key) => Predicate.isString(key) && Predicate.isNotUndefined(readAtMaking(config, key, pending, parts)),
    },
  ) as StartingConfig

/** `config`'s `key`, as {@link atMaking} reads it: none, read at once, where none of its runes gives it. */
const readAtMaking = (config: StartingConfig, key: string, pending: Pending, parts: () => Parts): unknown => {
  if (!CoreRune.configGives(parts().keys, key)) return undefined
  try {
    return runWithOwner(null, () => untrack(() => latest(() => (config as Readonly<Record<string, unknown>>)[key])))
  } catch (error) {
    if (!(error instanceof NotReadyError)) throw error
    let keys = pending.keys
    if (Predicate.isUndefined(keys)) {
      keys = new Set()
      pending.keys = keys
    }
    keys.add(key)
    return undefined
  }
}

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

/** Whether a ward of `config` has an exit of its own to leave by: its `exit`, else its `initial`; none with `exit: false`. */
const exitsBy = (config: StartingConfig): boolean => {
  const own: unknown = config.exit
  if (own === false) return false
  if (Predicate.isNotUndefined(own)) return true
  const initial = config.initial
  if (initial === false) return false
  return Predicate.isNotUndefined(initial)
}

/** Whether `value` is an element: a ref's call, where any other is a spread's. */
const isElement = (value: unknown): value is HTMLElement => Predicate.hasProperty(value, "nodeType")

/** Whether a rune gives an `animate` or an `exit`: somewhere a ward a presence takes leaves by. */
const givesLeave: (rune: object) => boolean = /*#__PURE__*/ Predicate.or(
  (rune: object) => Predicate.hasProperty(rune, "animate"),
  (rune: object) => Predicate.hasProperty(rune, "exit"),
)

/**
 * How a presence takes a ward made under `owner`: a part whose `show` is the presence's word, followed, and
 * none until it's given. Given in a component's body, as `createPresence` is called. Whether it has somewhere
 * to leave by is read once its function runes have run.
 */
const takeFor = (owner: Owner | null): Take => {
  const [word, setWord] = runWithOwner(owner, () => createSignal<Accessor<boolean> | undefined>(undefined, { ownedWrite: true }))
  const part = Object.defineProperty({}, "show", { enumerable: true, get: word })
  return {
    part,
    drive: (given) => void setWord(() => given),
    leaves: false,
    by: undefined,
    reads: false,
    given: undefined,
  }
}

/** `runes` with a take's part last, where it has one. */
const withTake = (runes: ReadonlyArray<object>, take: Take | undefined): ReadonlyArray<object> =>
  UndefinedOr.match(take, { onUndefined: () => runes, onDefined: (made) => [...runes, made.part] })

/**
 * What gives a leaving ward the `custom` it started to leave with, as a part after its runes: nothing while
 * it's shown, so its runes' own is read, and from its leave's start until it's shown again the one read then.
 * An exit resolves once, as it leaves (ADR-0048): one that changes after doesn't turn it round.
 */
interface CustomKept {
  readonly part: object
  /** Whether its ward is shown: its own word, read once it's made. */
  shown: () => boolean
  /** The `custom` its leave started with. */
  leftWith: unknown
}

/** A {@link CustomKept}, its part read as its ward reads `custom`: an accessor of the kept one while it leaves. */
const customKeptOf = (): CustomKept => {
  const kept: CustomKept = { part: {}, shown: constTrue, leftWith: undefined }
  Object.defineProperty(kept.part, "custom", {
    enumerable: true,
    get: () => Bool.match(kept.shown(), { onTrue: constUndefined, onFalse: () => (): unknown => kept.leftWith }),
  })
  return kept
}

/** Whether a ward's runes may give it a `custom`: one gives it, or a function rune's empty slot may once it's filled. */
const mayGiveCustom = (runes: ReadonlyArray<object>): boolean => Arr.some(runes, (rune) => Bool.or("custom" in rune, Arr.isArrayEmpty(Object.keys(rune))))

/** `runes` with a kept `custom`'s part last, where it has one. */
const withCustomKept = (runes: ReadonlyArray<object>, kept: CustomKept | undefined): ReadonlyArray<object> =>
  UndefinedOr.match(kept, { onUndefined: () => runes, onDefined: (made) => [...runes, made.part] })

/** The Config transition of its nearest `WardicConfig`, as the first of its runes: its own when none of theirs gives one. */
const withConfigTransition = (runes: ReadonlyArray<object>, config: WardicConfigValue.WardicConfigValue | undefined): ReadonlyArray<object> => {
  if (Predicate.isUndefined(config)) return runes
  return [{ transition: config.transition }, ...runes]
}

/** A rune as it's written that may give a ward its own settings: one that gives one, or a slot a function rune fills later. */
// #1124's PR 4, the fourth speed pass (Q32).
const mayGiveSettings: (rune: object) => boolean = /*#__PURE__*/ Predicate.or((rune: object) => Rec.isEmptyRecord(rune as Readonly<Record<string, unknown>>), runeGivesSettings)

/** Whether a ward's settings may be its own: a config around it, or a rune that may give one. */
const ownsSettingsOf = (around: WardicConfigValue.WardicConfigValue | undefined, runes: ReadonlyArray<object>): boolean => {
  if (Predicate.isNotUndefined(around)) return true
  return Arr.some(runes, mayGiveSettings)
}

/** `read`, where a ward's settings may be its own: none where they're its page's, which core reads itself. */
const ownRead = (owns: boolean, read: () => boolean): (() => boolean) | undefined => {
  if (!owns) return undefined
  return read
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
 * A hooks ward of `runes`, run by core's ward: made in its component's body, as `createWard` is. A function
 * rune among them is an empty slot, filled as `options.finish` calls it with the ward. Its Subject is the
 * element its spread is on, from the first that's on the page.
 */
// #1124's PR 4, Q4's step 3 (ADR-0078 decision 9, the Limits' fills before the first need): the ward, its
// state and its handle are made first, so a function rune is called with the real ward; what's read of its
// runes, its settings, its start, its Starting style and its drag among them, is read once they're filled.
export const coreWardOf = (runes: ReadonlyArray<object>, options: CoreWardOptions): HookWard => {
  const { context } = useWardContext()
  const runtime = useWardicRuntime()
  const around = useWardicConfig()
  const presence = usePresenceContext()
  const valueReads = ElementSetup.valueReadsOf(useWardicValueReads())
  const { project } = useWardicRenderer()
  const layoutGroup = UndefinedOr.match(options.group, { onUndefined: useLayoutGroupId, onDefined: (group) => group.id })
  const id = createUniqueId()
  // Its own owner (Q35): what it makes lives under it, and ends with it, as its component's owner ends, or
  // sooner, a twin's, as the leaving ward that holds it ends it (`Place.end`).
  const { owner, end } = endableOwnerHere()
  const reactivity = reactivityIn(owner)
  // One a presence may take carries its `show` from the start, in a part of its own: none until it's taken.
  let take = Bool.match(options.takeable === true, { onTrue: () => takeFor(owner), onFalse: constUndefined })
  // The `custom` its leave starts with, kept while it leaves, where its runes may give one (`wardWith`'s `customAtLeave`, HP25).
  const customKept = Bool.match(mayGiveCustom(runes), { onTrue: customKeptOf, onFalse: constUndefined })
  // A follower's own names read as their values (Q11 (c)): read through its config, made just below.
  const read = readPartsOf(runes, () => config)
  // Its parts alone: core's ward reads its keys across them, and nothing reads them on the joined rune (the speed pass).
  const rune = CoreRune.partsOnly(withCustomKept(withTake(withConfigTransition(read.runes, around), take), customKept))
  // Its parts as its config reads them: each slot as what filled it, once its function runes have run.
  let parts = CoreRune.partsOf(rune)
  let now = partsWith(parts)
  const config = configOf(() => now)
  // What its making reads of its runes: a key still loading reads as none, and holds its element's render.
  const pending: Pending = { keys: undefined }
  const made = atMaking(config, pending, () => now)
  // The ward it follows: core's, else its names from a `wardWith` ward's, else its tree's. Joined as it's
  // made, so its leader counts it from its first Retarget: a function rune's `follow` joins it to none, as a
  // `wardWith` ward's function runes' don't.
  const leader = made.follow
  const follow = coreOf(leader)
  // Its leader's context, its leader's first need, read as its `follow` is (Q63): one whose name is still loading
  // holds its boundary, where a read in its body held its render.
  const leading = shareOf(leader)
  const parent = UndefinedOr.match(leading, {
    onUndefined: useVariantContext,
    onDefined: (share) => readAtMaking({ get follow() { return share.provided() } } as StartingConfig, "follow", pending, () => now) as VariantTree.WardicVariantContextValue | undefined,
  })

  // Read once its function runes have filled their slots: its own settings, whether it enters, and what its
  // drag and its element's style are given. None is read before.
  let wardicConfig = around
  let reducedMotion: () => boolean = constFalse
  let skipAnimations: () => boolean = constFalse
  // Its settings are its page's where nothing gives it its own: no config around it, and none of its runes, nor a
  // slot a function rune fills later, giving one. Core reads the page's then, with nothing of the hooks' between.
  const ownsSettings = ownsSettingsOf(around, runes)
  let enter: boolean | undefined
  const given: { -readonly [K in keyof DomWard.Given]: DomWard.Given[K] } = {
    layoutGroup,
    features: options.features,
    loads: options.loads,
    // Its presence's word, where one took it, or its list's: a value or a row that leaves tells the layout nothing where it says so.
    affectsLayout: () => UndefinedOr.match(takerOf(held), { onUndefined: () => true, onDefined: (by) => by.affectsLayout }),
    // Its start is its spread's: the server's markup as the page hydrates, else its Starting style until its first
    // commit. So its ward writes none of its own as it's attached, as `wardWith`'s wrote none (#1124's PR 4, Q35).
    rendersStart: true,
  }
  const live = LiveStyle.createLiveStyle({ registry: Spine.registryOf(runtime), onDroppedTransform: droppedTransformWarning(runtime, id), reactivity, ownValues: valueReads.ownValues })
  given.live = live
  // What a leaving row or value it's inside tells, as it takes it (`coreTakeInside`).
  if (Predicate.isNotUndefined(take)) take.given = given

  // Each drag sensor given it (`createDrag(ward)`), told every sample its drag tells: made at the first.
  let samples: Set<(sample: Drag.Sample) => void> | undefined
  // The start its Starting style draws, worked out once its function runes have filled their slots: none where a key
  // it reads was still loading, which it draws without (the ninth speed pass, Q78).
  let drawnStart: Spine.Start | undefined
  const core = runWithOwner(owner, () =>
    DomWard.makeUnsafe(rune, context, {
      follow,
      parent,
      presence: presence as Ward.MakeOptions["presence"],
      // Read at its first need, once its function runes have run (Q8, step 3).
      enter: () => enter,
      // What its first need reads, read in the computation that attaches it (Q63).
      readsTracked: true,
      // Its start, the one its Starting style draws: core's first need takes it, not working it out again.
      start: () => drawnStart,
      reducedMotion: ownRead(ownsSettings, () => reducedMotion()),
      skipAnimations: ownRead(ownsSettings, () => skipAnimations()),
      id,
      reactivity,
      given,
    }),
  )

  UndefinedOr.map(customKept, (kept) => {
    kept.shown = () => core.shown()
  })

  // Its element: the last its ref was handed, and the one it's attached to.
  const [element, setElement] = runWithOwner(owner, () => createSignal<HTMLElement | undefined>(undefined, { ownedWrite: true }))
  // Its presence told each element it's handed as its ref is called, with its `key` and whether it's a twin, as
  // `wardWith`'s is: a presence matches a child back under its key with its leaver as it renders, before the attach.
  let handedTo: (element: HTMLElement) => void = constVoid
  let refdLast: HTMLElement | undefined
  let refdBefore: HTMLElement | undefined
  let fresh: HTMLElement | undefined
  let attachedTo: HTMLElement | undefined
  // The element its last leave started from.
  let leftFrom: HTMLElement | undefined
  let detach: () => void = constVoid

  // `.with()`'s props, the latest call's: its style over the runes', key by key. `.with()` runs in the
  // spread's computation, which reads `style`: a signal it wrote there would run the spread, and `.with`, again.
  let withGiven: WardWithProps = {}
  const userStyle = (): object | string | undefined => styleOver(config.style, withGiven.style as object | string | undefined)
  // Its attribute keys, an SVG element's by its tag: made once its function runes have run.
  let attributes: PropertyDescriptorMap = {}

  // What a component given it reads (a hooks ward's word: never driven), and what a ward that follows it takes.
  const share = { internal: { handed: options.handed }, carries: true, chosen: false, parent, layoutGroup, provided: () => Ward.provided(core as Ward.Any) }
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
      withGiven = own
      return spreadPropsOf({ ref: { value: withRef(own.ref, self), enumerable: true }, style: styleKey, ...attributes })
    },
    share,
    element,
    events: undefined,
    heard: undefined,
    gone: false,
    ready: false,
    readyPromise: undefined,
    readyResolve: undefined,
    reads: undefined,
    settled: undefined,
    tapped: undefined,
    watched: undefined,
    take,
    row: undefined,
    letGo: () => {
      leave.letGo()
      Arr.forEach(leaveHolds.splice(0), (release) => release())
    },
    freshNext: false,
    attached: () => Predicate.isNotUndefined(attachedTo),
    exits: () => exitsBy(config),
    exitsWhen: (name) => whenOf(waitableOf(held), name),
    end,
  }

  // `"ready"`, kept from its first: a wait asked after it is resolved already (HY2).
  onCore(core, "ready", () => {
    held.ready = true
    const resolve = held.readyResolve
    held.readyResolve = undefined
    if (Predicate.isNotUndefined(resolve)) resolve(undefined)
  })

  // What leaves with it, as it starts to leave: its followers with an exit of their own (the gap grill's Q12),
  // and the twins inside it, handed home. What it keeps of the last leave is let go as it's shown again, as
  // it's gone and as it ends; whether it's shown again is watched from its first leave that handed any on.
  let leave: Leaving = HANDED_NOTHING
  // The holds taken on its leave under way, for what it handed on and took with it: let go of together where its list says.
  const leaveHolds: Array<() => void> = []
  const holdLeave = (): (() => void) => {
    const release = Ward.hold(core as Ward.Any)
    leaveHolds.push(release)
    return release
  }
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
  onCore(core, "exitStart", () => {
    const checked = options.exitChecked
    if (Predicate.isNotUndefined(checked)) untrack(() => checked(config.exit, config.animate))
    forgetLeave()
    leftFrom = attachedTo
    leaveHolds.length = 0
    // Its `custom` as its leave starts, its runes' own: what its exit resolves with until it's shown again.
    UndefinedOr.map(customKept, (kept) => {
      kept.leftWith = untrack(() => CoreRune.acrossConfig(DomWords.words, Arr.filter(parts, (part) => part !== kept.part), "custom"))
    })
    leave = options.leaving(self, () => core.shown(), holdLeave, attachedTo, takerOf(held))
    // Out of the effect phase its leave starts in, where Solid makes nothing.
    if (leave !== HANDED_NOTHING) queueMicrotask(watchTurns)
  })
  // Its leave landed: an element the page has taken away since is left, so it runs nothing more on it. Shown
  // again, it's on the next element it's handed, afresh. One hidden where it is stays its Subject. A presence
  // that took it hears it has gone: `createPresence`'s value goes with its element, left now, before the
  // presence shows the next, which enters afresh on an element of its own.
  onCore(core, "exitComplete", () => {
    forgetLeave()
    const by = takerOf(held)
    if (Predicate.isNotUndefined(by)) {
      // Its value's element, the one it left from: one it's on since, the next value's, stays.
      if (Bool.and(readsBy(held) === by, attachedTo === leftFrom)) {
        held.freshNext = true
        const off = detach
        detach = constVoid
        attachedTo = undefined
        off()
      }
      by.gone()
      return
    }
    queueMicrotask(() => {
      const el = attachedTo
      if (Predicate.isUndefined(el)) return
      if (el.isConnected) return
      const off = detach
      detach = constVoid
      off()
    })
  })

  let spread: WardProps | undefined
  const self = ((value?: unknown): WardProps | undefined => {
    if (isElement(value)) {
      options.handed(value, self)
      const last = refdLast
      if (Predicate.isNotUndefined(last)) {
        if (last !== value) {
          refdBefore = last
          if (Bool.or(Bool.not(last.isConnected), held.freshNext)) fresh = value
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
      let sensors = samples
      if (Predicate.isUndefined(sensors)) {
        sensors = new Set()
        samples = sensors
      }
      const given = sensors
      given.add(sensor)
      return () => void given.delete(sensor)
    },
    element,
  }
  Object.defineProperties(self, {
    [HELD]: { value: held },
    [CORE_SENSED]: { value: sensed },
    ref: { value: self, enumerable: true },
  })

  // Made under a presence: it hears its child's leave from it, its owner ended by then. Before its function
  // runes run, so what they wait for in their bodies is heard there.
  held.watched = UndefinedOr.match(take, { onUndefined: constUndefined, onDefined: () => watchedUnder(presence, owner, held, () => untrack(element)) })

  // Its function runes, called with it now, each filling its slot in its place: what's read of its runes from
  // here reads them filled.
  const finished = options.finish(self, (given, filling) => {
    const slot = read.slotOf(given)
    const filled = read.asRead(filling)
    Ward.fill(core as Ward.Any, slot, filled)
    parts = Arr.map(parts, (part) => Bool.match(part === slot, { onTrue: () => filled, onFalse: () => part }))
    now = partsWith(parts)
  })
  // One whose function runes give it a `show` of its own is one no presence takes, and leaves by that `show`
  // alone: it watches nothing.
  if (Bool.not(finished.takeable)) {
    take = undefined
    UndefinedOr.map(held.watched, (watched) => {
      watched.on = false
    })
    held.watched = undefined
  }
  held.take = take
  UndefinedOr.map(take, (taking) => {
    taking.leaves = Arr.some(parts, givesLeave)
  })
  // Its own settings, where its runes give any, over the config around it (the scopes round's Q10).
  if (ownsSettings) {
    wardicConfig = ownSettings(around, parts, config)
    reducedMotion = useWardicReducedMotion(wardicConfig)
    skipAnimations = useWardicSkipAnimations(wardicConfig)
  }

  // Where it starts, as core works it out: what its Starting style draws. At its `animate` with no entrance
  // (`enter: false`, Q8), or under a presence that holds its first render there.
  enter = made.enter
  const blocked = Bool.or(enter === false, PresenceRecord.presenceBlocksInitial(presence))
  // What it inherits names from, as its node will: its leader's or its tree's for a Variant child, else nothing.
  const inherited = untrack(() => VariantTree.inheritedContext(made, parent))
  const start = untrack(() => Spine.startOf(made as Config.SpineConfig, inherited, blocked, untrack))
  if (Predicate.isUndefined(pending.keys)) drawnStart = start
  const template = made.transformTemplate
  // An SVG element's attribute keys as attributes, by its tag: the first render's on the ward and its spread.
  const tag = finished.tag
  const seedOf = (values: Values.Values): Svg.SplitPatch => Svg.splitPatchForTag(tag, project(ElementSetup.drawnAtRest(values, false, template)))
  const startingOf = (values: Values.Values): Renderer.Patch => seedOf(values).style
  // While the page hydrates, its Starting style is the server's (`DomWard.starting`): the DOM's own projection,
  // a layout node's drawn at rest, behind the page's `noscript` switch. Solid writes none while it hydrates, so
  // what's on the element is the server's until the first commit; one written before it writes the same.
  const hydrating = isHydrating()
  const noscript = Bool.match(hydrating, { onTrue: useWardicNoscript, onFalse: constUndefined })
  const layoutNode = Bool.and(hydrating, untrack(() => Spine.isLayoutNode(made as Config.SpineConfig)))
  const serverSeedOf = (values: Values.Values): Svg.SplitPatch => Svg.splitPatchForTag(tag, DomRenderer.project(ElementSetup.drawnAtRest(values, layoutNode, template)))
  const firstStartingOf = (values: Values.Values): Renderer.Patch =>
    Bool.match(hydrating, { onTrue: () => Style.forNoscript(serverSeedOf(values).style, noscript), onFalse: () => startingOf(values) })
  const seed = Bool.match(hydrating, { onTrue: () => serverSeedOf(start.initialValues), onFalse: () => seedOf(start.initialValues) })
  if (hydrating) {
    const drawn = ElementSetup.drawnAtRest(start.initialValues, layoutNode, template)
    ElementSetup.flagStartingStyle(runtime, id, DomRenderer.project(drawn), project(drawn))
  }
  // A drag element's defaults, under the user's style, where it drags: its `drag` read once, as `wardWith` reads it.
  const drag = finished.drag
  const dragDefaults = untrack(() => DragDefaults.dragDefaultsOf(made, { dragAxis: UndefinedOr.match(drag, { onUndefined: constUndefined, onDefined: (on) => on.given.dragAxis }) }))
  const freshStarting = (): Renderer.Patch => startingOf(Spine.startOf(made as Config.SpineConfig, inherited, false, untrack).initialValues)
  const madeStyle = createElementStyle({
    userStyle,
    starting: firstStartingOf(start.initialValues),
    startingWith: (routed: Values.Values): Renderer.Patch => firstStartingOf({ ...routed, ...start.initialValues }),
    live,
    defaults: dragDefaults,
    base: UndefinedOr.match(drag, { onUndefined: constUndefined, onDefined: (on) => on.base }),
    reactivity,
  })
  Object.assign(given, UndefinedOr.match(drag, { onUndefined: () => NO_DRAG, onDefined: (on) => on.given }), {
    onDragSample: samplesTo(drag, () => samples),
    transformPagePoint: WardicConfigValue.transformPagePointOf(wardicConfig),
    elementStyle: madeStyle,
    // An Appear animation a server started is looked for on its elements only while the page hydrates, as `wardWith` looked.
    hydrated: hydrating,
  })
  handedTo = untrack(() => Spine.madeWith(presence as Ward.MakeOptions["presence"], setElement, made as Config.SpineConfig))

  // The keys still loading as it was made, read where its element's style is, so the boundary it's under holds
  // it until they land, as `wardWith`'s style holds: its spread, and with it its ref and its attach, wait for
  // them. After that a refetch keeps the last value, and holds nothing.
  // Its leader's context among them, where what its leader's first need reads was still loading (Q63).
  const holding: () => void = UndefinedOr.match(pending.keys, {
    onUndefined: () => constVoid,
    onDefined: (loading) => {
      const loaded = runWithOwner(owner, () =>
        createMemo((): true => {
          Iter.forEach(loading, (key) => void (config as Readonly<Record<string, unknown>>)[key])
          UndefinedOr.map(leading, (share) => share.provided())
          return true
        }, CLIENT_ONLY),
      )
      return () => void loaded()
    },
  })
  // Each computation that read its style: one per element it's on, so a first read is an element being made.
  const styleReaders = new WeakSet<Owner>()
  const comesFresh = (): boolean => {
    if (held.freshNext) return true
    const last = refdLast
    if (Predicate.isUndefined(last)) return false
    if (attachedTo !== last) return fresh === last
    return Bool.not(last.isConnected)
  }
  const renderedStyle = (): JSX.CSSProperties => {
    holding()
    const user = userStyle()
    const reader = getOwner()
    if (Predicate.isNull(reader)) return madeStyle.style(user) as JSX.CSSProperties
    if (styleReaders.has(reader)) return madeStyle.style(user) as JSX.CSSProperties
    const style = Bool.match(comesFresh(), {
      onTrue: () => madeStyle.entering(user, untrack(freshStarting)),
      onFalse: () => madeStyle.style(user),
    })
    styleReaders.add(reader)
    if (DEV) options.styled(self)
    return style as JSX.CSSProperties
  }
  const styleKey: PropertyDescriptor = { get: renderedStyle, enumerable: true }


  // Off show as the page hydrates: the server's look hid it as its leave hides one (`display: none`), which is
  // its leave's, not its element's own. That's its user style's, which its leave keeps for its return.
  const hiddenByServer = Bool.and(hydrating, Bool.not(untrack(() => core.shown())))
  const ownDisplay = (): string => Option.getOrElse(Option.map(OwnValues.styleValueOf(untrack(userStyle), "display"), String), () => "")

  // The first element it was attached to: its mount.
  let mountedOn: HTMLElement | undefined
  const mountTold = (): void => {
    const moved = options.moved
    if (Predicate.isUndefined(moved)) return
    const by = takerOf(held)
    if (Predicate.isUndefined(by)) return
    if (Bool.not(Bool.and(by.mountMoves === true, by.affectsLayout))) return
    if (untrack(() => core.shown())) moved()
  }

  // Inside a child a `wait` presence holds off the page (ADR-0048), it's attached once that child is on it, its
  // `ref`s run then, as `wardWith`'s mount waited: the presence says so, and the attach is asked again. Only
  // under a presence: with none, nothing is made for it.
  let ticked: () => undefined = constUndefined
  let started: (() => void) | undefined
  if (Predicate.isNotUndefined(presence)) {
    const [read, tick] = runWithOwner(owner, () => createSignal<undefined>(undefined, { equals: false, ownedWrite: true }))
    ticked = read
    started = () => void tick(undefined)
  }
  let held$: (() => void) | undefined
  const unhold = (): void => {
    const cancel = held$
    held$ = undefined
    if (Predicate.isNotUndefined(cancel)) cancel()
  }
  /** Whether `el` waits off the page for the child it's in: its attach asked again as the presence lets it on. */
  const heldBack = (el: HTMLElement): boolean => {
    unhold()
    if (Predicate.isUndefined(started)) return false
    held$ = PresenceRecord.presenceHold(presence as Ward.MakeOptions["presence"], el, started)
    return Predicate.isNotUndefined(held$)
  }

  // Attached once its element is on the page, as `wardWith` mounts: a ref is called before. What its first need reads
  // of its runes is read here too, tracked, once it has its element, its place with its leader taken then: a value
  // still loading holds this computation, not its component, and it's attached once that lands (Q63).
  runWithOwner(owner, () =>
    createEffect(
      () => {
        ticked()
        const el = element()
        if (Predicate.isNotUndefined(el)) {
          Ward.readsAtAttach(core as Ward.Any)
          // Its `viewport`, which its in-view watch reads as it starts, in the attach's apply, untracked: read here first,
          // tracked, so a value still loading holds this computation, never its component, and the watch starts with
          // what landed. As it's first attached, where the watch first starts.
          // #1124's PR 4, Q61: read there first, a value still loading halted Solid (REACTIVITY_HALTED).
          if (Predicate.isUndefined(attachedTo)) void config.viewport
        }
        return el
      },
      (el) => {
        if (Predicate.isUndefined(el)) return
        if (el === attachedTo) return
        // Another element it was spread on, or the one it's on, still on the page: one element at a time.
        if (Bool.or(stillOn(refdBefore, el), stillOn(attachedTo, el))) throw misuse("WARDIC_WARD_ON_TWO_SUBJECTS", secondElement("ward(config)"))
        if (heldBack(el)) return
        refdBefore = undefined
        // The element it was on, taken off the page since, let go first: its `ref`s undone before the next
        // one's run, as `wardWith`'s mount lets its last element go.
        const last = attachedTo
        if (Predicate.isNotUndefined(last)) {
          if (Bool.not(last.isConnected)) {
            const off = detach
            detach = constVoid
            attachedTo = undefined
            off()
          }
        }
        // One that came after the last left the page enters fresh, its Starting style back on until its first
        // commit, and so does one its presence said would.
        const enters = Bool.or(el === fresh, held.freshNext)
        held.freshNext = false
        Bool.match(enters, { onTrue: () => madeStyle.restart(untrack(freshStarting)), onFalse: madeStyle.notFresh })
        const first = Predicate.isUndefined(mountedOn)
        if (Bool.and(first, hiddenByServer)) el.style.display = ownDisplay()
        mountedOn = el
        attachedTo = el
        // Not untracked: core reads what's its own untracked, and its runes' `ref`s are their authors' to say.
        detach = Ward.attachUnsafe(core as Ward.Any, el, { fresh: enters })
        // Its first element on the page, shown: a list's row that comes after its first pushes what's after it,
        // which nothing else tells the page's layout, where its list lets it.
        if (first) mountTold()
      },
      CLIENT_ONLY_SYNC,
    ),
  )

  runWithOwner(owner, () =>
    onCleanup(() => {
      held.gone = true
      unhold()
      leave.drop()
      forgetLeave()
      // Its waits and listeners go with it, but where a presence it watches is still to tell its exits.
      if (Predicate.isUndefined(watchingNow(held))) UndefinedOr.map(held.events, (events) => events.dispose())
      // Its listeners on core's ward go as it ends, before it's taken off its element.
      Ward.endUnsafe(core as Ward.Any)
    }),
  )

  // Its attribute keys, an SVG element's by its tag, on it and its spread from here.
  attributes = attributeKeysOf(seed.attrs, Predicate.isNotUndefined(dragDefaults))
  Object.defineProperties(self, { style: styleKey, ...attributes })
  return self
}

/**
 * What `held`, a ward a presence may take, made under `presence`, hears of its child's leave from it, by a watch
 * of its own (`wardWith`'s `watchedUnder`, the deleted `usePresence`'s): its owner has ended by then, with the
 * child's. What still runs, an event handler, a timer, the code after an `await`, reads it leaving, `exiting()`
 * and not `shown()`; its `next`, `each` and `on` of its exits hear them on waiters its owner's end doesn't end;
 * and its `hold()` holds the leave under way. None under no presence, or one that watches nothing.
 */
// #1124's PR 4, step 6: core's ward ends with its owner, as `wardWith`'s did; the presence runs its exit from its record.
const watchedUnder = (presence: ReturnType<typeof usePresenceContext>, owner: Owner | null, held: Held, subject: () => HTMLElement | undefined): Watched | undefined => {
  if (Predicate.isUndefined(presence)) return undefined
  const register = presence.watch
  if (Predicate.isUndefined(register)) return undefined
  const [present, setPresent] = runWithOwner(owner, () => createSignal(true, { ownedWrite: true }))
  const [ended, setEnded] = runWithOwner(owner, () => createSignal(false, { ownedWrite: true }))
  const watched: Watched = { present, ended, late: undefined, on: true }
  // A presence of the hooks' that took it since says when it leaves, and when it's gone: what the boundary sees
  // of it then is one of that presence's values' elements going, not the ward. Nor does one with a `show` of its own.
  const taken = (): boolean => Bool.or(Predicate.isNotUndefined(byOf(held.take)), !watched.on)
  // Gone: its waits and listeners end, its ward's owner ended by then.
  const end = (): void => {
    watched.late = undefined
    watched.on = false
    if (held.gone) UndefinedOr.map(held.events, (events) => events.dispose())
  }
  register({
    subject,
    holds: false,
    leave: (_custom, _release, hold) => {
      if (taken()) return
      watched.late = hold
      setPresent(false)
      eventsOf(held).tell("exitStart", constUndefined)
    },
    gone: () => {
      if (taken()) return
      end()
    },
    interrupted: () => {
      if (taken()) return
      setEnded(true)
      end()
    },
    ended: () => {
      if (taken()) return
      setEnded(true)
      eventsOf(held).tell("exitComplete", constUndefined)
      end()
    },
  })
  return watched
}

/** The target keys a follower's own names are resolved at before core reads them: its gestures' are kept. */
const NAMED_KEYS: ReadonlySet<string> = new Set(["initial", "animate", "exit"])

/** Whether a rune names a ward to follow, as it's written. */
const followsIn = (rune: object): boolean => Predicate.isNotUndefined((rune as { readonly follow?: unknown }).follow)

/** `part`'s `key` as a follower's ward reads it: a name at `initial`, `animate` or `exit` read as its values in `config`'s variants. */
const followerRead = (part: object, key: string, config: () => StartingConfig): unknown => {
  const raw = (part as Readonly<Record<string, unknown>>)[key]
  if (!NAMED_KEYS.has(key)) return raw
  let value = raw
  if (Predicate.isFunction(raw)) value = (raw as () => unknown)()
  if (!isLabels(value)) return raw
  const read = config()
  return targetOf(value, read.variants, read.custom)
}

/**
 * A follower's rune as core reads it, as the hooks have it (`rune.ts`): its `initial`, `animate` and `exit`,
 * where they name its states, read as those states' values, so it stays a Variant child and follows its leader
 * for every key it doesn't set itself (ADR-0007's rule is core's as it is). Any other key as the rune has it.
 */
// #1124's PR 4, Q11 (c): `wardWith` resolved them (`joined`'s `target`), and a row that follows with an `exit` it
// names took its leader's names there (HP24).
const followerViewOf = (part: object, config: () => StartingConfig): object =>
  Object.defineProperties(
    {},
    Rec.fromIterableWith(Object.keys(part), (key): [string, PropertyDescriptor] => [key, { enumerable: true, get: () => followerRead(part, key, config) }]),
  )

/**
 * What a follower that names a gesture's state of its own is besides its runes: a Variant child by its own word
 * (`variantChild`, the gap grill's Q26), keeping that name, so it joins its leader all the same.
 */
const variantChildPartOf = (config: () => StartingConfig): object =>
  Object.defineProperty({}, "variantChild", {
    enumerable: true,
    get: () => {
      const read = config()
      if (!namesGesture(read as Readonly<Record<string, unknown>>)) return undefined
      return true
    },
  })

/**
 * A ward's runes as core reads them: a follower's ({@link followerViewOf}) where one of its written runes names a
 * ward to follow, with its gesture's names its own ({@link variantChildPartOf}); as they are for any other. `asRead`
 * gives a function rune's config as its slot is filled, and `slotOf` the part core holds for a slot.
 */
interface ReadParts {
  readonly runes: ReadonlyArray<object>
  readonly asRead: (filled: object) => object
  readonly slotOf: (slot: object) => object
}

const readPartsOf = (runes: ReadonlyArray<object>, config: () => StartingConfig): ReadParts => {
  if (!Arr.some(runes, followsIn)) return { runes, asRead: identity, slotOf: identity }
  const slots = new Map<object, object>()
  const asRead = (part: object): object => followerViewOf(part, config)
  const read = Arr.map(runes, (part) => {
    const view = asRead(part)
    slots.set(part, view)
    return view
  })
  return {
    runes: [...read, variantChildPartOf(config)],
    asRead,
    slotOf: (slot) => UndefinedOr.match(slots.get(slot), { onUndefined: () => slot, onDefined: identity }),
  }
}

// --- On a server ----------------------------------------------------------------

/** How a presence takes a ward on a server: its word never given there, so its runes' `show` is its own, and it's shown. */
const serverTake = (): Take => ({ part: {}, drive: constVoid, leaves: false, by: undefined, reads: false, given: undefined })

/** A server's output Atom: nothing is written there, so it stays `undefined`. */
const NO_OUTPUT: Atom.Atom<unknown> = /*#__PURE__*/ Atom.make<unknown>(undefined)

/** A style value read on a server: an Atom through a server's own registry, an accessor called. */
const readServerStyle = (value: unknown): unknown => LiveStyle.readLive(value, LiveStyle.serverRegistryOf, untrack)

/** A server ward's `when`: pending, as nothing happens there, refusing its exits as a browser's does. */
const serverWardWhen = (name: string): Accessor<unknown> => {
  refuseExitWhen(name)
  return serverWhen<unknown>()
}

/**
 * Where a ward of `config` rests while it's hidden, to enter from, as its `show`'s wiring has it: where it
 * leaves to (its `exit`, else its `initial`), or its `initial` at once where its `exit` goes elsewhere. Its
 * `animate` where it has nowhere to leave to.
 */
const restingTarget = (config: StartingConfig): unknown => {
  const own: unknown = config.exit
  const initial: unknown = config.initial
  // Nowhere to leave to: `exit: false`, or neither an `exit` nor an `initial` to leave by.
  if (own === false) return config.animate
  const none = Bool.or(initial === false, Predicate.isUndefined(initial))
  if (Predicate.isUndefined(own)) {
    if (none) return config.animate
    return initial
  }
  if (isPlain(initial)) return { ...initial, transition: { duration: 0 } }
  if (none) return own
  return initial
}

/** `style` hidden where it is: `display: none` over it. */
const hiddenStyle = (style: object | string | undefined): object | string => {
  if (Predicate.isString(style)) return `${style};display:none`
  if (isPlain(style)) return { ...style, display: "none" }
  return { display: "none" }
}

/**
 * `parts` as one rune for a server's look, each key read across them as a ward reads it, but those `over`
 * gives, which are its: a hidden ward's `animate` at rest, `.with()`'s style.
 */
const viewOf = (parts: ReadonlyArray<object>, over: Readonly<Record<string, unknown>>): object =>
  Object.defineProperties(
    {},
    Rec.fromIterableWith(Arr.dedupe([...Arr.flatMap(parts, (part) => Object.keys(part)), ...Object.keys(over)]), (key): [string, PropertyDescriptor] => [
      key,
      {
        enumerable: true,
        get: () => Bool.match(Object.hasOwn(over, key), { onTrue: () => over[key], onFalse: () => CoreRune.across(DomWords.words, parts, key) }),
      },
    ]),
  )

/**
 * A hooks ward core's ward runs, as a server renders it: no ward is made there (ADR-0078 decision 9). Its
 * markup's look is `DomWard.starting`'s, from its runes once its function runes have filled their slots: its
 * Starting style and its Appear slot, with its own style, its drag's and that slot's style over them, and
 * hidden where its `show` is off. Its function runes are called with it, as in a browser; its reads say
 * nothing moves, it's shown by its `show` or by the presence that took it; and it takes the hydration id a
 * browser's takes, so the page hydrates over it.
 */
// #1124's PR 4, Q4's step 5: what `wardWith`'s server ward wrote (`serverWard`), the hooks' `show` wiring among it.
export const coreServerWardOf = (runes: ReadonlyArray<object>, options: CoreWardOptions): HookWard => {
  const around = useWardicConfig()
  const presence = usePresenceContext()
  const valueReads = ElementSetup.valueReadsOf(useWardicValueReads())
  const layoutGroup = UndefinedOr.match(options.group, { onUndefined: useLayoutGroupId, onDefined: (group) => group.id })
  // The one id a browser's ward takes, so every key after it is the server's.
  createUniqueId()
  let take = Bool.match(options.takeable === true, { onTrue: serverTake, onFalse: constUndefined })
  // A follower's own names read as their values (Q11 (c)), as in a browser.
  const read = readPartsOf(runes, () => config)
  let parts = withTake(withConfigTransition(read.runes, around), take)
  let now = partsWith(parts)
  const config = configOf(() => now)
  const leader = untrack(() => config.follow)
  const parent = UndefinedOr.match(shareOf(leader), { onUndefined: useVariantContext, onDefined: (share) => share.provided() })

  const place: Place = {
    core: undefined,
    element: constUndefined,
    take,
    row: undefined,
    letGo: constVoid,
    freshNext: false,
    attached: constFalse,
    exits: () => exitsBy(config),
    exitsWhen: () => serverWhen<unknown>(),
    end: constVoid,
  }
  // Shown: by the presence that took it, where one gives its reads, else by its runes' `show`, which none gives it.
  const shown = (): boolean => {
    const by = readsBy(place)
    if (Predicate.isNotUndefined(by)) return by.shown()
    const show: unknown = config.show
    if (Predicate.isFunction(show)) return (show as () => unknown)() !== false
    return show !== false
  }
  const mounted = (): boolean => UndefinedOr.match(readsBy(place), { onUndefined: shown, onDefined: (by) => by.mounted() })
  const exiting = (): boolean => UndefinedOr.match(readsBy(place), { onUndefined: constFalse, onDefined: (by) => Bool.and(by.mounted(), !by.shown()) })

  // Worked out once its function runes have run.
  let starting: DomWard.Starting | undefined
  let withGiven: WardWithProps = {}
  // What it hands its followers: its variant node's, with its Appear group where it leads one, once it's worked out.
  const provided = (): VariantTree.WardicVariantContextValue | undefined => UndefinedOr.match(starting, { onUndefined: () => parent, onDefined: (made) => made.appear.provided })
  const share = { internal: { handed: options.handed }, carries: true, chosen: false, parent, layoutGroup, provided }
  let spread: WardProps | undefined
  const self = ((): WardProps | undefined => {
    if (Predicate.isUndefined(spread)) spread = spreadPropsOf({ ref: { value: constUndefined, enumerable: true }, style: styleKey, ...attributes })
    return spread
  }) as HookWard
  Object.defineProperties(self, {
    [HELD]: { value: place },
    [WARD]: { value: share },
    ref: { value: constUndefined, enumerable: true },
    Provider: {
      value: (props: { readonly children?: JSX.Element }): JSX.Element =>
        createComponent(WardicVariantContext, {
          get value() {
            return UndefinedOr.match(provided(), { onUndefined: () => null, onDefined: identity })
          },
          get children() {
            return props.children
          },
        }) as JSX.Element,
    },
    read: { value: (key: string) => (): unknown => ElementSetup.restingOf(key, UndefinedOr.match(starting, { onUndefined: () => ({}), onDefined: (made) => made.values }), styleOver(config.style, withGiven.style as object | string | undefined), readServerStyle) },
    atom: { value: (): Atom.Atom<unknown> => NO_OUTPUT },
    shown: { value: shown },
    mounted: { value: mounted },
    exiting: { value: exiting },
    hold: { value: () => constVoid },
    // Nothing moves on a server: nothing hovers, presses, drags, is seen or has the focus, and nothing lands.
    hovering: { value: constFalse },
    pressing: { value: constFalse },
    dragging: { value: constFalse },
    viewing: { value: constFalse },
    focusing: { value: constFalse },
    animating: { value: constFalse },
    settled: { value: constUndefined },
    tapped: { value: constUndefined },
    next: { value: neverLands },
    each: { value: () => NO_EVENTS },
    when: { value: serverWardWhen },
    on: { value: NO_ON },
    // Configurable, so what the hooks add to a spread is on `.with()`'s too (`props.ts`).
    with: {
      configurable: true,
      value: (own: WardWithProps): WardProps => {
        withGiven = own
        return spreadPropsOf({ ref: { value: constUndefined, enumerable: true }, style: { value: withLook(own), enumerable: true }, ...attributes })
      },
    },
  })

  // Its function runes, called with it now, each filling its slot: what's read of its runes from here reads them filled.
  const finished = options.finish(self, (given, filling) => {
    const slot = read.slotOf(given)
    const filled = read.asRead(filling)
    parts = Arr.map(parts, (part) => Bool.match(part === slot, { onTrue: () => filled, onFalse: () => part }))
    now = partsWith(parts)
  })
  if (Bool.not(finished.takeable)) take = undefined
  place.take = take
  UndefinedOr.map(take, (taking) => {
    taking.leaves = Arr.some(parts, givesLeave)
  })
  const tag = finished.tag
  // Hidden where its `show` is off as it renders: at rest where it leaves to, with no entrance to play.
  const hidden = Bool.not(untrack(shown))
  const over: Readonly<Record<string, unknown>> = Bool.match(hidden, { onTrue: () => ({ animate: untrack(() => restingTarget(config)) }), onFalse: () => ({}) })
  const startingOptions: DomWard.StartingOptions = {
    parent,
    presence: presence as DomWard.StartingOptions["presence"],
    // With no entrance (`enter: false`, Q8), at its `animate`, as core starts it.
    enter: untrack(() => config.enter),
    noscript: useWardicNoscript(),
    appear: useWardicAppear(),
    reducedMotion: WardicConfigValue.settingOf(around),
    skipAnimations: useWardicSkipAnimations(around)(),
  }
  const made = untrack(() => DomWard.starting(viewOf(parts, over), tag, startingOptions))
  starting = made
  // A late chunk's root: the chunk's Appear rules go through the head, read once the chunk has rendered.
  if (made.appear.chunkRoot) UndefinedOr.map(made.appear.state, (state) => useHead(appearStyle(state.chunkCss, state.nonce)))
  const dragDefaults = untrack(() => DragDefaults.dragDefaultsOf(config, { dragAxis: UndefinedOr.match(finished.drag, { onUndefined: constUndefined, onDefined: (on) => on.given.dragAxis }) }))
  const base = UndefinedOr.match(finished.drag, { onUndefined: constUndefined, onDefined: (on) => on.base })
  const attributes = attributeKeysOf(made.attrs, Predicate.isNotUndefined(dragDefaults))

  /** Its look for its own style `user`, from `look`, its Starting style: its own over it, its drag's, then its Appear slot's. */
  const lookOf = (look: Readonly<Record<string, unknown>>, user: object | string | undefined): JSX.CSSProperties => {
    const css = LiveStyle.split(Bool.match(hidden, { onTrue: () => hiddenStyle(user), onFalse: () => user }), valueReads.ownValues).css
    // A style with its own `animation` keeps it, and its Appear slot is left out.
    if (AppearAnimations.setsAnimation(css)) made.appear.veto(AppearAnimations.OWN_ANIMATION)
    return Style.over(Style.over(Style.over(Style.over(look, css), UndefinedOr.match(base, { onUndefined: constUndefined, onDefined: (style) => style() })), dragDefaults), made.appear.style) as JSX.CSSProperties
  }
  // Worked out at its first read, a spread's: what's made after it and before its element renders counts, a grip.
  let look: JSX.CSSProperties | undefined
  const lookNow = (): JSX.CSSProperties => {
    if (Predicate.isUndefined(look)) look = untrack(() => lookOf(made.style, config.style))
    return look
  }
  /** `.with()`'s look: its style over the runes', its routed keys' values under its `initial`, with no Appear slot of its own. */
  const withLook = (own: WardWithProps): JSX.CSSProperties =>
    untrack(() => {
      const user = styleOver(config.style, own.style as object | string | undefined)
      return lookOf(DomWard.starting(viewOf(parts, { ...over, style: user }), tag, { ...startingOptions, appear: undefined }).style, user)
    })
  const styleKey: PropertyDescriptor = { get: lookNow, enumerable: true }
  Object.defineProperties(self, { style: styleKey, ...attributes })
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
