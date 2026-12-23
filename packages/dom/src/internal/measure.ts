/**
 * The DOM reads the Projection system takes at measure time (ADR-0005 / ADR-0009 /
 * ADR-0012). Two box readers: {@link readLayoutBox} is the raw rect the projection
 * pass uses (it owns the transform reset at pass level), {@link measureLayoutBox}
 * a self-resetting single-element read for a lone caller. No framework or Effect dependency — pure DOM — so
 * this lives in `@wardic/dom` alongside the Projection system that consumes it (a
 * binding imports it from here).
 *
 * It's the surface of the port the engine would move into `@wardic/core` behind (#16, parked
 * until a non-DOM Environment exists): a DOM read the engine newly needs is added here, named,
 * rather than written inline in `projection.ts`, measure-time or not: the tree's `contains` too
 * (#618). #16 maps the reads that file made inline before this rule.
 */
import * as Drag from "@wardic/core/Drag"
import type * as Point from "@wardic/core/Point"
import type * as Probe from "@wardic/core/Probe"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constVoid } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Str from "effect/String"
import { pending as appearRuns } from "./appear-slot.ts"

/**
 * The document timeline's time, in ms. Inside a Refresh frame (its rAF callbacks, their microtasks,
 * its ResizeObserver deliveries) it is that frame's timestamp, exactly. A task after the paint
 * usually reads the last frame's still, so it tells two frames apart only for a caller that already
 * knows it runs inside one. `-1` without a timeline.
 */
// ADR-0018 *Amendment (#673)*, measured in Chromium 147 and Firefox 148: 0 mismatches in about 30,000
// in-frame reads, and a stale value in nearly every task after a paint. A read costs about 30 ns.
export const frameTime = (): number => {
  if (!Predicate.hasProperty(globalThis, "document")) return -1
  if (!Predicate.hasProperty(document, "timeline")) return -1
  const time: unknown = document.timeline.currentTime
  if (Predicate.isNumber(time)) return time
  return -1
}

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

/**
 * The bounds on `element`'s x/y that keep it inside `container` (Motion's element `dragConstraints`):
 * `element` measured without its own transform (its layout box, as Motion's projection measures it),
 * `container` as it renders. With `mapPoint` (Motion's `transformPagePoint`), each box's corners are
 * mapped through it first, as Motion's `measurePageBox` maps them: a container inside a zoomed parent
 * bounds the element in its own pixels.
 */
// #273, ADR-0047; #443.
export const dragBoundsWithin = (element: HTMLElement, container: Element, mapPoint?: (point: Point.Point) => Point.Point): Drag.Bounds =>
  Drag.boundsWithin(mappedEdges(measureLayoutBox(element), mapPoint), mappedEdges(container.getBoundingClientRect(), mapPoint))

/** A box's edges, its top-left and bottom-right corners mapped through `mapPoint` when given (#443, Motion's `transformBoxPoints`). */
const mappedEdges = (box: Drag.Edges, mapPoint: ((point: Point.Point) => Point.Point) | undefined): Drag.Edges => {
  if (Predicate.isUndefined(mapPoint)) return box
  const topLeft = mapPoint({ x: box.left, y: box.top })
  const bottomRight = mapPoint({ x: box.right, y: box.bottom })
  return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y }
}

/** A box's size, in CSS px. */
export interface BoxSize {
  readonly width: number
  readonly height: number
}

/**
 * A page box's size as it renders (#261, ADR-0018 *Amendment (#261)*): a raw `getBoundingClientRect`,
 * so a transformed one reads as painted, which the observer's border box doesn't (its echo then reads
 * as a change, and costs one refresh).
 */
export const readBoxSize = (el: Element): BoxSize => {
  const r = el.getBoundingClientRect()
  return { width: r.width, height: r.height }
}

/** The positions that take a box out of its parent's flow, where its size moves nothing else. */
const OUT_OF_FLOW: ReadonlyArray<string> = ["absolute", "fixed"]

/** Whether `el` takes space in its parent's flow (#261): it isn't absolutely or fixed positioned. */
export const takesFlowSpace = (el: Element): boolean => Bool.not(Arr.contains(OUT_OF_FLOW, getComputedStyle(el).position))

/** An element's scroll offset (ADR-0012, Motion's `measureScroll`). */
export const measureScroll = (el: HTMLElement): Point.Point => ({ x: el.scrollLeft, y: el.scrollTop })

/**
 * Whether `el` is a scroll ROOT (ADR-0012, Motion's `checkIsScrollRoot`): a
 * `position: fixed` element establishes a viewport-relative frame, so its subtree
 * doesn't fold in page (or outer-container) scroll.
 */
export const isScrollRoot = (el: HTMLElement): boolean => getComputedStyle(el).position === "fixed"


/** The properties that move an element on screen without moving its layout (ADR-0012, *Amendment (#136)*). */
const TRANSFORM_PROPERTIES = ["transform", "translate", "scale", "rotate"] as const
type TransformProperty = (typeof TRANSFORM_PROPERTIES)[number]

/**
 * Each property's identity that isn't `none`. An element held at it keeps the containing
 * block and stacking context its transform gives it, so nothing inside lays out
 * differently while it's held.
 */
const IDENTITY: Readonly<Record<TransformProperty, string>> = {
  transform: "translate(0px)",
  translate: "0px",
  scale: "1",
  rotate: "0deg",
}

const isTransformProperty = (property: string): property is TransformProperty =>
  Arr.contains(TRANSFORM_PROPERTIES as ReadonlyArray<string>, property)

/** A transition on a transform property: `all`, or one of them by name. */
const transitionsTransform = (property: string): boolean => Bool.or(property === "all", isTransformProperty(property))

/** A CSS time (`0.3s`, `200ms`) in seconds. */
const seconds = (time: string): number =>
  Bool.match(Str.endsWith("ms")(time), { onTrue: () => Number.parseFloat(time) / 1000, onFalse: () => Number.parseFloat(time) })

/** The list a computed `transition-*` value holds, one entry per transition. */
const entries = (value: string): Array<string> => Arr.map(value.split(","), Str.trim)

/**
 * Whether `style` declares a transition that would run on one of the transform
 * properties: its name or `all`, with a combined duration (`max(duration, 0) + delay`)
 * above 0. The durations and delays repeat to the properties' length, as CSS does.
 */
const declaresTransformTransition = (style: CSSStyleDeclaration): boolean => {
  const durations = entries(style.transitionDuration)
  const delays = entries(style.transitionDelay)
  return Arr.some(entries(style.transitionProperty), (property, i) =>
    Bool.and(
      transitionsTransform(property),
      Math.max(seconds(durations[i % durations.length]), 0) + seconds(delays[i % delays.length]) > 0,
    ))
}

/** A computed transform property that moves its element: set, and not `none` (`""` is unsupported, or no style). */
const isMoving = (value: string): boolean => Bool.and(Str.isNonEmpty(value), value !== "none")

/** What the Measure pass needs from an element's style to hold its transform. */
export interface TransformStyle {
  /** The transform properties that aren't `none`. Empty: nothing moves it. */
  readonly moved: ReadonlyArray<TransformProperty>
  /** Whether a CSS transition is declared on one of them. */
  readonly transitioned: boolean
}

/**
 * Whether one of `style`'s transform properties moves its element. Read through the
 * properties' accessors, which cost less than `getPropertyValue` (0.57 against 0.70 µs for
 * the four in Chromium 147), and nothing is allocated.
 */
const movesAny = (style: CSSStyleDeclaration): boolean =>
  Bool.or(Bool.or(isMoving(style.transform), isMoving(style.translate)), Bool.or(isMoving(style.scale), isMoving(style.rotate)))

/**
 * {@link TransformStyle} from an element's computed style. `getComputedStyle` returns a
 * live declaration, so a caller that keeps one per element reads the current values each
 * time without calling it again.
 */
export const transformStyleFrom = (style: CSSStyleDeclaration): TransformStyle => {
  // Most elements carry none: they cost the four reads, and nothing else.
  if (Bool.not(movesAny(style))) return UNMOVED
  return {
    moved: Arr.filter(TRANSFORM_PROPERTIES, (property) => isMoving(style[property])),
    transitioned: declaresTransformTransition(style),
  }
}

/** The answer for an element no transform moves, shared. */
const UNMOVED: TransformStyle = { moved: [], transitioned: false }

/**
 * Whether a CSS transition is running on one of `el`'s transform properties. Holding it
 * would cancel or restart that transition, so the pass leaves it as it is: its offset
 * stays in the box (the documented limit).
 */
export const transitionRunning = (el: Element): boolean =>
  Arr.some(el.getAnimations(), (animation) => Bool.and(animation instanceof CSSTransition, isTransformProperty((animation as CSSTransition).transitionProperty)))

/** An element the pass can hold: one with an inline style. */
export type Holdable = Element & ElementCSSInlineStyle

/** Whether `el` has an inline style the pass can hold its transform through. */
export const isHoldable = (el: Element): el is Holdable => Predicate.hasProperty(el, "style")

/** An element held at its transform's identity for a read, and what to put back. */
export interface TransformHold {
  readonly element: Holdable
  /** Each held property's own inline value and priority (`""` for none). */
  readonly saved: ReadonlyArray<readonly [TransformProperty, string, string]>
  /** The inline `transition-property` and priority, when the hold turned transitions off. */
  readonly transition: Option.Option<readonly [string, string]>
}

/** Put an inline property back as it was: removed when it had no inline value. */
const restoreProperty = (inline: CSSStyleDeclaration, property: string, value: string, priority: string): void =>
  Bool.match(Str.isEmpty(value), {
    onTrue: () => {
      inline.removeProperty(property)
    },
    onFalse: () => inline.setProperty(property, value, priority),
  })

/**
 * Hold `el`'s transform properties at their identity (ADR-0012, *Amendment (#136)*):
 * inline and `!important`, so a stylesheet rule, a CSS animation and a Web Animation
 * all give way. An element with a transition declared on one of them also gets
 * `transition-property: none` for the hold, so it starts none.
 */
export const holdTransform = (el: Holdable, style: TransformStyle): TransformHold => {
  const inline = el.style
  const saved = Arr.map(style.moved, (property) => [property, inline.getPropertyValue(property), inline.getPropertyPriority(property)] as const)
  const transition = Bool.match(style.transitioned, {
    onFalse: () => Option.none<readonly [string, string]>(),
    onTrue: () => Option.some([inline.getPropertyValue("transition-property"), inline.getPropertyPriority("transition-property")] as const),
  })
  if (Option.isSome(transition)) inline.setProperty("transition-property", "none", "important")
  Arr.forEach(style.moved, (property) => inline.setProperty(property, IDENTITY[property], "important"))
  return { element: el, saved, transition }
}

/**
 * Put back what {@link holdTransform} replaced. The elements whose transitions it turned
 * off get their transform back first, then a style read, then their transition, so the
 * return from identity starts no transition either.
 */
export const releaseTransforms = (holds: ReadonlyArray<TransformHold>): void => {
  Arr.forEach(holds, (hold) => Arr.forEach(hold.saved, ([property, value, priority]) => restoreProperty(hold.element.style, property, value, priority)))
  const transitioned = Arr.filter(holds, (hold) => Option.isSome(hold.transition))
  Arr.forEach(transitioned, (hold) => getComputedStyle(hold.element).getPropertyValue("transform"))
  Arr.forEach(transitioned, (hold) =>
    Option.match(hold.transition, {
      onNone: constVoid,
      onSome: ([value, priority]) => restoreProperty(hold.element.style, "transition-property", value, priority),
    }))
}

/** The inline properties a sticky element is held unstuck through (#578). */
const UNSTUCK: ReadonlyArray<readonly [string, string]> = [
  ["position", "relative"],
  ["top", "auto"],
  ["right", "auto"],
  ["bottom", "auto"],
  ["left", "auto"],
]

/** A `position: sticky` element held at its static place for a read (#578), and what to put back. */
export interface StickyHold {
  readonly element: Holdable
  /** Each held property's own inline value and priority (`""` for none). */
  readonly saved: ReadonlyArray<readonly [string, string, string]>
}

/**
 * Hold a `position: sticky` element at its static place (ADR-0012, *Amendment (#578)*):
 * `position: relative` with every inset `auto`, inline and `!important`, so it's offset by
 * nothing and still positioned, the containing block of what's absolute inside it. Neither
 * the flow around it nor the scroll moves: a sticky element's offset takes no space.
 */
export const holdUnstuck = (el: Holdable): StickyHold => {
  const inline = el.style
  const saved = Arr.map(UNSTUCK, ([property]) => [property, inline.getPropertyValue(property), inline.getPropertyPriority(property)] as const)
  Arr.forEach(UNSTUCK, ([property, value]) => inline.setProperty(property, value, "important"))
  return { element: el, saved }
}

/** Put back what {@link holdUnstuck} replaced. */
export const releaseUnstuck = (holds: ReadonlyArray<StickyHold>): void =>
  Arr.forEach(holds, (hold) => Arr.forEach(hold.saved, ([property, value, priority]) => restoreProperty(hold.element.style, property, value, priority)))

/**
 * The document's scroll offset (the page/window scroll, ADR-0012, Motion's
 * `DocumentProjectionNode` root). Folded into every box unless it sits in a scroll
 * root. SSR-safe (returns origin when there is no document).
 */
export const measureDocumentScroll = (): Point.Point => {
  const page = (globalThis as { readonly document?: Document }).document
  if (Predicate.isUndefined(page)) return { x: 0, y: 0 }
  const doc = page.documentElement
  // In quirks mode the body scrolls, and `documentElement` reads 0. Per pass: plain reads.
  const body = page.body as HTMLElement | null
  if (Predicate.isNull(body)) return { x: doc.scrollLeft, y: doc.scrollTop }
  return { x: doc.scrollLeft || body.scrollLeft, y: doc.scrollTop || body.scrollTop }
}

export { readScrollStyle, scrollersOf, scrollStyleFrom, type ScrollStyle } from "./scrollers.ts"

// Module state (#460, Q7): the page's, as its document is (#1167).
/**
 * Whether a walk on this page has crossed a shadow root. Until one has, the projection's walks step by `parentElement`
 * alone; once one has, through the composed tree, and it's never unset. A page with web components pays for the
 * composed step on every walk, and one with none pays nothing (ADR-0009, *Amendment (#1167)*).
 */
export let crossedShadowRoot = false

/**
 * The host of the shadow root whose top element is `el`, or null: `el`'s parent in the composed tree where
 * `parentElement` has none. Finding one notes that the page has {@link crossedShadowRoot}.
 */
export const hostAbove = (el: Element): HTMLElement | null => {
  const root = el.parentNode
  if (Predicate.isNull(root)) return null
  if (root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return null
  // A plain fragment has no host.
  const host = (root as Partial<ShadowRoot>).host
  if (Predicate.isUndefined(host)) return null
  crossedShadowRoot = true
  return host as HTMLElement
}

/**
 * `el`'s parent in the composed tree, the tree as it's drawn: its `parentElement`, except that slotted content's parent
 * is its `<slot>`, and a shadow root's top element's is its host. A closed shadow root's slots can't be read, so its
 * slotted content steps to the host. The projection's walks step by it once the page has {@link crossedShadowRoot}
 * (#1167).
 */
export const composedParentOf = (el: Element): HTMLElement | null => {
  const parent = el.parentElement
  if (Predicate.isNull(parent)) return hostAbove(el)
  // A host with an open shadow root draws each of its children at the slot it's assigned to.
  if (Predicate.isNull(parent.shadowRoot)) return parent
  const slot = el.assignedSlot
  if (Predicate.isNull(slot)) return parent
  return slot
}

/** Whether the walk up from `at` to an element `known` to the projection crosses a shadow root: a slot, or a root's top. */
const crossesAbove = (at: Element, known: (el: Element) => boolean): boolean => {
  if (Predicate.isNotNull(at.assignedSlot)) return true
  const parent = at.parentElement
  if (Predicate.isNull(parent)) return Predicate.isNotNull(hostAbove(at))
  if (known(parent)) return false
  return crossesAbove(parent, known)
}

/**
 * Notes that the page has {@link crossedShadowRoot} when `el`'s walk up crosses one: `el` or an element above it is
 * slotted, or `el` is in a shadow root. Read as a projection node is added; the walk stops at an element `known` to the
 * projection, whose own walk was read when it was added (#1167).
 */
export const noteCrossings = (el: Element, known: (el: Element) => boolean): void => {
  if (crossedShadowRoot) return
  if (crossesAbove(el, known)) crossedShadowRoot = true
}

/** Whether `outer` is `at` or above it in the composed tree. */
const composedFrom = (outer: Node, at: HTMLElement | null): boolean => {
  if (Predicate.isNull(at)) return false
  if (at === outer) return true
  return composedFrom(outer, composedParentOf(at))
}

/**
 * Whether `inner` is `outer` or inside it, in the tree as it's drawn: the engine's one question of the tree (#618).
 * The DOM's own answer until the page has {@link crossedShadowRoot}; after, a no is checked in the composed tree
 * (#1167).
 */
export const contains = (outer: Node, inner: Node): boolean => {
  if (outer.contains(inner)) return true
  if (Bool.not(crossedShadowRoot)) return false
  // Under one root, the document or a shadow root, the composed tree's answer is the DOM's: a walk that leaves the
  // root by a slot comes back to it at the slot's host, `inner`'s own ancestor.
  if (inner.getRootNode() === outer.getRootNode()) return false
  return composedFrom(outer, composedParentOf(inner as Element))
}

/** `el`'s computed opacity, as a number: a Crossfade's fade from where its leaver is drawn (#618). */
export const readOpacity = (el: Element): number => Number(getComputedStyle(el).opacity)

/** A scale corrector's key and the CSS property it reads (#443). */
export interface CorrectedKey {
  readonly key: string
  readonly cssKey: string
}

/** The computed values of `keys` on `el` (#443), by key: an empty one, or `none`, left out. One style read. */
export const readCustomBases = (el: Element, keys: ReadonlyArray<CorrectedKey>): Readonly<Record<string, string>> => {
  const style = getComputedStyle(el)
  const out: Record<string, string> = {}
  for (const corrected of keys) {
    const value = style.getPropertyValue(corrected.cssKey).trim()
    if (value !== "" && value !== "none") out[corrected.key] = value
  }
  return out
}

/**
 * Each of `els`' offsets from its static place (#578): its box as it's drawn, less its box held
 * unstuck. All held at once, so it costs one layout for them all, then one more after the release.
 */
export const readStickyShifts = (els: Iterable<HTMLElement>): Map<Element, Point.Point> => {
  const list = Arr.fromIterable(els)
  const stuck = Arr.map(list, (el) => el.getBoundingClientRect())
  const holds = Arr.map(list, holdUnstuck)
  let unstuck: ReadonlyArray<DOMRect> = []
  try {
    unstuck = Arr.map(list, (el) => el.getBoundingClientRect())
  } finally {
    releaseUnstuck(holds)
  }
  return new Map(Arr.map(list, (el, i) => [el, { x: stuck[i].left - unstuck[i].left, y: stuck[i].top - unstuck[i].top }] as const))
}
