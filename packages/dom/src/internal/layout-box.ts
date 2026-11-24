/**
 * The two box readers, in a module of their own (probe: hooks-first), apart from `measure.ts`'s other
 * reads. A presence's pop and a binding's `measureLayoutBox` use these in every app; the rest of
 * `measure.ts` is the Projection system's alone. A bundler splits by module, not by function: with
 * all of them in one module, a page that might fetch the layout Feature later carried every read in
 * its first chunk.
 *
 * @module
 */
import type * as Probe from "@wardic/core/Probe"
import { pending as appearRuns } from "./appear-slot.ts"

/**
 * Read `el`'s box AS IT CURRENTLY RENDERS — a raw `getBoundingClientRect`, no
 * transform reset. The projection measure pass uses this because it resets the
 * whole tree's transforms in its own WRITE phase first, so by the time it reads,
 * nothing is transformed (see `runMeasurePass`). A lone caller wants
 * {@link measureLayoutBox} instead.
 */
export const readLayoutBox = (el: HTMLElement): Probe.Bounds => {
  const r = el.getBoundingClientRect()
  return {
    x: r.x,
    y: r.y,
    width: r.width,
    height: r.height,
    top: r.top,
    right: r.right,
    bottom: r.bottom,
    left: r.left,
  }
}

/**
 * Measures `el`'s box where the layout puts it: its own `transform` is cleared for the read and put
 * back, so an animation running on it doesn't move the reading. Its ancestors' transforms still
 * count. The box is in the viewport: `x`, `y`, `width`, `height`, and its edges.
 *
 * @example
 * const box = measureLayoutBox(card)
 * @see https://wardic.dev/reference/solid/layout/measure-layout-box
 */
// The inline transform is blanked, the rect read, and the exact prior value restored in a `finally`, so
// a throwing getBoundingClientRect can't leave the element reset. For one element only: inside a tree
// pass an ancestor's transform pollutes the reading too, and the `finally` restores before the next
// element is read, which is why the projection pass hoists the reset out to pass level instead.
export const measureLayoutBox = (el: HTMLElement): Probe.Bounds => {
  const saved = el.style.transform
  el.style.transform = ""
  // An Appear animation not yet handed off (#245): its CSS transform beats an inline one, not an important one.
  if (appearRuns(el)) el.style.setProperty("transform", "none", "important")
  try {
    return readLayoutBox(el)
  } finally {
    el.style.transform = saved
  }
}
