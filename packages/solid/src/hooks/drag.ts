/**
 * A behaviour's drag (probe: behaviour-runes): what a function rune's ward hears of the drag of the ward
 * it's given to, `ward.drag`. A behaviour is a rune (the grill's Q1, Q5): it gives its ward `drag`,
 * `layout` and `lifted`, as any rune gives keys, and listens here, with nothing of Effect in what it's
 * handed, so another library's behaviour can stand where Wardic's Reorder does.
 *
 * - **`onSample(fn)`**: each sample of the ward's drag, as the drag delivers it, after its projection
 *   write: its `phase` (`"start"`, `"move"`, `"end"`), `point`, `offset`, `delta` and `velocity`.
 * - **`onKey(fn, { describedBy })`**, **`onBlur(fn)`**, **`onPress(fn)`**: its keys, as core's
 *   `KeyboardLikeEvent`, inside their dispatch; focus leaving it, judged after the task's own work; a
 *   press on it. Given `onKey`, its Subject is a tab stop (`tabindex="0"`, an app's own winning),
 *   described by `describedBy`, a server's render too. Focus a key's handling took is put back.
 * - **`measured()`**: its layout box, how far it's dragged, and its box's version, a projection node's.
 *
 * Each listener ends with the owner it's made under (Q18). Typed on a function rune's ward alone
 * (Q34): the ward `createWard` hands back has none. A rune that listens on a ward that nothing gives a
 * `drag` is told so in development, once (Q19).
 *
 * @module
 */
import type * as Box from "@wardic/core/Box"
import type * as Drag from "@wardic/core/Drag"
import * as InputFeed from "@wardic/core/InputFeed"
import * as InputSource from "@wardic/core/InputSource"
import type * as Point from "@wardic/core/Point"
import type * as ProjectionSystem from "@wardic/dom/ProjectionSystem"
import * as Style from "@wardic/dom/Style"
import { report } from "../diagnostics.ts"
import { GRIP_ON_THE_PAGE, isStageWard } from "../stage-on-the-page.ts"
import type { WardicServices } from "../runtime.ts"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import * as Arr from "effect/Array"
import { constFalse, constTrue, constUndefined, constVoid, identity } from "effect/Function"
import { isServer } from "@solidjs/web"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Iter from "effect/Iterable"
import * as Scope from "effect/Scope"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Report from "@wardic/dom/Report"
import * as OwnerScope from "@wardic/dom/unstable/OwnerScope"
import { type Accessor, createEffect, createSignal, DEV, getOwner, onCleanup, untrack } from "solid-js"
import type { WardicRuntime } from "../runtime.ts"
import { CLIENT_ONLY_DEFERRED } from "../solid-reactivity.ts"
import type { WardInternals } from "../ward.tsx"
import type { RuneConfig, RuneWard } from "./rune.ts"
import type { HookWard } from "./ward.ts"

/** `onKey`'s options. */
export interface KeyOptions {
  /** The ids of what describes the ward to a screen reader, its instructions: its `aria-describedby`. */
  readonly describedBy?: Accessor<string | undefined> | undefined
  /**
   * Whether its Subject is a tab stop now: true when left out. A Reorder group's with its keyboard off
   * is none (probe: behaviour-runes, found rebuilding `<Reorder.*>`: ADR-0037's "no tab stop").
   */
  readonly tabStop?: Accessor<boolean> | undefined
}

/** A ward's box as its projection node measures it. */
export interface Measured {
  /** Its layout box, its place: `undefined` before it's measured. Plain, as the whole contract is (Q1). */
  readonly box: () => Box.Box | undefined
  /** How far it's dragged from its place. */
  readonly offset: () => Point.Point
  /** A count that rises each time its box is measured. */
  readonly version: () => number
}

/** What a function rune's ward hears of its ward's drag: `ward.drag`. */
export interface WardDrag {
  /** Each sample of the ward's drag, as the drag delivers it. Until the owner it's made under ends. */
  readonly onSample: (listener: (sample: Drag.Sample) => void) => void
  /** Its keys, inside their dispatch. Its Subject is a tab stop, described by `describedBy`. */
  readonly onKey: (listener: (event: InputSource.KeyboardLikeEvent) => void, options?: KeyOptions) => void
  /** Focus leaving it, judged after the task's own work: one a key's handling put back isn't heard. */
  readonly onBlur: (listener: () => void) => void
  /** A press on it, its primary pointer's down. */
  readonly onPress: (listener: () => void) => void
  /** Its box as its projection node measures it: a `layout` ward's. */
  readonly measured: () => Measured
}

/** One ward's drag site: what its behaviours listen with, and what it's measured by. Internal. */
interface Site {
  readonly samples: Set<(sample: Drag.Sample) => void>
  readonly keys: Set<(event: InputSource.KeyboardLikeEvent) => void>
  readonly blurs: Set<() => void>
  readonly presses: Set<() => void>
  /** What its last `onKey` was told of its Subject as a tab stop. */
  keyOptions: KeyOptions | undefined
  node: ProjectionSystem.NodeHandle | undefined
  /** Whether anything listened, for development's word on a ward with no drag (Q19). */
  listened: boolean
  /** Its grips, a ward's that drags (Q14): none for one that doesn't. */
  grips: Grips | undefined
  /** Its ward's element and its input, once it's mounted: what a grip's keys are watched with. */
  at: InputAt | undefined
  /** Its `ward.drag`, made at its first read ({@link apiOf}): none for a site no function rune's ward reads. */
  api: WardDrag | undefined
}

/**
 * A ward's grips (Q14, Q15): how many are on the page, and those its `ref`s were handed. A press on one
 * reaches the ward's own drag, as a press inside its element does, so a grip needs no drag controls: the
 * ward's drag hears it, and no other press while it has one on the page (the glossary's Grip).
 */
interface Grips {
  /** How many are on the page: in a browser, those whose elements are; on a server, each counted as it's made. */
  readonly count: Accessor<number>
  readonly setCount: (count: number) => void
  /** Each grip its `ref` was handed, with how its watch closes: none until its ward has mounted and its input is there. */
  readonly on: Map<HTMLElement, (() => void) | undefined>
  /** The ward's drag axis now, for a grip's touch-action. */
  readonly axis: () => boolean | "x" | "y"
  /**
   * What watches the ward's element for a grip taken off the page or put back, while it has a grip: the app
   * takes one off with a `<Show>` and tells its `ref` nothing (HR16). A browser's alone.
   */
  watcher: { readonly observer: MutationObserver; readonly element: HTMLElement } | undefined
}

/** A mounted ward's element, its input, and how to run a watch and fork a response with them. */
interface InputAt {
  readonly element: HTMLElement
  readonly input: InputSource.InputSource["Service"]
  readonly watch: (make: (onDefect: InputFeed.OnDefect) => Effect.Effect<void, never, Scope.Scope | WardicServices>) => void
  readonly fork: (effect: Effect.Effect<void>) => void
  /** Its runtime, for a grip's watch in a Scope of its own. */
  readonly runtime: WardicRuntime
}

/** Each function rune's ward's site, made the first time it reads `ward.drag`. */
// Module state (#460, Q7): each ward's own, held weakly by it, so a page's wards share nothing.
const SITES = new WeakMap<object, Site>()

const ORIGIN: Point.Point = { x: 0, y: 0 }

/** `listener` in `set` until the owner it's made under ends; for good with none. */
const heard = <A>(site: Site, set: Set<A>, listener: A): void => {
  set.add(listener)
  site.listened = true
  if (Predicate.isNotNull(getOwner())) onCleanup(() => void set.delete(listener))
}

/**
 * Each of `set`'s listeners called, the Set walked as it is, with no copy at each sample: one that leaves
 * before it's reached isn't called, and one added meanwhile is.
 */
const tellEach = <A>(set: Set<A>, call: (listener: A) => void): void => Iter.forEach(set, call)

/** A ward's drag site, empty: a function rune's ward's at its first `ward.drag`, or a dragging ward's for its grips. */
export const makeSite = (): Site => ({
  samples: new Set(),
  keys: new Set(),
  blurs: new Set(),
  presses: new Set(),
  keyOptions: undefined,
  node: undefined,
  listened: false,
  grips: undefined,
  at: undefined,
  api: undefined,
})

/** Whether `site`'s ward has a grip in use: its own presses and keys are then its grips' (Q15, Q27). */
const gripsInUse = (site: Site): boolean => UndefinedOr.match(site.grips, { onUndefined: constFalse, onDefined: (grips) => untrack(grips.count) > 0 })

/** Whether focus is on one of `site`'s key sources: its ward's element with no grip in use, or a grip. */
const sourceFocused = (site: Site, doc: Document): boolean => {
  const active = doc.activeElement
  if (gripsInUse(site)) return UndefinedOr.match(site.grips, { onUndefined: constFalse, onDefined: (grips) => grips.on.has(active as HTMLElement) })
  return UndefinedOr.match(site.at, { onUndefined: constFalse, onDefined: (at) => at.element === active })
}

/** Each `measured()`'s site: what {@link layoutBoxOf} reads through. */
// Module state (#460, Q7): each ward's own, held weakly by it, so a page's wards share nothing.
const MEASURED = new WeakMap<Measured, Site>()

/**
 * `measured`'s box as core's Reorder group reads it, an Option, its node's as it is: Wardic's own
 * behaviour's way past the plain `box()`, which a reorder's drag reads for every item at every sample, so
 * it would make a second Option each read (the profile: a drag's allocations under core's `layoutOf`
 * doubled). Another library's behaviour reads `box()`.
 */
export const layoutBoxOf = (measured: Measured): (() => Option.Option<Box.Box>) => {
  const site = MEASURED.get(measured)
  if (Predicate.isUndefined(site)) return () => Option.fromUndefinedOr(measured.box())
  return () => {
    const node = site.node
    if (Predicate.isUndefined(node)) return Option.none()
    return node.layoutBox()
  }
}

/** The `ward.drag` of `site`, made at its first read and kept. */
// #1124's PR 4, Q50: made with the site, where every ward that drags has one and no function rune may read it.
const apiOf = (site: Site): WardDrag => {
  const made = site.api
  if (Predicate.isNotUndefined(made)) return made
  const measured: Measured = {
    // Read for every item at every sample of a reorder's drag: plain guards, no match made at each read.
    box: () => {
      const node = site.node
      if (Predicate.isUndefined(node)) return undefined
      return Option.getOrUndefined(node.layoutBox())
    },
    offset: () => {
      const node = site.node
      if (Predicate.isUndefined(node)) return ORIGIN
      return node.dragOffset()
    },
    version: () => {
      const node = site.node
      if (Predicate.isUndefined(node)) return 0
      return node.layoutVersion()
    },
  }
  MEASURED.set(measured, site)
  const api: WardDrag = {
    onSample: (listener) => heard(site, site.samples, listener),
    onKey: (listener, options) => {
      heard(site, site.keys, listener)
      UndefinedOr.map(options, (given) => {
        site.keyOptions = given
      })
    },
    onBlur: (listener) => heard(site, site.blurs, listener),
    onPress: (listener) => heard(site, site.presses, listener),
    measured: () => measured,
  }
  site.api = api
  return api
}

/** `ward`'s site, made at its first read: the `drag` a function rune's ward is given (`ward.ts`). */
export const siteOf = (ward: object): Site => {
  const had = SITES.get(ward)
  if (Predicate.isNotUndefined(had)) return had
  const site = makeSite()
  SITES.set(ward, site)
  return site
}

/** `ward`'s site, if a rune read its `drag`. */
export const siteIfAny = (ward: object): Site | undefined => SITES.get(ward)

/** Gives a function rune's ward its `drag`, made the first time it's read. */
export const withDrag = <W extends object>(ward: W): W =>
  Object.defineProperty(ward, "drag", { get: () => apiOf(siteOf(ward)), configurable: true }) as W

/** The function runes that read nothing of their ward but its `drag`: Wardic's own behaviours'. */
// Module state (#460, Q7): each rune's own, held weakly by it.
const DRAG_ONLY = new WeakSet<object>()

/**
 * Marks `rune` as one that reads nothing of its ward but its `drag`, so its ward can be a stand-in
 * (`runeWardOf`). Internal: Wardic's `list.item` alone (the ward split's Q12, (b)). A holder costs a
 * row about 0.5 KB more than this stand-in, which a Reorder pays at every row.
 */
export const dragOnly = <R extends object>(rune: R): R => {
  DRAG_ONLY.add(rune)
  return rune
}

/** Whether `rune` reads nothing of its ward but its `drag`. */
export const isDragOnly = (rune: unknown): boolean => {
  if (Predicate.isObject(rune)) return DRAG_ONLY.has(rune)
  return false
}

/** What a function rune's ward stands in front of: nothing of its own. */
const STAND_IN = Object.freeze({})

/**
 * A function rune's ward (Q5, Q34): its `drag` its own, made at its first read, and every other member
 * the ward `of` gives as it's read, a holder made for it, or the finished ward once that's made. A
 * stand-in, so a rune that reads only its drag, Wardic's own behaviour's, costs its row no holder
 * (probe: behaviour-runes, the profile; the ward split's Q12). A member that's a function is handed
 * bound to its ward.
 */
export const runeWardOf = (of: () => object): RuneWard => {
  const ward: RuneWard = new Proxy(STAND_IN, {
    get: (_, key) => {
      if (key === "drag") return apiOf(siteOf(ward))
      const to = of()
      const value: unknown = Reflect.get(to, key, to)
      if (Predicate.isFunction(value)) return value.bind(to)
      return value
    },
    // Its drag without the ward behind it, which `of()` may have to make.
    has: (_, key) => {
      if (key === "drag") return true
      return Reflect.has(of(), key)
    },
  }) as unknown as RuneWard
  return ward
}

const isPress = (event: InputSource.PointerLikeEvent): boolean => Bool.and(event.type === "down", InputSource.isPrimaryPointer(event))

/**
 * A key heard at `el`, inside its dispatch: each listener told, then focus its handling took from `el`
 * put back without a scroll, as a reorder that moves a focused node blurs it.
 */
const keyAt = (site: Site, el: HTMLElement, event: InputSource.KeyboardLikeEvent): void => {
  const had = el.ownerDocument.activeElement === el
  tellEach(site.keys, (listener) => listener(event))
  if (Bool.and(had, Bool.and(el.ownerDocument.activeElement !== el, el.isConnected))) el.focus({ preventScroll: true })
}

/** A blur of a key source, judged a hop on: heard unless focus is on one of them again. */
const blurOf = (site: Site, el: HTMLElement): Effect.Effect<void> =>
  Effect.andThen(
    Effect.yieldNow,
    Effect.sync(() => {
      if (sourceFocused(site, el.ownerDocument)) return
      tellEach(site.blurs, (listener) => listener())
    }),
  )

/**
 * Watch `el`'s keys, blur and presses for `site`'s listeners, those it has, while the Scope is open: its
 * ward's own element's only while no grip is in use (Q27), a grip's always.
 */
const watchInput = (site: Site, el: HTMLElement, grip: boolean, fork: (effect: Effect.Effect<void>) => void, onDefect: InputFeed.OnDefect) =>
  Effect.gen(function* () {
    const input = yield* InputSource.InputSource
    const heardHere = (): boolean => {
      if (grip) return true
      return Bool.not(gripsInUse(site))
    }
    if (site.keys.size > 0) {
      yield* InputFeed.watch(input.keyboard(el), {
        on: (event) => {
          if (heardHere()) keyAt(site, el, event)
        },
        onDefect,
      })
    }
    if (site.blurs.size > 0) {
      yield* InputFeed.watch(input.focus(el), {
        on: (event) => {
          // Its own blur: one inside it leaves it focused.
          if (Bool.and(heardHere(), Bool.and(event.type === "blur", event.fromTarget !== false))) fork(blurOf(site, el))
        },
        onDefect,
      })
    }
    if (site.presses.size > 0) {
      yield* InputFeed.watch(input.pointer(el), {
        on: (event) => {
          if (Bool.and(heardHere(), isPress(event))) tellEach(site.presses, (listener) => listener())
        },
        onDefect,
      })
    }
  })

/** Watch `el`'s input for `site`, with its ward's input, in its ward's watch Scope: its ward's own element's. */
const watchSource = (site: Site, at: InputAt, el: HTMLElement): void =>
  at.watch((onDefect) => Effect.provideService(watchInput(site, el, false, at.fork, onDefect), InputSource.InputSource, at.input))

/** What a grip's watch is reported as, when one of its finalizers fails. */
const GRIP_CLOSE = "wardic.createGrip: a finalizer failed"

/**
 * Watch grip `el`'s input for `site` in a Scope of its own, closed as the grip goes (Q18): a grip shown
 * and hidden again leaves nothing watching behind it, where its ward's own Scope would keep them all.
 */
const watchGrip = (site: Site, at: InputAt, el: HTMLElement): (() => void) => {
  const scope = OwnerScope.open(at.runtime)
  at.runtime.runSync(Effect.provideService(watchInput(site, el, true, at.fork, reportOf(at)), InputSource.InputSource, at.input).pipe(Scope.provide(scope)))
  return () => OwnerScope.close(at.runtime, scope, GRIP_CLOSE)
}

/** How a grip's watch reports a defect: as its ward's own watches do, on its runtime. */
const reportOf = (at: InputAt): InputFeed.OnDefect => (cause) => at.fork(Report.failure("wardic.createGrip: a grip's input failed", cause))

/**
 * What a ward with a grip in use lays over its drag defaults: its `touch-action` taken away, so it scrolls
 * by touch (Q22) and an app's stylesheet still says what it does, where an inline `auto` beat it.
 */
const WITH_GRIPS = { "touch-action": undefined } as const

/** A drag axis's `touch-action`: none for a free drag, the other axis's panning for one locked to an axis. */
const touchActionOf = (axis: boolean | "x" | "y"): string => Style.dragDefaults(axis)["touch-action"] as string

/**
 * Gives `site` grips, for a ward that drags along `axis` (Q14): its own drag controls, and a count of
 * its grips, counted as a grip is made, in a component's body, so a server's render has it too.
 */
export const withGrips = (site: Site, axis: () => boolean | "x" | "y"): void => {
  site.grips = { ...gripCountOf(), on: new Map(), axis, watcher: undefined }
}

/**
 * A ward's count of its grips on the page. A signal's in a browser, where a grip that comes or goes after
 * its row has rendered changes what the row renders. A plain number on a server, whose render writes no
 * signal (Solid's SERVER_WRITE, GP8): there each grip is counted as it's made, before its row's spread is read.
 */
const gripCountOf = (): Pick<Grips, "count" | "setCount"> => {
  if (isServer) {
    let onThePage = 0
    return {
      count: () => onThePage,
      setCount: (count) => {
        onThePage = count
      },
    }
  }
  const [count, setCount] = createSignal(0, { ownedWrite: true })
  return { count, setCount: (to) => void setCount(to) }
}

/**
 * `grips` counted again from the page, and their ward's element watched while it has any: a grip the app
 * takes off the page with a `<Show>` tells its `ref` nothing (HR16), so the element it was in is watched
 * for it leaving and coming back (GP9). A browser's alone: a server puts nothing on a page.
 */
const gripsWatched = (site: Site, grips: Grips): void => {
  grips.setCount(onThePage(grips))
  if (grips.on.size === 0) {
    unwatched(grips)
    return
  }
  UndefinedOr.map(site.at, (at) => watchedOn(grips, at.element))
}

/** How many of `grips` are on the page now. */
const onThePage = (grips: Grips): number => Arr.filter(Arr.fromIterable(grips.on.keys()), isOnThePage).length

const isOnThePage = (element: HTMLElement): boolean => element.isConnected

/** `grips` watched on `element`, their ward's: a grip taken off it or put back counts them again. One watcher, moved with the ward. */
const watchedOn = (grips: Grips, element: HTMLElement): void => {
  const watcher = grips.watcher
  if (Predicate.isNotUndefined(watcher) && watcher.element === element) return
  unwatched(grips)
  const observer = new MutationObserver(() => grips.setCount(onThePage(grips)))
  observer.observe(element, { childList: true, subtree: true })
  grips.watcher = { observer, element }
}

/** `grips` watched no more: their ward has none. */
const unwatched = (grips: Grips): void => {
  UndefinedOr.map(grips.watcher, (watcher) => watcher.observer.disconnect())
  grips.watcher = undefined
}

/**
 * What the finished ward takes of `site`: its samples, its node, its input and its keys; with grips, its
 * drag started by them alone while one's in use (Q15) and no `touch-action` then (Q22). Its keys' Enter
 * and Space are its listeners', so its press hears none, as a Reorder item's are (#427).
 */
export const siteInternalsOf = (site: Site): Partial<WardInternals> => ({
  onDragSample: (sample) => tellEach(site.samples, (listener) => listener(sample)),
  onLayoutHandle: (node) => {
    site.node = node
    return () => {
      if (site.node === node) site.node = undefined
    }
  },
  onInput: (element, input, watch, fork, runtime) => {
    const at: InputAt = { element, input, watch, fork, runtime }
    site.at = at
    // What its listeners and its grips hear, where something gave a site any: with neither a function rune nor a
    // grip on the page, it has no listener and no grip, and nothing to hear.
    UndefinedOr.map(work, (given) => given.hear(site, at))
  },
  ...Bool.match(site.keys.size > 0, { onTrue: () => ({ keysTaken: true }), onFalse: () => ({}) }),
  ...UndefinedOr.match(site.grips, {
    onUndefined: () => ({}),
    onDefined: (grips): Partial<WardInternals> => ({
      dragListen: (down) => {
        if (untrack(grips.count) === 0) return true
        return onAGrip(grips, targetOf(down), UndefinedOr.map(site.at, (at) => at.element))
      },
      baseStyle: () => Bool.match(grips.count() > 0, { onTrue: () => WITH_GRIPS, onFalse: () => ({ "touch-action": touchActionOf(grips.axis()) }) }),
    }),
  }),
})

/**
 * A drag site's work beyond its listeners' and its grips' records: a function rune's ward, its `ward.drag` and the keys
 * rune it makes, and the input its listeners and its grips hear. Given by what makes a site hear anything, a function
 * rune (`createRune(fn)`) and a grip (`createGrip`), as each is made: so a hooks app with neither ships none of it.
 */
// #1124's PR 4, Q50: every hooks ward carried it, 0.9 KB gzip of an app of core's wards with neither, 1.0 of `w.<tag>`
// ones. A ward that drags still has its site, its grips counted and its `touch-action` (`siteInternalsOf`), so a grip
// made later, in a chunk that loads after its row was made, finds them: what it hears is given by the grip as it's made.
export interface SiteWork {
  /** A function rune's ward, `ward.drag` its own ({@link runeWardOf}). */
  readonly handle: (of: () => object) => RuneWard
  /** A ward's site, where a rune read its `drag` ({@link siteIfAny}). */
  readonly siteIfAny: (ward: object) => Site | undefined
  /** The rune that makes a ward whose behaviour hears keys a tab stop ({@link keysRuneOf}). */
  readonly keysRune: (site: Site, configs: ReadonlyArray<RuneConfig>) => RuneConfig | undefined
  /** Development's word on a site listened to with no drag ({@link warnIfUndragged}). */
  readonly undragged: (site: Site, drags: boolean) => void
  /** What `site` hears once its ward is mounted, at `at`: its own element's keys, blur and presses, and its grips on show. */
  readonly hear: (site: Site, at: InputAt) => void
}

/** What a mounted ward's site hears: its own element's input for its listeners, and the grips on show before it mounted. */
const hear = (site: Site, at: InputAt): void => {
  watchSource(site, at, at.element)
  // The grips on show before it mounted: each watched now, in a Scope of its own, and its element watched
  // for them leaving the page. Nothing for a ward with no grip: a Reorder list's thousand rows.
  UndefinedOr.map(site.grips, (grips) => {
    if (grips.on.size === 0) return
    Iter.forEach(grips.on, ([grip, close]) => {
      if (Predicate.isNotUndefined(close)) return
      warnIfOutside(site, grip)
      grips.on.set(grip, watchGrip(site, at, grip))
    })
    gripsWatched(site, grips)
  })
}

// Module state (#460, Q7): a drag site's work, given once something that makes a site hear anything is made: the page's.
let work: SiteWork | undefined

/** Gives drag sites their work ({@link SiteWork}): as a function rune is made (`createRune(fn)`), and a grip (`createGrip`). */
export const siteWorks = (): void => {
  work = SITE_WORK
}

/** A drag site's work, where something gave it: a function rune or a grip made. */
export const siteWork = (): SiteWork | undefined => work

/** Each ward's site, by the ward `createWard` hands back: what `createGrip(row)` finds `row`'s by. */
// Module state (#460, Q7): each ward's own, held weakly by it, so a page's wards share nothing.
const WARD_SITES = new WeakMap<object, Site>()

/** Keeps `site` as `ward`'s, for its grips. */
export const siteKeptFor = (ward: object, site: Site): void => void WARD_SITES.set(ward, site)

/** What development says of a grip of a ward that doesn't drag (Q14). */
export const NOT_DRAGGING = "createGrip(row): row doesn't drag; give it `drag`, or a behaviour that does."

/** What a ward that drags carries in its type alone (Q20). */
declare const DRAGS: unique symbol

/** The mark of a ward one of whose runes gives a `drag`, in its type alone (Q20). */
export interface Drags {
  readonly [DRAGS]: true
}

/** A ward that drags: any ward one of whose runes gives a `drag`, a function rune's as its function gives it (Q20). */
export type DraggingWard = HookWard & Drags

/** The rune of a grip that drives nothing. */
const NO_GRIP: RuneConfig = {}

/**
 * A grip for `row`, as a rune (Q14, Q21, Q22): a press on its Subject starts `row`'s drag, and while it's
 * in use `row` drags from its grips alone (Q15) and hears its keys from them (Q27), each grip a tab stop
 * described as `row`'s behaviour says (Q28). It writes the `touch-action` of `row`'s axis on its Subject,
 * and nothing else: a cursor, a `role` or a label are the app's. It ends with the owner it's made under.
 * It goes inside its row's element: a press on it reaches the row's own drag, as any press inside the row
 * does (development says so of one outside).
 *
 * @example
 * const row = createWard(list.item(value), lift)
 * const grip = createWard(createGrip(row), gripLook)
 * <li {...row}><button {...grip}>⋮⋮</button>{value}</li>
 */
export const createGrip = (row: DraggingWard): RuneConfig => {
  // What its row's site hears once it's mounted, its grips among it: given as a grip is made (Q50).
  siteWorks()
  const site = WARD_SITES.get(row)
  if (Predicate.isUndefined(site)) return notDragging(row)
  const grips = site.grips
  if (Predicate.isUndefined(grips)) return notDragging(row)
  // A server puts nothing on a page: there each grip counts as it's made, before its row's spread is read
  // (GP2). A browser counts those on the page, as each grip's `ref` runs and as the page changes (GP9).
  if (isServer) {
    grips.setCount(untrack(grips.count) + 1)
    if (Predicate.isNotNull(getOwner())) onCleanup(() => grips.setCount(untrack(grips.count) - 1))
  }
  // A tab stop where its ward's behaviour hears keys, and as long as it says (Q28).
  const keyed = (): boolean => {
    if (site.keys.size === 0) return false
    return keyTabStop(site)()
  }
  return {
    ref: (subject: HTMLElement) => gripOn(site, grips, subject),
    props: {
      tabindex: () => Bool.match(keyed(), { onTrue: () => 0, onFalse: constUndefined }),
      "aria-describedby": () => Bool.match(keyed(), { onTrue: keyDescribedBy(site), onFalse: constUndefined }),
    },
    style: { "touch-action": () => touchActionOf(grips.axis()) },
  }
}

/** A grip of a ward that doesn't drag: development says so, and it drives nothing (Q14, Q20). */
const notDragging = (row: unknown): RuneConfig => {
  if (DEV) reportNotDragging(row)
  return NO_GRIP
}

/** Development's word on a grip of `row`, which doesn't drag: a scene's ward's points at the scene's own grip (the Stage round's Q21). */
const reportNotDragging = (row: unknown): void => {
  if (isStageWard(row)) return report("WARDIC_STAGE_SUBJECT_ON_THE_PAGE", GRIP_ON_THE_PAGE)
  report("WARDIC_GRIP_ROW_DOESNT_DRAG", NOT_DRAGGING)
}

/**
 * `subject` a grip of `site`'s ward while it's on show: a press on it is one the ward's drag hears, and its
 * keys are watched, in a Scope of its own that closes as it goes (Q18).
 */
const gripOn = (site: Site, grips: Grips, subject: HTMLElement): (() => void) => {
  warnIfOutside(site, subject)
  grips.on.set(subject, UndefinedOr.map(site.at, (at) => watchGrip(site, at, subject)))
  gripsWatched(site, grips)
  return () => {
    UndefinedOr.map(grips.on.get(subject), (close) => close())
    grips.on.delete(subject)
    gripsWatched(site, grips)
  }
}

/** Where a down landed: its platform event's target, on the page. */
const targetOf = (down: InputSource.PointerLikeEvent): unknown => {
  if (Predicate.hasProperty(down.raw, "target")) return down.raw.target
  return undefined
}

/**
 * Whether `node` is one of `grips` on show, or inside one: a press there is the ward's drag's. Walked up
 * to the ward's own element, `row`, where it stops: a grip is inside its row.
 */
const onAGrip = (grips: Grips, node: unknown, row: unknown): boolean => {
  if (Bool.not(Predicate.hasProperty(node, "parentNode"))) return false
  if (grips.on.has(node as HTMLElement)) return true
  if (node === row) return false
  return onAGrip(grips, (node as Node).parentNode, row)
}

/** What development says of a grip outside its row (probe: behaviour-runes, the performance round's review). */
export const GRIP_OUTSIDE = "createGrip(row): this grip isn't inside its row's element: a press on it can't reach the row's drag, and while it's there the row drags from its grips alone, so it can't be dragged. Render the grip inside the row."

/** Development's word on `subject`, a grip, where its ward's element is known and doesn't hold it. */
const warnIfOutside = (site: Site, subject: HTMLElement): void => {
  if (DEV) {
    UndefinedOr.map(site.at, (at) => {
      if (Bool.not(at.element.contains(subject))) report("WARDIC_GRIP_OUTSIDE_ROW", GRIP_OUTSIDE)
    })
  }
}

/** Whether `site`'s ward's key source is a tab stop now, as its behaviour's `onKey` said. */
const keyTabStop = (site: Site): Accessor<boolean> =>
  UndefinedOr.match(UndefinedOr.map(site.keyOptions, (options) => options.tabStop), { onUndefined: () => constTrue, onDefined: identity })

/** What describes `site`'s ward's key source, as its behaviour's `onKey` said. */
const keyDescribedBy = (site: Site): Accessor<string | undefined> =>
  UndefinedOr.match(UndefinedOr.map(site.keyOptions, (options) => options.describedBy), { onUndefined: () => constUndefined, onDefined: identity })

/** A `props` value as a rune gives it: plain, or an accessor of it. */
const readProp = (value: unknown): unknown => {
  if (Predicate.isFunction(value)) return (value as () => unknown)()
  return value
}

/** The last of `configs` to give `name` in its `props`, read where it's read: the app's own. */
const ownProp = (configs: ReadonlyArray<RuneConfig>, name: string) => (): unknown =>
  Option.match(Arr.findLast(configs, (config) => Predicate.hasProperty(config.props, name)), {
    onNone: constUndefined,
    onSome: (config) => readProp((config.props as Readonly<Record<string, unknown>>)[name]),
  })

/**
 * The rune that makes a ward whose behaviour hears keys a tab stop described by what it's given, put
 * after the ward's own `configs`: an app's own `tabindex`, read from them, wins, and its own ids come
 * before what the behaviour's describedBy gives, an id list joining across runes in their order, as a
 * Reorder item's did (#209 PR 3b's R2). None for a
 * ward with no key listener.
 */
export const keysRuneOf = (site: Site, configs: ReadonlyArray<RuneConfig>): RuneConfig | undefined => {
  if (site.keys.size === 0) return undefined
  const options = UndefinedOr.match(site.keyOptions, { onUndefined: (): KeyOptions => ({}), onDefined: identity })
  const describedBy = UndefinedOr.match(options.describedBy, { onUndefined: () => constUndefined, onDefined: identity })
  // Not while a grip is in use: its grips are the tab stops then (Q27, Q28).
  const asked = UndefinedOr.match(options.tabStop, { onUndefined: () => constTrue, onDefined: identity })
  const noGrip = (): boolean => UndefinedOr.match(site.grips, { onUndefined: constTrue, onDefined: (grips) => grips.count() === 0 })
  const tabStop = (): boolean => {
    if (Bool.not(asked())) return false
    return noGrip()
  }
  const ownTabindex = ownProp(configs, "tabindex")
  const tabindex = (): number | string | undefined =>
    UndefinedOr.match(ownTabindex() as number | string | undefined, { onDefined: identity, onUndefined: () => Bool.match(tabStop(), { onTrue: () => 0, onFalse: constUndefined }) })
  // An id list joins across runes in their order (`props.ts`): the app's own first, then this.
  const described = (): string | undefined => Bool.match(tabStop(), { onTrue: describedBy, onFalse: constUndefined })
  return { props: { tabindex, "aria-describedby": described } }
}

/** Whether development has said a ward's `drag` is listened to with none to hear: once a page (Q19). */
// Module state (#460, Q7): a development warning's once, for every page and request, as `warnOnce`'s.
let warned = false

/** What development says of a rune listening to `ward.drag` on a ward with no `drag` (Q19). */
export const NO_DRAG = "createWard(...runes): a rune listens to `ward.drag`, but nothing gives this ward a `drag`: give it `drag`, or a behaviour that does."

/** Development's word on `site`, its ward given `drag` or not, once a page (Q19). */
export const warnIfUndragged = (site: Site, drags: boolean): void => {
  if (Bool.or(warned, Bool.or(drags, Bool.not(site.listened)))) return
  warned = true
  report("WARDIC_DRAG_NOT_GIVEN", NO_DRAG)
}

/** A `drag` value as a drag's axis: `"x"`, `"y"`, or whether it drags freely. */
const axisOfDrag = (value: unknown): boolean | "x" | "y" => {
  if (Bool.or(value === "x", value === "y")) return value as "x" | "y"
  return value === true
}

/** A `drag` a rune gives as an accessor, as a gesture's axis: read at each one's start (Q6). */
export const dragAxisAt = (drag: Accessor<unknown>) => (): boolean | "x" | "y" => axisOfDrag(untrack(drag))

/** A `drag` read where it's read, as an axis: what a ward's `touch-action` follows. */
export const dragAxisOf = (drag: Accessor<unknown>) => (): boolean | "x" | "y" => axisOfDrag(drag())

/**
 * The `drag` the last of `configs` to give one gives, where it's an accessor (Q6, Q7): runes join and the
 * later wins, so a later `{ drag: "x" }` or `{ drag: false }` leaves no accessor to read per gesture.
 */
export const dragAccessorOf = (configs: ReadonlyArray<RuneConfig>): Accessor<unknown> | undefined =>
  Option.match(Arr.findLast(configs, (config) => Predicate.hasProperty(config, "drag")), {
    onNone: constUndefined,
    onSome: (config) => {
      const drag = (config as { readonly drag?: unknown }).drag
      if (Predicate.isFunction(drag)) return drag as Accessor<unknown>
      return undefined
    },
  })

/** Whether a rune written as a config gives a `drag`: an accessor of one, or one that's on. */
export const givesDrag = (rune: RuneConfig): boolean => {
  const drag = (rune as { readonly drag?: unknown }).drag
  return Bool.or(Predicate.isFunction(drag), axisOfDrag(drag) !== false)
}

/** `lifted` as a rune gives it, a value or an accessor, as an accessor. */
export const liftedOf = (given: unknown): Accessor<boolean> | undefined => {
  if (Predicate.isFunction(given)) return given as Accessor<boolean>
  if (given === true) return constTrue
  return undefined
}

/**
 * A `lifted` ward's raise (Q9): its projection node lifted while `lifted` is, raised over the rest, and
 * from its letting down until its last layout animation lands, as a keyboard lift's is. Made with its
 * ward, under its owner: an effect over `lifted`, and the node kept as the ward's mount hands it over.
 */
export const raiseOf = (lifted: Accessor<boolean>): NonNullable<WardInternals["onLayoutHandle"]> => {
  // Nothing is raised on a server, and its effect would take a hydration id the client's doesn't (KH9).
  if (isServer) return NO_NODE
  let node: ProjectionSystem.NodeHandle | undefined
  createEffect(lifted, (on) => {
    UndefinedOr.map(node, (handle) => handle.setLifted(on))
  }, CLIENT_ONLY_DEFERRED)
  return (handle) => {
    node = handle
    if (untrack(lifted)) handle.setLifted(true)
    return () => {
      if (node === handle) node = undefined
    }
  }
}

/** A layout handle's taker that keeps nothing: a server's. */
const NO_NODE = (): (() => void) => constVoid

/** Joins two `onLayoutHandle`s: each told the node, and each release called. */
export const bothHandles = (
  a: WardInternals["onLayoutHandle"],
  b: WardInternals["onLayoutHandle"],
): WardInternals["onLayoutHandle"] => {
  if (Predicate.isUndefined(a)) return b
  if (Predicate.isUndefined(b)) return a
  return (node) => {
    const first = a(node)
    const second = b(node)
    return () => {
      first()
      second()
    }
  }
}

/** A drag site's work, as {@link SiteWork} names it: made last, once what it names is. */
const SITE_WORK: SiteWork = { handle: runeWardOf, siteIfAny, keysRune: keysRuneOf, undragged: warnIfUndragged, hear }
