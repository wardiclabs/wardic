/**
 * The hooks-first API for Solid 2 (probe: hooks-first), in one entry: `makeWard`, in a provider's place,
 * which returns `createWard`, `createWards` and `createSwap`; `elements`, for a `makeWard` that returns
 * `w` too; and `part`. Not in the package's `exports`: an app in this repo reaches it by an alias to
 * this file.
 *
 * @module
 */
export { type Elements, elements, type MadeWard, makeWard, type MakeWardOptions } from "./make-ward.ts"
export { type Followers, type FunctionPart, part, type Part, type PartConfig, type PartVariant, type PartWard, type PopCorner } from "./part.ts"
export type { PageOptions } from "./setup.ts"
export type { HookWard, HookWardOf } from "./ward.ts"
export type { HookSwapOf, HookWardsOf, Row, RowPart, RowWard, SwapSource, WardsSource } from "./wards.ts"
