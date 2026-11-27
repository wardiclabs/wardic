/**
 * The page's context (probe: hooks-first): Wardic for a page with no `<WardicProvider>`. With nothing
 * set up it is the DOM's Environment, `DomLive`, and every setting at its default; `makeWard` gives
 * its own, with what the provider took: its `env`, and `strict`, `reducedMotion`, `appear`, `nonce` or
 * `scaleCorrectors`. Every hook, `w.*` element and `<AnimatePresence>` with no provider above it then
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
import { DomLive } from "@wardic/dom"
import { constVoid } from "effect/Function"
import * as Predicate from "effect/Predicate"
import { getOwner } from "solid-js"
import { appearStyle, pageContextOf, preparePageAtIdle, setPageContext } from "../provider.tsx"
import type { WardicContextValue } from "../runtime.ts"

/**
 * A page's settings: `<WardicProvider>`'s props, without its children and its `features`, which a
 * `makeWard`'s wards bring themselves.
 */
export type PageOptions = Omit<Parameters<typeof pageContextOf>[0], "features">

/** One server render's context, and what registers its Appear `<style>` where it's asked from. */
interface Render {
  readonly value: WardicContextValue
  readonly register: () => void
}

const NO_TAGS: Array<HeadTag> = []

/** A server render's context: its Appear `<style>` registered by each owner that reads it, written once. */
const renderOf = (options: PageOptions): Render => {
  const value = pageContextOf(options)
  const appear = value.appear
  if (Predicate.isUndefined(appear)) return { value, register: constVoid }
  const style = appearStyle(() => appear.css(), options.nonce)
  // Written by the first registration the server commits; the rest give nothing.
  let written = false
  const once = (): Array<HeadTag> => {
    if (written) return NO_TAGS
    written = true
    return style()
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

/** Sets Wardic up for the page: its Environment and settings, with no provider to render. */
export const setupPage = (options: PageOptions): void => {
  set = true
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

// Module state (#460, Q7): how many setups the page has had, so one that's been replaced builds nothing at idle.
let installed = 0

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
  const pageNow = (): WardicContextValue => {
    if (Predicate.isUndefined(page)) page = pageContextOf(options)
    return page
  }
  setPageContext(pageNow)
  // Built at the browser's idle time, as a provider's is once it has mounted: a page set up with
  // none had its first ward build it all, and nothing of it warmed. Not for a setup another has
  // taken the place of by then: the default page's, where a `makeWard` follows it.
  installed += 1
  const mine = installed
  preparePageAtIdle(() => {
    if (mine !== installed) return undefined
    return pageNow()
  })
}
