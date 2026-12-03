/**
 * `createConfigScope(...parts)` (probe: behaviour-runes, the scopes round, the gap grill's Q42 and Q43):
 * settings for wards, as a value an app holds. One value is two things:
 *
 * - **A rune.** Given to a ward, it gives that ward its `transition`, `reducedMotion`, `skipAnimations` and
 *   `transformPagePoint`, as the ward's own keys: a ward made in the same body as the scope can't be
 *   inside its `within`, and takes it this way.
 * - **`within(build)`**, which builds `build()` under it: every ward made there, at any depth, reads it as
 *   its config, as one under today's `<WardicConfig>` does, and `w.<tag>` its `isValidProp`.
 *
 * ```tsx
 * const calm = createConfigScope({ transition: { type: "tween", duration: 0.6 } })
 *
 * function Shelf() {
 *   // This ward, as a rune; and every ward made in `within`.
 *   const title = createWard(calm, lift)
 *   return (
 *     <section>
 *       <h2 {...title}>New in</h2>
 *       {calm.within(() => <Cards />)}
 *     </section>
 *   )
 * }
 * ```
 *
 * Its parts are other scopes or settings, joined left to right as runes join: a later part's setting wins,
 * and `transition` lays its fields over an earlier one's, so `createConfigScope(outer, { transition })`
 * keeps what `outer` gives and lays its own over it. A scope inside another's `within` that isn't given
 * it as a part replaces each setting it gives, `transition` whole, and lets the rest fall through to the
 * scope around, then the page's. A ward's own key beats every scope it's inside. Given to a ward as a
 * rune, a scope joins as any rune does: a rune's key after it wins, and it wins over one before it, so
 * write the scope first (`createWard(calm, { transition: fast })`). `useConfigScope()` is the config
 * around the caller, as a scope, to lay over.
 *
 * A setting is a value or an accessor, read where it's used: as each animation starts, at each drag
 * start, and as each element is made. `transformPagePoint` and `isValidProp` are functions themselves.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import type * as Config from "@wardic/core/unstable/Config"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import type * as WardConfig from "@wardic/dom/unstable/WardConfig"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Predicate from "effect/Predicate"
import { type Accessor, createMemo } from "solid-js"
import { CLIENT_ONLY } from "../solid-reactivity.ts"
import { useConfigContext, useWardicConfig, withConfig } from "../wardic-config.tsx"
import { type CarriedRune, createRuneWith, type PageOnly } from "./rune.ts"

/** What a config scope sets: today's `<WardicConfig>`'s settings, each a value or an accessor. */
export interface ConfigSettings {
  /** The **Config transition** of every ward in it that gives none of its own. */
  readonly transition?: WardConfig.WardicVariantTransition | Accessor<WardConfig.WardicVariantTransition | undefined> | undefined
  /** How its wards honour the visitor's reduced-motion setting: `"user"`, `"always"` or `"never"`. */
  readonly reducedMotion?: ReducedMotion.Config | Accessor<ReducedMotion.Config | undefined> | undefined
  /** Its wards' animations land at their ends on the next frame: for end-to-end and visual tests. */
  readonly skipAnimations?: boolean | Accessor<boolean | undefined> | undefined
  /** Where the points its wards' drags and pans use are: handed each in the viewport's coordinates. */
  readonly transformPagePoint?: Config.WardicTransformPoint | undefined
  /**
   * Which of the props given a `w.<tag>` inside its `within` reach the element: one it returns `false`
   * for is kept off it. Asked of no prop starting with `on`. Not a ward's key: a hook ward spreads none
   * of an app's props.
   */
  readonly isValidProp?: ((key: string) => boolean) | undefined
}

/** What a config scope carries beside its rune. */
export interface ConfigScopeApi {
  /** Builds `build()` under the scope: every ward made there reads it as its config. */
  readonly within: (build: () => JSX.Element) => JSX.Element
  /** The scope's `isValidProp`, as its parts join it: what a `w.<tag>` asks of its props. */
  readonly isValidProp: () => ((key: string) => boolean) | undefined
}

/** A config scope: a rune, the page's alone, that carries {@link ConfigScopeApi}. */
export type ConfigScope = CarriedRune & PageOnly & ConfigScopeApi

type SettingKey = keyof ConfigSettings

/** A setting's keys whose values are accessors, where they're functions: the rest are functions themselves. */
const READ_KEYS: ReadonlySet<SettingKey> = new Set<SettingKey>(["transition", "reducedMotion", "skipAnimations"])

/** A scope's settings joined from its parts: each key as it reads now, and whether any part gives it. */
interface Joined {
  readonly read: (key: SettingKey) => unknown
  readonly gives: (key: SettingKey) => boolean
}

// Module state (#460, Q7): each scope's joined settings, held weakly by the scope.
const JOINED = new WeakMap<object, Joined>()

/** One settings object's keys, each as it reads now. */
const ownOf = (settings: ConfigSettings): Joined => ({
  read: (key) => {
    const given: unknown = settings[key]
    if (Bool.and(READ_KEYS.has(key), Predicate.isFunction(given))) return (given as () => unknown)()
    return given
  },
  gives: (key) => Predicate.isNotUndefined(settings[key]),
})

const joinedOf = (part: ConfigScope | ConfigSettings): Joined => {
  const scope = JOINED.get(part)
  if (Predicate.isNotUndefined(scope)) return scope
  return ownOf(part as ConfigSettings)
}

/** Each part's transition laid over the one before it, field by field. */
const transitionOver = (joined: ReadonlyArray<Joined>): unknown => {
  const given = Arr.filter(
    Arr.map(joined, (each) => each.read("transition")),
    Predicate.isNotUndefined,
  )
  if (given.length <= 1) return given[0]
  return Object.assign({}, ...given)
}

/** The last part's setting that gives one. */
const lastOf = (joined: ReadonlyArray<Joined>, key: SettingKey): unknown =>
  Arr.reduce(joined, undefined as unknown, (found, each) => {
    const value = each.read(key)
    if (Predicate.isUndefined(value)) return found
    return value
  })

const joinAll = (parts: ReadonlyArray<ConfigScope | ConfigSettings>): Joined => {
  const joined = Arr.map(parts, joinedOf)
  return {
    read: (key) => {
      if (key === "transition") return transitionOver(joined)
      return lastOf(joined, key)
    },
    gives: (key) => Arr.some(joined, (each) => each.gives(key)),
  }
}

/** A mapping that maps nothing: a scope's `transformPagePoint` where none of its parts gives one now. */
const asGiven = (point: { readonly x: number; readonly y: number }): { readonly x: number; readonly y: number } => point

/** The rune half: the scope's settings a ward takes as its own keys, each where a part gives it. */
const runeOf = (joined: Joined): Readonly<Record<string, unknown>> => {
  const rune: Record<string, unknown> = {}
  if (joined.gives("transition")) rune["transition"] = () => joined.read("transition")
  if (joined.gives("reducedMotion")) rune["reducedMotion"] = () => joined.read("reducedMotion")
  if (joined.gives("skipAnimations")) rune["skipAnimations"] = () => joined.read("skipAnimations")
  if (joined.gives("transformPagePoint")) {
    rune["transformPagePoint"] = (point: { readonly x: number; readonly y: number }) => {
      const map = joined.read("transformPagePoint") as Config.WardicTransformPoint | undefined
      if (Predicate.isUndefined(map)) return asGiven(point)
      return map(point)
    }
  }
  return rune
}

/** `build()` under `joined`, over the config around: today's `<WardicConfig>`'s body, its markup and hydration keys the same. */
const withinOf =
  (joined: Joined) =>
  (build: () => JSX.Element): JSX.Element => {
    const parent = useWardicConfig()
    // One object per change, so the wards inside share it, and its caches hit; transparent to hydration ids.
    const transition = createMemo(() => WardicConfigValue.configTransitionOf(joined.read("transition") as WardConfig.WardicVariantTransition | undefined, parent), CLIENT_ONLY)
    const value: WardicConfigValue.WardicConfigValue = {
      transition,
      reducedMotion: () => WardicConfigValue.configReducedMotionOf(joined.read("reducedMotion") as ReducedMotion.Config | undefined, parent),
      skipAnimations: () => WardicConfigValue.configSkipAnimationsOf(joined.read("skipAnimations") as boolean | undefined, parent),
      isValidProp: () => WardicConfigValue.configIsValidPropOf(joined.read("isValidProp") as ((key: string) => boolean) | undefined, parent),
      transformPagePoint: () => WardicConfigValue.configTransformPagePointOf(joined.read("transformPagePoint") as Config.WardicTransformPoint | undefined, parent),
    }
    return withConfig(value, build)
  }

/**
 * A scope of settings for wards: a rune for a ward made beside it, and `within` for every ward made
 * inside what it builds. See the module.
 */
export const createConfigScope = (...parts: ReadonlyArray<ConfigScope | ConfigSettings>): ConfigScope => {
  const joined = joinAll(parts)
  const scope = createRuneWith(runeOf(joined) as never, { within: withinOf(joined), isValidProp: () => joined.read("isValidProp") as ((key: string) => boolean) | undefined }) as unknown as ConfigScope
  JOINED.set(scope, joined)
  return scope
}

// Module state (#460, Q7): the scope each config here is, made the first time it's asked for, held weakly.
const AROUND = new WeakMap<WardicConfigValue.WardicConfigValue, ConfigScope>()

/**
 * The config around the caller, as a scope: the nearest `within`'s, every scope around it resolved in it,
 * so one laid over it (`createConfigScope(around, { … })`, where `around` is what this returned) keeps all
 * of it. `undefined` where no scope is around, which a scope laid over it leaves out; the page's own
 * settings are under every scope, and not one.
 */
export const useConfigScope = (): ConfigScope | undefined => {
  const value = useConfigContext()
  if (Predicate.isUndefined(value)) return undefined
  const known = AROUND.get(value)
  if (Predicate.isNotUndefined(known)) return known
  const scope = createConfigScope({
    transition: () => value.transition(),
    reducedMotion: () => value.reducedMotion(),
    skipAnimations: () => value.skipAnimations(),
    get transformPagePoint() {
      return value.transformPagePoint()
    },
    get isValidProp() {
      return value.isValidProp()
    },
  })
  AROUND.set(value, scope)
  return scope
}
