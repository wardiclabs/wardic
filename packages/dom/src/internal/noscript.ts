/**
 * A page's `noscript: "css"`: a server render's Starting style written so it applies only where scripts
 * run. Without them, an element shows what the app's CSS gives it, where it would otherwise stay at its
 * starting look, as nothing takes it over.
 *
 * Each `style` key reads its value through a switch, `--wardic-js`, which the element sets and the page's
 * rule ({@link NOSCRIPT_RULE}) makes invalid under `@media (scripting: none)`. The key's own custom
 * property is then invalid too, and the key falls back to `revert-layer`: the app's classes, layered or
 * not. A page whose rule never arrives, or a browser that doesn't know the `scripting` media feature,
 * shows the starting look, as it would without the option.
 */
// #1111, its grill's Q1 (route F), Q7 (the keys) and Q5 as revised (an Appear element's fill). The probes:
// `.tmp/probe-1111*.mjs`, in Chromium, Firefox and WebKit.
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { dual } from "effect/Function"
import * as Rec from "effect/Record"
import * as Str from "effect/String"
import { SLOT_PREFIX } from "./appear-slot.ts"
import type { StyleRecord } from "./starting-style.ts"

/**
 * What a page without JavaScript shows of a server render's elements: `"starting"`, their starting look
 * (the default), or `"css"`, what the app's CSS gives them.
 */
export type Noscript = "starting" | "css"

/** The switch every switched key reads: on, a space, as the element sets it. */
const SWITCH = "--wardic-js"
const SWITCH_ON = " "

/** A switched key's own custom property, which holds its value behind the switch. */
const ownOf = (key: string): string => `--wardic-s-${key}`

/**
 * The keys left out of the switch: an origin and its box shape a transform rather than draw one. A
 * custom property is left out too: Firefox gives no class's value back through a `var()` fallback in one.
 */
const UNSWITCHED: ReadonlySet<string> = new Set(["transform-box", "transform-origin"])

const isSwitched = (key: string): boolean => Bool.and(Bool.not(Str.startsWith("--")(key)), Bool.not(UNSWITCHED.has(key)))

/** `key`'s entries in a switched style: its value behind the switch, or as it is. */
const entriesOf = (key: string, value: unknown): ReadonlyArray<readonly [string, unknown]> => {
  if (Bool.not(isSwitched(key))) return [[key, value]]
  const own = ownOf(key)
  return [
    [own, `var(${SWITCH}) ${String(value)}`],
    [key, `var(${own}, revert-layer)`],
  ]
}

/**
 * `self`, a Starting style, as a page with `noscript` renders it. With `"css"`, each key but a custom
 * property, `transform-box` and `transform-origin` reads its value through the page's switch, and falls
 * back to the app's CSS where no script runs. With `"starting"` or none, or nothing to switch, `self`.
 *
 * @example
 * Style.forNoscript({ opacity: 0 }, "css")
 * // { "--wardic-js": " ", "--wardic-s-opacity": "var(--wardic-js) 0", opacity: "var(--wardic-s-opacity, revert-layer)" }
 */
export const forNoscript: {
  (noscript: Noscript | undefined): <S extends StyleRecord>(self: S) => S
  <S extends StyleRecord>(self: S, noscript: Noscript | undefined): S
} = dual(2, <S extends StyleRecord>(self: S, noscript: Noscript | undefined): S => {
  // The default makes nothing: the style as it is.
  if (noscript !== "css") return self
  const keys = Rec.keys(self)
  if (Bool.not(Arr.some(keys, isSwitched))) return self
  // A record of the same keys and more, each a string or as it was: a style of `S`'s kind.
  return Rec.fromEntries([[SWITCH, SWITCH_ON] as const, ...Arr.flatMap(keys, (key) => entriesOf(key, self[key]))]) as unknown as S
})

/**
 * The page's switch taken off a server-rendered element whose `keys` its client now draws: their own custom
 * properties, and the switch. For an element whose client renders no Starting style of its own to take it
 * off with, as a Batch's member: called once its keys are drawn, so none falls back to the app's CSS between.
 * An element the server didn't switch (the default page, a client render) is read, and left as it is.
 */
export const clearSwitch = (style: CSSStyleDeclaration, keys: Iterable<string>): void => {
  const switched = Arr.filter(Arr.fromIterable(keys), (key) => style.getPropertyValue(ownOf(key)) !== "")
  if (Arr.isArrayEmpty(switched)) return
  Arr.forEach(switched, (key) => {
    style.removeProperty(ownOf(key))
  })
  style.removeProperty(SWITCH)
}

/**
 * The page's rule for `noscript: "css"`, once a page: with no script, it turns every element's switch off,
 * and an element playing an Appear animation fills it backwards, so its delay shows its first frame
 * rather than the app's CSS. A server render writes it in a `<style>` carrying {@link NOSCRIPT_ATTRIBUTE}.
 */
export const NOSCRIPT_RULE = `@media (scripting: none){*{${SWITCH}:initial!important}[style*="${SLOT_PREFIX}"]{animation-fill-mode:both!important}}`

/** The attribute on the `<style>` a server render writes {@link NOSCRIPT_RULE} in. */
export const NOSCRIPT_ATTRIBUTE = "data-wardic-noscript"
