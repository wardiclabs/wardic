/**
 * A rune's `props` at work (probe: hooks-first): what a ward's runes set on its Subject beside moving
 * it, carried on the ward's own spread (`RuneProps`, `rune.ts`). The page's alone: a Stage's Subject
 * is its app's own object, with no markup to spread into.
 *
 * - **Each name is one key of the ward's spread, and of the ward,** a getter over the runes that give
 *   it, read where the element reads it: so a value that's an accessor is followed there, by Solid's
 *   own spread. On the ward itself as its `style` is, for a component it's spread on, which is handed
 *   the ward as its props. No attribute's name is one of a ward's own members (T12 pins it).
 * - **A later rune's wins a name two give,** as every other key of a rune's does: its `undefined`
 *   says nothing of the name, and its `false` says none. But a list of ids ({@link ID_LISTS}) joins,
 *   in the runes' order: one rune describing its Subject doesn't take another's description away.
 * - **Where the binding sets a name itself, it keeps it** ({@link addedTo}): a ward that drags is
 *   `draggable="false"`, which its drag needs. A Reorder row's `tabindex` and `aria-describedby` are
 *   the binding's too, and take a rune's the way they take the row's own: handed to its config
 *   (`reorder.ts`).
 * - **A ward's spread is one object, made at its first spread and kept** (`ward.tsx`'s, #495): Solid
 *   calls the ward for it, wherever it's spread. The names are added to that object, so nothing of
 *   the binding's own changes; a ward whose runes give no `props` is left as it was, its spread not
 *   made until something spreads it.
 * - **A server's too:** its ward has a spread of the same kind, read as its markup is rendered, and
 *   its `ward.with()` carries them as a browser's does ({@link withCarrying}).
 * - **A ward given its Subject has them written by the hooks,** not by a spread
 *   ({@link settingOn}): Solid's writes no attribute on a server's element as the page hydrates.
 *
 * Nothing here runs per frame, and nothing writes a signal.
 *
 * @module
 */
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constUndefined } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as Str from "effect/String"
import { createRenderEffect, onCleanup } from "solid-js"
import { CLIENT_ONLY } from "../solid-reactivity.ts"

/** One rune's `props` as it was written, read loosely: each name's value, or an accessor of it. Typed where it's written (`RuneProps`, `rune.ts`). */
type Written = Readonly<Record<string, unknown>>

/**
 * The names a ward's runes set on its Subject, as the keys a spread reads: each a getter over the
 * runes that give it, enumerable. What a ward carries ({@link carrying}).
 */
export type PropKeys = PropertyDescriptorMap

/**
 * ARIA's attributes whose value is a list of ids, by its spec: what describes an element, labels it,
 * or is controlled, owned or followed by it. Several runes' join, where any other name is the last's.
 */
const ID_LISTS: ReadonlySet<string> = new Set(["aria-describedby", "aria-labelledby", "aria-controls", "aria-owns", "aria-flowto", "aria-details"])

/** Every rune's `props` among a ward's `configs`, in the order its runes were given. */
export const runePropsOf = (configs: ReadonlyArray<object>): ReadonlyArray<Written> =>
  Arr.filter(
    Arr.map(configs, (config) => (config as { readonly props?: unknown }).props),
    Predicate.isReadonlyObject,
  )

/** A prop as it's read: an accessor called, where its element reads it. */
const valueOf = (given: unknown): unknown =>
  Bool.match(Predicate.isFunction(given), {
    onTrue: () => (given as () => unknown)(),
    onFalse: () => given,
  })

/** Each rune's value for `name`, in the runes' order, as it reads now. */
const valuesOf = (runes: ReadonlyArray<Written>, name: string): ReadonlyArray<unknown> => Arr.map(runes, (each) => valueOf(each[name]))

/** `name` across the runes: the last one's that says anything of it, `undefined` saying nothing. */
const lastOf = (runes: ReadonlyArray<Written>, name: string) => (): unknown => Option.getOrUndefined(Arr.findLast(valuesOf(runes, name), Predicate.isNotUndefined))

/** `name` across the runes, a list of ids: every rune's, in order, and none where no rune gives one. */
const idsOf = (runes: ReadonlyArray<Written>, name: string) => (): string | undefined => {
  const ids = Arr.filter(Arr.filter(valuesOf(runes, name), Predicate.isString), Str.isNonEmpty)
  return Bool.match(Arr.isReadonlyArrayEmpty(ids), { onTrue: constUndefined, onFalse: () => Arr.join(ids, " ") })
}

const readerOf = (runes: ReadonlyArray<Written>, name: string): (() => unknown) =>
  Bool.match(ID_LISTS.has(name), {
    onTrue: () => idsOf(runes, name),
    onFalse: () => lastOf(runes, name),
  })

/** Every rune's `props` as one set of keys: each name a getter over the runes that give it. None for a ward whose runes give no `props`. */
export const propKeysOf = (runes: ReadonlyArray<Written>): PropKeys =>
  Rec.fromIterableWith(Arr.dedupe(Arr.flatMap(runes, (each) => Rec.keys(each))), (name) => [name, { get: readerOf(runes, name), enumerable: true }])

const none = (keys: PropKeys): boolean => Rec.isEmptyRecord(keys)

/**
 * The names among `keys` that `ward` doesn't have already: what the hooks add to it. One it has is
 * the binding's own to set (a drag's `draggable`, a Reorder row's two) or a member of the ward's,
 * and a rune's of that name is left out. Called before anything else of the hooks' is put on the ward.
 */
export const addedTo = (ward: object, keys: PropKeys): PropKeys => Rec.filter(keys, (_, name) => !(name in ward))

/** The ward's own spread: what Solid reads wherever it's spread on an element, a function source being called for it. */
const spreadOf = (ward: object): object => (ward as () => object)()

/**
 * `ward` carrying `keys` ({@link addedTo}'s): on its spread, what a spread of it sets on its element
 * beside its `ref` and `style`; and on itself, as its `style` and Starting attributes are, which is
 * what a component the ward is spread on reads as its props.
 */
export const carrying = <W extends object>(ward: W, keys: PropKeys): W => {
  if (none(keys)) return ward
  Object.defineProperties(spreadOf(ward), keys)
  return Object.defineProperties(ward, keys)
}

/** A ward's `with`: the element's own `ref` and `style` in, a spread out. */
type With = (own: unknown) => object

/**
 * `ward.with(own)` carrying `keys` too ({@link addedTo}'s): its own `with`, over the binding's, whose
 * spread is made anew at each call with the ward's `ref`, `style` and Starting attributes alone.
 *
 * On a server as in a browser. A browser's `with` is a member every ward shares, which a key of the
 * ward's own goes over; a server's is a key of its own, left configurable for this (`ward.tsx`). It
 * matters most there: Solid takes a server's attributes as they are when it hydrates, so one left
 * out of a server's markup would stay out.
 *
 * A Reorder row's two attributes aren't among `keys`, being the binding's, and its `with` leaves
 * them out: a rune's go where the row's own do, with or without them.
 */
export const withCarrying = <W extends object>(ward: W, keys: PropKeys): W => {
  if (none(keys)) return ward
  // The binding's own, read once: a browser's off what every ward shares, a server's off the ward.
  const binding = (ward as { readonly with: With }).with
  // Not enumerable, so a spread never sees it.
  return Object.defineProperty(ward, "with", { value: (own: unknown): object => Object.defineProperties(binding(own), keys) })
}

/** Whether `name` is one of `keys`: what Solid's spread of a ward given its Subject is told to leave to the hooks. */
export const isOneOf =
  (keys: PropKeys) =>
  (name: string): boolean =>
    Rec.has(keys, name)

/** One attribute of an element's: its name, and a value for it. */
type Attribute<Value> = readonly [name: string, value: Value]

/** What Solid writes for a value: none for `false` and for nothing, an empty attribute for `true`. */
const isOff = (value: unknown): boolean => Bool.or(value === false, Predicate.isNullish(value))

const textOf = (value: unknown): string => Bool.match(value === true, { onTrue: () => "", onFalse: () => String(value) })

const write =
  (el: Element) =>
  ([name, value]: Attribute<unknown>): void =>
    Bool.match(isOff(value), {
      onTrue: () => el.removeAttribute(name),
      onFalse: () => el.setAttribute(name, textOf(value)),
    })

/** What an element had under a name before a ward set it, put back: its value, or none. */
const putBack =
  (el: Element) =>
  ([name, was]: Attribute<string | null>): void =>
    Option.match(Option.fromNullOr(was), {
      onNone: () => el.removeAttribute(name),
      onSome: (value) => el.setAttribute(name, value),
    })

/**
 * `keys` set on `el`, the Subject a ward was given: an element another renders, which the ward is
 * never spread on and which outlives it. Each name written as any of them changes, and what `el` had
 * under each put back once the owner this is called under ends.
 *
 * By the hooks themselves, where a spread ward's are Solid's to write. Solid's spread writes no
 * attribute on a connected element while the page hydrates, taking a server's markup as it is, and a
 * ward given its Subject put nothing in that markup: its runes' attributes were never set. What
 * `el` had is read as this is called; changed since by whoever renders it, it's that older value
 * that's put back.
 */
export const settingOn = (el: Element, keys: PropKeys): void => {
  if (none(keys)) return
  const names = Rec.keys(keys)
  const before = Arr.map(names, (name): Attribute<string | null> => [name, el.getAttribute(name)])
  const now = Object.defineProperties({}, keys) as Readonly<Record<string, unknown>>
  createRenderEffect(
    () => Arr.map(names, (name): Attribute<unknown> => [name, now[name]]),
    (attributes) => Arr.forEach(attributes, write(el)),
    CLIENT_ONLY,
  )
  onCleanup(() => Arr.forEach(before, putBack(el)))
}
