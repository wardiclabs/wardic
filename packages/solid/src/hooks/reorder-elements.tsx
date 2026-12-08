/**
 * `<Reorder.Group>` and `<Reorder.Item>` (probe: hooks-first, the Reorder round's utilities, the gap grill's
 * Q39): a list its visitor reorders, as components, built from what the hooks' entry exports alone, as an
 * app would build them. Utilities, not primitives: `createReorder` is the primitive.
 *
 * - **The group** is a `createReorder` of its props: `values` its order, `onReorder` told each new one,
 *   `key`, `axis`, `keyboard`, `announcements`, `instructions` and its `style` each read through its
 *   prop. Its element is a Wardic element of the tag `as` names, `"ul"` by default, the list given to it
 *   as a rune beside its motion props (the round's LW1). `groupRef` is handed the list once it's made.
 * - **An item** is its group's row for `value`, made where it renders (`list.row`, the round's RW1): its
 *   motion props one rune, read through its props as an element's are, `tabindex` and
 *   `aria-describedby` its own beside the keyboard reorder's. Its element is the tag `as` names, `"li"`
 *   by default, and `wardRef` is handed its row. Outside a group it throws, as Motion's does.
 *
 * What they don't do, each a decision of the round's (Q6): a group made with `reorderGroup` given to
 * `groupRef`, and an item made with `reorderItem` given to `wardRef`, to drive.
 *
 * @module
 */
import { dynamic, isServer, type JSX } from "@solidjs/web"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { identity } from "effect/Function"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as UndefinedOr from "effect/UndefinedOr"
import { $PROXY, type Component, createContext, createMemo, createRoot, isHydrating, omit, untrack, useContext } from "solid-js"
import { createGrip, type DraggingWard } from "./drag.ts"
import type { HookWardOf } from "./ward.ts"
import type { ReorderList, ReorderSource } from "./reorder.ts"
import type { AnyRune, RuneConfig } from "./rune.ts"
import { misuse } from "../diagnostics.ts"

/** What makes a group's list: `createReorder`, as an app has it. */
export type ListMaker = (source: ReorderSource<unknown>) => ListOf

/** A list, a ref still: what a group is, called with its element. */
type ListOf = ReorderList<unknown> & ((element: HTMLElement) => void)

/** The motion props an item takes into its rune: an element's, `key` among them, less `drag` and `layoutId`, which the group sets. */
const ITEM_MOTION_KEYS: ReadonlyArray<string> = [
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
  "whileDrag",
  "dragConstraints",
  "dragElastic",
  "dragMomentum",
  "dragSnapToOrigin",
  "dragTransition",
  "dragPropagation",
  "dragDirectionLock",
  "onMeasureDragConstraints",
  "layout",
  "layoutDependency",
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
  "style",
  "key",
]

/** The keys the group sets on its items, which an item takes from nowhere else: off its element, and out of its rune. */
const GROUP_SET: ReadonlyArray<string> = ["drag", "layoutId"]

/** The item's own attributes beside the keyboard reorder's: given to its row as its rune's `props`. */
const KEYBOARD_KEYS: ReadonlyArray<string> = ["tabindex", "aria-describedby"]

/** What an item keeps for itself, off its element: its motion props, its keyboard attributes, its `value`, `as`, `ref` and `wardRef`. */
const ITEM_KEPT: ReadonlyArray<string> = [...ITEM_MOTION_KEYS, ...KEYBOARD_KEYS, ...GROUP_SET, "value", "as", "ref", "wardRef"]

/** What a group keeps for itself, off its element: its list's config, `as`, `style` (its list's) and `groupRef`. */
const GROUP_KEPT: ReadonlyArray<string> = ["values", "onReorder", "key", "axis", "keyboard", "announcements", "instructions", "as", "style", "groupRef"]

/** The variant props a name on which changes what an item's children read. */
const NAMED_KEYS: ReadonlyArray<string> = ["initial", "animate", "exit", "whileHover", "whileTap", "whileFocus", "whileInView", "whileDrag"]

/** The keys whose value is a function as it's given, never an accessor of it, and `custom`: each read through its prop as it is. */
const AS_GIVEN: ReadonlySet<string> = new Set(["onUpdate", "dragConstraints", "onMeasureDragConstraints", "transformTemplate", "onBeforeLayoutMeasure", "onLayoutMeasure", "custom"])

/** The props a group's body reads: its list's source as props, `as` and `groupRef`. */
interface GroupProps extends Omit<ReorderSource<unknown>, "each" | "initial"> {
  readonly values: ReadonlyArray<unknown>
  readonly as?: string | undefined
  readonly groupRef?: ((list: ReturnType<ListMaker>) => void) | undefined
}

/** The props an item's body reads. */
interface ItemProps {
  readonly value: unknown
  readonly as?: string | undefined
  readonly ref?: unknown
  readonly wardRef?: ((row: unknown) => void) | undefined
  readonly inherit?: boolean | undefined
}

/**
 * A group given to `groupRef`, or a ward given to `wardRef`, to drive: forms of today's components the
 * round dropped (Q6). Each is a function, as a callback is, so each is known by what it carries: a group
 * its `controller`, a ward its `next` (the owner's word after the round's review: an error, not a call).
 */
const isGroup: Predicate.Predicate<unknown> = Predicate.and(Predicate.isFunction, Predicate.hasProperty("controller"))
const isWard: Predicate.Predicate<unknown> = Predicate.and(Predicate.isFunction, Predicate.hasProperty("next"))
const GIVEN_GROUP =
  "Reorder.Group: groupRef takes a function, handed the group the component makes, `groupRef={(list) => …}`. A group made " +
  "with reorderGroup isn't given to it to drive: give its config as the component's props."
const GIVEN_WARD =
  "Reorder.Item: wardRef takes a function, handed the item's ward, `wardRef={(row) => …}`. A ward made beforehand isn't " +
  "given to it to drive: give its config as the component's props."

/** The group an item renders in. */
const ListContext = createContext<ReturnType<ListMaker> | null>(null)

/** The row a grip renders in (probe: behaviour-runes, Q29): its item's ward. */
const RowContext = createContext<DraggingWard | null>(null)

/**
 * What a grip keeps for itself, off its element: its motion props, its own `tabindex` and
 * `aria-describedby` (its rune's `props`, so they win over the grip's, as an item's do), `as` and `ref`.
 */
const GRIP_KEPT: ReadonlyArray<string> = [...ITEM_MOTION_KEYS, ...KEYBOARD_KEYS, "as", "ref"]

/** A grip's `type`, where it's a `<button>`, as it is by default (Q33): one that submits nothing. */
const BUTTON = { type: "button" } as const
const NOTHING = {} as const

/** Whether a prop is a value as it's given, not a getter of Solid's that follows a signal. */
const isGivenAsValue = (given: PropertyDescriptor | undefined): boolean => Predicate.isNotUndefined(given) && Bool.not(Predicate.isFunction(given.get))

/**
 * `key` of `props` into `into`, as the hooks read a rune fastest: a prop given as a value, its value;
 * one that follows a signal, an accessor of it; a function a key takes as its value, and props a parent
 * spread whose keys can change (Solid's proxy), read through their getters. As `w.<tag>` reads its own
 * (`elements.tsx`).
 */
const readInto = (into: Record<string, unknown>, props: Readonly<Record<string, unknown>>, key: string, proxied: boolean): void => {
  if (Bool.and(Bool.not(proxied), isGivenAsValue(Object.getOwnPropertyDescriptor(props, key)))) {
    into[key] = props[key]
    return
  }
  if (Bool.and(Bool.not(proxied), Bool.not(AS_GIVEN.has(key)))) {
    into[key] = () => props[key]
    return
  }
  Object.defineProperty(into, key, { enumerable: true, get: () => props[key] })
}

/** An item's props, the ones it has as it's made, as its row's rune: its motion props, and its keyboard attributes as the rune's `props`. */
const itemRuneOf = (props: Readonly<Record<string, unknown>>): AnyRune => {
  const rune: Record<string, unknown> = {}
  const proxied = $PROXY in props
  Arr.forEach(ITEM_MOTION_KEYS, (key) => {
    if (key in props) readInto(rune, props, key, proxied)
  })
  const own: Record<string, unknown> = {}
  Arr.forEach(KEYBOARD_KEYS, (key) => {
    if (key in props) readInto(own, props, key, proxied)
  })
  if (Bool.not(Rec.isEmptyRecord(own))) rune["props"] = own
  return rune as AnyRune
}

/** A variant name, or a list of them. */
const isName: Predicate.Predicate<unknown> = Predicate.or(Predicate.isString, Arr.isArray)

/** Whether an item's props, as it's made, change what its children read: so its row's Provider goes round them. */
const changesWhatChildrenRead = (given: Readonly<Record<string, unknown>>): boolean => {
  if ("variants" in given) return true
  if (given["inherit"] === false) return true
  return Arr.some(NAMED_KEYS, (key) => isName(given[key]))
}

/** The element's refs: the user's, one or a list, then the ward's. Read once, as Solid reads a `ref`. */
const refsOf = (given: unknown, ward: unknown): ReadonlyArray<unknown> => Arr.append(Arr.filter(Arr.ensure(given), Predicate.isNotUndefined), ward)

/**
 * A tag's plain element, made once and kept, as `w.<tag>`'s is: a server's render holds what it renders
 * in a memo of its own, a browser hydrating under a plain owner, which takes the id the server's memo
 * took, and a browser not hydrating under the component's own.
 */
const plainElementOf = (tag: string): Component<Record<string, unknown>> => {
  const render = dynamic(() => tag, { static: true })
  return (props) => {
    if (isServer) return createMemo(() => render(props)) as unknown as JSX.Element
    if (isHydrating()) return createRoot(() => render(props))
    return render(props)
  }
}

/** Each tag's plain element, made as it's first used. */
// Module state (#460, Q7): a tag's element is the same for every item, on every page and request.
const PLAIN = new Map<string, Component<Record<string, unknown>>>()

/** `tag`'s plain element, made on its first use and kept. */
const plainOf = (tag: string): Component<Record<string, unknown>> => {
  const known = PLAIN.get(tag)
  if (Predicate.isNotUndefined(known)) return known
  const made = plainElementOf(tag)
  PLAIN.set(tag, made)
  return made
}

/** What `reorderElementsOf` gives: the two components. */
export interface ReorderElements {
  readonly Group: Component<Record<string, unknown>>
  readonly Item: Component<Record<string, unknown>>
  readonly Grip: Component<Record<string, unknown>>
}

/**
 * `<Reorder.Group>`, `<Reorder.Item>` and `<Reorder.Grip>`, a group's list made by `listOf` (`createReorder`),
 * its element by `elements` (the Wardic element of each tag, `w`'s, which takes the list as one of its
 * `runes`), and each item's and grip's ward by `createWard`: the hooks' own for an app of the hooks, and
 * for the main entry the same maker without the page the hooks' module sets up as it loads, so the main
 * entry's components still need a provider (probe: behaviour-runes).
 */
export const reorderElementsOf = (elements: Readonly<Record<string, Component<Record<string, unknown>>>>, listOf: ListMaker, createWard: HookWardOf): ReorderElements => {
  const Group = (props: Record<string, unknown>): JSX.Element => {
    const own = props as unknown as GroupProps
    // Each of its list's options read through its prop, as `createReorder` reads its source's.
    const source: ReorderSource<unknown> = {
      each: () => own.values,
      onReorder: (values) => own.onReorder(values),
      key: untrack(() => own.key),
      get axis() {
        return own.axis
      },
      get keyboard() {
        return own.keyboard
      },
      get announcements() {
        return own.announcements
      },
      get instructions() {
        return own.instructions
      },
      get style() {
        return own.style
      },
    }
    const list = listOf(source)
    const groupRef = untrack(() => own.groupRef)
    if (isGroup(groupRef)) throw misuse("WARDIC_REORDER_REF_NOT_FUNCTION", GIVEN_GROUP)
    if (Predicate.isFunction(groupRef)) groupRef(list)
    const Element = UndefinedOr.getOrThrow(elements[UndefinedOr.match(untrack(() => own.as), { onUndefined: () => "ul", onDefined: identity })])
    const rest = omit(props, ...GROUP_KEPT)
    return (
      <ListContext value={list}>
        <Element {...rest} runes={[list]} />
      </ListContext>
    )
  }

  const Item = (props: Record<string, unknown>): JSX.Element => {
    const list = useContext(ListContext)
    if (Predicate.isNull(list))
      throw misuse("WARDIC_REORDER_ITEM_OUTSIDE_GROUP", "Reorder.Item must be a child of Reorder.Group: render each item inside its group's children.")
    const own = props as unknown as ItemProps
    const Element = plainOf(UndefinedOr.match(untrack(() => own.as), { onUndefined: () => "li", onDefined: identity }))
    // Its row a plain ward of its group's behaviour and its own props (probe: behaviour-runes, Q12): what
    // an app writes, `createWard(list.item(value), ...)`.
    const row = untrack(() => createWard(list.item(own.value), itemRuneOf(props) as RuneConfig)) as object
    const wardRef = untrack(() => own.wardRef)
    if (isWard(wardRef)) throw misuse("WARDIC_REORDER_REF_NOT_FUNCTION", GIVEN_WARD)
    if (Predicate.isFunction(wardRef)) wardRef(row)
    // Its spread's props, as a spread of it reads them: called with nothing, as Solid's `merge` calls a
    // ward it spreads (#495), for the keyboard attributes and the drag's style a row's binding gives
    // there, not on the ward as its own keys. As an object: spread as the function it is, `merge` calls
    // it in a computation whose keys `spread` can't know, and inserts children too (#525).
    const spread = untrack(() => (row as () => Readonly<Record<string, unknown>>)())
    const rest = omit(props, ...ITEM_KEPT)
    const refs = refsOf(untrack(() => own.ref), row)
    // Its row given to its grips (Q29), each a `<Reorder.Grip>` inside it.
    const element = (): JSX.Element => (
      <RowContext value={row as DraggingWard}>
        <Element {...rest} {...spread} ref={refs} />
      </RowContext>
    )
    return Bool.match(untrack(() => changesWhatChildrenRead(props)), {
      onFalse: element,
      onTrue: () => {
        const Provider = (row as { readonly Provider: Component<{ readonly children: JSX.Element }> }).Provider
        return <Provider>{element()}</Provider>
      },
    })
  }

  /**
   * `<Reorder.Grip>` (probe: behaviour-runes, Q29, Q33): a grip of the item it's inside, `createGrip` of
   * its row, as an app writes one: while it's there, the item drags from its grips alone and hears its
   * keys from them. The element `as` names, a `<button type="button">` by default; its motion props a rune.
   */
  const Grip = (props: Record<string, unknown>): JSX.Element => {
    const row = useContext(RowContext)
    if (Predicate.isNull(row)) throw misuse("WARDIC_REORDER_ITEM_OUTSIDE_GROUP", "Reorder.Grip must be inside a Reorder.Item: render it among its item's children.")
    const own = props as unknown as { readonly as?: string | undefined; readonly ref?: unknown }
    const tag = UndefinedOr.match(untrack(() => own.as), { onUndefined: () => "button", onDefined: identity })
    const Element = plainOf(tag)
    const grip = untrack(() => createWard(createGrip(row), itemRuneOf(props) as RuneConfig)) as object
    const spread = untrack(() => (grip as () => Readonly<Record<string, unknown>>)())
    const rest = omit(props, ...GRIP_KEPT)
    const typed = Bool.match(tag === "button", { onTrue: () => BUTTON, onFalse: () => NOTHING })
    return <Element {...typed} {...rest} {...spread} ref={refsOf(untrack(() => own.ref), grip)} />
  }

  return { Group, Item, Grip }
}
