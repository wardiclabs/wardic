/**
 * The storefront's elements (probe: hooks-first), for the examples still on `w.*`: `domAnimation`
 * (#516), their hover, press, focus and in-view. Its `makeWard` also gives the page one setting,
 * `strict`, which makes a Complete element an error in development.
 *
 * The converted examples import nothing from here: `createWard` comes from the package, and each ward
 * brings the Features its own config uses. This module and the two beside it go when the last
 * example leaves `w.*`.
 */
import { domAnimation } from "@wardic/solid"
import { elements, makeWard } from "@wardic/solid/hooks"

export const wardic = makeWard({ features: domAnimation, strict: true, elements })

export const { w } = wardic
