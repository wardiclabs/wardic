/**
 * `<WardicConfig>` (probe: behaviour-runes, the scopes round, the gap grill's Q43): a utility over
 * `createConfigScope`, built from the hooks' public names alone (HU1), as an app could write it. Its props
 * are the scope's settings, each read where the scope reads it, so a prop that changes is followed; what
 * it's around is built inside the scope's `within`. A `transition` given `inherit: true` lays its fields
 * over the config around, as today's does.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import { untrack } from "solid-js"
import { type ConfigSettings, createConfigScope } from "./config-scope.tsx"

/** `<WardicConfig>`'s props: a config scope's settings, and what it's around. */
export interface ConfigProps extends ConfigSettings {
  readonly children?: JSX.Element
}

/**
 * Settings for the wards made inside it (Motion's `MotionConfig`): their default `transition`, their
 * `reducedMotion` and `skipAnimations`, where their drags' points are, and which props reach a
 * `w.<tag>`. An inner one replaces an outer one's, unless its transition inherits it.
 *
 * ```tsx
 * <WardicConfig transition={{ type: "spring", stiffness: 300, damping: 30 }}>
 *   <Cards />
 * </WardicConfig>
 * ```
 */
export function WardicConfig(props: ConfigProps): JSX.Element {
  // Its props as the scope's settings, read where it reads them: made untracked, as a scope reads which
  // settings it's given as it's made.
  const scope = untrack(() =>
    createConfigScope({
      get transition() {
        return props.transition
      },
      get reducedMotion() {
        return props.reducedMotion
      },
      get skipAnimations() {
        return props.skipAnimations
      },
      get transformPagePoint() {
        return props.transformPagePoint
      },
      get isValidProp() {
        return props.isValidProp
      },
    }),
  )
  // eslint-disable-next-line solid/reactivity -- read inside `within`'s JSX, where it tracks, as today's `{props.children}` was
  return scope.within(() => props.children)
}
