/**
 * The storefront's Wardic (probe: hooks-first), made once for the page, in a provider's place: its
 * Environment, `strict`, which makes a Complete element an error in development, and `domAnimation`
 * (#516), the shell's and every page's hover, press, focus and in-view. A page that lays out, drags or
 * pans imports a module of its own instead, which asks this one for more (`wardic.with(layout)`), so a
 * page that does none ships none of their code. `elements` is for the examples still on `w.*`.
 */
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { elements, makeWard } from "@wardic/solid/hooks"

export const wardic = makeWard({ env: DomLive, features: domAnimation, strict: true, elements })

export const { w, createWard, createWards, createSwap } = wardic
