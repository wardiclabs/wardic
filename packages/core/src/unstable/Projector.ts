/**
 * A Renderer's **projector**: one target's own `project`. It projects a target's values as its Renderer's
 * `project` does, into a patch it keeps and rewrites in place at its next call, so a target that moves every
 * frame is given no new patch each frame. The Flush gate makes one for each target it registers, from its
 * Renderer, and commits each patch before the next call. A Renderer without one is projected with its
 * `project`.
 *
 * A projector rides on its Renderer's value, so a Renderer given in place of an Environment's own has none,
 * and its own `project` is the one used.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @example
 * import * as Projector from "@wardic/core/unstable/Projector"
 *
 * const renderer = Projector.attach({ project, commit }, makeProjector)
 * Projector.makerOf(renderer) // Option.some(makeProjector)
 *
 * @module
 */
// #1030 (ADR-0034, *Amendment (#1030)*): on the Renderer's value, under this module's key, so the stable
// `Renderer` keeps its shape and a Renderer provided over an Environment's (a test's, one that adds a key)
// is projected with its own `project`.
import type * as Renderer from "../Renderer.ts"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"

/** One target's projector: its values' patch, which it may rewrite at its next call. */
export type Projector = (values: Record<string, unknown>) => Renderer.Patch

/** Makes one target's projector. */
export type Make = () => Projector

/** A Renderer: its `project` and its `commit`. */
type Service = Renderer.Renderer["Service"]

/** Where a Renderer's value carries its projector's maker. */
const KEY: unique symbol = Symbol.for("@wardic/core/unstable/Projector")

/** A Renderer carrying its projector's maker. */
type Carrying = Service & { readonly [KEY]: Make }

/** `renderer`, carrying `make`, which makes a projector for each of its targets. */
export const attach = (renderer: Service, make: Make): Service => {
  const carrying: Carrying = { ...renderer, [KEY]: make }
  return carrying
}

/** What makes `renderer`'s projectors: `None` for a Renderer that carries none. */
export const makerOf = (renderer: Service): Option.Option<Make> => {
  if (!Predicate.hasProperty(renderer, KEY)) return Option.none()
  const make = renderer[KEY]
  if (!Predicate.isFunction(make)) return Option.none()
  return Option.some(make as Make)
}
