/**
 * Whether a runtime is quiet: the app gives no `Spans.layer`, so none of Wardic's spans opens on it, and its debug
 * logs are off. There a watch started with no Effect run (`WatchStart`'s and `DragStart`'s) does all the watch
 * run on the runtime does. For a binding, which reads it once a runtime.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #1124's PR 4, the fifth speed pass (Q33): `Spans.quietOn` until the review's Q73
// (#957's rule: plumbing in `unstable/`). A module of its own, which a binding's every page reads, so it brings none
// of the starts' recognizers with it.
import type * as Context from "effect/Context"
import { quietIn } from "../internal/tracing.ts"

/**
 * Whether a watch run on a runtime whose context is `context` is quiet: the app gives no `Spans.layer`, so none
 * of Wardic's spans opens there, and the runtime's debug logs are off, so no watch's log is written. There each
 * start does all its watch does, with no Effect run. For a binding, which reads it once a runtime.
 */
// #1124's PR 4, the fifth speed pass (Q33): read from what the app gives, not from its tracer, which naming here
// would bring into every app's first chunk (#746).
export const quietOn: (context: Context.Context<never>) => boolean = quietIn
