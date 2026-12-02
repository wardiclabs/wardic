// A config scope (probe: behaviour-runes, the scopes round's CS1–CS4 and CS6, the gap grill's Q42 and
// Q43), in a real browser: `createConfigScope(...parts)`, a rune that carries `within`.
//
// - CS1: the scope given to a ward made in the same body applies to it as a rune: its `transition`,
//   `skipAnimations` and `reducedMotion`.
// - CS2: the wards made in a child component inside `within` are in the scope.
// - CS3: nesting and layering: a scope inside another's `within` replaces each setting it gives,
//   `transition` whole, and lets the rest fall through; one given the other as a part lays its own over
//   it, `transition` field by field; `useConfigScope()` is the config around, to lay over.
// - CS4: a ward's own key beats the scope's.
// - CS6: the scope's `isValidProp` keeps a prop off a `w.<tag>` made inside its `within`.
import type { JSX } from "@solidjs/web"
import type { WardicVariantTransition } from "@wardic/core/unstable/Config"
import { createSignal, flush } from "solid-js"
import { afterEach, describe, expect, it } from "vitest"
import { createConfigScope, createWard, elements, type HookWard, makeWard, useConfigScope } from "../src/hooks/index.ts"
import { domAnimation } from "@wardic/solid"
import "./browser-commands.ts"
import { mount } from "./mount.tsx"
import { resetScene, settle, wait } from "./reorder-scene.tsx"

afterEach(resetScene)

const SLOW: WardicVariantTransition = { type: "tween", duration: 10, ease: "linear" }
const FAST: WardicVariantTransition = { type: "tween", duration: 0.05, ease: "linear" }

const CSS = ".cs-piece{position:absolute;left:60px;top:60px;width:80px;height:80px;background:#9cf}"

/** The x a piece is drawn at, from its transform: 0 with none. */
const xOf = (el: HTMLElement): number => new DOMMatrix(getComputedStyle(el).transform).m41

/**
 * A piece moved to `100` once mounted: the ward `made` gives, built by `around` (`within`, or as it is),
 * and its x read back at `after` ms.
 */
const movedBy = async (made: (to: () => number) => HookWard, around: (piece: () => JSX.Element) => JSX.Element = (piece) => piece(), after = 600): Promise<number> => {
  const [to, setTo] = createSignal(0)
  const Piece = (): JSX.Element => {
    const ward = made(to)
    return <div class="cs-piece" data-piece {...ward} />
  }
  const { host, unmount } = mount(() => (
    <section>
      <style>{CSS}</style>
      {around(() => <Piece />)}
    </section>
  ))
  await settle()
  setTo(100)
  flush()
  await wait(after)
  const x = xOf(host.querySelector<HTMLElement>("[data-piece]")!)
  unmount()
  return x
}

describe("createConfigScope: a scope of settings, as a rune and with `within` (probe: behaviour-runes)", () => {
  it("CS1: the scope, given to a ward made in the same body, applies to it as a rune", async () => {
    const slow = createConfigScope({ transition: SLOW })
    expect(await movedBy((to) => createWard(slow, { animate: () => ({ x: to() }) })), "on the scope's ten-second tween").toBeLessThan(30)
    // Skipping, over the ward's own ten-second tween: at once.
    const skipping = createConfigScope({ skipAnimations: true })
    expect(await movedBy((to) => createWard(skipping, { animate: () => ({ x: to() }), transition: SLOW }), undefined, 150), "skipped").toBeCloseTo(100, 0)
    // Reduced motion, always: a move lands at once, over the ward's own tween.
    const reduced = createConfigScope({ reducedMotion: "always" })
    expect(await movedBy((to) => createWard(reduced, { animate: () => ({ x: to() }), transition: SLOW }), undefined, 150), "reduced").toBeCloseTo(100, 0)
  })

  it("CS2: the wards made in a child component inside `within` are in the scope", async () => {
    const slow = createConfigScope({ transition: SLOW })
    expect(await movedBy((to) => createWard({ animate: () => ({ x: to() }) }), (piece) => slow.within(piece)), "on the scope's ten-second tween").toBeLessThan(30)
  })

  it("CS3: nested, a scope replaces what it gives and lets the rest fall through; given the outer as a part, it lays over it", async () => {
    // A delay only the outer gives: kept where the inner lays over it, gone where it replaces it.
    const outer = createConfigScope({ transition: { type: "tween", duration: 0.05, delay: 1.5 }, skipAnimations: false })
    const replacing = createConfigScope({ transition: { type: "tween", duration: 0.05 } })
    const layered = createConfigScope(outer, { transition: { duration: 0.05 } })
    const piece = (to: () => number): HookWard => createWard({ animate: () => ({ x: to() }) })
    expect(await movedBy(piece, (made) => outer.within(() => replacing.within(made)), 400), "the inner's transition, whole: no delay").toBeCloseTo(100, 0)
    expect(await movedBy(piece, (made) => layered.within(made), 400), "the outer's delay, laid under the inner's duration").toBeLessThan(5)
    // What the inner leaves out falls through: the outer skips, the inner gives only a transition.
    const skipping = createConfigScope({ skipAnimations: true })
    const slowInside = createConfigScope({ transition: SLOW })
    expect(await movedBy(piece, (made) => skipping.within(() => slowInside.within(made)), 150), "the outer's skipping, through the inner").toBeCloseTo(100, 0)
    // The config around, as a scope: one laid over it keeps the outer's delay too.
    // eslint-disable-next-line solid/reactivity -- called inside `within`'s JSX, where it tracks
    const Around = (props: { readonly made: () => JSX.Element }): JSX.Element => createConfigScope(useConfigScope()!, { transition: { duration: 0.05 } }).within(props.made)
    expect(await movedBy(piece, (made) => outer.within(() => <Around made={made} />), 400), "laid over the config around").toBeLessThan(5)
  })

  it("CS4: a ward's own key beats the scope's", async () => {
    const slow = createConfigScope({ transition: SLOW })
    expect(await movedBy((to) => createWard({ animate: () => ({ x: to() }), transition: FAST }), (piece) => slow.within(piece), 400), "its own fast tween").toBeCloseTo(100, 0)
    const skipping = createConfigScope({ skipAnimations: true })
    expect(await movedBy((to) => createWard({ animate: () => ({ x: to() }), transition: SLOW, skipAnimations: false }), (piece) => skipping.within(piece), 150), "its own `skipAnimations: false`").toBeLessThan(30)
  })

  it("CS6: the scope's `isValidProp` keeps a prop off a `w.<tag>` made inside its `within`", async () => {
    const { w } = makeWard({ features: domAnimation, elements })
    const plain = createConfigScope({ isValidProp: (key) => key !== "data-styled" })
    const { host, unmount } = mount(() => plain.within(() => <w.div data-piece data-styled="1" />))
    await settle()
    const el = host.querySelector<HTMLElement>("[data-piece]")!
    expect(el.hasAttribute("data-styled"), "kept off").toBe(false)
    expect(el.hasAttribute("data-piece"), "and the rest on").toBe(true)
    unmount()
  })
})
