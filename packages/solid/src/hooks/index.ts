/**
 * The hooks-first API for Solid 2 (probe: hooks-first), in one entry: `setupWardic` in a provider's
 * place, `createWardic` with `ward` and `wards`, and `part`. Not in the package's `exports`: an app in
 * this repo reaches it by an alias to this file.
 *
 * @module
 */
export { createHooksOnly, createWardic, createWardOnly, type HookInstance } from "./create-wardic.ts"
export { type Followers, type FunctionPart, part, type Part, type PartConfig, type PartVariant, type PartWard, type PopCorner } from "./part.ts"
export { setupWardic, type SetupOptions } from "./setup.ts"
export type { HookWard, HookWardOf } from "./ward.ts"
export type { HookSwapOf, HookWardsOf, Row, RowPart, RowWard, SwapSource, WardsSource } from "./wards.ts"
