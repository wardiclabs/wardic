/**
 * Which layout group a hook ward is in (probe: behaviour-runes, the scopes round's Q44): each group's id
 * and `inherit`, kept by the group `createLayoutGroup` makes (`layout-group.tsx`), and found among a
 * ward's runes as it's made. Apart from the group's own module, so what every hook ward imports is no JSX
 * and no projection system: tree-shaking dropped a group's `within` either way (measured), and this keeps
 * the ward's import graph from depending on it.
 *
 * @module
 */
import * as DomLayoutGroup from "@wardic/dom/unstable/LayoutGroup"
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"
import { untrack } from "solid-js"
import { useLayoutGroupId } from "../layout.tsx"

/** A group as it's made: its own id, and how it joins the one around. */
export interface Group {
  readonly id: string | undefined
  readonly inherit: DomLayoutGroup.LayoutGroupInherit | undefined
}

// Module state (#460, Q7): each layout group's id and `inherit`, held weakly by the group: how a ward
// given it as a rune finds it.
const GROUPS = new WeakMap<object, Group>()

/** `made` kept as the layout group `group` is. */
export const keepGroup = (made: object, group: Group): void => {
  GROUPS.set(made, group)
}

/** `group`'s id, joined to the group around the caller. */
export const idHere = (group: Group): string | undefined => untrack(() => DomLayoutGroup.layoutGroupIdOf(useLayoutGroupId(), group.id, group.inherit))

/**
 * The Layout group a ward of `runes`, as they're written, is in where one of them is a layout group: the
 * last one given, its id joined to the group around the ward where it's made. None where no rune is one.
 */
export const layoutGroupIn = (runes: ReadonlyArray<unknown>): { readonly id: string | undefined } | undefined => {
  const group = Arr.reduce(runes, undefined as Group | undefined, (found, rune) => {
    const given = GROUPS.get(rune as object)
    if (Predicate.isUndefined(given)) return found
    return given
  })
  if (Predicate.isUndefined(group)) return undefined
  return { id: idHere(group) }
}
