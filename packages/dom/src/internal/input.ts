/**
 * `InputDomLive` — the browser realization of `InputSource`, mapping raw DOM
 * events onto the engine's environment-agnostic Like-event shapes
 * (`PointerLikeEvent`/`KeyboardLikeEvent`/`FocusLikeEvent`).
 *
 * Every accessor is an **Input feed** (#318), shared per target by core's `InputFeed.byTarget`
 * (CONTEXT.md's **Shared source** contract: one listener-set per element, ref-counted, with no
 * `PubSub` or fiber). A consumer attaching `hover` + `press` + `drag` to one element therefore
 * shares a single pointer listener-set, not three.
 *
 * `keyboard(target)` (ADR-0037) listens on the target's window, in the bubble phase, for
 * the keys at the target or inside it: there it runs after the page's own handlers (the
 * element's, and Solid's delegated ones on the document), so `handled` (`defaultPrevented`) says
 * whether one took the key, and a consumer can still `handle()` it (`preventDefault()`). Its events
 * reach their consumers inside the dispatch (ADR-0032), the targets a key passed through innermost
 * first (#439): one listener per window walks its path.
 * Keys are in core's names (`keyOf`), not the browser's.
 *
 * `pointer(target)` also carries every **Held pointer**'s events (ADR-0019): core's
 * `InputSource.heldPointer` adds a page-wide set (the target's window, capture phase) inside
 * the target's `pointerdown` dispatch and removes it at the pointer's release, so a
 * drag or a press keeps its pointer anywhere on the page. It is part of the element's
 * one shared lookup, so every subscriber to the element shares it too. No pointer
 * capture: capturing at the down would retarget a click on a child `<button>` to the
 * element, and it allows one capturer per pointer, which nested draggables (#29) would
 * fight over.
 *
 * `adoptPointer(target, raw)` (#431, **Drag controls**) hands a pointer that went down elsewhere,
 * a handle or a track, to `target`: its `PointerEvent` (a `pointerdown`, or any other with a button
 * pressed) is delivered on `adoptablePointer(target)` as an adopted down, inside the call, and held
 * from there as the target's own downs are. Only a target given Drag controls reads that feed (#507):
 * its adopted feed is one more listener in a shared lookup, not a DOM listener, and `pointer(target)`,
 * every other target's, subscribes none.
 *
 * A scroll moves a Held pointer (ADR-0019, *Amendment (Reorder)*): while one is held,
 * the target's scroll feed reports the scroll of each of its scrollable ancestors and
 * of its window, and `InputSource.heldPointer` turns each change into a move of the pointer
 * shifted by it. Two passive `scroll` listeners on the target's window come with the
 * hold and go at its release: one in the capture phase for element scrolls (they don't
 * bubble), one for the window's own. Nothing listens for scroll at rest. The feed also
 * keeps each held target's total shift, for the auto-scroller ({@link heldScrollShift}).
 *
 * Observability (CONTEXT.md observability convention): a consumer (a recognizer) carries the
 * subscribe span and log; the per-event mapping path is deliberately unlogged — it is the hot
 * path.
 */
import * as InputFeed from "@wardic/core/InputFeed"
import * as InputSource from "@wardic/core/InputSource"
import type * as Point from "@wardic/core/Point"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import { constTrue, constVoid, identity } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { composedContains, composedParentOf, isShadowRoot, retargeted, shadowRootsFrom } from "./composed.ts"
import { scrollersOf } from "./scrollers.ts"
import { requireGlobal } from "./require-global.ts"

/** DOM `pointer*` type → the engine's portable phase. */
const POINTER_TYPE: Record<string, InputSource.PointerLikeEvent["type"]> = {
  pointerdown: "down",
  pointermove: "move",
  pointerup: "up",
  pointercancel: "cancel",
  pointerenter: "enter",
  pointerleave: "leave",
}

const POINTER_EVENTS = Object.keys(POINTER_TYPE)

/**
 * The page-wide events while a pointer is held: its moves, release and cancel, and any
 * down, which ends a hold whose release was lost (ADR-0019, decision 7).
 */
const HELD_POINTER_EVENTS = ["pointermove", "pointerup", "pointercancel", "pointerdown"]

/** A `PointerEvent.pointerType` as core's pointer kind: the DOM's three, else `"other"`. */
// A **Pointer kind** (ADR-0036, *Amendment (#189)*). Built once, read per input event: `Match.value`
// would build its matcher again each event, 69 ns against 10 (#618, H1).
export const kindOf: (pointerType: string) => InputSource.PointerKind = /*#__PURE__*/ Match.type<string>().pipe(
  Match.when("mouse", (): InputSource.PointerKind => "mouse"),
  Match.when("pen", (): InputSource.PointerKind => "pen"),
  Match.when("touch", (): InputSource.PointerKind => "touch"),
  Match.orElse((): InputSource.PointerKind => "other"),
)

/**
 * A `PointerEvent.button` in core's names: 0 the main button, 1 the middle, 2 the secondary, -1 none, as
 * on a move, and the rest, back, forward, a pen's eraser, other.
 */
// ADR-0036, *Amendment (#189)*. Built once, as `kindOf` (#618, H1).
export const buttonOf: (button: number) => InputSource.PointerButton = /*#__PURE__*/ Match.type<number>().pipe(
  Match.when(0, (): InputSource.PointerButton => "main"),
  Match.when(1, (): InputSource.PointerButton => "middle"),
  Match.when(2, (): InputSource.PointerButton => "secondary"),
  Match.when(-1, (): InputSource.PointerButton => "none"),
  Match.orElse((): InputSource.PointerButton => "other"),
)

/** Where a pointer event landed, as its feed says: on the feed's target, or elsewhere. */
export type Where = "target" | "elsewhere"

/** A feed's answer as a {@link Where}: per input event, a statement. */
const whereOf = (onTarget: boolean): Where => {
  if (onTarget) return "target"
  return "elsewhere"
}

/**
 * A DOM `PointerEvent` as core's pointer event: at its point in the viewport, with no scroll counted
 * (`InputSource.heldPointer` counts it), and where it landed as its feed says: on the feed's target, or
 * elsewhere.
 */
// ADR-0036, *Amendment (#189)*; #257. `where`, not a trailing boolean (#618, F7).
export const toPointer = (type: InputSource.PointerLikeEvent["type"], ev: PointerEvent, where: Where = "target"): InputSource.PointerLikeEvent => ({
  type,
  pointerId: UndefinedOr.match(ev.pointerId as number | undefined, { onUndefined: () => 1, onDefined: identity }),
  x: ev.clientX,
  y: ev.clientY,
  pressed: ev.buttons !== 0,
  timeStamp: ev.timeStamp,
  kind: kindOf(ev.pointerType),
  button: buttonOf(ev.button),
  primary: ev.isPrimary,
  scroll: InputSource.NO_SCROLL,
  onTarget: where === "target",
  // The DOM's own event, for an app's gesture callback (#273).
  raw: ev,
})

/**
 * A {@link PointerFeed} of `types` on `target`: each DOM event emitted as its
 * Like-event with the DOM event as `raw`; the returned function removes the listeners.
 * `onTargetOf` says whether an event landed on the element the stream is for (#257): the
 * target's own feed's always do; the page-wide feed's say.
 */
const feedOf = (
  target: EventTarget,
  types: ReadonlyArray<string>,
  options?: AddEventListenerOptions,
  onTargetOf: (ev: Event) => boolean = constTrue,
): InputSource.PointerFeed =>
(emit) => {
  const listener = (ev: Event): void => emit(toPointer(UndefinedOr.getOrThrow(POINTER_TYPE[ev.type]), ev as PointerEvent, whereOf(onTargetOf(ev))), ev)
  Arr.forEach(types, (type) => target.addEventListener(type, listener, options))
  return () => Arr.forEach(types, (type) => target.removeEventListener(type, listener, options))
}

/**
 * Whether a page-wide event landed on `target` or inside it (#257, Motion's `isNodeOrChild`), as it's drawn: on the
 * window, an event from inside a shadow root has the root's host for its target, and slotted content isn't inside the
 * shadow root it's drawn in, so where `contains` says no, the event's composed path, which goes through open shadow
 * roots and the slots content is drawn in, says whether it passed through `target` (#1172).
 */
// Per held pointer event; the path's array only while the pointer is off the target, or in a web component.
const landedOn = (target: unknown) => (ev: Event): boolean => {
  if (Bool.not(Bool.and(isNode(target), isNode(ev.target)))) return false
  if ((target as Node).contains(ev.target as Node)) return true
  // By reference, and no closure built a held pointer's event: `Arr.contains`' structural equality would walk a DOM node.
  return ev.composedPath().includes(target as EventTarget)
}

/** Whether `value` is a DOM node (by `nodeType`, so an iframe's nodes count too). */
const isNode = (value: unknown): boolean => Predicate.isObjectOrArray(value) && Predicate.isNumber((value as { readonly nodeType?: unknown }).nodeType)

/** The window an element's page-wide events reach: its own document's (an iframe's element has its own), else the page's. */
const windowOf = (target: unknown): Window =>
  Option.getOrElse(
    Option.flatMap(
      Option.flatMap(asKey(target), (key) => Option.fromNullishOr((key as { readonly ownerDocument?: Document | null }).ownerDocument)),
      (doc) => Option.fromNullishOr(doc.defaultView),
    ),
    () => window,
  )

/** `target` as a WeakMap key: an object, not a primitive. */
const asKey = (target: unknown): Option.Option<object> => Option.liftPredicate(target, Predicate.isObjectOrArray)

/** Whether `target` is an element (by `nodeType`, so an iframe's elements count too). */
const isElement = (target: unknown): target is Element =>
  Predicate.isObjectOrArray(target) && (target as { readonly nodeType?: number }).nodeType === 1

/** Each target's adopted-down listeners (#431), while its pointer feed is subscribed: one map an Environment. */
type Adopters = WeakMap<object, Set<(event: InputSource.PointerLikeEvent, raw: unknown) => void>>

/** The downs adopted for `target` (#431): `heldPointer`'s `adopted` feed. */
const adoptedFeedOf = (adopters: Adopters, target: unknown): InputSource.PointerFeed => (emit) => {
  const key = asKey(target)
  if (Option.isNone(key)) return constVoid
  const listeners = Option.getOrElse(Option.fromUndefinedOr(adopters.get(key.value)), () => new Set<(event: InputSource.PointerLikeEvent, raw: unknown) => void>())
  listeners.add(emit)
  adopters.set(key.value, listeners)
  return () => {
    listeners.delete(emit)
    if (listeners.size === 0) adopters.delete(key.value)
  }
}

/** Whether `raw` is a `PointerEvent` with a button pressed: one a target can adopt (#431). */
const isPressedPointer = (raw: unknown): raw is PointerEvent =>
  Bool.and(Predicate.hasProperty(raw, "pointerId"), Predicate.hasProperty(raw, "buttons")) && (raw as PointerEvent).buttons !== 0

/**
 * Hand `raw` to `target`'s pointer feed as an adopted down (#431): at its viewport point, on the target
 * if it landed there. `undefined`, delivering nothing, for what isn't a pressed pointer's event.
 */
const adoptPointerIn = (adopters: Adopters) => (target: unknown, raw: unknown): Option.Option<InputSource.PointerLikeEvent> => {
  if (isPressedPointer(raw)) return Option.some(adopt(adopters, target, raw))
  return Option.none()
}

/** {@link adoptPointerIn} of a pressed pointer's event. */
const adopt = (adopters: Adopters, target: unknown, raw: PointerEvent): InputSource.PointerLikeEvent => {
  const down = toPointer("down", raw, whereOf(landedOn(target)(raw)))
  Option.match(Option.flatMap(asKey(target), (key) => Option.fromUndefinedOr(adopters.get(key))), {
    onNone: constVoid,
    onSome: (listeners) => Arr.forEach(Arr.fromIterable(listeners), (emit) => emit(down, raw)),
  })
  return { ...down, adopted: true }
}

const CAPTURE_PASSIVE: AddEventListenerOptions = { capture: true, passive: true }
const PASSIVE: AddEventListenerOptions = { passive: true }
const ZERO: Point.Point = { x: 0, y: 0 }

/** Each held target's scroll since its hold began, while it's held (Q1: one per hold). */
// Module state (#460, Q7): each held target's scroll since its hold began, held weakly by the target,
// which one Environment holds at a time; the auto-scroller reads it beside the input.
const heldShifts = new WeakMap<object, { x: number; y: number }>()

/**
 * The scroll since `target`'s current hold began, summed over its window and its
 * scrollable ancestors: a held drag's point minus this is the pointer's viewport
 * position. `{ x: 0, y: 0 }` when nothing is held on it.
 *
 * @internal for the auto-scroller.
 */
export const heldScrollShift = (target: unknown): Point.Point =>
  Option.getOrElse(Option.flatMap(asKey(target), (key) => Option.fromUndefinedOr(heldShifts.get(key))), () => ZERO)

/**
 * The {@link ScrollFeed} of a pointer target: its scrollable ancestors' scroll
 * (`scrollLeft`/`scrollTop`) and its window's (`scrollX`/`scrollY`), stopping at a
 * `position: fixed` element (no scroll outside it moves the target). On subscribe it
 * reports each one's current position, then listens on the target's window: a
 * capture-phase listener for element scrolls (only the tracked ancestors report) and
 * one for the window's own scroll (the document's scroll event reaches the capture
 * listener too, so only this one reports it).
 */
const scrollFeedOf = (target: unknown): InputSource.ScrollFeed => (emit) => {
  const win = windowOf(target)
  const doc = win.document
  const last = new Map<EventTarget, { x: number; y: number }>()
  const shift = { x: 0, y: 0 }
  const key = asKey(target)
  if (Option.isSome(key)) heldShifts.set(key.value, shift)
  const report = (source: EventTarget, x: number, y: number, timeStamp: number): void => {
    Option.match(Option.fromUndefinedOr(last.get(source)), {
      onNone: () => {
        last.set(source, { x, y })
      },
      onSome: (prev) => {
        shift.x += x - prev.x
        shift.y += y - prev.y
        prev.x = x
        prev.y = y
      },
    })
    emit(source, { x, y }, timeStamp)
  }
  // The positions at subscribe are the baselines (no event, so no time). Inside a
  // `position: fixed` element only the scrollers up to it move the target, and the
  // page doesn't.
  const scrollers = Option.match(Option.liftPredicate(target, isElement), {
    onNone: () => ({ ancestors: [], page: true }),
    onSome: scrollersOf,
  })
  Arr.forEach(scrollers.ancestors, (el) => report(el, el.scrollLeft, el.scrollTop, 0))
  if (scrollers.page) report(win, win.scrollX, win.scrollY, 0)
  const onElement = (ev: Event): void => {
    const el = ev.target as Element
    if (el === (doc as unknown) || !last.has(el)) return
    report(el, el.scrollLeft, el.scrollTop, ev.timeStamp)
  }
  const onWindow = (ev: Event): void => {
    if ((ev.target !== doc && ev.target !== win) || !last.has(win)) return
    report(win, win.scrollX, win.scrollY, ev.timeStamp)
  }
  // A scroller in a shadow root, as one slotted content is drawn in: its `scroll` isn't composed, so the window never
  // hears it, and it's heard on the scroller (#1172).
  const inShadowRoots = Arr.filter(scrollers.ancestors, (el) => el.getRootNode() !== doc)
  win.addEventListener("scroll", onElement, CAPTURE_PASSIVE)
  win.addEventListener("scroll", onWindow, PASSIVE)
  Arr.forEach(inShadowRoots, (el) => el.addEventListener("scroll", onElement, PASSIVE))
  return () => {
    win.removeEventListener("scroll", onElement, CAPTURE_PASSIVE)
    win.removeEventListener("scroll", onWindow, PASSIVE)
    Arr.forEach(inShadowRoots, (el) => el.removeEventListener("scroll", onElement, PASSIVE))
    if (Option.isSome(key) && heldShifts.get(key.value) === shift) heldShifts.delete(key.value)
  }
}

/**
 * Whether a focus shows (#273, Motion's `whileFocus`): its target matches `:focus-visible`, which a
 * keyboard's focus does and a pointer's click on most elements doesn't. A browser that doesn't know the
 * selector shows every focus, as Motion reads it.
 */
const focusVisible = (target: EventTarget | null): boolean => {
  if (Bool.not(Predicate.hasProperty(target, "matches"))) return true
  try {
    return (target as Element).matches(":focus-visible")
  } catch {
    return true
  }
}

/** A `KeyboardEvent.key` in core's names: the keys core acts on, else `"other"`. */
// ADR-0037. Built once, as `kindOf` (#618, H1).
export const keyOf: (key: string) => InputSource.Key = /*#__PURE__*/ Match.type<string>().pipe(
  Match.when(" ", (): InputSource.Key => "space"),
  Match.when("Enter", (): InputSource.Key => "enter"),
  Match.when("Escape", (): InputSource.Key => "escape"),
  Match.when("ArrowLeft", (): InputSource.Key => "left"),
  Match.when("ArrowRight", (): InputSource.Key => "right"),
  Match.when("ArrowUp", (): InputSource.Key => "up"),
  Match.when("ArrowDown", (): InputSource.Key => "down"),
  Match.when("Home", (): InputSource.Key => "home"),
  Match.when("End", (): InputSource.Key => "end"),
  Match.orElse((): InputSource.Key => "other"),
)

/** The `<input>` types that act on a key themselves (#427): every other type is typed into. */
const ACTING_INPUTS: ReadonlySet<string> = new Set(["button", "submit", "reset", "image", "checkbox", "radio", "color", "file", "range"])

/** Elements that act on Enter and Space themselves (#427): a button's click, a disclosure's toggle, a list's opening. */
const ACTING_ELEMENTS: ReadonlySet<string> = new Set(["BUTTON", "SUMMARY", "SELECT"])

/** What an element does with Enter and Space itself (#427), as a pair: an editable region types both. */
interface KeyActions {
  readonly enter: InputSource.KeyAction
  readonly space: InputSource.KeyAction
}
const TYPES_BOTH: KeyActions = { enter: "type", space: "type" }
const ACTS_ON_BOTH: KeyActions = { enter: "activate", space: "activate" }
/** A text field: Space is typed, Enter submits its form. */
const TEXT_FIELD: KeyActions = { enter: "activate", space: "type" }
/** A link: Enter follows it, Space scrolls the page. */
const LINK: KeyActions = { enter: "activate", space: "none" }
const ACTS_ON_NEITHER: KeyActions = { enter: "none", space: "none" }

/** What `el` does with Enter and Space itself (#427), from what it is. */
const keyActionsOf = (el: Element): KeyActions => {
  if (Bool.or((el as HTMLElement).isContentEditable === true, el.tagName === "TEXTAREA")) return TYPES_BOTH
  if (el.tagName === "INPUT") return Bool.match(ACTING_INPUTS.has((el as HTMLInputElement).type), { onTrue: () => ACTS_ON_BOTH, onFalse: () => TEXT_FIELD })
  if (ACTING_ELEMENTS.has(el.tagName)) return ACTS_ON_BOTH
  if (Bool.and(el.tagName === "A", el.hasAttribute("href"))) return LINK
  return ACTS_ON_NEITHER
}

/**
 * What a key's own target does with it (#427, core's `KeyAction`): Enter's and Space's, from the
 * element they came from; nothing for any other key, which no **Keyboard press** reads.
 */
// Per key event: statements, no matcher or Option built each time (#618, H1).
const keyActionOf = (key: InputSource.Key, at: EventTarget | null): InputSource.KeyAction => {
  if (Bool.and(key !== "enter", key !== "space")) return "none"
  if (isElement(at)) {
    const actions = keyActionsOf(at)
    if (key === "enter") return actions.enter
    return actions.space
  }
  return "none"
}

/** A key as the engine's portable event: core's key name, and the page's `preventDefault` as `handled`/`handle()`. */
const toKeyboard = (type: InputSource.KeyboardLikeEvent["type"], ev: KeyboardEvent, target: unknown): InputSource.KeyboardLikeEvent => {
  const key = keyOf(ev.key)
  const from = keyOriginOf(ev, target)
  return {
    type,
    key,
    repeat: ev.repeat,
    timeStamp: ev.timeStamp,
    fromTarget: from === target,
    handled: ev.defaultPrevented,
    handle: () => ev.preventDefault(),
    action: keyActionOf(key, from),
    raw: ev,
  }
}

/**
 * The element a key came from, as `target` reads it (#1172): heard on the window, a key from inside an open shadow root
 * has the root's host for its target, where a listener at `target` reads it from the root `target` is in. A key from
 * inside a shadow root `target` isn't in, such as its own as a host, is that root's host's; a closed root's, the host's.
 */
// Per key event: the path read only where the target has an open shadow root.
const keyOriginOf = (ev: Event, target: unknown): EventTarget | null => {
  const at = ev.target
  if (Bool.not(isElement(at))) return at
  if (Predicate.isNull((at as Element).shadowRoot)) return at
  const origin = originOf(ev)
  if (Bool.not(Bool.and(isNode(origin), isNode(target)))) return origin
  return retargeted(origin as Node, target as Node)
}

/** A `keydown` or `keyup` as the engine's portable phase. */
const keyTypeOf = (ev: Event): InputSource.KeyboardLikeEvent["type"] =>
  Bool.match(ev.type === "keydown", { onTrue: () => "down" as const, onFalse: () => "up" as const })

/**
 * A window's targets for one kind of event (#439, #460): each target's deliveries, and the one listener
 * that hands the events to them; and the shadow roots its targets are in, each listened to as well (#1172).
 */
interface PathWindow<E> {
  readonly targets: Map<EventTarget, Set<(ev: E) => void>>
  readonly listener: (ev: Event) => void
  /** Hands an event to the targets on `path`, innermost first. */
  readonly deliverPath: (ev: Event, path: ReadonlyArray<EventTarget>) => void
  readonly roots: Map<ShadowRoot, CountedListener>
}

/** A shadow root's listener for one kind of event (#1172), and how many of its window's targets are in the root. */
interface CountedListener {
  readonly listener: (ev: Event) => void
  count: number
}

/**
 * A kind of event a window hands to the targets on its path (#439, #460): its types, whether its
 * listener runs in the capture phase, and the windows listening for it.
 */
interface PathKind<E> {
  readonly types: ReadonlyArray<string>
  readonly capture: boolean
  readonly windows: WeakMap<Window, PathWindow<E>>
}

/** Keys (#439): in the bubble phase, so after the page's own handlers, where a key's `handle()` still counts. */
const KEYS: PathKind<KeyboardEvent> = { types: ["keydown", "keyup"], capture: false, windows: new WeakMap() }

/**
 * Focus changes (#460): `focusin` and `focusout`, which a target's own focus and blur and those inside
 * it both fire, in the capture phase, so no page handler stops them first. One listener a window
 * where each target added four of its own.
 */
const FOCUS: PathKind<FocusEvent> = { types: ["focusin", "focusout"], capture: true, windows: new WeakMap() }

/**
 * `win`'s targets for `kind`, its listener added with the first (#439): an event goes to the targets it
 * passed through innermost first, its path's order, as a pointer's down bubbles, so a press inside
 * marks a key in core's **Press claims** before its ancestors read it. A listener for each target would
 * run in the order the targets came.
 */
const pathWindowOf = <E>(kind: PathKind<E>, win: Window): PathWindow<E> =>
  UndefinedOr.match(kind.windows.get(win), {
    onDefined: identity,
    onUndefined: () => {
      const targets = new Map<EventTarget, Set<(ev: E) => void>>()
      const deliverPath = (ev: Event, path: ReadonlyArray<EventTarget>): void =>
        Arr.forEach(path, (node) =>
          UndefinedOr.map(targets.get(node), (deliveries) => Arr.forEach(Arr.fromIterable(deliveries), (deliver) => deliver(ev as E))),
        )
      const listener = (ev: Event): void => deliverPath(ev, ev.composedPath())
      Arr.forEach(kind.types, (type) => win.addEventListener(type, listener, kind.capture))
      const made: PathWindow<E> = { targets, listener, deliverPath, roots: new Map() }
      kind.windows.set(win, made)
      return made
    },
  })

/**
 * `delivery` handed `kind`'s events on `target`'s window that pass through `target` (#439, #460), until
 * the function returned stops it; the window's listener goes once no target there is left. Given `target`'s
 * `root`, for a kind whose events carry a `relatedTarget`, the shadow roots it's in are listened to too (#1172).
 */
const deliverAlong = <E>(kind: PathKind<E>, target: unknown, delivery: (ev: E) => void, root?: Node): (() => void) => {
  const win = windowOf(target)
  const path = pathWindowOf(kind, win)
  const el = target as EventTarget
  const deliveries = UndefinedOr.match(path.targets.get(el), {
    onDefined: identity,
    onUndefined: () => {
      const made = new Set<(ev: E) => void>()
      path.targets.set(el, made)
      return made
    },
  })
  deliveries.add(delivery)
  const leaveRoots = UndefinedOr.match(root, { onUndefined: () => constVoid, onDefined: (at) => listenInRoots(kind, path, at) })
  return (): void => {
    leaveRoots()
    deliveries.delete(delivery)
    if (deliveries.size === 0) path.targets.delete(el)
    if (path.targets.size > 0) return
    Arr.forEach(kind.types, (type) => win.removeEventListener(type, path.listener, kind.capture))
    kind.windows.delete(win)
  }
}

/**
 * A shadow root's listener (#1172): `handle` hears only an event whose path ends at `root`, one the window never heard,
 * so none is handed on twice. One whose path goes on past the root is the window's, or a root's further out.
 */
const endingAt = (root: ShadowRoot, handle: (ev: Event, path: ReadonlyArray<EventTarget>) => void) => (ev: Event): void => {
  const path = ev.composedPath()
  if (path[path.length - 1] !== root) return
  handle(ev, path)
}

/**
 * `path`'s targets hear `kind` in the shadow roots `root` is or is inside, too (#1172): an event between two elements
 * in one shadow root ends at the root, its `relatedTarget` turned into the host there as its target is, so the window
 * never hears it ({@link endingAt}). The function returned lets them go, once, each root's listener going with the last
 * target in it.
 */
const listenInRoots = <E>(kind: PathKind<E>, path: PathWindow<E>, root: Node): (() => void) => {
  // A target in its document: nothing more to hear.
  if (Bool.not(isShadowRoot(root))) return constVoid
  const roots = shadowRootsFrom(root, [])
  Arr.forEach(roots, (shadow) => {
    const known = path.roots.get(shadow)
    if (Predicate.isNotUndefined(known)) {
      known.count += 1
      return
    }
    const listener = endingAt(shadow, path.deliverPath)
    path.roots.set(shadow, { listener, count: 1 })
    Arr.forEach(kind.types, (type) => shadow.addEventListener(type, listener, kind.capture))
  })
  let left = false
  return (): void => {
    if (left) return
    left = true
    Arr.forEach(roots, (shadow) =>
      UndefinedOr.map(path.roots.get(shadow), (listening) => {
        listening.count -= 1
        if (listening.count > 0) return
        path.roots.delete(shadow)
        Arr.forEach(kind.types, (type) => shadow.removeEventListener(type, listening.listener, kind.capture))
      }))
  }
}

/**
 * The keys at `target` or inside it (ADR-0037): `keydown`/`keyup` on its window, in the bubble
 * phase, so after the page's own handlers, handed to the targets a key passed through innermost first
 * (#439). An **Input feed** (#318): each key reaches its consumer inside the dispatch (ADR-0032), where
 * its `handle()` still counts.
 */
const keyboardOf = (target: unknown): InputFeed.InputFeed<InputSource.KeyboardLikeEvent> => (emit) =>
  deliverAlong(KEYS, target, (ev) => emit(toKeyboard(keyTypeOf(ev), ev, target)))

/**
 * `target`'s focus and blur, as an **Input feed** (#318), and since #439 those inside it, with
 * `fromTarget: false`, so a **Keyboard press** that reached an ancestor from inside is cancelled when
 * focus leaves the element its key came from. Since #460 `focusin` and `focusout` on its window, handed
 * to the targets on their path ({@link FOCUS}): a target's own is the one whose path starts at it.
 * A focus that doesn't show is told again, shown, at the first key that makes the page show it, as the
 * browser shows a click's focus once a key is pressed: its keys are heard until then, or until focus moves,
 * from that focus, or from the feed's start where it's already there.
 */
// #1126: `:focus-visible` read again on a key, where it was read once, as the focus came.
const focusOf = (target: unknown): InputFeed.InputFeed<InputSource.FocusLikeEvent> => (emit) => {
  // What stops the keys heard for a focus on it or inside it that doesn't show yet: each stops once, so one
  // stopped already, or none at all, is a call that does nothing.
  let stopKeys: () => void = constVoid
  // Ended: a delivery a dispatch already had in hand tells nothing and hears no keys.
  let open = true
  const watchKeys = (focused: EventTarget | null): void => {
    stopKeys = keysUntilShown(focused, (key) => emit(shownByKey(key, focused, target)))
  }
  // Read once, for the shadow roots it's in (#1172) and for a focus already within it.
  const root = rootOf(target)
  const stop = deliverAlong(FOCUS, target, (ev) => {
    if (Bool.not(open)) return
    const event = toPathFocus(ev, target)
    // Its keys moved before it's told, so a listener that moves the focus again, or ends the feed, comes after.
    stopKeys()
    if (Bool.and(event.type === "focus", event.visible === false)) watchKeys(originOf(ev))
    emit(event)
  }, root)
  // A watch begun with the focus already there starts from it (`focusNow`), so its keys are heard from now.
  Option.map(
    Option.filter(focusedIn(target, root), (active) => Bool.not(focusVisible(active))),
    watchKeys,
  )
  return () => {
    open = false
    stopKeys()
    stop()
  }
}

/**
 * The keys at `focused`, whose focus the page doesn't show (#1126), each reading `:focus-visible` again: a
 * browser shows a click's focus once a key is pressed. `shown` is told at the first key that shows it, and
 * no key is heard after it; the function returned stops it sooner, as focus moves, and stops it once.
 */
const keysUntilShown = (focused: EventTarget | null, shown: (key: KeyboardEvent) => void): (() => void) => {
  let live = true
  const stopDelivery = deliverAlong(KEYS, focused, (key) => {
    // Stopped while a key's dispatch had it in hand: it hears nothing.
    if (Bool.not(live)) return
    if (Bool.not(focusVisible(focused))) return
    stop()
    shown(key)
  })
  // Once: `deliverAlong`'s stop, called again, could take out a later delivery at the same element.
  const stop = (): void => {
    if (Bool.not(live)) return
    live = false
    stopDelivery()
  }
  return stop
}

/** The element focus is on, `target` or one inside it, as its document tells it: `None` while focus is elsewhere. */
const focusedIn = (target: unknown, root: Node | undefined = rootOf(target)): Option.Option<Element> => {
  if (Bool.not(focusWithinFrom(target, root))) return Option.none()
  return Option.fromNullOr(deepActiveOf(windowOf(target).document))
}

/** `target`'s root node, its document or the shadow root it's in: `undefined` for a target that isn't a node. */
const rootOf = (target: unknown): Node | undefined => {
  if (Bool.not(isNode(target))) return undefined
  return (target as Node).getRootNode()
}

/** A focus the page came to show at `key` (#1126), told again as `target`'s: its own where it's on `target`. */
// No `raw`, as `focusNow`'s has none: only a blur's is handed on, by a Keyboard press it cancels.
const shownByKey = (key: KeyboardEvent, focused: EventTarget | null, target: unknown): InputSource.FocusLikeEvent => ({
  type: "focus",
  timeStamp: key.timeStamp,
  visible: true,
  fromTarget: focused === target,
})

/** The element a `focusin` or `focusout` is for: its path's first, which shadow roots don't hide as they do `ev.target`. */
const originOf = (ev: Event): EventTarget | null => UndefinedOr.match(ev.composedPath()[0], { onUndefined: () => ev.target, onDefined: identity })

/**
 * A `focusin` or `focusout` as `target`'s focus or blur (#460): its own when the event's path starts at
 * it, which shadow roots don't hide as they do `ev.target`, and shown as the element focus moved to or
 * from shows it. A blur says whether focus stays on `target` or inside it (#1110): its `relatedTarget`, where
 * focus goes, is one of them.
 */
const toPathFocus = (ev: FocusEvent, target: unknown): InputSource.FocusLikeEvent => {
  const origin = originOf(ev)
  return {
    type: Bool.match(ev.type === "focusin", { onTrue: (): InputSource.FocusLikeEvent["type"] => "focus", onFalse: () => "blur" }),
    timeStamp: ev.timeStamp,
    visible: focusVisible(origin),
    fromTarget: origin === target,
    raw: ev,
    staysWithin: staysWithin(ev, target),
  }
}

/**
 * Whether a `focusout` moves focus to `target` or inside it (#1110): its `relatedTarget` is one of them, as it's drawn,
 * so a move between two elements slotted into a shadow root inside `target` stays (#1172). False for a `focusin`.
 */
const staysWithin = (ev: FocusEvent, target: unknown): boolean => {
  if (ev.type !== "focusout") return false
  const to = ev.relatedTarget
  if (Bool.not(isNode(to))) return false
  if (Bool.not(isNode(target))) return false
  return composedContains(target as Node, to as Node)
}

/**
 * Whether focus is on `target` or inside it (#460, core's `InputSource.focusWithin`): the active element
 * of its root, its document or its shadow root, is it or inside it. A focus deeper in a shadow root
 * inside it shows there as that root's host. A shadow root names no active element while focus is outside
 * it, though focus on content slotted into `target` is drawn inside it (#1172): there, the page's focus is
 * looked for in the composed tree. A target that isn't a node has no focus.
 */
const focusWithin = (target: unknown): boolean => focusWithinFrom(target, rootOf(target))

/** {@link focusWithin}, its target's `root` read already: `undefined` for a target that isn't a node. */
const focusWithinFrom = (target: unknown, root: Node | undefined): boolean => {
  if (Predicate.isUndefined(root)) return false
  const active = (root as Partial<DocumentOrShadowRoot>).activeElement
  if (Predicate.isUndefined(active)) return false
  if (Predicate.isNull(active)) return drawnFocusIn(target as Node)
  return (target as Node).contains(active)
}

/** Whether the page's focus, as deep as its shadow roots go, is drawn in `target`: on content slotted into it, say (#1172). */
const drawnFocusIn = (target: Node): boolean => {
  const active = deepActiveOf(windowOf(target).document)
  if (Predicate.isNull(active)) return false
  return composedContains(target, active)
}

/**
 * The focus on `target` now, or inside it, as its focus feed would tell it (core's `InputSource.focusNow`):
 * shown as the element focus is on shows it, the target's own when it's that element. `None` while focus
 * is neither on it nor inside it.
 */
// Probe: hooks-first, the Reorder round's RF4. As `focusAmongOf` tells a member a focus already within it.
const focusNow = (target: unknown): Option.Option<InputSource.FocusLikeEvent> =>
  Option.map(focusedIn(target), (active): InputSource.FocusLikeEvent => ({
    type: "focus",
    timeStamp: windowOf(target).performance.now(),
    visible: focusVisible(active),
    fromTarget: active === target,
  }))

// --- Feeds over many targets (#665's PR 5, Q56): a Batch's members, from one listener set ------------

/**
 * The pointer events a feed over many targets hears, at its window in the bubble phase: after the page's
 * handlers and each element's own listeners, so a press inside a member has marked its **Press claim**
 * by then (#439). No `pointermove`: a held pointer's moves come through its page-wide feed, and a move
 * that isn't held changes no hover or press.
 */
const AMONG_POINTER: ReadonlyArray<string> = ["pointerover", "pointerout", "pointerdown", "pointerup", "pointercancel"]

/** Those of {@link AMONG_POINTER} with a `relatedTarget`: one between two elements in a shadow root ends at the root (#1172). */
const AMONG_CROSSINGS: ReadonlyArray<string> = ["pointerover", "pointerout"]

/** What names the member a node is, `Option.none()` for none: core's `pointerAmong`'s and `focusAmong`'s. */
type MemberOf = (node: unknown) => Option.Option<unknown>

/** The members `node` is or is inside, innermost first, as `memberOf` names them: for a node with no path, a `relatedTarget`. */
// Per pointer event over the page (#665).
const membersFrom = (node: EventTarget | null, memberOf: MemberOf): ReadonlyArray<unknown> => {
  const found: Array<unknown> = []
  if (isElement(node)) membersUp(node, memberOf, found)
  return found
}

/**
 * `at`'s member, then its ancestors', up the composed tree, the tree as it's drawn, into `found`: a recursion as deep
 * as the node. Slotted content is a member's that its slot is inside, as its event's path says (#1172).
 */
const membersUp = (at: Element, memberOf: MemberOf, found: Array<unknown>): void => {
  Option.map(memberOf(at), (member) => found.push(member))
  const parent = composedParentOf(at)
  if (Predicate.isNotNull(parent)) membersUp(parent, memberOf, found)
}

/** The members on `path`, an event's composed path, innermost first: a member in a shadow root counts. */
const membersAlong = (path: ReadonlyArray<EventTarget>, memberOf: MemberOf): ReadonlyArray<unknown> => {
  const found: Array<unknown> = []
  Arr.forEach(path, (node) => {
    Option.map(memberOf(node), (member) => found.push(member))
  })
  return found
}

/** A feed over many targets' listeners in shadow roots (#1172): {@link amongRootsOf}'s. */
interface AmongRoots {
  /** Listens in the shadow roots on `path`, an event's composed path, that it doesn't already. */
  readonly listenAlong: (path: ReadonlyArray<EventTarget>) => void
  /** Listens in the shadow roots `el` is in. */
  readonly listenAround: (el: Element) => void
  readonly stop: () => void
}

/**
 * A feed over many targets' shadow roots (#1172): an event between two elements in one shadow root ends at the root,
 * its `relatedTarget` turned into the host there as its target is, so the window never hears it. A feed over many
 * targets has no one target whose root it can read, so it listens in each shadow root an event it heard passed
 * through, as focus or a pointer coming into a web component does, handing `handle` the events whose path ends at the
 * root ({@link endingAt}): those the window didn't hear. A root whose host has left the page is let go as the next
 * root is found, and the rest as the feed ends.
 */
const amongRootsOf = (types: ReadonlyArray<string>, options: AddEventListenerOptions | boolean, handle: (ev: Event) => void): AmongRoots => {
  const roots = new Map<ShadowRoot, (ev: Event) => void>()
  const unlisten = (root: ShadowRoot, listener: (ev: Event) => void): void => Arr.forEach(types, (type) => root.removeEventListener(type, listener, options))
  const listenIn = (root: ShadowRoot): void => {
    if (roots.has(root)) return
    // The roots of components gone since, let go: as many as were found while they were on the page.
    Iter.forEach(roots, ([known, listener]) => {
      if (known.host.isConnected) return
      unlisten(known, listener)
      roots.delete(known)
    })
    const listener = endingAt(root, handle)
    roots.set(root, listener)
    Arr.forEach(types, (type) => root.addEventListener(type, listener, options))
  }
  // Per event the window hears: one `nodeType` read a node of its path.
  const listenAt = (node: EventTarget): void => {
    if (isShadowRoot(node as Node)) listenIn(node as ShadowRoot)
  }
  return {
    listenAlong: (path) => Arr.forEach(path, listenAt),
    listenAround: (el) => Arr.forEach(shadowRootsFrom(el.getRootNode(), []), listenIn),
    stop: () => {
      Iter.forEach(roots, ([root, listener]) => unlisten(root, listener))
      roots.clear()
    },
  }
}

/** A member's held pointer, while one pressed on it is held: how its events reach it, and what stops it. */
interface HeldMember {
  toTarget: ((event: InputSource.PointerLikeEvent, raw: unknown) => void) | undefined
  readonly pointers: Set<number>
  stop: () => void
}

/**
 * The pointer events over `memberOf`'s members, each told with its member (core's `pointerAmong`): their
 * enters and leaves, from `pointerover` and `pointerout` (a member's from where the pointer was, outside
 * it; nested members each once, enters outermost first and leaves innermost first, as the DOM's
 * `pointerenter` and `pointerleave`), the downs, releases and cancels over each, and once one goes down on
 * a member, that pointer's events wherever they land, through core's `heldPointer`, made for the member
 * at the down and let go once nothing it pressed is held.
 */
// The page's window: a member in an iframe's document is heard by none (a feed over many targets has no one
// target whose window to take, as each per-target feed does).
const pointerAmongOf = (memberOf: MemberOf): InputFeed.InputFeed<InputSource.TargetEvent<InputSource.PointerLikeEvent>> => (emit) => {
  const win = window
  const held = new Map<unknown, HeldMember>()
  /** `member`'s event: through its held pointer while it has one, else told at once. */
  const deliver = (member: unknown, event: InputSource.PointerLikeEvent, raw: unknown): void => {
    const holding = held.get(member)
    if (Predicate.isUndefined(holding)) return emit({ target: member, event })
    const toTarget = holding.toTarget
    if (Predicate.isUndefined(toTarget)) return emit({ target: member, event })
    toTarget(event, raw)
  }
  /** `member`'s held pointer, made for a down on it. */
  const holdOn = (member: unknown): HeldMember => {
    const known = held.get(member)
    if (Predicate.isNotUndefined(known)) return known
    const made: HeldMember = { toTarget: undefined, pointers: new Set(), stop: constVoid }
    held.set(member, made)
    made.stop = InputSource.heldPointer({
      target: (toTarget) => {
        made.toTarget = toTarget
        return () => {
          made.toTarget = undefined
        }
      },
      global: feedOf(windowOf(member), HELD_POINTER_EVENTS, CAPTURE_PASSIVE, landedOn(member)),
      scroll: scrollFeedOf(member),
    })(
      (event) => {
        emit({ target: member, event })
        // Let go once nothing pressed on it is held: after this dispatch, which may still reach it.
        if (event.type === "down") {
          if (event.adopted !== true) made.pointers.add(event.pointerId)
          return
        }
        if (Bool.not(endsHoldOf(event))) return
        made.pointers.delete(event.pointerId)
        if (made.pointers.size > 0) return
        queueMicrotask(() => {
          if (Bool.or(made.pointers.size > 0, held.get(member) !== made)) return
          held.delete(member)
          made.stop()
        })
      },
      constVoid,
    )
    return made
  }
  /**
   * The members `ev` crossed into (`pointerover`) or out of (`pointerout`): on its path, not where the pointer came
   * from or went. The shadow roots it passed through are listened to from now (#1172).
   */
  const crossed = (ev: PointerEvent): ReadonlyArray<unknown> => {
    const path = ev.composedPath()
    inRoots.listenAlong(path)
    const other = membersFrom(ev.relatedTarget, memberOf)
    // By reference: `Arr.contains`' structural equality would walk a DOM node.
    return Arr.filter(membersAlong(path, memberOf), (member) => Bool.not(Arr.some(other, (outside) => outside === member)))
  }
  /** A down, a release or a cancel: each member it passed through hears it, innermost first, a down holding it. */
  const toEach = (ev: PointerEvent): void => {
    const members = membersAlong(ev.composedPath(), memberOf)
    if (members.length === 0) return
    const event = toPointer(UndefinedOr.getOrThrow(POINTER_TYPE[ev.type]), ev)
    Arr.forEach(members, (member) => {
      if (event.type === "down") holdOn(member)
      deliver(member, event, ev)
    })
  }
  // Each event type's handling, made once a subscription: one record read an event.
  const byType: Readonly<Record<string, (ev: PointerEvent) => void>> = {
    pointerover: (ev) => {
      const entered = crossed(ev)
      if (entered.length === 0) return
      const event = toPointer("enter", ev)
      // Outermost first, as `pointerenter`.
      Arr.forEach(Arr.reverse(entered), (member) => deliver(member, event, ev))
    },
    pointerout: (ev) => {
      const left = crossed(ev)
      if (left.length === 0) return
      const event = toPointer("leave", ev)
      Arr.forEach(left, (member) => deliver(member, event, ev))
    },
    pointerdown: toEach,
    pointerup: toEach,
    pointercancel: toEach,
  }
  const listener = (raw: Event): void => UndefinedOr.getOrThrow(byType[raw.type])(raw as PointerEvent)
  // Only an over and an out carry a `relatedTarget`, which can end their path at a shadow root.
  const inRoots = amongRootsOf(AMONG_CROSSINGS, PASSIVE, listener)
  Arr.forEach(AMONG_POINTER, (type) => win.addEventListener(type, listener, PASSIVE))
  return () => {
    Arr.forEach(AMONG_POINTER, (type) => win.removeEventListener(type, listener, PASSIVE))
    inRoots.stop()
    Iter.forEach(held, ([, holding]) => holding.stop())
    held.clear()
  }
}

/** Whether `event` ends its pointer's hold: its release, its cancel, or a move with no button pressed. */
const endsHoldOf = (event: InputSource.PointerLikeEvent): boolean => {
  if (event.type === "up") return true
  if (event.type === "cancel") return true
  return Bool.and(event.type === "move", Bool.not(event.pressed))
}

/** The element focus is on in `doc`, inside any shadow root it's in; `null` for none but the page's own. */
const deepActiveOf = (doc: Document): Element | null => {
  const active = doc.activeElement
  if (Bool.or(Predicate.isNull(active), active === doc.body)) return null
  return innermostActive(active as Element)
}

/** The element focus is on inside `el`'s shadow root, and inside its, else `el`. */
const innermostActive = (el: Element): Element => {
  const root = el.shadowRoot
  if (Predicate.isNull(root)) return el
  const inner = root.activeElement
  if (Predicate.isNull(inner)) return el
  return innermostActive(inner)
}

/**
 * The focus and blur of `memberOf`'s members and of what's inside each (core's `focusAmong`): `focusin`
 * and `focusout` on the window in the capture phase, as a target's own feed hears them (#460), told to
 * each member on the event's path, innermost first, a member's own when the path starts at it. A focus
 * already within a member at subscribe is told as its focus first, so its keys press it from now, as a
 * per-target press opens its keys when `focusWithin` says so.
 */
// #1126: no focus told again as a key shows it, as `focusOf` tells it: a Keyboard press and a keyboard reorder,
// its readers, read no `visible`.
const focusAmongOf = (memberOf: MemberOf): InputFeed.InputFeed<InputSource.TargetEvent<InputSource.FocusLikeEvent>> => (emit) => {
  const win = window
  const listener = (raw: Event): void => {
    const ev = raw as FocusEvent
    const path = ev.composedPath()
    // The shadow roots it passed through, listened to from now (#1172).
    inRoots.listenAlong(path)
    const members = membersAlong(path, memberOf)
    if (members.length === 0) return
    Arr.forEach(members, (member) => emit({ target: member, event: toPathFocus(ev, member) }))
  }
  const inRoots = amongRootsOf(FOCUS.types, FOCUS.capture, listener)
  const active = deepActiveOf(win.document)
  if (Predicate.isNotNull(active)) {
    // A focus already in a web component: its moves there from now are heard there.
    inRoots.listenAround(active)
    Arr.forEach(membersFrom(active, memberOf), (member) =>
      emit({ target: member, event: { type: "focus", timeStamp: win.performance.now(), visible: focusVisible(active), fromTarget: active === member } }))
  }
  Arr.forEach(FOCUS.types, (type) => win.addEventListener(type, listener, FOCUS.capture))
  return () => {
    Arr.forEach(FOCUS.types, (type) => win.removeEventListener(type, listener, FOCUS.capture))
    inRoots.stop()
  }
}

/**
 * The DOM's **Input feeds** (#318): each shared per target by core's `InputFeed.byTarget`, so a
 * target's hover, press and drag start one listener-set, not three. `pointer`'s target, page-wide
 * and scroll feeds go through core's `InputSource.heldPointer` (one ordered emit).
 */
const make = Effect.gen(function* () {
  // Client-only (ADR-0021, decision 7): every feed below is built on a live document.
  yield* requireGlobal("DomInput.layer", "document")
  // The Environment's adopted downs (#431): its own, not the module's, so two Environments on a page
  // don't hear each other's (#618, F5).
  const adopters: Adopters = new WeakMap()

  const pointer = InputFeed.byTarget((target) =>
    InputSource.heldPointer({
      target: feedOf(target as EventTarget, POINTER_EVENTS),
      global: feedOf(windowOf(target), HELD_POINTER_EVENTS, CAPTURE_PASSIVE, landedOn(target)),
      scroll: scrollFeedOf(target),
    })
  )
  // A target given Drag controls (#431, #507): the same Held pointer, with the downs handed to it.
  const adoptablePointer = InputFeed.byTarget((target) =>
    InputSource.heldPointer({
      target: feedOf(target as EventTarget, POINTER_EVENTS),
      adopted: adoptedFeedOf(adopters, target),
      global: feedOf(windowOf(target), HELD_POINTER_EVENTS, CAPTURE_PASSIVE, landedOn(target)),
      scroll: scrollFeedOf(target),
    })
  )
  const focus = InputFeed.byTarget(focusOf)
  const keyboard = InputFeed.byTarget(keyboardOf)
  // Feeds over many targets (#665's PR 5): one listener set for each `memberOf`, shared by its watches.
  const pointerAmong = InputFeed.byTarget((memberOf) => pointerAmongOf(memberOf as MemberOf))
  const focusAmong = InputFeed.byTarget((memberOf) => focusAmongOf(memberOf as MemberOf))

  return InputSource.InputSource.of({
    pointer,
    adoptablePointer,
    focus,
    keyboard,
    focusWithin,
    focusNow,
    adoptPointer: adoptPointerIn(adopters),
    pointerAmong,
    focusAmong,
  })
})

/**
 * Core's `InputSource` on the DOM's events: each target's pointer, keys and focus, shared by everyone
 * who listens to it, for as long as the Layer lives. Building it on a server fails, with an error that
 * says it's client-only.
 */
// Built with `Layer.effect`, so `make` runs in the layer's scope and the shared helpers' `RcMap`/`RcRef`
// caches live for the layer's lifetime. ADR-0021, decision 7.
export const InputDomLive: Layer.Layer<InputSource.InputSource> = Layer.effect(InputSource.InputSource)(make)
