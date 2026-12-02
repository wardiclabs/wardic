// The DOM Environment's Positional keys (ADR-0036; ADR-0029): the transforms, and CSS's box keys,
// written as CSS names or in camelCase. Core names only the transforms.
import * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as DomPositionalKeys from "@wardic/dom/DomPositionalKeys"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

it("PK1: the transforms and the box's position and size are positional, as Motion's positionalKeys", () => {
  for (const key of ["x", "y", "scale", "rotate", "skewX", "width", "height", "top", "left", "right", "bottom"]) {
    expect(DomPositionalKeys.isPositional(key), key).toBe(true)
  }
  for (const key of ["opacity", "background-color", "backgroundColor", "max-width", "maxWidth", "filter", "--x", "constructor"]) {
    expect(DomPositionalKeys.isPositional(key), key).toBe(false)
  }
})

it.effect("PK2: PositionalKeysDomLive provides it as the Environment's ReducedMotion.PositionalKeys", () =>
  Effect.gen(function* () {
    const keys = yield* ReducedMotion.PositionalKeys
    expect(keys.isPositional("width")).toBe(true)
    expect(keys.isPositional("opacity")).toBe(false)
  }).pipe(Effect.provide(DomPositionalKeys.layer)),
)

it("PK3 (#887): the DOM's own depth, transformPerspective, is positional: a depth that moves reads as motion, and Motion snaps it", () => {
  expect(DomPositionalKeys.isPositional("transformPerspective")).toBe(true)
})

it.effect("PK4 (#1002): the keys only the DOM draws are positional, through the layer too: a turn, translation or skew that moves reads as motion", () =>
  Effect.gen(function* () {
    const keys = yield* ReducedMotion.PositionalKeys
    for (const key of ["translateX", "translateY", "translateZ", "rotate", "skewX", "skewY"]) {
      expect(DomPositionalKeys.isPositional(key), key).toBe(true)
      expect(keys.isPositional(key), `${key} through the layer`).toBe(true)
    }
  }).pipe(Effect.provide(DomPositionalKeys.layer)),
)
