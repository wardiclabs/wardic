/**
 * `<AnimatePresence>`'s work (ADR-0007), for every DOM binding: each leaving child's retained node,
 * its parent-driven exit, and the twins it hands back (ADR-0010 *Amendment (#181)*). Each binding's
 * `AnimatePresence` resolves its children with its own framework and tells
 * {@link PresenceController.present} which are present after each change. The DOM's presence types,
 * core's protocol over elements, are here.
 *
 * Many children (#277, ADR-0048): a child is its DOM node, so one that leaves is the node that left
 * the resolved children, each exiting on its own, in its place. A child that comes back mid-exit is
 * a new node: under the leaver's `key` it takes over from where the leaver is (#286); without one it
 * enters beside the leaver while the leaver finishes.
 *
 * `mode="wait"` (#277, ADR-0048): while a child exits, one entering is held off the page, its wards
 * not started, and goes on it once the last leaver is gone. Its framework has built it already, so
 * its own code has run; what waits is its place on the page and everything Wardic does with it.
 *
 * `mode="popLayout"` (#277, ADR-0048): a leaver is measured before the change and popped out of the
 * flow where it was (`position: absolute`, its size kept), so the children after it take their
 * places at once. Whatever the mode, the projection is told when a leaver is popped or removed, so
 * a `layout` sibling animates into the space, as Motion's presence re-renders its children then.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672: solid's `presence-controller.ts`, moved to dom for every DOM
// binding's presence, with the DOM's presence types (PR5-Q3).
import type * as Box from "@wardic/core/Box"
import type * as DefaultTransition from "@wardic/core/DefaultTransition"
import * as Frame from "@wardic/core/Frame"
import * as Spans from "@wardic/core/Spans"
import type * as FrameLoop from "@wardic/core/FrameLoop"
import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import * as Renderer from "@wardic/core/Renderer"
import * as Values from "@wardic/core/Values"
import * as Machine from "@wardic/core/Machine"
import * as Microtask from "@wardic/core/Microtask"
import * as Velocity from "@wardic/core/Velocity"
import * as ProjectionSystem from "../ProjectionSystem.ts"
import * as DomRenderer from "../DomRenderer.ts"
import * as DomValues from "./DomValues.ts"
import * as Report from "../Report.ts"
import * as Variables from "../Variables.ts"
import { eachShadowIncludingElement, shadowIncludingContains, shadowIncludingParentOf } from "../internal/composed.ts"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as Fiber from "effect/Fiber"
import { constFalse, constUndefined, constVoid, identity } from "effect/Function"
import * as Option from "effect/Option"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as UndefinedOr from "effect/UndefinedOr"
import type * as WardConfig from "./WardConfig.ts"
import type * as CorePresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as DiscretePairs from "@wardic/core/unstable/DiscretePairs"
import * as RetargetLegs from "@wardic/core/unstable/RetargetLegs"
import type * as WardicServices from "@wardic/core/unstable/WardicServices"
import * as Spine from "@wardic/core/unstable/Spine"
import * as VariantTree from "@wardic/core/unstable/VariantTree"

// #672 (PR5-Q3): the DOM's presence types, core's protocol over Element, here with the DOM's presence:
// what a DOM binding's presence, its Batch and its public types name.
/** A child's live presence registration ({@link CorePresenceRecord.PresenceRecord}), its Subject an element. */
export type PresenceRecord = CorePresenceRecord.PresenceRecord<Element>

/** The value `<AnimatePresence>` publishes to descendant `createWard` spines ({@link CorePresenceRecord.PresenceContextValue}), over elements. */
export type PresenceContextValue = CorePresenceRecord.PresenceContextValue<Element>

/** What a presence hook registers ({@link CorePresenceRecord.PresenceWatch}), its Subject an element. */
export type PresenceWatch = CorePresenceRecord.PresenceWatch<Element>

/** Whether a value-map has any keys (an empty exit means "remove immediately"). */
const isEmpty = (values: Values.Values): boolean => Rec.isEmptyRecord(values)

/**
 * An element's values as they're drawn, without its Transform template (#443): it rides in its
 * presence record to draw its exit through, and isn't a value a child back under its key takes over.
 */
const valuesDrawn = (values: Values.Values): Values.Values => Rec.remove(values, DomRenderer.TEMPLATE_KEY)

/** An exit's spring: the defaults, one object, so core decodes it once (#66). */

/** A record's place in the variant tree (#290): left out, a lone element's. */
const LONE: CorePresenceRecord.PresenceTree = { joins: false, provides: false, twin: false }

/** A record's place in the variant tree, {@link LONE} without one. */
const treeOf = (rec: PresenceRecord): CorePresenceRecord.PresenceTree => UndefinedOr.match(rec.tree, { onUndefined: () => LONE, onDefined: identity })

/** No elements: a leaving child with none inside it exiting. */
const NO_PARTS: ReadonlyArray<Element> = []

/** No records: nothing registered inside a leaving child. */
const NO_RECORDS: ReadonlyArray<PresenceRecord | undefined> = []

/** No record of its own: a plain leaving child (#392). */
const NO_OWN: ReadonlyArray<PresenceRecord> = []

/** A leaving element's exit, and its Variant children's, resolved at the leave (#290). */
interface ExitNode {
  readonly rec: PresenceRecord
  readonly exit: CorePresenceRecord.PresenceExit
  readonly kids: ReadonlyArray<ExitNode>
}

/** Whether an exit node, or one under it, has anything to animate. */
const busy = (node: ExitNode): boolean => Bool.or(Bool.not(isEmpty(node.exit.values)), Arr.some(node.kids, busy))

/** No velocities: an element with no spine to read them from (#464: one with a spine starts its exit from its own). */
const NO_VELOCITIES: Readonly<Record<string, number>> = {}

/** Where an element is drawn (#286): its values, and each numeric key's velocity. */
type Drawn = CorePresenceRecord.PresenceSeed

/** No boxes: a leaver none of whose elements was on the page. */
const NO_BOXES: ReadonlyMap<Element, Box.Box> = new Map()

/** A Wardic element made under a presence (#286): its `key`, if it has one, and whether it's a twin. */
interface Made {
  readonly key: string | number | undefined
  readonly twin: boolean
}

/** Whether two lists of elements have the same shape (#286): as many, each pair the same tag. */
const sameShape = (a: ReadonlyArray<Element>, b: ReadonlyArray<Element>): boolean =>
  Bool.and(a.length === b.length, Arr.every(Arr.zip(a, b), ([x, y]) => x.tagName === y.tagName))

/**
 * Each numeric key's velocity from a step's frame (#286): its change since the step before, over
 * the step's `dt` (seconds), and 0 once the frame settles. A key's first step sets nothing.
 */
const measure = (velocities: Record<string, number>, last: Record<string, number>, frame: Frame.Frame<Values.Values>, dt: number): void => {
  Arr.forEach(Rec.keys(frame.value), (key) => {
    const now = frame.value[key]
    if (Predicate.isString(now)) return
    const before = last[key]
    last[key] = now
    if (frame.done) {
      velocities[key] = 0
      return
    }
    if (Predicate.isUndefined(before)) return
    if (dt <= 0) return
    velocities[key] = Velocity.between(before, now, dt)
  })
}

/** A blend's machine, its numeric keys' velocities measured each step (#286): a tween's frames carry none. */
const measuredInto =
  (velocities: Record<string, number>) =>
  (machine: Machine.Machine<Frame.Frame<Values.Values>>): Machine.Machine<Frame.Frame<Values.Values>> =>
    Machine.make({
      settles: machine.settles,
      span: machine.span,
      start: () => {
        const step = machine.start()
        const last: Record<string, number> = {}
        return (dt) => {
          const frame = step(dt)
          measure(velocities, last, frame, Math.min(dt, Machine.MAX_DT))
          return frame
        }
      },
    })

/**
 * One leg of an exit (#277), as the spine runs a Retarget's, committing onto the retained `el`. Each
 * key's velocity goes into `velocities` (#286): a spring's from its frames, a blend's measured, a
 * snap's 0, so a child back under its key starts with it.
 */
const exitRunOf = (
  leg: RetargetLegs.Leg,
  el: Element,
  commitFrame: FrameLoop.Sink<Frame.Frame<Values.Values>>,
  velocities: Record<string, number>,
  discretePairs: DiscretePairs.Tell | undefined,
): Effect.Effect<unknown, never, WardicServices.WardicServices> => {
  if (leg._tag === "Blend") {
    // #1107: told of a Discrete pair its legs meet, as its spine's legs are, in development.
    let built = InterpolatorRegistry.withKeyRules(Effect.suspend(leg.machine), [Variables.values(el)])
    if (Predicate.isNotUndefined(discretePairs)) built = Effect.provideService(built, DiscretePairs.DiscretePairs, discretePairs)
    return built.pipe(
      Effect.map(measuredInto(velocities)),
      Effect.flatMap(Machine.run(commitFrame)),
    )
  }
  if (leg._tag === "Follow") {
    const key = leg.key
    return Effect.suspend(() =>
      leg.machine().pipe(
        Machine.run((frame, dt) => {
          velocities[key] = UndefinedOr.match(frame.velocity, { onUndefined: () => 0, onDefined: identity })
          return commitFrame({ ...frame, value: { [key]: frame.value } }, dt)
        }),
      ))
  }
  if (leg._tag === "Numbers") {
    return Effect.suspend(() =>
      leg.machine().pipe(
        Machine.run((frame, dt) => {
          velocitiesInto(velocities, frame)
          return commitFrame(frame, dt)
        }),
      ))
  }
  Arr.forEach(leg.keys, (key) => {
    velocities[key] = 0
  })
  return Effect.suspend(() => leg.machine().pipe(Machine.run(commitFrame)))
}

/** Every leg a leave under reduced motion doesn't hold (#1108): built once. */
const isMovingLeg: Predicate.Predicate<RetargetLegs.Leg> = Predicate.not(RetargetLegs.isHeld)

/**
 * An exit's held snaps under reduced motion (#1108): its Positional keys' snaps, and how many of its runs,
 * a list's names each one, have still to land their other legs.
 */
interface Holding {
  readonly held: Array<RetargetLegs.Snap>
  left: number
}

/**
 * One of an exit's runs has landed its other legs (#1108): once the last has, each held key lands where
 * reduced motion lands it, at rest. An exit that turns round first never lands them: they stayed where
 * they were.
 */
const landWhenLast = (holding: Holding, commitFrame: FrameLoop.Sink<Frame.Frame<Values.Values>>): void => {
  holding.left--
  if (holding.left > 0) return
  Arr.forEach(holding.held, (snap) => commitFrame({ value: UndefinedOr.getOrThrow(snap.reducedEnd), done: true }, 0))
}

/** A Numbers leg's Frame's velocities written into `into`: a spring's by index (#663), as it writes no velocity record. */
const velocitiesInto = (into: Record<string, number>, frame: Frame.MultiPhysics): void => {
  if (Frame.isSpringValues(frame)) {
    Arr.forEach(frame.keys, (key, i) => {
      into[key] = UndefinedOr.getOrThrow(frame.velocities[i])
    })
    return
  }
  Object.assign(into, frame.velocity)
}

/** How far in each name's keys of an exit start (#297): seconds, by name; `undefined` for an exit that isn't a list's. */
type DelayOf = (name: string | undefined) => number

/** At once, every name. */
const NO_DELAY: DelayOf = () => 0

/** An element's exit made ready to run (#297's PR 2): its node, where it starts, what each frame commits, and its velocities. */
interface PreparedExit {
  readonly el: Element
  readonly from: Values.Values
  /** Its Keyframes of more than two stops (#429), `from` at their first. */
  readonly stops: RetargetLegs.StopsByKey | undefined
  readonly commitFrame: FrameLoop.Sink<Frame.Frame<Values.Values>>
  readonly velocities: Record<string, number>
}

/**
 * An exit's Measured pairs (#430): each key whose start and target differ in type, asked of the
 * end-of-task batch, but a key with Keyframes of more than two stops (`stops`, #460). `undefined` with
 * none, nearly every exit. `failed` is told when the batch can't take them (a Transform template
 * that throws): they switch, as pairs it couldn't read do.
 */
const exitMeasuredOf = (element: Element, from: Values.Values, to: Values.Values, stops: RetargetLegs.StopsByKey | undefined, failed: (defect: unknown) => void): RetargetLegs.MeasuredPairs | undefined => {
  const pairs = Rec.filter(to, (target, key) => Bool.and(Bool.and(Object.hasOwn(from, key), Bool.not(RetargetLegs.hasManyStops(stops, key))), keepsMeasured(key, from[key], target)))
  if (Rec.isEmptyRecord(pairs)) return undefined
  return DomValues.measuredPairs.measure(castForDom(element), Rec.map(pairs, (target, key) => ({ from: UndefinedOr.getOrThrow(from[key]), to: target })), from, failed)
}

/** Whether a start and a target make a Measured pair (#430). */
const keepsMeasured = (key: string, start: number | string | undefined, target: number | string): boolean => {
  if (Predicate.isUndefined(start)) return false
  return DomValues.measuredPairs.needs(key, start, target)
}

/** An exit's name when it's one name, for its delay; `undefined` for a list or a values map. */
const singleNameOf = (name: WardConfig.WardicVariantLabels | undefined): string | undefined => {
  if (Predicate.isString(name)) return name
  return undefined
}

/** The transition a name of an exit orchestrates its Variant children's keys on (#297): its group's, else the exit's. */
const transitionOfName = (exit: CorePresenceRecord.PresenceExit, name: string | undefined): WardConfig.WardicTransition | undefined => {
  const groups = exit.groups
  if (Bool.or(Predicate.isUndefined(groups), Predicate.isUndefined(name))) return exit.transition
  return Option.match(Arr.findFirst(groups as ReadonlyArray<CorePresenceRecord.ExitGroup>, (group) => group.name === name), {
    onNone: () => exit.transition,
    onSome: (group) => group.transition,
  })
}

/**
 * Whether a resolved child is a presence child (#702): any element, HTML, SVG or MathML; text never.
 * Only called on the client, where `Element` exists.
 */
const isPresenceChild = (node: unknown): node is Element => node instanceof Element

/** Whether an element is an HTML one, which `popLayout` measures by its offsets (#277, Motion's). */
const isHTMLElement = (node: unknown): node is HTMLElement => node instanceof HTMLElement

/**
 * Whether an element is an outermost `<svg>` (#744): the one SVG element with a CSS box in the HTML
 * flow, which `popLayout` pops too, beyond Motion's. The elements inside an `<svg>`, an inner `<svg>`
 * included, have no flow to leave.
 */
const isSvgRoot = (node: Element): node is SVGSVGElement => {
  if (node instanceof SVGSVGElement) return Predicate.isNull(node.ownerSVGElement)
  return false
}

/**
 * An element as dom's projection and Measured pairs take it (#702): typed for HTML elements, they read
 * only what an SVG element has too (lookups by element, `contains`, its box and its inline style), so an
 * SVG presence child goes through as one, as the bindings' SVG Wardic elements already do.
 */
const castForDom = (el: Element): HTMLElement => el as HTMLElement

/** The elements of what a binding's `children()` resolved: one node, a flat array, or none. */
const elementsOf = (resolved: unknown): ReadonlyArray<Element> => Arr.filter(Arr.ensure(resolved), isPresenceChild)

/** A child present at the last change: its element, and where it was then, to put it back as it leaves. */
interface Placed {
  readonly el: Element
  readonly parent: ParentNode | undefined
  readonly next: ChildNode | undefined
}

/** Where `el` is now. */
const placedOf = (el: Element): Placed => ({
  el,
  parent: Option.getOrUndefined(Option.fromNullOr(el.parentNode)),
  next: Option.getOrUndefined(Option.fromNullOr(el.nextSibling)),
})

/**
 * Where `popLayout` pins a leaver (#277, ADR-0048), measured before the change as Motion's `PopChild`
 * measures it: its size (`getComputedStyle`, so its own `box-sizing` reads it back), and its margin
 * box's offset from its containing block's padding edge on the two edges its anchors name (#442):
 * the top or the bottom, and its inline start or end (Motion's `anchorX` `"left"` or `"right"`, which
 * a right-to-left one flips). An HTML one's offsets are whole pixels, the DOM's `offsetTop`; an
 * `<svg>` root's are fractional, from rects (#744).
 */
// Exported for the hooks-first probe's `show` and `wards` (probe: hooks-first): a ward that pops itself as it
// leaves measures and pins as a presence's leaver does. The presence's own use is unchanged.
export interface PopBox {
  /** The element it pins: an HTML one, or an outermost `<svg>` (#744). No other SVG element is popped (#702). */
  readonly el: HTMLElement | SVGSVGElement
  readonly width: number
  readonly height: number
  readonly y: "top" | "bottom"
  readonly yAt: number
  readonly x: "left" | "right"
  readonly xAt: number
}

/** Where a presence's `popLayout` pins a leaver (#442, Motion's `anchorX` and `anchorY`): its default, the inline start and the top. */
export interface PopAnchors {
  readonly x: "left" | "right"
  readonly y: "top" | "bottom"
}

/**
 * A leaver's border box's gap from its containing block's padding edge on each side, in the block's
 * own pixels (#744): what an HTML one reads from its offsets, and an `<svg>` root from rects.
 */
export interface EdgeGaps {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** The size of the padding box `el`'s offsets are from: its offset parent's, or the viewport's. */
const containerOf = (el: HTMLElement): { readonly width: number; readonly height: number } => {
  const parent = el.offsetParent
  if (isHTMLElement(parent) && parent !== document.body) return { width: parent.clientWidth, height: parent.clientHeight }
  return { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }
}

/** A px length of a computed style, `0` for none. */
const pxOf = (value: string): number => {
  const px = Number.parseFloat(value)
  if (Number.isNaN(px)) return 0
  return px
}

/** Whether `el` is popped at all: an HTML element, or an outermost `<svg>` (#744, beyond Motion's). An SVG element inside an `<svg>` runs its exit in place (#702), as Motion's. */
const isPopped = (el: Element): el is HTMLElement | SVGSVGElement => Bool.or(isHTMLElement(el), isSvgRoot(el))

/** `el`'s gaps now, as its kind reads them (below): `undefined` for an element that isn't popped. */
const gapsNowOf = (el: Element): EdgeGaps | undefined => {
  if (isHTMLElement(el)) return htmlGapsOf(el)
  if (isSvgRoot(el)) return svgGapsOf(el)
  return undefined
}

/**
 * Where `el` is now, to pop it (#277): `undefined` for one that isn't popped, or with no size of its own.
 * With `ahead`, its gaps as a binding's snapshot measured them before its framework's change (#840), the
 * box is at those, not at the gaps the change has left it with.
 */
export const popBoxOf = (el: Element, anchors: PopAnchors, ahead: EdgeGaps | undefined): PopBox | undefined => {
  if (isPopped(el)) return pinBoxOf(el, anchors, (measured) => UndefinedOr.match(ahead, { onUndefined: () => gapsNowOf(measured), onDefined: identity }))
  return undefined
}

/**
 * Where `el` is now, to pop it, from its gaps as its kind reads them (`gapsOf`): `undefined` for one
 * with no size of its own (an inline element, or an empty one), or whose gaps can't be read.
 */
const pinBoxOf = <E extends HTMLElement | SVGSVGElement>(el: E, anchors: PopAnchors, gapsOf: (el: E) => EdgeGaps | undefined): PopBox | undefined => {
  const style = getComputedStyle(el)
  const width = Number.parseFloat(style.width)
  const height = Number.parseFloat(style.height)
  if (Bool.not(Bool.and(width > 0, height > 0))) return undefined
  return UndefinedOr.map(gapsOf(el), (gaps) => {
    // Positioned by its margin box, as its gaps are its border box's. `anchorX` names the inline start
    // (`"left"`) or end, which a right-to-left one flips, as Motion's.
    const x = Bool.match((anchors.x === "right") !== (style.direction === "rtl"), { onTrue: (): PopBox["x"] => "right", onFalse: (): PopBox["x"] => "left" })
    const xAt = Bool.match(x === "right", {
      onTrue: () => gaps.right - pxOf(style.marginRight),
      onFalse: () => gaps.left - pxOf(style.marginLeft),
    })
    const yAt = Bool.match(anchors.y === "bottom", {
      onTrue: () => gaps.bottom - pxOf(style.marginBottom),
      onFalse: () => gaps.top - pxOf(style.marginTop),
    })
    return { el, width, height, y: anchors.y, yAt, x, xAt }
  })
}

/** An HTML element's gaps (#277), from its offsets: whole pixels, against its offset parent's padding box or the viewport. */
const htmlGapsOf = (el: HTMLElement): EdgeGaps => {
  const container = containerOf(el)
  return {
    left: el.offsetLeft,
    top: el.offsetTop,
    right: container.width - el.offsetLeft - el.offsetWidth,
    bottom: container.height - el.offsetTop - el.offsetHeight,
  }
}

/**
 * A filler's style (#744): absolutely positioned and filling its containing block's padding box, over
 * any rule of the page's (`all: initial`, each `important`).
 */
const FILLER_STYLE = "all: initial !important; display: block !important; position: absolute !important; inset: 0 !important"

/** A containing block's padding box (#744): its rect as drawn, scrolled and transformed, and its own size. */
interface PaddingBox {
  readonly rect: DOMRect
  readonly width: number
  readonly height: number
}

/**
 * The padding box of the containing block an absolutely positioned `el` has (#744): the browser's own,
 * which a filler put right after `el`, absolutely positioned with `inset: 0`, fills. It's read and
 * removed at once. `undefined` for an `el` with no parent.
 */
const paddingBoxOf = (el: Element): PaddingBox | undefined => {
  const parent = el.parentNode
  if (Predicate.isNull(parent)) return undefined
  const filler = document.createElement("wardic-filler")
  filler.style.cssText = FILLER_STYLE
  parent.insertBefore(filler, el.nextSibling)
  try {
    const style = getComputedStyle(filler)
    return { rect: filler.getBoundingClientRect(), width: Number.parseFloat(style.width), height: Number.parseFloat(style.height) }
  } finally {
    filler.remove()
  }
}

/** How much a drawn length is of its own (#744): `drawn` over `own`, `1` for a box with no size. */
const scaleOf = (drawn: number, own: number): number => Bool.match(own > 0, { onTrue: () => drawn / own, onFalse: () => 1 })

/**
 * An outermost `<svg>`'s gaps (#744, ADR-0048 *Amendment (#744)*), from rects, as it has no `offsetTop`,
 * `offsetLeft` or `offsetParent`: its box, read without its own inline `transform` (Wardic's), less its
 * containing block's padding box (`paddingBoxOf`), divided by that block's scale on each axis (a layout
 * animation's on it). Fractional. A rotated or skewed ancestor puts them off, as rects undo only
 * translation and scale, and so does a transform of its own from the page's CSS (a `rotate`, or a
 * stylesheet's `transform`). `undefined` for one with no parent.
 */
const svgGapsOf = (el: SVGSVGElement): EdgeGaps | undefined =>
  UndefinedOr.map(paddingBoxOf(el), (block) => {
    const own = ProjectionSystem.measureLayoutBox(castForDom(el))
    const sx = scaleOf(block.rect.width, block.width)
    const sy = scaleOf(block.rect.height, block.height)
    return {
      left: (own.left - block.rect.left) / sx,
      top: (own.top - block.rect.top) / sy,
      right: (block.rect.right - own.right) / sx,
      bottom: (block.rect.bottom - own.bottom) / sy,
    }
  })

/** Pin a leaver where `box` measured it, out of the flow, over any style of its own. */
export const pin = (box: PopBox): void => {
  const style = box.el.style
  style.setProperty("position", "absolute", "important")
  style.setProperty("width", `${box.width}px`, "important")
  style.setProperty("height", `${box.height}px`, "important")
  style.setProperty(box.y, `${box.yAt}px`, "important")
  style.setProperty(box.x, `${box.xAt}px`, "important")
  // Out of the flow over what took its place, it takes none of its clicks (#486). Not Motion's: its
  // popped child still takes input. It's never unpinned: a child that comes back is a new element.
  style.setProperty("pointer-events", "none", "important")
}

/**
 * A popped leaver moved by `by` in the page from where `box` pinned it (ADR-0048 *Amendment (#480)*):
 * each pinned edge by its axis's move, a right or bottom one against it.
 */
const movePin = (box: PopBox, by: { readonly x: number; readonly y: number }): void => {
  const style = box.el.style
  style.setProperty(box.y, `${box.yAt + EDGE_BY[box.y] * by.y}px`, "important")
  style.setProperty(box.x, `${box.xAt + EDGE_BY[box.x] * by.x}px`, "important")
}

/** Which way a move along the page moves a pinned edge's offset: with a left or top one, against a right or bottom one. */
const EDGE_BY = { left: 1, right: -1, top: 1, bottom: -1 } as const

/** The element its first child sits in, if it's one (#277's PR 5c). */
const parentElementOf = (placed: ReadonlyArray<Placed>): Element | undefined =>
  UndefinedOr.map(UndefinedOr.map(placed[0], (first) => first.parent), (parent) => {
    if (parent instanceof Element) return parent
    return undefined
  })

/**
 * The children in Motion's order for a change (#486, its `AnimatePresence`, #3746 there): `now`, with
 * each of `before`, the children as they were, leavers still exiting among them, that isn't in `now`
 * put back by Motion 14.9's arithmetic (#675). Walking `before`, each staying child sets the place to
 * just after its own index in `now`, counting every leaver put back so far, and each leaver goes in
 * there; first, while no staying child has set it. While the staying children keep their order, that's
 * right after the staying child it followed, after the others put back there. Under a reorder it can
 * be after a leaver put back after another child: `[a, b, c, d]`, b and d leaving, then `[c, a]`, is
 * `[c, a, d, b]`, where "after the child it followed" would be `[c, d, a, b]`.
 */
const orderOf = (before: ReadonlyArray<Element>, now: ReadonlyArray<Element>): ReadonlyArray<Element> => {
  const at = new Map(Arr.map(now, (el, i) => [el, i] as const))
  return Arr.reduce(before, { order: [...now], next: 0, back: 0 }, (acc, el) =>
    UndefinedOr.match(at.get(el), {
      onUndefined: () => {
        acc.order.splice(acc.next, 0, el)
        return { order: acc.order, next: acc.next + 1, back: acc.back + 1 }
      },
      onDefined: (i) => ({ order: acc.order, next: i + acc.back + 1, back: acc.back }),
    })).order
}

/**
 * Where a leaver goes back (#675), walking the order with a cursor: right after `cursor`, the element
 * before it in the order, already in its place; with none before it, right before `anchor`, where the
 * presence's children start; with neither, where it was. Each leaver is placed against one already in
 * place, never against a leaver that isn't yet, as the nearest neighbour on the page might be (#561's
 * P19).
 */
const backPlaceOf = (placed: Placed, cursor: Element | undefined, anchor: ChildNode | undefined): Placed =>
  UndefinedOr.match(cursor, {
    onDefined: (at) => ({ ...placedOf(at), el: placed.el }),
    onUndefined: () =>
      UndefinedOr.match(anchor, {
        onDefined: (at) => ({ el: placed.el, parent: Option.getOrUndefined(Option.fromNullOr(at.parentNode)), next: at }),
        onUndefined: () => placed,
      }),
  })

/**
 * Whether a leaver from an earlier change is at its place already (#675), so a change that doesn't
 * move it leaves it be (its focus, and anything a removal would restart): the next element after
 * `cursor`, text between them left be; with none, the anchor itself, the first of the order on the
 * page; with neither, on the page.
 */
const isInPlace = (el: Element, cursor: Element | undefined, anchor: ChildNode | undefined): boolean =>
  UndefinedOr.match(cursor, {
    onDefined: (at) => at.nextElementSibling === el,
    onUndefined: () =>
      UndefinedOr.match(anchor, {
        onDefined: (at) => at === el,
        onUndefined: () => Predicate.isNotNull(el.parentNode),
      }),
  })

/** Whether a node is there and on the page. */
const isOnPage = (node: ChildNode | undefined): node is ChildNode => {
  if (Predicate.isUndefined(node)) return false
  return node.isConnected
}

/** Put a retained node back into the parent it left: before its old next sibling while that's still there, else at the end. */
const reinsert = (el: Node, parent: ParentNode, next: ChildNode | undefined): void => {
  if (Predicate.isNotUndefined(next) && next.parentNode === parent) {
    parent.insertBefore(el, next)
    return
  }
  parent.appendChild(el)
}

/**
 * How a presence's children enter while others exit, Motion's `mode`: `"sync"`, at
 * once, beside the leavers; `"wait"`, once every leaver is gone; `"popLayout"`, at once, each leaver
 * popped out of the flow where it was.
 */
export type PresenceMode = "sync" | "wait" | "popLayout"

/** What a presence reads from its provider and its props. */
export interface PresenceOptions {
  readonly runtime: WardicServices.Runner<WardicServices.WardicServices>
  /** The Environment's Renderer (ADR-0003), read once by the provider (#618, M1): what a retained node's values commit through. */
  readonly renderer: Renderer.Renderer["Service"]
  /** The provider's projection system once its `layout` Feature is built (#511), read at each use. */
  readonly projection: () => ProjectionSystem.Shape | undefined
  /** Whether reduced motion applies now (ADR-0029), read at each exit. */
  readonly reducedMotion: () => boolean
  readonly positionalKeys: ReducedMotion.PositionalKeys["Service"]
  /** What an exit's key with no transition of its own runs on (ADR-0051). */
  readonly defaultTransition: DefaultTransition.DefaultTransition["Service"]
  /** The presence's `initial` prop: `false` starts the child present at its first render at its `animate` (#134). */
  readonly initial: () => boolean | undefined
  /** What its binding hears of its exits (#257); left out, nothing is told. */
  readonly events?: PresenceEvents | undefined
  /**
   * Its `custom` prop (#277, Motion's), read as a child leaves: what the child's dynamic exit resolves
   * with, over the child's own. Left out, the child's own.
   */
  readonly custom?: (() => unknown) | undefined
  /** Its `mode` prop (#277), read at each change: left out, or `undefined`, `"sync"`. */
  readonly mode?: (() => PresenceMode | undefined) | undefined
  /**
   * Its `anchorX` and `anchorY` props (#442, Motion's), read as `popLayout` measures a leaver: the
   * edges it's pinned by. Left out, or `undefined`, the inline start (`"left"`) and the top.
   */
  readonly anchorX?: (() => PopAnchors["x"] | undefined) | undefined
  readonly anchorY?: (() => PopAnchors["y"] | undefined) | undefined
  /**
   * Its `presenceAffectsLayout` prop (#442, Motion's), read at each change: whether the projection is
   * told when its children move (a child entering, a leaver popped or removed), so a `layout` sibling
   * animates into or out of the space. Left out, or `undefined`, `true`.
   */
  readonly presenceAffectsLayout?: (() => boolean | undefined) | undefined
  /**
   * Its `inert` prop, read as each child leaves: `true` makes each leaving child inert as its leave starts,
   * so while its exit runs it takes no clicks, which pass to what's beneath it, no focus, and isn't read out.
   * It's removed once its exit lands, still inert. Left out, or `undefined`, nothing is set.
   */
  // #1109.
  readonly inert?: (() => boolean | undefined) | undefined
  /**
   * The children `mode="wait"` held may go on the page now: the binding renders its children again,
   * through {@link PresenceController.shown}. Left out, a held child stays held. It can be called inside
   * {@link PresenceController.present}: a leaver with nothing to play goes at once there, so a binding
   * that can't render again inside its own update defers it.
   */
  // #987 (ADR-0048, *Amendment (#987)*): Solid 2's binding defers a release made there a microtask; Foldkit's defers every one.
  readonly release?: (() => void) | undefined
}

/**
 * A presence's exits, told to its binding (#257, ADR-0046): Motion's `onExitComplete`, or a presence
 * handle (Solid 2's). A child that leaves exits; a child with no record (not a Wardic element) leaves at
 * once, its exit starting and ending together, as Motion's does.
 */
export interface PresenceEvents {
  /** A child left, and its exit starts. */
  readonly exitStart: () => void
  /** Whether any child is exiting, at each change: on at an exit's start, off once none is left. */
  readonly exiting: (exiting: boolean) => void
  /**
   * Every exiting child has animated out and been removed, the last by completing (Motion's
   * `onExitComplete`). Not when the last ended by an interrupt: a re-entry, or the teardown.
   */
  readonly exitComplete: () => void
}

/** A presence's work, driven by its binding. */
export interface PresenceController {
  /** What its children's wards register with. */
  readonly context: PresenceContextValue
  /** The presence has mounted: a child that enters from now on animates in (#134). */
  readonly mounted: () => void
  /**
   * The children present now, after a change (a node, a flat array of them, or none): each that left
   * is retained in its place and exits. Called after the binding's framework has applied the change.
   */
  readonly present: (current: unknown) => void
  /**
   * What goes on the page of what the children resolved to (#277): all of it, but under `mode="wait"`,
   * while a child exits or is leaving in this change, each child entering is held off it until the
   * last leaver is gone ({@link PresenceOptions.release}). Called where the binding renders, before
   * the change is applied; {@link present} is then told what it showed.
   */
  readonly shown: (resolved: unknown) => unknown
  /**
   * `children` measured where they are now, for the next change's leavers: {@link shown} pins a
   * `popLayout` leaver among them at the box measured here, not where the change has moved it by then,
   * and spends the snapshot, whatever its mode. For a binding whose change reaches the controller after
   * its framework has applied it; one that resolves a change first needs none. Measuring an outermost
   * `<svg>` child puts an element in and out beside it, which an observer of the children sees.
   */
  readonly snapshot: (children: ReadonlyArray<Element>) => void
  /**
   * `propagate` (#277's PR 5c): every child present leaves, as if the change took them all, and
   * `done` is called once none is left (at once with none).
   */
  readonly leaveAll: (done: () => void) => void
  /**
   * Where its children are: the parent node of the last it had (#277's PR 5c), what a parent
   * presence finds it inside. `undefined` before it had one.
   */
  readonly anchor: () => Element | undefined
  /** The presence's teardown: every exit in flight interrupted, every retained node removed. */
  readonly teardown: () => void
}

/**
 * {@link PresenceEvents} as Motion's (#257, Solid 1's): only its `onExitComplete`, read when it's called. One
 * that throws is reported (`wardic.presence: onExitComplete failed`) at the first of a run of throws, its
 * next clean call ending the run, and the presence goes on.
 */
export const exitCompleteEvents = (runtime: WardicServices.Runner<WardicServices.WardicServices>, onExitComplete: () => (() => void) | undefined): PresenceEvents => {
  // #979 group I, row 29 (ADR-0074 decision 3): called at each exit's end, so a run is its throws there.
  let failing = false
  return {
    exitStart: constVoid,
    exiting: constVoid,
    exitComplete: () => {
      const callback = onExitComplete()
      if (Predicate.isUndefined(callback)) return
      try {
        callback()
        if (failing) failing = false
      } catch (defect) {
        if (failing) return
        failing = true
        runtime.runFork(Report.callbackFailed("wardic.presence: onExitComplete failed", Cause.die(defect)))
      }
    },
  }
}

/** A projection method that takes an HTML element first, taking any element. */
type TakingAnyElement<F> = F extends (...args: infer P) => infer A ? P extends [HTMLElement, ...infer R] ? (el: Element, ...rest: R) => A : F : F

/** What a presence asks of the projection system, of any presence child (#702). */
type PresenceProjection = {
  readonly [K in "notify" | "handleLeave" | "handBackWithin" | "keepLeaving" | "awaitsTwin" | "keepSeen" | "registerValues" | "rootBoxOf" | "dropLeaver"]: TakingAnyElement<
    ProjectionSystem.Shape[K]
  >
}

/**
 * The projection system as a presence asks it (#511): the provider's once its `layout` Feature is
 * built, read at each call, as a presence brings no Feature; until then, what one with no layout node
 * answers: no twin to cross-fade or hand back, no leaving node to keep, nothing to tell. A popped
 * leaver isn't kept where it was seen across a scroll then (ADR-0048 *Amendment (#480)*): the
 * projection's frame does that.
 */
const presenceProjectionOf = (projection: () => ProjectionSystem.Shape | undefined): PresenceProjection => {
  const call = <A>(use: (system: ProjectionSystem.Shape) => A, none: () => A): A => UndefinedOr.match(projection(), { onUndefined: none, onDefined: use })
  return {
    notify: () => call((system) => system.notify(), constVoid),
    handleLeave: (el, onDone) => call((system) => system.handleLeave(castForDom(el), onDone), constFalse),
    handBackWithin: (el, onDone) => call((system) => system.handBackWithin(castForDom(el), onDone), Option.none),
    keepLeaving: (el, taken) => call((system) => system.keepLeaving(castForDom(el), taken), () => constVoid),
    awaitsTwin: (el) => call((system) => system.awaitsTwin(castForDom(el)), constFalse),
    keepSeen: (el, move) => call((system) => system.keepSeen(castForDom(el), move), constVoid),
    registerValues: (el, read) => call((system) => system.registerValues(el, read), () => constVoid),
    rootBoxOf: (el) => call((system) => system.rootBoxOf(castForDom(el)), Option.none),
    dropLeaver: (el) => call((system) => system.dropLeaver(castForDom(el)), Option.none),
  }
}

/** A presence's work: see the module. */
export const makePresence = (options: PresenceOptions): PresenceController => {
  const { runtime, reducedMotion, positionalKeys, defaultTransition } = options
  const projection = presenceProjectionOf(options.projection)
  const { commit, project } = options.renderer

  /**
   * Debug-level lifecycle log for the parent-driven exit (observability
   * convention): forked on the runtime, filtered out unless the logger is at
   * Debug, so an exit that never removes its node — or a re-entry that interrupts
   * the wrong one — is diagnosable. The per-frame commit stays silent.
   */
  const debug = Report.debugOf(runtime, "wardic.presence")
  const exitFailed = Spine.exitVariantFailedOn(runtime)
  // An exit's Measured pairs the batch couldn't take (its Transform template threw), reported each time (#979, row 8).
  const exitMeasuredFailed = Spine.exitMeasuredFailedOn(runtime)

  // The registry of live child records, keyed by their DOM element. Filled by
  // register() (called from the child's spine on mount), drained as children
  // leave (after their exit settles).
  const registry = new Map<Element, PresenceRecord>()

  // In-flight exit fibers keyed by the leaving node, so a re-entry (or this
  // component's own teardown) can interrupt them. A Map, not Effect's `FiberMap` (#618): an exit's
  // entry goes from inside its own `ensuring`, before its fiber has ended, and is checked right after;
  // `FiberMap.remove` interrupts the fiber it removes, and its own removal waits for the fiber's end.
  const exiting = new Map<Element, Fiber.Fiber<void, never>>()

  // A leaving child's parts still running (ADR-0010 *Amendment (#181)*): its exit, and the handovers
  // of the twins it handed back. It goes when the count reaches 0. Every retained child that runs its
  // own exit is here; a twin presence left to the projection isn't.
  const pending = new Map<Element, number>()
  // The handed-back twins of a leaving child, by it: the call that drops them, for an interrupted exit.
  const handovers = new Map<Element, () => void>()
  // What lets go of the twins each leaving child keeps for a late take-over (#402): called as it goes.
  const lates = new Map<Element, () => void>()
  // The unregistration of each exit's values with the projection.
  const exitValues = new Map<Element, () => void>()
  // The Wardic elements exiting inside each leaving child (#290), dropped with it.
  const exitParts = new Map<Element, ReadonlyArray<Element>>()

  // `initial={false}` (#134): the children set up with this first render start at their
  // `animate`; one that enters after it animates in.
  let firstRender = true

  // The children exiting now, each told once at its end (#257): completed, or interrupted.
  const leaving = new Set<Element>()
  // Each retained child's place when it left (#277): a framework that clears its nodes wholesale (a
  // list emptied clears its parent) takes it out mid-exit, and it goes back there.
  const places = new Map<Element, Placed>()
  const events = options.events

  // The presence hooks registered (#277's PR 5b), each told at its child's leave.
  const watches = new Set<PresenceWatch>()
  // The hooks each leaving child told it left, while its exit runs: told if it's cut short (#665, Q46).
  const toldHooks = new Map<Element, ReadonlyArray<PresenceWatch>>()

  // The children `mode="wait"` holds off the page now (#277), and the start of each ward inside one,
  // by its element, called once the child is on the page.
  let held: ReadonlyArray<Element> = []
  const starts = new Map<Element, () => void>()
  // `popLayout`'s leavers (#277), each where it was measured before the change: popped as it leaves,
  // and kept until it's gone. Whether this change popped one, so the projection is told.
  const pops = new Map<Element, PopBox>()
  let popped = false
  // A binding's snapshot of its children's gaps from before its framework's change (#840): what this
  // change's leavers are pinned at, where the change has moved them by the time the binding sees it.
  const ahead = new Map<Element, EdgeGaps>()
  // Whether this change moved a leaver from an earlier one to its place (#675), so the projection is
  // told: a twin leaver crossfading in the flow is drawn on its Lead from where it now is.
  let moved = false

  // Keys (#286, ADR-0048): each Wardic element made under this presence, told as it's made, so a
  // child's key is known before what goes on the page is decided.
  const made = new WeakMap<Element, Made>()
  // The latest child exiting under each key: a child back under it takes over from that one.
  const keyedLeavers = new Map<string | number, Element>()
  // What each element exiting has drawn, kept by its exit's frames.
  const draws = new Map<Element, Drawn>()
  // The children entering now that take over from a leaver, each with that leaver: taken over at
  // the first of their wards' mounts, or the presence's next look, whichever comes first.
  const takeovers = new Map<Element, Element>()
  // Where each Wardic element in a child that took over starts: read once, at its mount.
  const seeds = new WeakMap<Element, Drawn>()
  // The keyed leavers crossfading as twins (ADR-0010), the projection's: one taken over ends its
  // leaving Follower at once (Q8: D).
  const crossfades = new Set<Element>()
  // Where each leaver taken over painted, it and the Wardic elements inside it, in the Root frame:
  // read as the take-over is found, before the change moves anything.
  const leaverBoxes = new Map<Element, ReadonlyMap<Element, Box.Box>>()
  // Whether any keyed element was made: until then, no change looks for a take-over.
  let keyed = false

  /** A child's exit starts: told, and `exiting` turns on with the first. */
  const leaveStarts = (el: Element): void => {
    leaving.add(el)
    if (Predicate.isUndefined(events)) return
    if (leaving.size === 1) events.exiting(true)
    events.exitStart()
  }

  /**
   * A child's exit ended: with the last, `exiting` turns off, a completion is told, and the children
   * `mode="wait"` held go on the page (#277), as Motion renders them after its `onExitComplete`. A
   * release that throws (a held child's start, on a binding that starts it at once) is reported, and the
   * presence goes on.
   */
  const leaveEnds = (el: Element, completed: boolean): void => {
    if (Bool.not(leaving.delete(el))) return
    if (leaving.size > 0) return
    UndefinedOr.map(events, (told) => {
      told.exiting(false)
      if (completed) told.exitComplete()
    })
    // `propagate` (#277's PR 5c): the last child that left lets the parent's child go.
    allLeft()
    if (held.length === 0) return
    // Its own: a throw here came out of the exit's fiber unlogged, and on Solid 1 out of the release (#983).
    try {
      UndefinedOr.map(options.release, (release) => release())
    } catch (defect) {
      runtime.runFork(Report.failure(`wardic.presence: mode="wait"'s release failed`, Cause.die(defect)))
    }
  }

  // What `leaveAll` calls once none is left (#277's PR 5c), and where its children last were.
  let onAllLeft: (() => void) | undefined
  let anchor: Element | undefined

  /** `leaveAll`'s end, told once (#277's PR 5c). */
  const allLeft = (): void => {
    if (Predicate.isUndefined(onAllLeft)) return
    const done = onAllLeft
    onAllLeft = undefined
    done()
  }

  /** Whether `el` is inside a child held off the page (#277), in a shadow root inside it too (#1172). */
  const isHeld = (el: Element): boolean => Arr.some(held, (child) => shadowIncludingContains(child, el))

  const ctx: PresenceContextValue = {
    register: (rec) => {
      registry.set(rec.subject, rec)
      return () => {
        registry.delete(rec.subject)
      }
    },
    blocksInitial: () => options.initial() === false && firstRender,
    watch: (watch) => {
      watches.add(watch)
      watchesWithin = undefined
    },
    hold: (el, start) => {
      if (Bool.not(isHeld(el))) return undefined
      starts.set(el, start)
      return () => {
        starts.delete(el)
      }
    },
    made: (el, key, twin) => {
      made.set(el, { key, twin })
      if (Predicate.isNotUndefined(key)) keyed = true
    },
    takeOverOf: (el) => {
      settleTakeovers()
      const seed = seeds.get(el)
      seeds.delete(el)
      return seed
    },
  }

  // Commit a projected value-map onto a retained node via the Renderer.
  const commitValues = (el: Element, values: Values.Values): void => {
    const patch: Renderer.Patch = project(values)
    commit(el, patch)
  }

  // Remove a retained node from the DOM + drop its registration + clear its
  // in-flight fiber bookkeeping. Idempotent. `completed`: its exit ended on its own (#257).
  const finishExit = (el: Element, completed = true): void => {
    exiting.delete(el)
    const told = toldHooks.get(el)
    toldHooks.delete(el)
    registry.delete(el)
    draws.delete(el)
    crossfades.delete(el)
    leaverBoxes.delete(el)
    // No longer one a child back under its key takes over from (#286).
    UndefinedOr.map(keyOf(el), (key) => {
      if (keyedLeavers.get(key) === el) keyedLeavers.delete(key)
    })
    pending.delete(el)
    handovers.delete(el)
    UndefinedOr.map(lates.get(el), (forget) => forget())
    lates.delete(el)
    places.delete(el)
    // A popped leaver is out of the flow: its going moves nothing.
    const moves = Bool.and(el.isConnected, Bool.not(pops.delete(el)))
    const unregister = exitValues.get(el)
    exitValues.delete(el)
    if (Predicate.isNotUndefined(unregister)) unregister()
    // The elements inside it that exited with it go with it (#290): their records, and their values.
    Arr.forEach(UndefinedOr.match(exitParts.get(el), { onUndefined: () => NO_PARTS, onDefined: identity }), (part) => {
      registry.delete(part)
      draws.delete(part)
      UndefinedOr.map(exitValues.get(part), (unregisterPart) => unregisterPart())
      exitValues.delete(part)
    })
    exitParts.delete(el)
    el.remove()
    // Its siblings take the space it leaves (#277): a `layout` one animates there, as Motion's do.
    if (Bool.and(moves, affectsLayout())) projection.notify()
    // Told once the node is gone, as Motion's `onExitComplete` finds it (#257).
    leaveEnds(el, completed)
    // The hooks told it left hear it has gone, its exit completed (an interrupted one's heard so already).
    if (completed) UndefinedOr.map(told, (hooks) => Arr.forEach(hooks, (watch) => UndefinedOr.map(watch.ended, (ended) => ended())))
  }

  /**
   * A hold a hook takes on a leaving child after it was told it left (its `leave`'s `hold`): one more
   * part of the child's exit, ended by the release it hands back, once. Nothing for a child gone
   * already, or one whose parts aren't counted (it went at once).
   */
  const holdLate = (el: Element, counted: boolean): (() => void) => {
    if (Bool.not(counted)) return constVoid
    const parts = pending.get(el)
    if (Predicate.isUndefined(parts)) return constVoid
    pending.set(el, parts + 1)
    let released = false
    return () => {
      if (released) return
      released = true
      partDone(el)
    }
  }

  // One of a leaving child's parts ended (#181): it goes with the last. A child already removed
  // (an interrupted exit's fiber ending after) is ignored.
  const partDone = (el: Element): void => {
    const left = pending.get(el)
    if (Predicate.isUndefined(left)) return
    if (left > 1) {
      pending.set(el, left - 1)
      return
    }
    finishExit(el)
  }

  // Interrupt an in-flight exit for `el` (re-entry / teardown) and remove the
  // retained node, the twins it handed back dropped with it. Idempotent.
  const interruptExit = (el: Element): void => {
    // Told first, as interrupted: the exit's fiber, interrupted below, ends at once through
    // `partDone`, which would tell it completed (#257).
    leaveEnds(el, false)
    // The hooks it told it left hear it was cut short (#665, Q46).
    const hooks = toldHooks.get(el)
    toldHooks.delete(el)
    if (Predicate.isNotUndefined(hooks)) {
      Arr.forEach(hooks, (watch) => {
        if (Predicate.isNotUndefined(watch.interrupted)) watch.interrupted()
      })
    }
    const fiber = exiting.get(el)
    if (Predicate.isNotUndefined(fiber)) {
      debug("exit: interrupt")
      // Nothing waits on its end: interrupted here, not by a fiber forked for it (#618, L2).
      fiber.interruptUnsafe()
    }
    const drop = handovers.get(el)
    if (Predicate.isNotUndefined(drop)) drop()
    finishExit(el, false)
  }

  // A leaving child that isn't a twin (ADR-0010 *Amendment (#181)*): it hands back the twins inside
  // it, then runs its own exit and the exits inside it, and goes once all have ended. A plain child
  // (not a Wardic element, no `rec`) runs only those inside it (#392), as Motion's presence child does.
  const leave = (el: Element, rec: PresenceRecord | undefined, custom: unknown, inside: ReadonlyArray<PresenceWatch>, holds: number): void => {
    // A keyed one is what a child back under its key takes over from (#286), the latest the one.
    UndefinedOr.map(keyOf(el), (key) => keyedLeavers.set(key, el))
    const drop = projection.handBackWithin(el, () => partDone(el))
    // Its parts: its exit, each hook holding it (#277's PR 5b), and the handovers of the twins it hands back.
    pending.set(el, 1 + holds)
    if (Option.isSome(drop)) {
      handovers.set(el, drop.value)
      pending.set(el, 2 + holds)
      debug("leave: hands back its twins")
    }
    // The twins nobody took over stay a later twin's to take over while it's on the page (#402).
    lates.set(el, projection.keepLeaving(el, (dropLate) => takenLate(el, dropLate)))
    tellLeave(el, inside, true)
    driveExit(el, rec, custom)
  }

  // A twin in a leaving child taken over late (ADR-0010 *Amendment (#402)*): one more of its parts,
  // ended with that handover, and dropped with its others by an interrupted exit. Its own exit runs on:
  // the handover draws the twin over it.
  const takenLate = (el: Element, drop: () => void): (() => void) => {
    const left = pending.get(el)
    if (Predicate.isUndefined(left)) {
      drop()
      return constVoid
    }
    pending.set(el, left + 1)
    const before = handovers.get(el)
    handovers.set(el, () => {
      UndefinedOr.map(before, (dropBefore) => dropBefore())
      drop()
    })
    debug("leave: a twin taken over late")
    return () => partDone(el)
  }

  /**
   * The Wardic elements inside a leaving child (#290), in document order, each running its own exit
   * with the child's: every registered one but a twin, whose crossfade replaces its exit (#181).
   */
  const partsOf = (el: Element): ReadonlyArray<PresenceRecord> => Arr.filter(registeredWithin(el), isPart)

  /**
   * The records of the elements inside `el`, in shadow-including tree order, `undefined` for one not registered:
   * found by walking its own elements (#392), as many steps as it has, not as the presence has records. An element in
   * a shadow root inside `el` leaves with it, after the root's host and before the host's own children (#1172).
   */
  const registeredWithin = (el: Element): ReadonlyArray<PresenceRecord | undefined> => {
    if (registry.size === 0) return NO_RECORDS
    const found: Array<PresenceRecord | undefined> = []
    eachShadowIncludingElement(el, (inner) => found.push(registry.get(inner)))
    return found
  }

  /** A registered element but a twin. */
  const isPart = (part: PresenceRecord | undefined): part is PresenceRecord => {
    if (Predicate.isUndefined(part)) return false
    return Bool.not(treeOf(part).twin)
  }

  /**
   * Whether a leaving child stays to exit (#392): a Wardic element, or a plain one with something
   * inside it to wait for, a Wardic element (an exit to run, a twin to hand back) or a hook's hold.
   */
  const retains = (el: Element): boolean => {
    if (registry.has(el)) return true
    if (holdsIn(el)) return true
    return registersWithin(el)
  }

  /** Whether a Wardic element made under this presence is inside `el`. */
  const registersWithin = (el: Element): boolean => Arr.some(registeredWithin(el), Predicate.isNotUndefined)

  /**
   * A leaving child's exit, and the exits inside it (#290), as Motion's `animateVariant` runs them:
   * each element's own exit, its Variant children's on the name it hands down, in its exit
   * orchestration (`delayChildren`, the stagger, `when`), and every other element's from the leave.
   * A plain child (no `rec`) has no exit of its own: the elements inside it are the roots (#392).
   * The child goes once all of them, and the handovers of the twins it handed back, have ended.
   */
  const driveExit = (el: Element, rec: PresenceRecord | undefined, custom: unknown): void => {
    const parts = partsOf(el)
    exitParts.set(el, Arr.map(parts, (part) => part.subject))
    const own = UndefinedOr.match(rec, { onUndefined: () => NO_OWN, onDefined: Arr.of })
    const byElement = new Map<Element, PresenceRecord>(Arr.map([...own, ...parts], (r) => [r.subject, r] as const))
    // The nearest element inside the child its Variant children join: one that provides a context, up the
    // shadow-including tree, so a part in a shadow root inside the child finds one outside the root (#1172).
    const providerOf = (node: Element | null): PresenceRecord | undefined => {
      if (node === null) return undefined
      const found = byElement.get(node)
      if (Predicate.isNotUndefined(found) && treeOf(found).provides) return found
      if (node === el) return undefined
      return providerOf(shadowIncludingParentOf(node))
    }
    const joinsTo = new Map<PresenceRecord, PresenceRecord>()
    Arr.forEach(parts, (part) => {
      if (Bool.not(treeOf(part).joins)) return
      UndefinedOr.map(providerOf(shadowIncludingParentOf(part.subject)), (provider) => joinsTo.set(part, provider))
    })
    const joinersOf = (provider: PresenceRecord): ReadonlyArray<PresenceRecord> => Arr.filter(parts, (part) => joinsTo.get(part) === provider)
    const nodeOf = (node: PresenceRecord, inherited: WardConfig.WardicVariantLabels | undefined): ExitNode => {
      const exit = node.exitOf(custom, inherited)
      // An exit whose resolver threw has no values: it leaves without it, reported each time (#979).
      if (Option.isSome(exit.failure)) exitFailed(exit.failure.value)
      return { rec: node, exit, kids: Arr.map(joinersOf(node), (kid) => nodeOf(kid, exit.name)) }
    }
    // The child's own tree, if it's a Wardic element, and each element inside it that joins nothing
    // inside it, from the leave.
    const roots = [
      ...Arr.map(own, (r) => nodeOf(r, undefined)),
      ...Arr.map(Arr.filter(parts, (part) => Bool.not(joinsTo.has(part))), (part) => nodeOf(part, undefined)),
    ]
    if (Bool.not(Arr.some(roots, busy))) {
      debug("exit: immediate (no target)")
      partDone(el)
      return
    }
    // One `wardic.presence.exit` span spans the whole exit, from the leave to the last part's end.
    // A failed run is logged and reported (ADR-0030, decision 4); the node is removed either way.
    const fiber = runtime.runFork(
      // Its stagger's `delayChildren` function that throws, reported once this exit (#979).
      Effect.all(Arr.map(roots, (root) => runOf(root, NO_DELAY, VariantTree.eventDelayFailuresOf(runtime))), { concurrency: "unbounded", discard: true }).pipe(
        Effect.tapCause((cause) => Report.failure("wardic.presence: an exit failed", cause)),
        Effect.ensuring(Effect.sync(() => partDone(el))),
        // The app's to give, with no call-site stack (#746; ADR-0040, decision 2).
        Spans.withSpan("wardic.presence.exit", { attributes: { parts: parts.length + own.length } }),
      ),
    )
    exiting.set(el, fiber)
  }

  /**
   * A node's exit and its Variant children's (#290), Motion's `animateVariant`: with `when`, one after
   * the other, the children's delays from 0; else together, the children's from `delay`.
   */
  const runOf = (node: ExitNode, delay: DelayOf, delays: VariantTree.DelayFailures): Effect.Effect<unknown, never, WardicServices.WardicServices> => {
    // A list's names each run on their own (#297's PR 2): each name's keys and its children's, in that
    // name's own `when`.
    const groups = node.exit.groups
    if (Predicate.isNotUndefined(groups)) {
      const first = UndefinedOr.match(groups[0], { onUndefined: constUndefined, onDefined: (group) => group.name })
      return Effect.all(Arr.map(groups, (group) => runName(node, group.name, delay, group.name === first, delays)), { concurrency: "unbounded", discard: true })
    }
    const own = exitOf(node.rec, node.exit, delay)
    if (node.kids.length === 0) return own
    // Each name orchestrates the children's keys of that name (#297, Motion's `animateVariant` a name):
    // its own transition's delay and stagger, else the exit's.
    const slot = slotsOf(node, delays)
    const kidsFrom = (from: DelayOf): Effect.Effect<unknown, never, WardicServices.WardicServices> =>
      Effect.all(Arr.map(node.kids, (kid, i) => runOf(kid, (name) => from(name) + slot(i)(name), delays)), { concurrency: "unbounded", discard: true })
    // `when` for a list as a whole, meanwhile (#297's PR 1): the exit's, its last name's that sets it.
    const when = UndefinedOr.map(node.exit.transition, (t) => t.when)
    if (when === "beforeChildren") return Effect.andThen(own, kidsFrom(NO_DELAY))
    if (when === "afterChildren") return Effect.andThen(kidsFrom(NO_DELAY), own)
    return Effect.all([own, kidsFrom(delay)], { concurrency: "unbounded", discard: true })
  }

  /** Each of `node`'s children's place in its exit's stagger, by the name it exits under: its delay. */
  const slotsOf = (node: ExitNode, delays: VariantTree.DelayFailures) => {
    const n = node.kids.length
    return (i: number) => (name: string | undefined): number => VariantTree.childDelayOf(VariantTree.staggerOf(transitionOfName(node.exit, name)), i, n, delays)
  }

  /**
   * One name of a list's exit (#297's PR 2, Motion's `animateVariant` a name): the element's keys of that
   * name, and its Variant children's, one after the other with that name's `when`, else together. A
   * child whose exit isn't the list runs it whole, under the list's first name.
   */
  const runName = (node: ExitNode, name: string, delay: DelayOf, first: boolean, delays: VariantTree.DelayFailures): Effect.Effect<unknown, never, WardicServices.WardicServices> => {
    const own = exitOf(node.rec, node.exit, delay, name)
    if (node.kids.length === 0) return own
    const slot = slotsOf(node, delays)
    const kidsFrom = (from: DelayOf): Effect.Effect<unknown, never, WardicServices.WardicServices> =>
      Effect.all(
        Arr.map(node.kids, (kid, i) => {
          const at: DelayOf = (of) => from(of) + slot(i)(of)
          if (Predicate.isNotUndefined(kid.exit.groups)) return runName(kid, name, at, first, delays)
          if (first) return runOf(kid, at, delays)
          return Effect.void
        }),
        { concurrency: "unbounded", discard: true },
      )
    const when = UndefinedOr.map(transitionOfName(node.exit, name), (t) => t.when)
    if (when === "beforeChildren") return Effect.andThen(own, kidsFrom(NO_DELAY))
    if (when === "afterChildren") return Effect.andThen(kidsFrom(NO_DELAY), own)
    return Effect.all([own, kidsFrom(delay)], { concurrency: "unbounded", discard: true })
  }

  /**
   * One element's own exit on its retained node, `delay` seconds in (#290): a Retarget's legs (#277),
   * on the exit's own transition, else the element's, its positional keys snapping under reduced
   * motion (ADR-0029) unless it opts out. Nothing to run for an empty one.
   */
  const exitOf = (rec: PresenceRecord, exit: CorePresenceRecord.PresenceExit, delay: DelayOf, only?: string): Effect.Effect<unknown, never, WardicServices.WardicServices> => {
    const to = exit.values
    if (isEmpty(to)) return Effect.void
    const { from, stops, commitFrame, velocities, el } = preparedOf(rec, exit)
    // Its keys start with the velocity their frames gave them (#464, Motion's): 0 for one at rest.
    const moving = RetargetLegs.velocitiesOf(UndefinedOr.match(rec.velocities, { onUndefined: () => NO_VELOCITIES, onDefined: (of) => of() }))
    // A list's exit by name (#297): each name's keys on its own transition, at its own delay; one
    // name's alone when its `when` orders it (#297's PR 2).
    // The leaver's own, under its nearest WardicConfig (#434), else the presence's.
    const reduce = UndefinedOr.match(rec.reducedMotion, { onUndefined: reducedMotion, onDefined: (own) => own() })
    // Skipped (#468): every key lands at its end on the first tick, and the element leaves then.
    const skipped = UndefinedOr.match(rec.skipAnimations, { onUndefined: constFalse, onDefined: (own) => own() })
    // Measured pairs (#430): an exit from `auto` to 0 measures both ends, as a Retarget does, unless
    // reduced motion snaps them or the exit is skipped.
    const measured = Bool.match(Bool.or(reduce, skipped), { onTrue: constUndefined, onFalse: () => exitMeasuredOf(el, from, to, stops, exitMeasuredFailed) })
    const legs = UndefinedOr.match(exit.groups, {
      onUndefined: () => RetargetLegs.legsOf(from, to, RetargetLegs.delayedBy(exit.transition, delay(singleNameOf(exit.name))), reduce, skipped, positionalKeys, defaultTransition, moving, undefined, stops, measured),
      onDefined: (groups) =>
        Arr.flatMap(
          Arr.filter(groups, (group) => Bool.or(Predicate.isUndefined(only), group.name === only)),
          (group: CorePresenceRecord.ExitGroup) => RetargetLegs.legsOf(from, group.values, RetargetLegs.delayedBy(group.transition, delay(group.name)), reduce, skipped, positionalKeys, defaultTransition, moving, undefined, stops, measured),
        ),
    })
    const runAll = (some: ReadonlyArray<RetargetLegs.Leg>) => Effect.all(Arr.map(some, (leg) => exitRunOf(leg, el, commitFrame, velocities, rec.discretePairs)), { concurrency: "unbounded", discard: true })
    // Under reduced motion, its Positional keys hold where they are, and land as its other keys land
    // (#1108, ADR-0029 *Amendment (#1108)*): asked only under it. A list's names hold theirs together,
    // decided over all its names, and land them once the last name's other legs have.
    let holding: Holding | undefined
    if (reduce) {
      holding = holdingOf(exit, () =>
        UndefinedOr.match(exit.groups, {
          onUndefined: () => legs,
          onDefined: (groups) => Arr.flatMap(groups, (group) => RetargetLegs.legsOf(from, group.values, group.transition, reduce, skipped, positionalKeys, defaultTransition, moving, undefined, stops, measured)),
        }))
    }
    if (Predicate.isUndefined(holding)) return runAll(legs)
    const held = holding
    // Held, its keys stand still: a child back under its key starts them at rest.
    Arr.forEach(Arr.filter(legs, RetargetLegs.isHeld), (snap) => {
      held.held.push(snap)
      Arr.forEach(snap.keys, (key) => {
        velocities[key] = 0
      })
    })
    return Effect.andThen(runAll(Arr.filter(legs, isMovingLeg)), Effect.sync(() => landWhenLast(held, commitFrame)))
  }

  // Each exit's held snaps under reduced motion (#1108), decided once though a list's names run its keys
  // apart: `false` for one that holds none.
  const holdings = new WeakMap<CorePresenceRecord.PresenceExit, Holding | false>()

  /** `exit`'s held snaps, where under reduced motion it holds some beside keys that move: decided over `whole`, its every leg. */
  const holdingOf = (exit: CorePresenceRecord.PresenceExit, whole: () => ReadonlyArray<RetargetLegs.Leg>): Holding | undefined => {
    const known = holdings.get(exit)
    if (known === false) return undefined
    if (Predicate.isNotUndefined(known)) return known
    if (Predicate.isUndefined(RetargetLegs.heldOnLeave(whole()))) {
      holdings.set(exit, false)
      return undefined
    }
    const made: Holding = { held: [], left: UndefinedOr.match(exit.groups, { onUndefined: () => 1, onDefined: (groups) => groups.length }) }
    holdings.set(exit, made)
    return made
  }

  // Each exit's start, made once though a list's names run its keys apart (#297's PR 2).
  const prepared = new WeakMap<CorePresenceRecord.PresenceExit, PreparedExit>()

  /** An element's exit made ready to run: where it starts, and what each frame commits. */
  const preparedOf = (rec: PresenceRecord, exit: CorePresenceRecord.PresenceExit): PreparedExit => {
    const known = prepared.get(exit)
    if (Predicate.isNotUndefined(known)) return known
    const el = rec.subject
    const to = exit.values
    // Seeded from the element's last snapshot, so its exit departs continuously. A key it never
    // animated starts from its Base value's start links (ADR-0022), else at its target.
    const snapshot = rec.snapshot.current
    const startOf = (key: string, target: number | string): number | string =>
      UndefinedOr.match(UndefinedOr.match(rec.startOf, { onUndefined: constUndefined, onDefined: (of) => of(key, target) }), {
        onUndefined: () => target,
        onDefined: identity,
      })
    const seeded: Values.Values = {
      ...snapshot,
      ...Rec.map(Rec.filter(to, (_, key) => Predicate.isUndefined(snapshot[key])), (target, key) => startOf(key, target)),
    }
    // Its Keyframes (#429) start at their first stop, a `null` one where the key is.
    const { from, stops } = UndefinedOr.match(exit.keyframes, {
      onUndefined: () => ({ from: seeded, stops: undefined }),
      onDefined: (keyframes) => RetargetLegs.keyframesFrom(seeded, to, keyframes),
    })
    // The merged latest value-map, so each committed frame carries every key.
    const latest: Values.Values = { ...from }
    // What the exit has drawn, for the projection (ADR-0010 *Amendment (#181)*): the twins handed back
    // follow it. Its last snapshot until the first frame commits.
    const drawn: Values.Values = { ...from }
    UndefinedOr.map(exitValues.get(el), (unregister) => unregister())
    exitValues.set(el, projection.registerValues(el, () => drawn))
    // And how fast each key moves (#286): a child back under its key starts with it.
    const velocities: Record<string, number> = {}
    draws.set(el, { values: drawn, velocities })
    const commitFrame: FrameLoop.Sink<Frame.Frame<Values.Values>> = (frame) => {
      Object.assign(latest, frame.value)
      commitValues(el, latest)
      Object.assign(drawn, latest)
      return undefined
    }
    const made: PreparedExit = { el, from, stops, commitFrame, velocities }
    prepared.set(exit, made)
    return made
  }

  // The children present at the last change, and where each was, to retain one as it leaves.
  let previous: ReadonlyArray<Placed> = []
  // The children as the last change left them (#486): those on the page, the leavers among them.
  let rendered: ReadonlyArray<Element> = []

  // Teardown: interrupt every in-flight exit + remove retained nodes, the twins they handed back
  // dropped with them (no leaks). Every child running its own exit is in `pending`.
  const teardown = (): void => {
    debug("teardown", { inflight: exiting.size, retained: pending.size })
    // A held child never goes on the page, nor do its wards start (#277): with none held, the exits
    // ended below release nothing, so the binding isn't rendered again as it's disposed.
    held = []
    starts.clear()
    // The hooks still waiting go with it, told nothing left (#277's PR 5b).
    Arr.forEach(Arr.fromIterable(watches), (watch) => watch.gone())
    watches.clear()
    // Each retained child, a leave waiting for its task's end (#482) among them.
    Arr.forEach(Arr.fromIterable(new Set([...pending.keys(), ...exiting.keys()])), (el) => interruptExit(el))
    // A crossfading leaver is the projection's, not in `pending`: its exit ends here too, uncompleted (#257).
    Arr.forEach(Arr.fromIterable(leaving), (el) => leaveEnds(el, false))
  }

  /** Whether a hook inside `el` holds it as it leaves (#277's PR 5b). */
  const holdsIn = (el: Element): boolean => Arr.some(watchesIn(el), (watch) => watch.holds)

  /** A record whose element is off the page, dropped; a leaver's is put back first, so it stays. */
  const dropDetached = (el: Element): void => {
    if (el.isConnected) return
    registry.delete(el)
  }

  /** Pop a leaver `popLayout` measured. */
  const popOut = (el: Element): void => {
    const box = pops.get(el)
    if (Predicate.isUndefined(box)) return
    pin(box)
    // Where it was seen, through the page's scroll at this change: a router's to the top (#480).
    projection.keepSeen(box.el, (by) => movePin(box, by))
    popped = true
  }

  /**
   * Measure each child leaving in this change that stays to exit, before the change is applied (#277):
   * a plain one too, with something inside it to wait for (#392).
   */
  const measureLeavers = (resolved: unknown): void => {
    const kept = new Set(elementsOf(resolved))
    // Its anchors now (#442).
    const anchors: PopAnchors = {
      x: UndefinedOr.match(UndefinedOr.map(options.anchorX, (read) => read()), { onUndefined: (): PopAnchors["x"] => "left", onDefined: identity }),
      y: UndefinedOr.match(UndefinedOr.map(options.anchorY, (read) => read()), { onUndefined: (): PopAnchors["y"] => "top", onDefined: identity }),
    }
    Arr.forEach(previous, (placed) => {
      if (kept.has(placed.el)) return
      if (Bool.not(retains(placed.el))) return
      // At the snapshot's gaps when a binding took one (#840): a `bottom` or `right` gap is from the containing block's far edge as it was then, as Motion's `getSnapshotBeforeUpdate`'s.
      UndefinedOr.map(popBoxOf(placed.el, anchors, ahead.get(placed.el)), (box) => pops.set(placed.el, box))
    })
  }

  /** `children` measured where they are now, for the next change's leavers ({@link PresenceController.snapshot}). */
  const snapshot = (children: ReadonlyArray<Element>): void => {
    // #840: Foldkit's binding, whose delivery comes a microtask after the patch; Solid's resolves a change before the DOM moves and never calls it.
    ahead.clear()
    Arr.forEach(children, (el) => UndefinedOr.map(gapsNowOf(el), (gaps) => ahead.set(el, gaps)))
  }

  /** Put a retained child back where it was, if a framework took it out. */
  const putBack = (placed: Placed): void => {
    if (placed.el.parentNode !== null) return
    UndefinedOr.map(placed.parent, (parent) => reinsert(placed.el, parent, placed.next))
  }

  /**
   * Every leaver at its place in `order` (#675), walking it with a cursor: a child that stays is where
   * its framework put it, and each leaver goes right after the element before it in the order, this
   * change's as they leave, an earlier change's moved there. A framework moves its own nodes around a
   * leaver it doesn't know of: Solid's swap of `[a, c]` puts `c` before `a`'s next sibling, the leaver
   * between them. So each change places them all again, as Motion's presence renders every exiting child
   * at its place.
   */
  const placeLeavers = (order: ReadonlyArray<Element>, kept: ReadonlySet<Element>, gone: ReadonlyMap<Element, Placed>): void => {
    const anchor = anchorOf(order, gone)
    Arr.reduce<Element, Element | undefined>(order, undefined, (cursor, el) => {
      UndefinedOr.match(gone.get(el), {
        onDefined: (placed) => left(placed, backPlaceOf(placed, cursor, anchor)),
        onUndefined: () => {
          if (Bool.not(kept.has(el))) moveBack(el, cursor, anchor)
        },
      })
      return Bool.match(el.isConnected, { onTrue: () => el, onFalse: () => cursor })
    })
  }

  /**
   * Where the presence's children start, for the leavers no element precedes in the order (#675): the
   * first element of the order on the page as the walk starts, a child that stays or an earlier
   * change's leaver. With none, where they ended: the node after one of them at its last place, still on
   * the page. Solid empties a list beside a sibling around its leavers, its own nodes gone, and that's
   * the sibling. With neither, `undefined`: nothing of theirs is left, as when Solid clears the parent.
   */
  const anchorOf = (order: ReadonlyArray<Element>, gone: ReadonlyMap<Element, Placed>): ChildNode | undefined =>
    Option.getOrUndefined(Option.orElse(Arr.findFirst(order, isOnPage), () => Arr.findFirst(Arr.map(order, (el) => lastNextOf(el, gone)), isOnPage)))

  /** The node after a child at its last place: as the last change left it, or, an earlier leaver, as it left. */
  const lastNextOf = (el: Element, gone: ReadonlyMap<Element, Placed>): ChildNode | undefined =>
    UndefinedOr.map(UndefinedOr.match(gone.get(el), { onDefined: identity, onUndefined: () => places.get(el) }), (placed) => placed.next)

  /** A leaver from an earlier change, still retained, moved to its place in the walk (#675) unless it's there already. */
  const moveBack = (el: Element, cursor: Element | undefined, anchor: ChildNode | undefined): void => {
    if (isInPlace(el, cursor, anchor)) return
    UndefinedOr.map(places.get(el), (placed) => {
      const back = backPlaceOf(placed, cursor, anchor)
      UndefinedOr.map(back.parent, (parent) => reinsert(el, parent, back.next))
      moved = true
    })
  }

  /** A child that left: retained at `back` (#486), and exiting, unless it's leaving already. */
  const left = (placed: Placed, back: Placed): void => {
    const el = placed.el
    const rec = registry.get(el)
    // The presence hooks inside it (#277's PR 5b): told it left; `usePresence`'s hold it until released.
    const inside = watchesIn(el)
    const holds = Arr.filter(inside, (watch) => watch.holds).length
    // A plain child (not a Wardic element) with nothing inside it to wait for, no Wardic element
    // (an exit to run, a twin to hand back) and no hook holding it, is gone at once (#257, #392).
    if (Bool.and(Predicate.isUndefined(rec), holds === 0)) {
      if (Bool.not(registersWithin(el))) {
        if (Bool.not(leaving.has(el))) {
          leaveStarts(el)
          tellLeave(el, inside, false)
          leaveEnds(el, true)
        }
        return
      }
    }
    if (Bool.or(exiting.has(el), pending.has(el))) return
    leaveStarts(el)
    // Inert while it leaves (#1109): it's removed once its exit lands, a turned leave on a fresh element.
    if (inertNow()) el.toggleAttribute("inert", true)
    // RE-INSERT: Solid's branch disposal may have already removed the node. Put it back, so the
    // parent-driven exit has a mounted node to animate: at `back`, moved there if Solid left it in.
    UndefinedOr.map(back.parent, (parent) => reinsert(el, parent, back.next))
    places.set(el, placedOf(el))
    // `popLayout` (#277): out of the flow where it was, so the children after it take their places.
    popOut(el)
    // A twin it is or holds left with none to take it over yet (ADR-0010 *Amendment (#482)*): its
    // partner may arrive later in this update, as Solid runs a presence before the children it mounts.
    // So it's decided at the task's end, before a frame, and stays on the page till then, an exit-less
    // one too, as Motion keeps its relegated leaver until `postRender`.
    if (projection.awaitsTwin(el)) {
      // Keyed, it's what a child back under its key in this update takes over from (#286), meanwhile too.
      UndefinedOr.map(keyOf(el), (key) => keyedLeavers.set(key, el))
      decideAtTaskEnd(el, () => decideLeave(el, rec, inside, holds))
      return
    }
    decideLeave(el, rec, inside, holds)
  }

  /** A leave decided at the task's end (#482): kept as `exiting`, so a re-entry or the teardown interrupts it. */
  const decideAtTaskEnd = (el: Element, decide: () => void): void => {
    const fiber = runtime.runFork(
      Microtask.next.pipe(
        Effect.andThen(
          Effect.sync(() => {
            exiting.delete(el)
            decide()
          }),
        ),
      ),
    )
    exiting.set(el, fiber)
  }

  /** What a retained leaver does: crossfade onto its twin, or run its exit, or hand back the twins inside it. */
  const decideLeave = (el: Element, rec: PresenceRecord | undefined, inside: ReadonlyArray<PresenceWatch>, holds: number): void => {
    // A plain child (#392): retained, as Motion's presence child, until the exits inside it, the
    // handovers of its twins and the hooks holding it (#277's PR 5b) have all ended.
    if (Predicate.isUndefined(rec)) {
      leave(el, undefined, customNow(), inside, holds)
      return
    }
    // Shared-element crossfade (ADR-0010): if the projection has a live twin (Lead) to crossfade
    // toward, defer to it — it drives the retained node as a leaving Follower and calls onDone
    // (-> finishExit) on the lead's settle. Otherwise run the normal exit animation. A crossfading
    // child goes with its handover: the hooks inside it are told, but don't hold it.
    const crossfaded = projection.handleLeave(el, () => finishExit(el))
    if (crossfaded) {
      debug("leave: crossfade (deferred to projection)")
      tellLeave(el, inside, false)
      // A keyed one is what a child back under its key takes over from (#286), its Follower ended.
      UndefinedOr.map(keyOf(el), (key) => {
        keyedLeavers.set(key, el)
        crossfades.add(el)
      })
      return
    }
    // Its exit, resolved now (#277): with the presence's `custom` when it has one, else the child's last.
    leave(el, rec, customNow(), inside, holds)
  }

  /**
   * The presence hooks by each element they're inside, their own included: built once a change, as a
   * leaver's are first asked for, and again once a hook is added (#665, Q46). A hook dropped since is
   * left out as they're read.
   */
  // A scan of every hook for each leaver cost a change 12 ms at 1,000 Batch members, half of them leaving,
  // and 123 ms at 4,000 (against 1.1 and 2.8 with no presence).
  let watchesWithin: Map<Element, Array<PresenceWatch>> | undefined

  /** `watch` under `at` and each element `at` is inside, up the shadow-including tree: a shadow root's host too (#1172). */
  const indexUp = (index: Map<Element, Array<PresenceWatch>>, at: Element | null, watch: PresenceWatch): void => {
    if (Predicate.isNull(at)) return
    const known = index.get(at)
    if (Predicate.isUndefined(known)) index.set(at, [watch])
    if (Predicate.isNotUndefined(known)) known.push(watch)
    indexUp(index, shadowIncludingParentOf(at), watch)
  }

  /** The presence hooks inside `el` (#277's PR 5b): those whose element it holds, in the order they were added. */
  const watchesIn = (el: Element): ReadonlyArray<PresenceWatch> => {
    if (Predicate.isUndefined(watchesWithin)) {
      const index = new Map<Element, Array<PresenceWatch>>()
      Iter.forEach(watches, (watch) => UndefinedOr.map(watch.subject(), (at) => indexUp(index, at, watch)))
      watchesWithin = index
    }
    return Arr.filter(UndefinedOr.match(watchesWithin.get(el), { onUndefined: (): ReadonlyArray<PresenceWatch> => [], onDefined: identity }), (watch) => watches.has(watch))
  }

  /**
   * Tell the hooks inside a leaving child it left (#277's PR 5b), with the presence's `custom`. With
   * `counted`, each that holds it is one of its parts, ended by its release (once). A callback that
   * throws is reported, and lets the child go.
   */
  const tellLeave = (el: Element, inside: ReadonlyArray<PresenceWatch>, counted: boolean): void => {
    const custom = customNow()
    if (Bool.and(counted, inside.length > 0)) toldHooks.set(el, inside)
    Arr.forEach(inside, (watch) => {
      watches.delete(watch)
      let released = false
      // `release(false)`: its exit cut short, the child gone at once, uncompleted (#665, Q46).
      const release = (completed = true): void => {
        if (released) return
        released = true
        if (Bool.not(Bool.and(counted, watch.holds))) return
        if (Bool.and(Bool.not(completed), pending.has(el))) {
          interruptExit(el)
          return
        }
        partDone(el)
      }
      try {
        watch.leave(custom, release, () => holdLate(el, counted))
      } catch (defect) {
        runtime.runFork(Report.callbackFailed("wardic.presence: a usePresence callback failed", Cause.die(defect)))
        release()
      }
    })
  }

  /** A hook whose element left the page some other way, dropped (#277's PR 5b): not one a held child holds. */
  const dropDetachedWatch = (watch: PresenceWatch): void => {
    UndefinedOr.map(watch.subject(), (at) => {
      if (Bool.or(at.isConnected, isHeld(at))) return
      watches.delete(watch)
      watch.gone()
    })
  }

  // --- Keys (#286, ADR-0048) ------------------------------------------------

  /** An element's `key`, told as it was made: `undefined` for one with none, or not a Wardic element. */
  const keyOf = (el: Element): string | number | undefined => UndefinedOr.map(made.get(el), (m) => m.key)

  /**
   * Where a Wardic element is drawn: what its exit has drawn, if it's exiting, over its last values;
   * else its last values, at the velocities its own animation left them.
   */
  const drawnOf = (rec: PresenceRecord): Drawn =>
    UndefinedOr.match(draws.get(rec.subject), {
      onUndefined: (): Drawn => ({
        values: valuesDrawn(rec.snapshot.current),
        velocities: UndefinedOr.match(rec.velocities, { onUndefined: () => NO_VELOCITIES, onDefined: (of) => ({ ...of() }) }),
      }),
      onDefined: (drawn): Drawn => ({ values: valuesDrawn({ ...rec.snapshot.current, ...drawn.values }), velocities: { ...drawn.velocities } }),
    })

  /** The Wardic elements made under this presence inside `el`, in document order, but the twins (#181). */
  const madeWithin = (el: Element): ReadonlyArray<Element> =>
    Arr.filter(Arr.fromIterable(el.querySelectorAll("*")), (inner) =>
      UndefinedOr.match(made.get(inner), { onUndefined: constFalse, onDefined: (m) => Bool.not(m.twin) }))

  /**
   * The children entering in this change that take over from a leaver: one with the key of a child
   * exiting, or of one leaving in this change (Motion keeps an element whose key stays).
   */
  const findTakeovers = (resolved: unknown): void => {
    const onPage = new Set(Arr.map(previous, (placed) => placed.el))
    const now = elementsOf(resolved)
    const kept = new Set(now)
    // The keyed children leaving in this change, by key, over the ones exiting already.
    const byKey = new Map(keyedLeavers)
    Arr.forEach(previous, (placed) => {
      if (Bool.or(kept.has(placed.el), Bool.not(registry.has(placed.el)))) return
      UndefinedOr.map(keyOf(placed.el), (key) => byKey.set(key, placed.el))
    })
    if (byKey.size === 0) return
    Arr.forEach(now, (el) => {
      if (onPage.has(el)) return
      UndefinedOr.map(keyOf(el), (key) =>
        UndefinedOr.map(byKey.get(key), (leaver) => {
          if (leaver === el) return
          takeovers.set(el, leaver)
          if (Bool.not(leaverBoxes.has(leaver))) leaverBoxes.set(leaver, boxesOf(leaver))
        }))
    })
  }

  /** Where a leaver and the Wardic elements inside it paint now, in the Root frame: each one on the page. */
  const boxesOf = (leaver: Element): ReadonlyMap<Element, Box.Box> => {
    const boxes = new Map<Element, Box.Box>()
    Arr.forEach([leaver, ...Arr.map(partsOf(leaver), (part) => part.subject)], (el) =>
      Option.map(projection.rootBoxOf(el), (box) => boxes.set(el, box)))
    return boxes
  }

  /** The take-overs found, each done once: at the first of the child's wards' mounts, or the presence's next look. */
  const settleTakeovers = (): void => {
    if (takeovers.size === 0) return
    const due = Arr.fromIterable(takeovers)
    takeovers.clear()
    Arr.forEach(due, ([el, leaver]) => takeOver(el, leaver))
  }

  // Children taken over in the change they left in: they never start an exit.
  const takenOver = new WeakSet<Element>()

  /**
   * `el` takes over from `leaver`: each Wardic element in it starts where the one it pairs with in
   * the leaver is drawn, the child itself with the leaver, and those inside in document order when
   * the two have the same shape (as many, each pair the same tag). The leaver goes at once. An exiting
   * one's exit ends, uncompleted, as an interrupted one's does (Motion tells no completion for a key
   * back); one leaving in this change never starts its exit, nor are its hooks told it left.
   */
  const takeOver = (el: Element, leaver: Element): void => {
    const from = registry.get(leaver)
    // Gone since (its exit ended): the child enters as any other.
    if (Predicate.isUndefined(from)) return
    const before = partsOf(leaver)
    const after = madeWithin(el)
    // Each as drawn, and where it painted: a layout node moves from there (#286's PR 2).
    const boxes = UndefinedOr.match(leaverBoxes.get(leaver), { onUndefined: (): ReadonlyMap<Element, Box.Box> => NO_BOXES, onDefined: identity })
    leaverBoxes.delete(leaver)
    const seedOf = (rec: PresenceRecord): Drawn => ({ ...drawnOf(rec), box: boxes.get(rec.subject) })
    const paired = sameShape(Arr.map(before, (part) => part.subject), after)
    if (paired) Arr.forEach(Arr.zip(before, after), ([part, into]) => seeds.set(into, seedOf(part)))
    debug("leave: taken over", { parts: before.length, paired })
    // A twin crossfading out (Q8: D): its leaving Follower goes at once, uncompleted, and the new
    // node's handover fades on from where it had faded to, as Motion's same element would.
    if (crossfades.has(leaver)) {
      leaveEnds(leaver, false)
      seeds.set(el, { ...seedOf(from), fade: Option.getOrUndefined(projection.dropLeaver(leaver)) })
      return
    }
    seeds.set(el, seedOf(from))
    // Retained, or its leave waiting for its task's end (#482).
    if (Bool.or(pending.has(leaver), exiting.has(leaver))) {
      interruptExit(leaver)
      return
    }
    // Leaving in this change: it goes as Solid took it, its records and hooks with it.
    takenOver.add(leaver)
    pops.delete(leaver)
    Arr.forEach([from, ...before], (rec) => registry.delete(rec.subject))
    Arr.forEach(watchesIn(leaver), (watch) => {
      watches.delete(watch)
      watch.gone()
    })
  }

  const present = (current: unknown): void => {
    // Its hooks' elements may have moved since the last change: indexed again as they're asked for.
    watchesWithin = undefined
    const now = elementsOf(current)
    const kept = new Set(now)
    // A child entering pushes its siblings (#442): not on the page at the last change, the first one
    // included, so a presence mounting moves a `layout` element after it, as Motion's re-render does.
    const wasThere = new Set(Arr.map(previous, (placed) => placed.el))
    const entered = Arr.some(now, (el) => Bool.not(wasThere.has(el)))
    // The take-overs found as these children went on the page (#286), before any leaves: a child
    // taken over in the change it left in doesn't leave.
    if (takeovers.size > 0) {
      Arr.forEach(Arr.fromIterable(takeovers.keys()), (el) => {
        if (Bool.not(kept.has(el))) takeovers.delete(el)
      })
      settleTakeovers()
    }
    // The children that left go back in Motion's order (#486), and every leaver from an earlier change,
    // still exiting, keeps its place in it (#675), one a framework took out (a list emptied) too.
    const gone = new Map(Arr.map(Arr.filter(previous, (placed) => Bool.and(Bool.not(kept.has(placed.el)), Bool.not(takenOver.has(placed.el)))), (placed) => [placed.el, placed] as const))
    const before = Arr.filter(rendered, (el) => Bool.or(Bool.or(kept.has(el), gone.has(el)), Bool.and(Bool.or(el.isConnected, places.has(el)), Bool.not(takenOver.has(el)))))
    const listed = new Set(before)
    const order = orderOf(Arr.appendAll(before, Arr.filter(Arr.map(previous, (placed) => placed.el), (el) => Bool.not(listed.has(el)))), now)
    placeLeavers(order, kept, gone)
    rendered = Arr.filter(order, (el) => el.isConnected)
    // A child still exiting that the framework took out since (a list emptied) goes back too.
    Arr.forEach(Arr.fromIterable(places.values()), putBack)
    previous = Arr.map(now, placedOf)
    // Where its children are (#277's PR 5c): a parent presence finds it inside its leaving child by it.
    if (now.length > 0) anchor = parentElementOf(previous)
    // A record whose element left the page some other way (its own control flow, inside a child that
    // stays) is dropped (#290): nothing exits it, and nothing else would.
    Arr.forEach(Arr.fromIterable(registry.keys()), dropDetached)
    Arr.forEach(Arr.fromIterable(watches), dropDetachedWatch)
    // A popped leaver moved its siblings (#277), and so did a child entering (#442): a `layout` one
    // animates into the space, as Motion's presence re-renders its children then. A leaver moved to its
    // place (#675) moved itself and them.
    if (Bool.and(Bool.or(Bool.or(popped, entered), moved), affectsLayout())) projection.notify()
    popped = false
    moved = false
    // The wards inside the children held until now start, the children on the page (#277). Held
    // children go on together, so none is left held then. (A ward started while its child is held
    // would only wait again: the check saves its re-run.)
    if (Bool.and(starts.size > 0, held.length === 0)) startHeld()
  }

  /** The held wards' starts, each once. */
  const startHeld = (): void => {
    const ready = Arr.fromIterable(starts.values())
    starts.clear()
    Arr.forEach(ready, (start) => start())
  }

  /** The presence's `custom` now (#277): `undefined` without one. */
  const customNow = (): unknown => UndefinedOr.map(options.custom, (custom) => custom())

  /** The mode now: `"sync"` unless the prop says otherwise. */
  const modeNow = (): PresenceMode | undefined => UndefinedOr.map(options.mode, (mode) => mode())

  /** Whether the projection is told when its children move (#442, `presenceAffectsLayout`): unless the prop says `false`. */
  const affectsLayout = (): boolean => UndefinedOr.map(options.presenceAffectsLayout, (affects) => affects()) !== false

  /** Whether a leaving child is made inert (#1109, `inert`): only where the prop says `true`. */
  const inertNow = (): boolean => UndefinedOr.map(options.inert, (inert) => inert()) === true

  /**
   * Whether an entering child waits (#277): under `mode="wait"`, while a child exits, or one shown at
   * the last change is leaving now and stays to exit (a Wardic element, or a plain one with something
   * inside it to wait for, #392).
   */
  const waits = (kept: ReadonlySet<Element>): boolean =>
    Bool.or(
      leaving.size > 0,
      Arr.some(previous, (placed) => {
        if (kept.has(placed.el)) return false
        return retains(placed.el)
      }),
    )

  const shown = (resolved: unknown): unknown => {
    watchesWithin = undefined
    const mode = modeNow()
    // `popLayout` (#277): each child leaving in this change is measured where it is, before the change
    // moves it, as Motion's `getSnapshotBeforeUpdate`.
    if (mode === "popLayout") measureLeavers(resolved)
    // A binding's snapshot is one change's (#840): spent here, measured or not.
    ahead.clear()
    // A child back under the key of one leaving takes over from it (#286): found before the mode
    // decides what goes on the page, so `wait` doesn't hold it. Nothing is looked up with no key.
    if (keyed) findTakeovers(resolved)
    if (mode !== "wait") {
      held = []
      return resolved
    }
    const now = elementsOf(resolved)
    const kept = new Set(now)
    // Entering: not on the page at the last change.
    const onPage = new Set(Arr.map(previous, (placed) => placed.el))
    held = Bool.match(waits(kept), { onTrue: () => Arr.filter(now, (el) => Bool.and(Bool.not(onPage.has(el)), Bool.not(takeovers.has(el)))), onFalse: () => [] })
    if (held.length === 0) return resolved
    const holding = new Set<unknown>(held)
    return Arr.filter(Arr.ensure(resolved), (node) => Bool.not(holding.has(node)))
  }

  const leaveAll = (done: () => void): void => {
    onAllLeft = done
    present([])
    if (leaving.size === 0) allLeft()
  }

  return {
    context: ctx,
    shown,
    snapshot,
    leaveAll,
    anchor: () => anchor,
    mounted: () => {
      firstRender = false
    },
    present,
    teardown,
  }
}

/**
 * `propagate` (#277's PR 5c, ADR-0048, Motion's): a presence inside another's child registers with
 * that one as a hook that holds it. When the child leaves, every child of this presence leaves, and
 * the parent's child goes once they've all gone. Its own disposal comes first (Solid disposes the
 * leaving child before its presence hears of it), so its teardown waits a microtask for that word.
 * Without `propagate`, or a presence above, its teardown runs at its disposal, as before. Returns
 * what its disposal runs.
 */
export const propagateTo = (parent: PresenceContextValue | undefined, propagate: boolean, presence: PresenceController): (() => void) => {
  let torn = false
  const tear = (): void => {
    if (torn) return
    torn = true
    presence.teardown()
  }
  const watch = UndefinedOr.map(parent, (above) => above.watch)
  if (Bool.or(Bool.not(propagate), Predicate.isUndefined(watch))) return tear
  let disposed = false
  let leaving = false
  ;(watch as (watch: PresenceWatch) => void)({
    subject: presence.anchor,
    holds: true,
    leave: (_custom, release) => {
      leaving = true
      // Its own teardown first, then the parent's child let go, whose chain can reach the app's code (#983).
      presence.leaveAll(() => {
        tear()
        release()
      })
    },
    gone: () => {
      if (disposed) tear()
    },
  })
  return () => {
    disposed = true
    queueMicrotask(() => {
      if (Bool.not(leaving)) tear()
    })
  }
}

