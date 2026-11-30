import type * as Frame from "@wardic/core/Frame"
import * as Predicate from "effect/Predicate"

/** `value` as it is now: an array or a record copied, anything else as it is. */
const copyOf = (value: unknown): unknown => {
  if (Array.isArray(value)) return [...value]
  if (Predicate.isObject(value)) return { ...value }
  return value
}

/**
 * `frame` as it was this tick, with each of its records (`value`, `velocity`, `springValues`' arrays)
 * copied: a step may rewrite its Frame and its records in place, so a test that keeps one copies it
 * (ADR-0030 decision 11, *Amendments (#895, #1031)*).
 */
// packages/test's `kept`, for core's tests, which can't import it: their `rootDir` is core.
export const kept = <F extends Frame.Frame<unknown>>(frame: F): F => {
  const copy: Record<string, unknown> = {}
  for (const [field, value] of Object.entries(frame)) copy[field] = copyOf(value)
  return copy as F
}
