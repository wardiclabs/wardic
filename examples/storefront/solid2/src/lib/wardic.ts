/**
 * The storefront's one `makeWard` (probe: hooks-first): `domAnimation` (#516), for a page that asks it
 * for more (`wardic.with(...)`, as `rearrange` does for its `drag`), and the page's one setting,
 * `strict`, which makes a Complete element an error in development.
 *
 * The examples import nothing else from here: `createWard` comes from the package, and each ward brings
 * the Features its own config uses.
 */
import { domAnimation } from "@wardic/solid"
import { makeWard } from "@wardic/solid/hooks"

export const wardic = makeWard({ features: domAnimation, strict: true })
