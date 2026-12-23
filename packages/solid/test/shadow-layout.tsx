// What #1167's layout tests across shadow roots share: a render root drawn into a shadow root or a host's light DOM,
// as a custom element draws its content, and the check that a ward measured again after a scroll stays where it's
// scrolled to.
import { type JSX, render } from "@solidjs/web"
import { flush } from "solid-js"
import { afterEach, expect } from "vitest"
import { raf, topOf } from "./browser-helpers.ts"

const disposers: Array<() => void> = []
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
})

/** `code` drawn by a render root of its own into `target`, a host's open shadow root or its light DOM; disposed after the test. */
export const renderInto = (target: HTMLElement | ShadowRoot, code: () => JSX.Element): void => {
  disposers.push(render(code, target as HTMLElement))
}

/**
 * `scroller` scrolled 50 px, then `item` measured again by `remeasure`: it stays where it's scrolled to, and is never
 * drawn back where it was before the scroll, as it is when the scroll isn't seen and its layout animation flies the
 * scroll amount.
 */
export const staysWhereScrolled = async (scroller: HTMLElement, item: HTMLElement, remeasure: () => void): Promise<void> => {
  const before = topOf(item)
  scroller.scrollTop = 50
  await raf()
  const scrolled = topOf(item)
  expect(before - scrolled, "scrolled").toBeCloseTo(50, 0)
  remeasure()
  flush()
  let jumpedBack = false
  for (let i = 0; i < 12; i++) {
    await raf()
    if (Math.abs(topOf(item) - before) < 10) jumpedBack = true
  }
  expect(jumpedBack, "no flight back to where it was before the scroll").toBe(false)
  expect(Math.abs(topOf(item) - scrolled), "where it's scrolled to").toBeLessThan(2)
}
