/**
 * The DOM's words, as core's runes take them: core's own, with the page's beside them and how each
 * reads and joins across a ward's runes. A ward on an element joins its runes by these.
 *
 * - **`style` and `viewport`** merge their keys, a later rune's winning a key, as a target does.
 * - **`props`** join name by name, a later rune's winning a name, and a list of ids (`aria-describedby`
 *   and its five fellows) joining in the runes' order: one rune describing its element doesn't take
 *   another's away.
 * - **A callback** (`onUpdate`, `transformTemplate`, the layout measures, `dragConstraints`,
 *   `transformPagePoint`, and each gesture's and layout animation's, `onHoverStart` to `onDragEnd`) and
 *   the hooks' own `subject`, `lifted` and `popBox` are taken as they're given, a later rune's winning.
 * - **Any other key** of the page's goes to the later rune, a function given for it an accessor, read
 *   where it's read.
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// ADR-0075 decision 3, ADR-0078 (#1124, PR 2's B2): the page's own words' rules, which `@wardic/solid`'s
// hooks held as `OBJECT_KEYS` and `AS_GIVEN` until PR 2.
import * as Rune from "@wardic/core/unstable/Rune"
import * as Arr from "effect/Array"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import * as Str from "effect/String"

/**
 * ARIA's attributes whose value is a list of ids, by its spec: what describes an element, labels it,
 * or is controlled, owned or followed by it. Several runes' join, where any other name is the last's.
 */
export const ID_LISTS: ReadonlySet<string> = new Set(["aria-describedby", "aria-labelledby", "aria-controls", "aria-owns", "aria-flowto", "aria-details"])

/** A prop as it's read: an accessor called. */
export const propValue = (given: unknown): unknown => {
  if (Predicate.isFunction(given)) return (given as () => unknown)()
  return given
}

/** Values of a list of ids ({@link ID_LISTS}) as one: each one's ids, in order, and none where none gives any. */
export const idsIn = (values: ReadonlyArray<unknown>): string | undefined => {
  const ids = Arr.filter(Arr.filter(values, Predicate.isString), Str.isNonEmpty)
  if (Arr.isReadonlyArrayEmpty(ids)) return undefined
  return Arr.join(ids, " ")
}

/** Two values of a list of ids as one, read when it's read. */
const joinedIds =
  (earlier: unknown, later: unknown) =>
  (): string | undefined =>
    idsIn([propValue(earlier), propValue(later)])

/** Two runes' `props`, name by name: a later one's winning a name, a list of ids joining ({@link ID_LISTS}). */
const joinProps = (earlier: unknown, later: unknown): unknown => {
  if (!Predicate.isObject(earlier)) return later
  if (!Predicate.isObject(later)) return later
  const joined: Record<string, unknown> = { ...earlier, ...later }
  Iter.forEach(ID_LISTS, (name) => {
    if (!(name in earlier)) return
    if (!(name in later)) return
    joined[name] = joinedIds((earlier as Readonly<Record<string, unknown>>)[name], (later as Readonly<Record<string, unknown>>)[name])
  })
  return joined
}

/** The DOM's words: core's, the page's own beside them, and any other key the later rune's, an accessor read where it's read. */
export const words: Rune.Words = Rune.declare(
  {
    style: Rune.merges,
    viewport: Rune.merges,
    props: Rune.joinsWith(joinProps, "given"),
    onUpdate: Rune.given,
    transformTemplate: Rune.given,
    onBeforeLayoutMeasure: Rune.given,
    onLayoutMeasure: Rune.given,
    dragConstraints: Rune.given,
    onMeasureDragConstraints: Rune.given,
    transformPagePoint: Rune.given,
    subject: Rune.given,
    lifted: Rune.given,
    popBox: Rune.given,
    // A gesture's callbacks, as `DomWard` calls them (#1124's 3b, Q11): given, never read as an accessor.
    onHoverStart: Rune.given,
    onHoverEnd: Rune.given,
    onTapStart: Rune.given,
    onTap: Rune.given,
    onTapCancel: Rune.given,
    onPanSessionStart: Rune.given,
    onPanStart: Rune.given,
    onPan: Rune.given,
    onPanEnd: Rune.given,
    onDragStart: Rune.given,
    onDrag: Rune.given,
    onDragEnd: Rune.given,
    onDirectionLock: Rune.given,
    onDragTransitionEnd: Rune.given,
    onViewportEnter: Rune.given,
    onViewportLeave: Rune.given,
    onLayoutAnimationStart: Rune.given,
    onLayoutAnimationComplete: Rune.given,
  },
  Rune.later,
)
