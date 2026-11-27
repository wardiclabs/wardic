// What a hook ward says of whether it's shown (probe: hooks-first), for the tests that read it: the
// three states a ward that's shown and taken away is in, as one string a test can record and compare.
import type { HookWard } from "../src/hooks/index.ts"

/** What a ward's three reads say, as one reading. */
export const stateOf = (shown: boolean, mounted: boolean, exiting: boolean): string => `shown=${String(shown)} mounted=${String(mounted)} exiting=${String(exiting)}`

/** What `ward` says of itself: whether it's shown, on the page, and leaving. Read where it's called. */
export const said = (ward: HookWard) => (): string => stateOf(ward.shown(), ward.mounted(), ward.exiting())

/** Shown, and on the page. */
export const SHOWN = stateOf(true, true, false)
/** Leaving: shown no more, and on the page until its exit has landed. */
export const LEAVING = stateOf(false, true, true)
/** Gone: its exit landed, or never shown. */
export const GONE = stateOf(false, false, false)

/** `seen` with no reading twice in a row: an effect runs again whenever what it reads does, the same answer or not. */
export const distinct = (seen: ReadonlyArray<string>): ReadonlyArray<string> => seen.filter((now, at) => now !== seen[at - 1])

/** The last of `seen`, or none. */
export const last = <A>(seen: ReadonlyArray<A>): A | undefined => seen[seen.length - 1]
