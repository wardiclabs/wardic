/**
 * The hooks-first API for Solid 2 (probe: hooks-first), in one entry: `createWard`, `createWards` and
 * `createPresence`, which need nothing set up; the layout hooks; `createRune`; `<Presence>`, the one
 * boundary, with `createPresenceRef` for its exits; and `makeWard`, for a page that
 * gives its own settings or Features, with `elements` for one that returns `w` too. Not in the
 * package's `exports`: an app in this repo reaches it by an alias to this file.
 *
 * @module
 */
export type { AutoFeature } from "./auto.ts"
export { createGrip, type DraggingWard, type KeyOptions, type Measured, type WardDrag } from "./drag.ts"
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
  setupWard,
  useAnimateLayout,
} from "./make-ward.ts"
export { createRune, createRuneWith, type Followers, type FunctionRune, type PageKeys, type Rune, type RuneConfig, type RuneVariant, type RuneWard, type RuneWith, type PopCorner, type WardicKeys } from "./rune.ts"
export { Presence, type PresenceProps } from "./presence.tsx"
export { createPresenceRef, createPresenceScope, type PresenceRef, type PresenceScope, type PresenceScopeOptions } from "./presence-scope.tsx"
export type { WardReads } from "./reads.ts"
export { createReorder, type HookReorderOf, type ReorderList, type ReorderSource } from "./reorder.ts"
export type { PageOptions } from "./setup.ts"
export type { ExitEvent, ExitEvents, HookWard, HookWardOf } from "./ward.ts"
export type { AffectsLayout, HookPresenceOf, HookWardsOf, Leaving, PresenceSource, Row, RowRune, RowWard, StagePresenceSource, WardsSource, WardsValue } from "./wards.ts"
