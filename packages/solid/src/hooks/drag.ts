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
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import * as Arr from "effect/Array"
import { constTrue, constUndefined, identity } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { type Accessor, createEffect, getOwner, onCleanup, untrack } from "solid-js"
import { CLIENT_ONLY_DEFERRED } from "../solid-reactivity.ts"
import type { WardInternals } from "../ward.tsx"
import type { RuneConfig } from "./rune.ts"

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
  readonly api: WardDrag
}

/** Each function rune's ward's site, made the first time it reads `ward.drag`. */
const SITES = new WeakMap<object, Site>()

const ORIGIN: Point.Point = { x: 0, y: 0 }

/** `listener` in `set` until the owner it's made under ends; for good with none. */
const heard = <A>(site: Site, set: Set<A>, listener: A): void => {
  set.add(listener)
  site.listened = true
  if (Predicate.isNotNull(getOwner())) onCleanup(() => void set.delete(listener))
}

/** Each of `set`'s listeners called: one that leaves while they're called is still called. */
const tellEach = <A>(set: Set<A>, call: (listener: A) => void): void => Arr.forEach(Arr.fromIterable(set), call)

const makeSite = (): Site => {
  const state: Omit<Site, "api"> = {
    samples: new Set(),
    keys: new Set(),
    blurs: new Set(),
    presses: new Set(),
    keyOptions: undefined,
    node: undefined,
    listened: false,
  }
  return Object.assign(state, { api: apiOf(state as Site) })
}

/** The `ward.drag` of `site`. */
const apiOf = (site: Site): WardDrag => {
  const measured: Measured = {
    box: () => UndefinedOr.match(site.node, { onUndefined: constUndefined, onDefined: (node) => Option.getOrUndefined(node.layoutBox()) }),
    offset: () => UndefinedOr.match(site.node, { onUndefined: () => ORIGIN, onDefined: (node) => node.dragOffset() }),
    version: () => UndefinedOr.match(site.node, { onUndefined: () => 0, onDefined: (node) => node.layoutVersion() }),
  }
  return {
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
  Object.defineProperty(ward, "drag", { get: () => siteOf(ward).api, configurable: true }) as W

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

/** A blur of `el`, judged a hop on: heard unless focus is back on it. */
const blurOf = (site: Site, el: HTMLElement): Effect.Effect<void> =>
  Effect.andThen(
    Effect.yieldNow,
    Effect.sync(() => {
      if (el.ownerDocument.activeElement === el) return
      tellEach(site.blurs, (listener) => listener())
    }),
  )

/** Watch `el`'s keys, blur and presses for `site`'s listeners, those it has, while the Scope is open. */
const watchInput = (site: Site, el: HTMLElement, fork: (effect: Effect.Effect<void>) => void, onDefect: InputFeed.OnDefect) =>
  Effect.gen(function* () {
    const input = yield* InputSource.InputSource
    if (site.keys.size > 0) yield* InputFeed.watch(input.keyboard(el), { on: (event) => keyAt(site, el, event), onDefect })
    if (site.blurs.size > 0) {
      yield* InputFeed.watch(input.focus(el), {
        on: (event) => {
          // Its own blur: one inside it leaves it focused.
          if (Bool.and(event.type === "blur", event.fromTarget !== false)) fork(blurOf(site, el))
        },
        onDefect,
      })
    }
    if (site.presses.size > 0) {
      yield* InputFeed.watch(input.pointer(el), {
        on: (event) => {
          if (isPress(event)) tellEach(site.presses, (listener) => listener())
        },
        onDefect,
      })
    }
  })

/**
 * What the finished ward takes of `site`: its samples, its node, its input and its keys. Its keys'
 * Enter and Space are its listeners', so its press hears none, as a Reorder item's are (#427).
 */
export const siteInternalsOf = (site: Site): Partial<WardInternals> => ({
  onDragSample: (sample) => tellEach(site.samples, (listener) => listener(sample)),
  onLayoutHandle: (node) => {
    site.node = node
    return () => {
      if (site.node === node) site.node = undefined
    }
  },
  onInput: (el, input, watch, fork) =>
    watch((onDefect) => Effect.provideService(watchInput(site, el, fork, onDefect), InputSource.InputSource, input)),
  ...Bool.match(site.keys.size > 0, { onTrue: () => ({ keysTaken: true }), onFalse: () => ({}) }),
})

/** A `props` value as a rune gives it: plain, or an accessor of it. */
const readProp = (value: unknown): unknown => {
  if (Predicate.isFunction(value)) return (value as () => unknown)()
  return value
}

/** The last of `configs` to give `name` in its `props`, read where it's read: the app's own. */
const ownProp = (configs: ReadonlyArray<RuneConfig>, name: string) => (): unknown =>
  UndefinedOr.match(
    Arr.findLast(configs, (config) => Bool.and(Predicate.isNotUndefined(config.props), Predicate.hasProperty(config.props, name))).pipe(Option.getOrUndefined),
    { onUndefined: constUndefined, onDefined: (config) => readProp((config.props as Readonly<Record<string, unknown>>)[name]) },
  )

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
  const tabStop = UndefinedOr.match(options.tabStop, { onUndefined: () => constTrue, onDefined: identity })
  const ownTabindex = ownProp(configs, "tabindex")
  const tabindex = (): number | string | undefined =>
    UndefinedOr.match(ownTabindex() as number | string | undefined, { onDefined: identity, onUndefined: () => Bool.match(tabStop(), { onTrue: () => 0, onFalse: constUndefined }) })
  // An id list joins across runes in their order (`props.ts`): the app's own first, then this.
  const described = (): string | undefined => Bool.match(tabStop(), { onTrue: describedBy, onFalse: constUndefined })
  return { props: { tabindex, "aria-describedby": described } }
}

/** Whether development has said a ward's `drag` is listened to with none to hear: once a page (Q19). */
let warned = false

/** What development says of a rune listening to `ward.drag` on a ward with no `drag` (Q19). */
export const NO_DRAG = "createWard(...runes): a rune listens to `ward.drag`, but nothing gives this ward a `drag`: give it `drag`, or a behaviour that does."

/** Development's word on `site`, its ward given `drag` or not, once a page (Q19). */
export const warnIfUndragged = (site: Site, drags: boolean): void => {
  if (Bool.or(warned, Bool.or(drags, Bool.not(site.listened)))) return
  warned = true
  console.warn(NO_DRAG)
}

/** A `drag` a rune gives as an accessor, as a gesture's axis: read at each one's start (Q6). */
export const dragAxisAt = (drag: Accessor<unknown>) => (): boolean | "x" | "y" => {
  const value = untrack(drag)
  if (Bool.or(value === "x", value === "y")) return value as "x" | "y"
  return value === true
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
