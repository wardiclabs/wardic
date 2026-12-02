/**
 * A hook ward's own config settings (probe: behaviour-runes, the scopes round's Q10): `reducedMotion`,
 * `skipAnimations` and `transformPagePoint`, given by its runes, a config scope's among them, laid over
 * the config around it as one core `WardicConfigValue`, which the base ward reads in that config's
 * place (`WardInternals.wardicConfig`). Its `transition` is a ward's key already, read by its view.
 *
 * @module
 */
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import type * as Config from "@wardic/core/unstable/Config"
import * as WardicConfigValue from "@wardic/core/unstable/WardicConfigValue"
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"

/** The keys a ward's own settings are given under. */
const SETTING_KEYS = ["reducedMotion", "skipAnimations", "transformPagePoint"] as const

/** Whether any of a ward's runes gives one of its own settings, asked of them by `has`. */
export const givesSettings = (has: (key: string) => boolean): boolean => Arr.some(SETTING_KEYS, has)

/** Whether one plain rune gives one of a ward's own settings. */
export const runeGivesSettings = (rune: object): boolean => Arr.some(SETTING_KEYS, (key) => key in rune)

const transitionOf = (parent: WardicConfigValue.WardicConfigValue | undefined): Config.WardicTransition | undefined => {
  if (Predicate.isUndefined(parent)) return undefined
  return parent.transition()
}

const isValidPropOf = (parent: WardicConfigValue.WardicConfigValue | undefined): ((key: string) => boolean) | undefined => {
  if (Predicate.isUndefined(parent)) return undefined
  return parent.isValidProp()
}

/**
 * A ward's own settings, `value` of each as its runes join it now, laid over `parent`: each its own,
 * else the config's around it, read where that config's would be.
 */
export const settingsOver = (parent: WardicConfigValue.WardicConfigValue | undefined, value: (key: string) => unknown): WardicConfigValue.WardicConfigValue => ({
  transition: () => transitionOf(parent),
  reducedMotion: () => WardicConfigValue.configReducedMotionOf(value("reducedMotion") as ReducedMotion.Config | undefined, parent),
  skipAnimations: () => WardicConfigValue.configSkipAnimationsOf(value("skipAnimations") as boolean | undefined, parent),
  isValidProp: () => isValidPropOf(parent),
  transformPagePoint: () => WardicConfigValue.configTransformPagePointOf(value("transformPagePoint") as Config.WardicTransformPoint | undefined, parent),
})
