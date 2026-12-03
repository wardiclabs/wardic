/**
 * `#server-features` in a browser build (solid-next): no Feature. A client render never reads it, as
 * `auto.ts` gives every Feature on a server alone; its own are each loaded the first time a ward asks
 * for one. See `server-features.ts`.
 *
 * @module
 */
import type * as Feature from "@wardic/dom/unstable/Feature"

export const ALL: ReadonlyArray<Feature.Feature> = []
