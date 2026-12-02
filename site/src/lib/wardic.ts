/**
 * The site's Wardic instance (#516): `domAnimation` for its frame and every sample, as an app's
 * `src/lib/wardic.ts` is. A sample that drags or lays out makes its own; the frame's sidebar marker,
 * which lays out, is `wardic-layout.ts`'s. `makeWard`'s, since `createWardic` was deleted from Solid 2
 * (probe: behaviour-runes, after the scopes round): its `createWard` beside its `w`.
 */
import { domAnimation } from "@wardic/solid"
import { elements, makeWard } from "@wardic/solid/hooks"

export const { createWard, w } = makeWard({ features: domAnimation, elements })
