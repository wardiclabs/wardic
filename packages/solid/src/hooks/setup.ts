/**
 * The page's context (probe: hooks-first): Wardic for a page with no `<WardicProvider>`. With nothing
 * set up it is the DOM's Environment, `DomLive`, and every setting at its default; `makeWard` gives
 * its own, with what the provider took: its `env`, and `strict`, `reducedMotion`, `appear`, `nonce` or
 * `scaleCorrectors`. Every hook, `w.*` element and presence with no provider above it then
 * runs on the page's one runtime, built the first time one of them asks and kept for the page's life.
 * A provider above still wins, so a test or a second Environment keeps its own.
 *
 * On a server:
 *
 * - **Each render gets its own context**, keyed on the render's own hydration writer
 *   (`@solidjs/web`'s `getHydrationWriter`, one a render), so two requests never share their Appear
 *   animations' rules. A render with none (no hydration) plays no Appear animation.
 * - **The head's `<style>` is registered where each ward is made.** A provider registers it once,
 *   at the shell, where it renders; a page with none has no such place, and the render's first ward
 *   may be under a `<Loading>` still waiting, whose head tags wait with it. So each owner that asks
 *   registers the same style, in `useHead`'s function form, and the first one the server writes gets
 *   it: the shell's own, when it has one, since the shell is written first.
 *
 * @module
 */
import { getHydrationWriter, type HeadTag, isServer, useHead } from "@solidjs/web"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import { DomLive } from "@wardic/dom"
import type * as WardConfig from "@wardic/dom/unstable/WardConfig"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constUndefined, constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { DEV, getOwner } from "solid-js"
import { appearStyle, noscriptTags, pageContextOf, setPageContext } from "../provider.tsx"
import { setPageConfig } from "../wardic-config.tsx"
import { type WardicContextValue, whenIdle } from "../runtime.ts"
import { warnWithoutSpans } from "../spans-check.ts"

/**
 * A page's settings: `<WardicProvider>`'s props, without its children and its `features`, which a
 * `makeWard`'s wards bring themselves.
 */
export type PageOptions = Omit<Parameters<typeof pageContextOf>[0], "features">

/** One server render's context, and what registers its head's `<style>`s where it's asked from. */
interface Render {
  readonly value: WardicContextValue
  readonly register: () => void
}

const NO_TAGS: Array<HeadTag> = []

/**
 * A server render's context: its Appear `<style>`, and its `noscript` rule (#1111), registered by each owner
 * that reads it, written once.
 */
const renderOf = (options: PageOptions): Render => {
  const value = pageContextOf(options)
  const appear = value.appear
  const noscript = noscriptTags(options.noscript, options.nonce)
  if (Bool.and(Predicate.isUndefined(appear), Arr.isArrayEmpty(noscript))) return { value, register: constVoid }
  const style = UndefinedOr.match(appear, { onUndefined: () => () => NO_TAGS, onDefined: (made) => appearStyle(() => made.css(), options.nonce) })
  // Written by the first registration the server commits; the rest give nothing.
  let written = false
  const once = (): Array<HeadTag> => {
    if (written) return NO_TAGS
    written = true
    return [...style(), ...noscript]
  }
  let last: unknown
  return {
    value,
    register: () => {
      if (written) return
      const owner = getOwner()
      if (owner === last) return
      last = owner
      useHead(once)
    },
  }
}

// Module state (#460, Q7): whether the page has a context to fall back to, a `makeWard`'s or the default.
let set = false

/**
 * A page's settings for its wards (probe: behaviour-runes, the scopes round's Q41), read where a
 * `WardicConfig`'s are: the outermost config, under every one an app nests. `transition` and
 * `skipAnimations` are a value or an accessor, read at each animation's start. `transformPagePoint` is
 * the function itself, called at each drag or pan start, so it follows whatever it reads: an accessor
 * of one would be a function too, and couldn't be told from it.
 */
export interface PageConfigSettings {
  /** The **Config transition** of every ward on the page that gives none of its own. */
  readonly transition?: WardConfig.WardicVariantTransition | (() => WardConfig.WardicVariantTransition | undefined) | undefined
  /** Every animation on the page lands at its end on the next frame: for end-to-end and visual tests. */
  readonly skipAnimations?: boolean | (() => boolean | undefined) | undefined
  /** Where the points a drag or a pan on the page uses are: handed each in the viewport's coordinates. */
  readonly transformPagePoint?: WardConfig.WardicTransformPoint | undefined
}

const NO_CONFIG: PageConfigSettings = {}

/** A setting given as a value or an accessor, as it is now. */
const settingOf = <A>(given: A | (() => A | undefined) | undefined): A | undefined => {
  if (Predicate.isFunction(given)) return (given as () => A | undefined)()
  return given as A | undefined
}

/**
 * The page's config out of its settings, each read at its use: none when none is given, so a page that
 * sets none reads as it did. Its transition is worked out again only when what's given changes, so
 * the wards on the page share one, as a `WardicConfig`'s memo has them do.
 */
const pageConfigOf = (settings: PageConfigSettings): WardicConfigValue.WardicConfigValue | undefined => {
  const given = Bool.or(Predicate.isNotUndefined(settings.transition), Bool.or(Predicate.isNotUndefined(settings.skipAnimations), Predicate.isNotUndefined(settings.transformPagePoint)))
  if (Bool.not(given)) return undefined
  let from: WardConfig.WardicVariantTransition | undefined
  let made: ReturnType<typeof WardicConfigValue.configTransitionOf>
  return {
    transition: () => {
      const now = settingOf(settings.transition)
      if (now !== from) {
        from = now
        made = WardicConfigValue.configTransitionOf(now, undefined)
      }
      return made
    },
    reducedMotion: constUndefined,
    skipAnimations: () => settingOf(settings.skipAnimations),
    isValidProp: constUndefined,
    transformPagePoint: () => settings.transformPagePoint,
  }
}

/** Sets Wardic up for the page: its Environment and settings, with no provider to render. */
export const setupPage = (options: PageOptions, config: PageConfigSettings = NO_CONFIG): void => {
  set = true
  const value = pageConfigOf(config)
  setPageConfig(() => value)
  install(options)
}

/**
 * The page's context when no `makeWard` gave one: the DOM's Environment, and every setting at its
 * default. Called as the hooks' module loads, so a page that only imports `createWard` has nothing to
 * set up; a `makeWard` after it gives its own.
 */
export const setupDefaultPage = (): void => {
  if (set) return
  setupPage({ env: DomLive })
}

const install = (options: PageOptions): void => {
  // A build-time flag in a plain `if`: a client build drops the server's half.
  if (isServer) {
    // Module state (#460, Q7): each render's context, held weakly by the render's writer.
    const renders = new WeakMap<object, Render>()
    let plain: WardicContextValue | undefined
    setPageContext(() => {
      const writer = getHydrationWriter()
      if (Predicate.isUndefined(writer)) {
        if (Predicate.isUndefined(plain)) plain = pageContextOf({ ...options, appear: false })
        return plain
      }
      let render = renders.get(writer)
      if (Predicate.isUndefined(render)) {
        render = renderOf(options)
        renders.set(writer, render)
      }
      render.register()
      return render.value
    })
    return
  }
  let page: WardicContextValue | undefined
  setPageContext(() => {
    if (Predicate.isUndefined(page)) {
      page = pageContextOf(options)
      // A tracer that reads no Wardic span, development's word at the page as at a scope (the gap grill's
      // Q45), at the browser's idle time once the page's first ward has asked. The page lives as long as
      // the page: nothing cancels it.
      if (DEV) warnAtIdle(page)
    }
    return page
  })
}

/** Development's word on `value`'s tracer, at the browser's idle time. */
const warnAtIdle = (value: WardicContextValue): void => {
  whenIdle(() => warnWithoutSpans(value.runtime))
}
