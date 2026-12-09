/**
 * An element's place in the page's layout as its ward leaves: out of the flow where its `pop` says, pinned
 * where it was until its leave is over. `DomWard`'s, re-exported there (`popAnchorsOf`).
 */
// #1124's 3b review (Q42): out of `unstable/DomWard.ts`.
import type * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import * as PresenceController from "../unstable/PresenceController.ts"
import * as Keys from "../unstable/features/Keys.ts"
import type { Page } from "../unstable/DomWard.ts"

/** What a leaving element's config says of its pop: whether it pops and by which corner, and where its binding measured it. */
interface PopConfig {
  readonly pop?: unknown
  readonly popBox?: unknown
}

/** An element popped by its top left. */
const TOP_LEFT: PresenceController.PopAnchors = { x: "left", y: "top" }

/** Each `pop` that pins its element, by the corner it names. */
const ANCHORS: ReadonlyMap<unknown, PresenceController.PopAnchors> = new Map<unknown, PresenceController.PopAnchors>([
  [true, TOP_LEFT],
  ["top-left", TOP_LEFT],
  ["top-right", { x: "right", y: "top" }],
  ["bottom-left", { x: "left", y: "bottom" }],
  ["bottom-right", { x: "right", y: "bottom" }],
])

/**
 * The edges a `pop` pins a leaving element by: its top left for `true`, or the corner it names. None for
 * anything else: an element that leaves in the flow.
 */
export const popAnchorsOf = (pop: unknown): PresenceController.PopAnchors | undefined => ANCHORS.get(pop)

/** What a pin sets on a popped element, taken off again as it comes back or has gone. */
const PINNED = ["position", "width", "height", "top", "bottom", "left", "right", "pointer-events"] as const

/** A popped element back in the flow: every property its pin set, removed. */
const unpin = (element: HTMLElement): void => Arr.forEach(PINNED, (property) => void element.style.removeProperty(property))

/** An element to pop: where it is, its anchors, and what pins it once it's measured. */
interface Pop {
  readonly element: HTMLElement
  readonly anchors: PresenceController.PopAnchors
  readonly pinAt: (box: PresenceController.PopBox | undefined) => void
}

/** The elements that started to leave in this task, popped together at its end. */
// Module state (#460, Q7): one task's leavers, emptied as they're popped.
const leavingNow: Array<Pop> = []

/**
 * Every element that started to leave in this task: each measured where it is, then each pinned. One at a
 * time, a pin would take its element out of the flow before the next was measured, which would then read
 * as having moved into its place: several leaving together would all end where the first was.
 */
const popAll = (): void => {
  const pops = leavingNow.splice(0)
  const boxes = Arr.map(pops, (pop) => PresenceController.popBoxOf(pop.element, pop.anchors, undefined))
  Arr.forEach(pops, (pop, at) => pop.pinAt(boxes[at]))
}

/** `pop`, with whatever else starts to leave in this task: at its end, before the page is drawn. */
export const popTogether = (pop: Pop): void => {
  if (Arr.isArrayEmpty(leavingNow)) queueMicrotask(popAll)
  leavingNow.push(pop)
}

/** A box its binding measured before the change that took the element away: a list's, for a row it took out. */
type PopBoxOf = () => PresenceController.PopBox | undefined

/**
 * An element's place in the page's layout as it leaves: out of the flow where its `pop` says, pinned where
 * it was until its leave is over, landed or turned round. The page's layout is told as it pops, comes back
 * and goes, so a `layout` element beside it moves into or out of its space by animation, where its leave
 * affects the layout (`affectsLayout`, read each time).
 */
// The hooks' `popping` and `poppedOf` (`@wardic/solid`'s hooks/ward.ts), told by core as the ward's
// `exiting` turns (#1124's 3b, 4c-2; 3a's Q6: the Environment's leave says what off show means). Their copy
// there is deleted with PR 4's switch (#1124).
export const poppingOf = (page: Page, reactivity: Reactivity.Reactivity, element: HTMLElement, view: () => PopConfig, affectsLayout: () => boolean) => {
  // Which leave it's in: a measure taken for a leave that's over pins nothing.
  let leave = 0
  let pinned = false
  // The layout code the page has built: none is brought for this. Nothing where its leave affects no layout.
  const told = (): void => {
    if (!affectsLayout()) return
    UndefinedOr.map(Keys.projectionIn(page.registry.built()), (projection) => projection.notify())
  }
  const back = (): void => {
    if (!pinned) return
    pinned = false
    unpin(element)
  }
  const popOut = (anchors: PresenceController.PopAnchors): void => {
    const now = leave
    const pinAt = (box: PresenceController.PopBox | undefined): void => {
      if (Predicate.isUndefined(box)) return
      if (now !== leave) return
      PresenceController.pin(box)
      pinned = true
      told()
    }
    // Where it was before the change, where its binding measured it then; else where it is, measured with
    // every other element leaving in this task, before any of them is pinned.
    const ahead = UndefinedOr.map(reactivity.untrack(() => view().popBox) as PopBoxOf | undefined, (measured) => measured())
    UndefinedOr.match(ahead, { onDefined: pinAt, onUndefined: () => popTogether({ element, anchors, pinAt }) })
  }
  return {
    exiting: (on: boolean): void => {
      leave += 1
      if (on) UndefinedOr.map(popAnchorsOf(reactivity.untrack(() => view().pop)), popOut)
      if (!on) back()
      told()
    },
    stop: (): void => {
      leave += 1
      back()
    },
  }
}
