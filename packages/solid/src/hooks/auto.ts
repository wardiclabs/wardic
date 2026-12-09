/**
 * Features named up front (probe: hooks-first): a hook that brings the ones it names whatever its config says
 * (`useAnimateLayout`'s `bringing`), each a module of its own, loaded the first time a page asks for it and
 * built as it arrives, as one a provider loads is (#511, decision 8). A server render has them all, at once.
 * And the Feature a listened gesture's event needs (`featureOfEvent`).
 *
 * A hooks ward brings its own as its config asks, inside core's ward (`DomWard`'s `LOADS`, #1124's PR 4).
 *
 * @module
 */
import { isServer } from "@solidjs/web"
import * as Feature from "@wardic/dom/unstable/Feature"
// Every Feature in a server build, none in a browser's (`server-features.ts`), so none is in a page's first chunk.
import { ALL } from "#server-features"
import { constFalse } from "effect/Function"
import * as Predicate from "effect/Predicate"

/** A Feature a ward can bring for itself. */
export type AutoFeature = "hover" | "press" | "focus" | "inView" | "pan" | "drag" | "layout" | "colors"

/** Each Feature's module: a bundler gives each a chunk of its own, fetched when its load first runs. */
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

/** The Feature a listened event needs, when it needs one. */
export const featureOfEvent = (event: string): AutoFeature | undefined => EVENT_FEATURE[event]

/** `names` as a Wardic instance's Features: for a hook that brings one whatever a config says (`useAnimateLayout`). */
export const bringing = (names: ReadonlyArray<AutoFeature>): Feature.InstanceFeatures => ({
  own: (registry, host) => {
    if (isServer) return serverOwn(registry, host)
    return setIn(pageOf(registry), names, registry, host)
  },
})
