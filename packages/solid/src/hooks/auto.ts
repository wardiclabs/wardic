/**
 * Features with no list (probe: hooks-first): a ward brings the Features its own config uses.
 *
 * - **What a ward asks for** is read from its config as it's made: a `whileHover` or a hover callback
 *   asks for `hover`, `drag` for `drag`, a layout prop for `layout`, a wide-gamut colour for `colors`,
 *   and so on. A gesture it only listens to (`card.when("pan")`) is asked for as the listener is made.
 * - **Each Feature is a module of its own,** loaded the first time a ward on the page asks for it, and
 *   built as it arrives, as one a provider loads is (#511, decision 8): the ward's hover, its
 *   drag or its layout starts from then on (#551, #582). A page ships the code of what it uses, with
 *   nothing to list.
 * - **A server render has them all, at once.** It loads nothing, and its size is no one's download.
 *
 * Throwaway code: the names are read here, from the config's keys, where a real one would ask from
 * inside the ward, at the five places development says a Feature is missing today (`../ward.tsx`).
 * A colour that only an accessor gives, later, is asked for when a target first shows it (`targeted`).
 *
 * @module
 */
import { isServer } from "@solidjs/web"
import * as Feature from "@wardic/dom/unstable/Feature"
import * as GestureFeatures from "@wardic/dom/unstable/GestureFeatures"
// Every Feature in a server build, none in a browser's (`server-features.ts`), so none is in a page's first chunk.
import { ALL } from "#server-features"
import * as Arr from "effect/Array"
import { constFalse, constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import { createEffect, createSignal, getOwner, latest, NotReadyError, runWithOwner, untrack } from "solid-js"

/** A Feature a ward can bring for itself. */
export type AutoFeature = "hover" | "press" | "focus" | "inView" | "pan" | "drag" | "layout" | "colors"

/** Every one, in the order a set of them is named by. */
const ORDER: ReadonlyArray<AutoFeature> = ["hover", "press", "focus", "inView", "pan", "drag", "layout", "colors"]

/** Each Feature's module: a bundler gives each a chunk of its own, fetched when its load first runs. */
// Deleted with PR 4's switch (#1124): `DomWard`'s `LOADS` (`@wardic/dom`) is its copy, which stays.
const LOADS: Readonly<Record<AutoFeature, Feature.FeatureLoad>> = {
  hover: () => import("@wardic/dom/unstable/features/Hover").then((m) => m.hover),
  press: () => import("@wardic/dom/unstable/features/Press").then((m) => m.press),
  focus: () => import("@wardic/dom/unstable/features/Focus").then((m) => m.focus),
  inView: () => import("@wardic/dom/unstable/features/InView").then((m) => m.inView),
  pan: () => import("@wardic/dom/unstable/features/Pan").then((m) => m.pan),
  drag: () => import("@wardic/dom/unstable/features/Drag").then((m) => m.drag),
  layout: () => import("@wardic/dom/unstable/features/Layout").then((m) => m.layout),
  colors: () => import("@wardic/dom/unstable/features/Colors").then((m) => m.colors),
}

/** The gesture a listened event needs: `lifecycle.ts`'s own table, which the Solid 1 binding shares. */
const EVENT_FEATURE: Readonly<Record<string, AutoFeature>> = {
  hoverStart: "hover",
  hover: "hover",
  hoverEnd: "hover",
  pressStart: "press",
  tap: "press",
  tapCancel: "press",
  panSessionStart: "pan",
  panStart: "pan",
  pan: "pan",
  panEnd: "pan",
  viewportEnter: "inView",
  viewportLeave: "inView",
  focusStart: "focus",
  focusEnd: "focus",
}

const NO_OWN: Feature.Own = { services: () => Feature.NONE, pending: constFalse }

/** One page's Features: each one's own, loaded once, and each set of them a ward has asked for, joined once. */
interface Page {
  readonly features: Map<AutoFeature, Feature.Own>
  readonly sets: Map<string, Feature.Own>
}

// Module state (#460, Q7): a page's loads, held weakly by its provider's registry.
const PAGES = new WeakMap<Feature.FeatureRegistry, Page>()
// Module state (#460, Q7): a server render's every Feature, held weakly by its render's registry.
const SERVER = new WeakMap<Feature.FeatureRegistry, Feature.Own>()

const pageOf = (registry: Feature.FeatureRegistry): Page => {
  const known = PAGES.get(registry)
  if (Predicate.isNotUndefined(known)) return known
  const page: Page = { features: new Map(), sets: new Map() }
  PAGES.set(registry, page)
  return page
}

/** `name`'s own on the page: its load started the first time it's asked for, and built as it arrives. */
const featureIn = (page: Page, name: AutoFeature, registry: Feature.FeatureRegistry, host: Feature.InstanceHost): Feature.Own => {
  const known = page.features.get(name)
  if (Predicate.isNotUndefined(known)) return known
  const own = Feature.ownOf(registry.build, LOADS[name], host.report, { reactivity: host.reactivity, server: false, onCleanup: registry.onEnd })
  page.features.set(name, own)
  return own
}

/** `names`' owns joined, one join a set on the page: a thousand cards that hover share one. */
const setIn = (page: Page, names: ReadonlyArray<AutoFeature>, registry: Feature.FeatureRegistry, host: Feature.InstanceHost): Feature.Own => {
  if (names.length === 0) return NO_OWN
  const key = names.join()
  const known = page.sets.get(key)
  if (Predicate.isNotUndefined(known)) return known
  const own = names.map((name) => featureIn(page, name, registry, host)).reduce(Feature.joinOwns)
  page.sets.set(key, own)
  return own
}

/** Every Feature, given at once: a server render's, which loads nothing and reads what they register. */
const serverOwn = (registry: Feature.FeatureRegistry, host: Feature.InstanceHost): Feature.Own => {
  const known = SERVER.get(registry)
  if (Predicate.isNotUndefined(known)) return known
  const own = Feature.ownOf(registry.build, ALL, host.report, { reactivity: host.reactivity, server: true, onCleanup: registry.onEnd })
  SERVER.set(registry, own)
  return own
}

/** A value a config gives plainly or through an accessor, read once. */
const given = (value: unknown): unknown => {
  if (Predicate.isFunction(value)) return (value as () => unknown)()
  return value
}

const isDragged = (value: unknown): boolean => value === true || value === "x" || value === "y"

const TARGET_KEYS = ["initial", "animate", "exit", "whileHover", "whileTap", "whileFocus", "whileFocusWithin", "whileInView", "whileDrag", "style"] as const

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => Predicate.isObject(value) && !Array.isArray(value) && !Predicate.isFunction(value)

/**
 * Whether a value names a colour space only the `colors` Feature reads: dom's own check, which its
 * as-written word (`Feature.unreadColorIn`) and its Variable value rule share. It asks nothing of the page,
 * and the spaces are in a module only the Feature loads (`colorSpaces.ts`), so a page's first chunk carries
 * none of culori's beyond sRGB's.
 */
// #1092 (the grill's Q16): it was a copy of dom's pattern, from when the spaces sat in `colors.ts`, every
// app's, and asking whether they were registered brought them into a page's first chunk (13 KB of culori).
const isWide = Feature.isWideGamut

const namesWideColor = (target: unknown): boolean => isRecord(target) && Rec.some(target, isWide)

/** Whether a target a config gives plainly names a colour only the `colors` Feature reads. */
const hasWideColor = (config: Readonly<Record<string, unknown>>): boolean => {
  if (Arr.some(TARGET_KEYS, (key) => namesWideColor(config[key]))) return true
  const variants = config["variants"]
  return isRecord(variants) && Rec.some(variants, namesWideColor)
}

/**
 * The Features `config` uses, read as its ward is made: the ward's own wants, by its keys. Read as the
 * ward's own setup is (`config-view.ts`, #257 item 1): with no owner, untracked and under `latest`. A
 * key whose value is still loading (an async value its accessor reads, a `<Loading>` waiting) reads as
 * left out, and is named in `pending`, for {@link colorsOnceLoaded}: read in the component's body, a
 * value still pending halted Solid altogether (the storefront's stock meters, replayed). Tried whole
 * first, so a config with nothing loading is read as it was.
 */
export const wantedBy = (config: Readonly<Record<string, unknown>>, pending: Array<string>): ReadonlyArray<AutoFeature> =>
  runWithOwner(null, () =>
    untrack(() =>
      latest(() => {
        try {
          return namesIn(config)
        } catch (error) {
          if (!(error instanceof NotReadyError)) throw error
          return namesIn(loadedOf(config, pending))
        }
      }),
    ),
  )

/** `config` with a key still loading read as left out (`undefined`), and named in `pending`. */
const loadedOf = (config: Readonly<Record<string, unknown>>, pending: Array<string>): Readonly<Record<string, unknown>> =>
  new Proxy(config, {
    get: (target, key) => {
      try {
        return Reflect.get(target, key)
      } catch (error) {
        if (!(error instanceof NotReadyError)) throw error
        pending.push(String(key))
        return undefined
      }
    },
  })

/** The keys a colour only the `colors` Feature reads may be named under: each target's, and `variants`. */
const COLOURED_KEYS: ReadonlySet<string> = new Set<string>([...TARGET_KEYS, "variants"])

/** Whether `value`, given under `key`, names a colour only the `colors` Feature reads. */
const namesWideUnder = (key: string, value: unknown): boolean => {
  if (key !== "variants") return namesWideColor(value)
  return isRecord(value) && Rec.some(value, namesWideColor)
}

/**
 * The keys that were still loading as a ward was made ({@link wantedBy}), followed until they land: one
 * that names a colour only the `colors` Feature reads asks for it then, which arrives as any late
 * Feature does. One effect, for a ward whose config had a coloured key loading; none for any other.
 */
export const colorsOnceLoaded = (config: () => Readonly<Record<string, unknown>>, pending: ReadonlyArray<string>, ask: (name: AutoFeature) => void): void => {
  const coloured = Arr.filter(pending, (key) => COLOURED_KEYS.has(key))
  if (Arr.isReadonlyArrayEmpty(coloured) || isServer || Predicate.isNull(getOwner())) return
  createEffect(
    () => Arr.some(coloured, (key) => namesWideUnder(key, config()[key])),
    (wide) => {
      if (wide) ask("colors")
    },
  )
}

/** {@link wantedBy}'s names, of a config read as it is. */
const namesIn = (config: Readonly<Record<string, unknown>>): ReadonlyArray<AutoFeature> =>
  untrack(() => {
    const names: Array<AutoFeature> = []
    if (GestureFeatures.wantsHover(config)) names.push("hover")
    if (GestureFeatures.wantsPress(config)) names.push("press")
    if (GestureFeatures.wantsFocus(config) || GestureFeatures.wantsFocusWithin(config)) names.push("focus")
    if (GestureFeatures.wantsInView(config)) names.push("inView")
    if (GestureFeatures.wantsPan(config)) names.push("pan")
    if (isDragged(given(config["drag"]))) names.push("drag")
    if (Feature.wantsLayoutNode({ layout: given(config["layout"]), layoutId: given(config["layoutId"]), layoutScroll: given(config["layoutScroll"]), layoutRoot: given(config["layoutRoot"]) } as never)) names.push("layout")
    if (hasWideColor(config)) names.push("colors")
    return names
  })

/** The Feature a listened event needs, when it needs one. */
export const featureOfEvent = (event: string): AutoFeature | undefined => EVENT_FEATURE[event]

/** `names` as a Wardic instance's Features: for a hook that brings one whatever a config says (`useAnimateLayout`). */
export const bringing = (names: ReadonlyArray<AutoFeature>): Feature.InstanceFeatures => ({
  own: (registry, host) => {
    if (isServer) return serverOwn(registry, host)
    return setIn(pageOf(registry), names, registry, host)
  },
})

/** One ward's Features: what its elements bring, and how it asks for more. */
export interface Asking {
  /** What its ward is made with: the Features asked for so far, each there once it has arrived. */
  readonly instance: Feature.InstanceFeatures
  /** Asks for each of `names`: what its config uses, told before its ward is made. */
  readonly want: (names: ReadonlyArray<AutoFeature>) => void
  /** Asks for one more: a gesture listened to after its ward was made. */
  readonly ask: (name: AutoFeature) => void
  /**
   * Told each target its ward runs, as resolved, and each colour a leg meets that the page can't read
   * yet, a `var()`'s or one read off the page: the first that names a colour only the `colors` Feature
   * reads asks for it, so a colour an accessor shows only after its ward is made is read from then on
   * (the scopes round's CL1). The leg that first meets it holds it at its start while `colors` loads, for
   * up to 100 ms (#1106), as `@wardic/dom`'s Variable values rule does. Once `colors` is asked for, it
   * reads nothing.
   */
  readonly targeted: (values: Readonly<Record<string, unknown>>) => void
}

const NONE_ASKED: ReadonlyArray<AutoFeature> = []
const SERVER_ASKING: Asking = { instance: { own: serverOwn }, want: constVoid, ask: constVoid, targeted: constVoid }

/**
 * A ward's Features, asked for by name. One signal a ward: its services follow the names, so a
 * gesture asked for later reaches a ward that's already mounted, as a lazy Feature's arrival does.
 */
export const asking = (): Asking => {
  // A build-time flag in a plain `if`: a client build drops the server's half. Its Features are
  // `#server-features`, none in a browser build, so a bundler that keeps a dead branch's imports keeps none.
  if (isServer) return SERVER_ASKING
  // The names are a plain list, read at each read of its services, and the signal only says they grew.
  // What a ward's config wants is told before the ward is made, so it writes nothing: a signal written
  // as a component is made, with the ward's own computations reading it, ended hydration early for
  // every boundary still waiting, and each page rendered its route a second time beside the server's.
  // Written a microtask after it's asked, never where it's asked: outside every owned scope.
  const [grown, setGrown] = createSignal(0)
  let asked = NONE_ASKED
  const want = (more: ReadonlyArray<AutoFeature>): boolean => {
    const now = asked
    if (more.every((name) => now.includes(name))) return false
    asked = ORDER.filter((name) => now.includes(name) || more.includes(name))
    return true
  }
  // Its instance's set brought up to what's asked, which starts the load of each name the page hasn't
  // yet: nothing until the ward has an instance, whose first read starts them.
  let startLoads: () => void = constVoid
  // A listener's gesture: told at once, for a ward not yet mounted, and its signal after this task's
  // code, for one whose computations have already read its services. Its load starts there too (#1106):
  // a ward nothing reads again after it asks, as `colors` asked for by a leg, waited on another read of
  // its services, a gesture's or `"ready"`'s, and one that listened to nothing never loaded it. Started
  // outside every owned scope, as a load makes its trigger.
  const ask = (name: AutoFeature): void => {
    if (!want([name])) return
    queueMicrotask(() => {
      startLoads()
      setGrown((count) => count + 1)
    })
  }
  return {
    want,
    ask,
    targeted: (values) => {
      if (asked.includes("colors")) return
      if (namesWideColor(values)) ask("colors")
    },
    instance: {
      own: (registry, host) => {
        const page = pageOf(registry)
        let from: ReadonlyArray<AutoFeature> | undefined
        let own = NO_OWN
        // Its set brought up to what's asked: the load of each name the page hasn't started yet starts here.
        const catchUp = (): Feature.Own => {
          const now = asked
          if (now !== from) {
            from = now
            own = setIn(page, now, registry, host)
          }
          return own
        }
        // The latest element's: an instance read again on another element is the one its ward reads.
        startLoads = catchUp
        const current = (): Feature.Own => {
          grown()
          return catchUp()
        }
        return { services: () => current().services(), pending: () => current().pending() }
      },
    },
  }
}
