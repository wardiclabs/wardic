// A `layout` Feature held back for a ward maker's Features (#1145): what a page's first open does on a slow network,
// where the hooks bring `layout` on first use. Its own module, so a test file that doesn't import it loads no Layout.
import { layout } from "@wardic/solid"
import { constVoid } from "effect/Function"
import { flush } from "solid-js"
import { raf, until, waitAtMost } from "./browser-helpers.ts"

/**
 * The `layout` Feature's load, held back until `arrive`: `makeWard({ features: [domAnimation, load] })`. Typed as
 * `layout`'s own load, not as any `FeatureLoad`, whose names a ward maker's types can't read to an end.
 */
export const heldLayout = (): { readonly load: () => Promise<typeof layout>; readonly arrive: () => void } => {
  let arrive: () => void = constVoid
  const held = new Promise<void>((resolve) => {
    arrive = resolve
  })
  return { load: () => held.then(() => layout), arrive }
}

/**
 * A leave made before the held `layout` arrives: `leave`, then a frame on, `arrive`, the Feature let in while what
 * leaves is still on the page. `read` is called on every frame from there until `gone`, and for half a second after.
 */
export const readThroughLateLayout = async (leave: () => void, arrive: () => void, gone: () => boolean, read: () => void): Promise<void> => {
  leave()
  flush()
  await raf()
  arrive()
  await until(
    () => {
      read()
      return gone()
    },
    3000,
    "what left gone",
  )
  const after = performance.now()
  while (performance.now() - after < 500) {
    await raf()
    read()
  }
}

/**
 * Whether the layout is on the page by now: `open` shows a twin again, and `twinLeft` reads it short of `own`, its
 * own place, as it flies out from its card. What says a held `layout` did land, so a card that stayed home stayed
 * there with the Feature on the page, and not for want of it.
 */
export const twinFliesOut = (open: () => void, twinLeft: () => number | undefined, own: number): Promise<boolean> => {
  open()
  flush()
  return waitAtMost(1500, () => {
    const left = twinLeft()
    if (left === undefined) return false
    return left < own - 20
  })
}
