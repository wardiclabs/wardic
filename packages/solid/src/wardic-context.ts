/**
 * The context a Wardic scope carries down its subtree (`<WardicProvider>`'s, a utility over the hooks'
 * `createWardicScope` now): its runtime and services. Apart from `provider.tsx`, which makes it, so
 * `wardic-config.tsx` can ask whether one is around without importing the provider, which imports it.
 *
 * @module
 */
import * as Predicate from "effect/Predicate"
import { createContext, useContext } from "solid-js"
import type { WardicContextValue } from "./runtime.ts"

/**
 * The runtime and services a Wardic scope carries down its subtree; `null` outside one. Solid 2 takes
 * an `undefined` default for none, and its `useContext` then throws its own error outside a provider:
 * `null` keeps Wardic's, which names the hook. Internal.
 */
export const WardicContext = createContext<WardicContextValue | null>(null)

/**
 * Whether a Wardic scope is around the caller (probe: behaviour-runes, the scopes round's Q20): under
 * one, the page's own settings are cut off, as a page of its own inside the page. Internal.
 */
export const useInWardicScope = (): boolean => Predicate.isNotNull(useContext(WardicContext))

/** The Wardic scope around the caller, or `null` for none: what a config is made in. Internal. */
export const useWardicScopeHere = (): WardicContextValue | null => useContext(WardicContext)
