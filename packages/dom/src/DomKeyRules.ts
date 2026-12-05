/**
 * The DOM's Key rules, for the keys it blends by name. `visibility` keeps `display` and `visibility` at
 * their start until an animation's last frame when they're hiding the element, `animatableNone`
 * grows a shadow, a filter or a fill from nothing when one end is empty, and `filterLists` blends two
 * filters function by function, as CSS does. `all` is the three, in the order they're asked.
 *
 * @example
 * import * as DomKeyRules from "@wardic/dom/DomKeyRules"
 *
 * const registry = yield* InterpolatorRegistry.make(DomInterpolators.all, [DomKeyRules.visibility])
 */
// `@wardic/dom/DomKeyRules` (#132, ADR-0041): ADR-0015, ADR-0035; `filterLists` #1085.
export {
  keyRules as all,
  visibility,
  animatableNone,
  filterLists,
} from "./internal/key-rules.ts"
