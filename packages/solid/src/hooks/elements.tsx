/**
 * `w.<tag>` (probe: hooks-first, the gap grill's Q27): an element with a ward on it, built from what
 * the hooks' entry exports alone, as an app would build one. A utility, not a primitive: `createWard`
 * is the primitive, and this is the shorthand today's elements were.
 *
 * - Its motion props, the ones it was made with, are one rune: each key read through its prop, so a
 *   prop that changes is followed, and a key given only later isn't one (Q27: its keys are fixed as
 *   it's made, as every ward's are). `style` is in it too, laid over the ward's own.
 * - `runes`, beside them, and, for an SVG element, its `tag`, routing its attributes as attributes (Q22).
 * - The user's `ref` beside the ward's, and `wardRef`, handed the ward once it's made.
 * - `ward.Provider` round its children where its props change what they read (its own `variants`, a
 *   name on a variant prop, or `inherit: false`), so the wards inside it follow its names without a
 *   `follow` of their own: the one place they do.
 *
 * What it doesn't do, each a decision of the gap grill's: a ward given to `wardRef` to drive, a
 * `WardicConfig`'s `isValidProp`, and `forwardMotionProps` (Q28).
 *
 * @module
 */
import { dynamic, isServer, type JSX, SVGElements } from "@solidjs/web"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Predicate from "effect/Predicate"
import { $PROXY, type Component, createMemo, createRoot, isHydrating, omit, runWithOwner, untrack } from "solid-js"
import { useConfigScope } from "./config-scope.tsx"
import type { AnyRune } from "./rune.ts"
import type { HookWardOf } from "./ward.ts"

/** Every motion prop a Solid 2 element takes: today's, read off its props into its rune. */
const MOTION_KEYS: ReadonlyArray<string> = [
  "initial",
  "animate",
  "variants",
  "custom",
  "inherit",
  "whileHover",
  "whileTap",
  "propagate",
  "whileFocus",
  "whileInView",
  "viewport",
  "exit",
  "drag",
  "whileDrag",
  "dragConstraints",
  "dragElastic",
  "dragMomentum",
  "dragSnapToOrigin",
  "dragTransition",
  "dragPropagation",
  "dragDirectionLock",
  "dragControls",
  "dragListener",
  "onMeasureDragConstraints",
  "layout",
  "layoutDependency",
  "layoutId",
  "layoutScroll",
  "layoutRoot",
  "layoutAnchor",
  "layoutCrossfade",
  "onUpdate",
  "transformTemplate",
  "onBeforeLayoutMeasure",
  "onLayoutMeasure",
  "appear",
  "transition",
  "key",
  "style",
]

/** What an element keeps for itself: its motion props, and its `ref`, `runes` and `wardRef`. */
const KEPT_KEYS: ReadonlyArray<string> = [...MOTION_KEYS, "ref", "runes", "wardRef"]

/** The variant props a name on which changes what an element's children read. */
const NAMED_KEYS: ReadonlyArray<string> = ["initial", "animate", "exit", "whileHover", "whileTap", "whileFocus", "whileInView", "whileDrag"]

/** A variant name, or a list of them. */
const isName = (value: unknown): boolean => Predicate.isString(value) || Array.isArray(value)

/** The props an element takes beside its tag's own. */
interface ElementProps {
  readonly ref?: unknown
  readonly runes?: AnyRune | ReadonlyArray<AnyRune> | undefined
  readonly wardRef?: ((ward: unknown) => void) | undefined
  readonly inherit?: boolean | undefined
  readonly children?: JSX.Element
}

/**
 * The keys whose value is a function as it's given, never an accessor of it (the hooks' `AS_GIVEN`), and
 * `custom`, which a variant's resolver may take as a function: each read through its prop as it is.
 */
const AS_GIVEN: ReadonlySet<string> = new Set(["onUpdate", "dragConstraints", "onMeasureDragConstraints", "transformTemplate", "onBeforeLayoutMeasure", "onLayoutMeasure", "custom"])

/**
 * `props`' motion props, the ones it has now, as one rune, written as the hooks read a rune fastest: a
 * prop given as a value, its value; one that follows a signal (a getter of Solid's), an accessor of it,
 * read where the ward reads it. A key read through a getter was read again for each look the ward took
 * at it, and a retarget cost a tenth more than the same ward spread on an element (the gap grill's Q27).
 * A function a key takes as its value, and props a parent spread whose keys can change (Solid's proxy),
 * are read through their getters, as they were.
 */
const runeOf = (props: Readonly<Record<string, unknown>>, tag: string): AnyRune => {
  // Its tag where it routes keys: an SVG element's, as `dynamic()` tells one (Solid's `SVGElements`). An
  // HTML element's routes as none does, and a rune naming one is joined, not taken as it's written: a
  // `w.div` cost a fifth more to unmount than the same ward spread on an element.
  const rune: Record<string, unknown> = Bool.match(SVGElements.has(tag), { onTrue: () => ({ tag }), onFalse: () => ({}) })
  const proxied = $PROXY in props
  Arr.forEach(MOTION_KEYS, (key) => {
    if (!(key in props)) return
    // A prop given as a value: its value.
    if (Bool.and(Bool.not(proxied), isGivenAsValue(Object.getOwnPropertyDescriptor(props, key)))) {
      rune[key] = props[key]
      return
    }
    // One that follows a signal: an accessor of it, where a function is read as one.
    if (Bool.and(Bool.not(proxied), Bool.not(AS_GIVEN.has(key)))) {
      rune[key] = () => props[key]
      return
    }
    Object.defineProperty(rune, key, { enumerable: true, get: () => props[key] })
  })
  return rune as AnyRune
}

/** Whether a prop is a value as it's given, not a getter of Solid's that follows a signal. */
const isGivenAsValue = (given: PropertyDescriptor | undefined): boolean => Predicate.isNotUndefined(given) && Bool.not(Predicate.isFunction(given.get))

/** Whether an element's props, as it's made (`given`, read once), change what its children read: so its ward's Provider goes round them. */
const changesWhatChildrenRead = (given: Readonly<Record<string, unknown>>): boolean => {
  if ("variants" in given) return true
  if (given["inherit"] === false) return true
  return Arr.some(NAMED_KEYS, (key) => isName(given[key]))
}

/**
 * The element's refs: the user's, one or a list, then the ward's. Read once, as Solid reads a `ref`.
 */
const refsOf = (given: unknown, ward: unknown): ReadonlyArray<unknown> => Arr.append(Arr.filter(Arr.flatten([Arr.ensure(given)]), Predicate.isNotUndefined), ward)

/** `ward`'s enumerable own keys, each with its descriptor, so its `style` stays a getter: what a spread of it reads. */
const spreadOf = (ward: object): Readonly<Record<string, unknown>> => {
  const spread: Record<string, unknown> = {}
  Arr.forEach(Object.keys(ward), (key) => {
    const descriptor = Object.getOwnPropertyDescriptor(ward, key)
    if (Predicate.isNotUndefined(descriptor)) Object.defineProperty(spread, key, descriptor)
  })
  return spread
}

/**
 * A tag's plain element, made once and kept: its tag never changes, so a static `dynamic()` makes no
 * memo over it. A server's render holds what it renders in a memo of its own, so a pending child waits
 * there; a browser hydrating renders under a plain owner, which takes the hydration id the server's
 * memo took. A browser not hydrating takes no id, and renders under the component's own owner: an owner
 * more an element cost its unmount (the gap grill's Q27).
 */
const plainElementOf = (tag: string): Component<Record<string, unknown>> => {
  const render = dynamic(() => tag, { static: true })
  return (props) => {
    if (isServer) return createMemo(() => render(props)) as unknown as JSX.Element
    if (isHydrating()) return createRoot(() => render(props))
    return render(props)
  }
}

/**
 * Its props without those the config scope around keeps off it (the scopes round's Q7): those its
 * `isValidProp` refuses, never one starting with `on`. Asked once, as the element is made, for the props
 * it has then, as today's `wardic.<tag>` asks; none kept off where no scope is around, or it refuses none.
 */
const shownOf = (rest: Record<string, unknown>): Record<string, unknown> => {
  const scope = useConfigScope()
  if (Predicate.isUndefined(scope)) return rest
  const valid = untrack(scope.isValidProp)
  if (Predicate.isUndefined(valid)) return rest
  // Never asked of a prop starting with `on`: checked first, in an `if`, as `Bool.and` would read both.
  const refused = untrack(() =>
    Arr.filter(Object.keys(rest), (key) => {
      if (key.startsWith("on")) return false
      return Bool.not(valid(key))
    }),
  )
  if (Arr.isReadonlyArrayEmpty(refused)) return rest
  return omit(rest, ...refused)
}

/** `w.<tag>`: the element named `tag`, its ward made by `createWard`. */
const elementOf = (tag: string, createWard: HookWardOf): Component<Record<string, unknown>> => {
  const Element = plainElementOf(tag)
  // Its runes are made as it renders, whatever its tag: a ward of them.
  const wardOf = createWard as unknown as (...runes: ReadonlyArray<AnyRune>) => ReturnType<HookWardOf>
  return (props) => {
    const own = props as ElementProps & Readonly<Record<string, unknown>>
    const given = untrack(() => own.runes)
    const runes = Arr.filter(Arr.ensure(given), Predicate.isNotUndefined) as ReadonlyArray<AnyRune>
    const ward = untrack(() => wardOf(runeOf(props, tag), ...runes))
    const wardRef = untrack(() => own.wardRef)
    if (Predicate.isFunction(wardRef)) wardRef(ward)
    // Its own keys as they're spread, `style` a getter still: what `{...ward}` puts on an element. Its
    // enumerable ones alone: a function's own `name` and `length` aren't, and would land on the element.
    const spread = spreadOf(ward)
    const rest = shownOf(omit(props, ...KEPT_KEYS))
    const refs = refsOf(untrack(() => own.ref), ward)
    const element = (): JSX.Element => <Element {...rest} {...spread} ref={refs} />
    return Bool.match(untrack(() => changesWhatChildrenRead(props)), {
      onFalse: element,
      onTrue: () => <ward.Provider>{element()}</ward.Provider>,
    })
  }
}

/** Every tag's element, each made by `createWard` as it's first used: what a `w` gives as `w.<tag>`. */
export type ElementsOf = Readonly<Record<string, Component<Record<string, unknown>>>>

/**
 * `w.<tag>` for every tag, each element's ward made by `createWard`: the hooks' own, or a `makeWard`'s.
 * Each tag's component is made on its first use and kept, outside any owner, so a server's later
 * requests and a page's hydration count the same ids.
 */
export const elementsOf = (createWard: HookWardOf): ElementsOf => {
  const made = new Map<string, Component<Record<string, unknown>>>()
  return new Proxy({} as ElementsOf, {
    get(_, prop) {
      if (!Predicate.isString(prop)) return undefined
      const known = made.get(prop)
      if (Predicate.isNotUndefined(known)) return known
      const component = runWithOwner(null, () => elementOf(prop, createWard))
      made.set(prop, component)
      return component
    },
  })
}
