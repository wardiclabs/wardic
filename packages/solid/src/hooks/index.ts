/**
 * The hooks-first API for Solid 2 (probe: hooks-first), in one entry: `createWard`, `createWards` and
 * `createPresence`, which need nothing set up; the layout hooks; `createPart`; `<Presence>`, the one
 * boundary, with `createPresenceRef` for its exits; and `makeWard`, for a page that
 * gives its own settings or Features, with `elements` for one that returns `w` too. Not in the
 * package's `exports`: an app in this repo reaches it by an alias to this file.
 *
 * @module
 */
export type { AutoFeature } from "./auto.ts"
export {
  createInstantLayoutTransition,
  createPresence,
  createResetProjection,
  createWard,
  createWards,
  type Elements,
  elements,
  type MadeWard,
  makeWard,
  type MakeWardOptions,
  type MakeWardSettings,
  useAnimateLayout,
} from "./make-ward.ts"
export { createPart, type Followers, type FunctionPart, type PageWords, type Part, type PartConfig, type PartVariant, type PartWard, type PopCorner, type WardicWords } from "./part.ts"
export { createPresenceRef, Presence, type PresenceProps, type PresenceRef } from "./presence.tsx"
export type { WardReads } from "./reads.ts"
export { createReorder, type HookReorderOf, type ReorderList, type ReorderSource } from "./reorder.ts"
export type { PageOptions } from "./setup.ts"
export type { ExitEvent, ExitEvents, HookWard, HookWardOf } from "./ward.ts"
export type { HookPresenceOf, HookWardsOf, PresenceSource, Row, RowPart, RowWard, StagePresenceSource, WardsSource, WardsValue } from "./wards.ts"
