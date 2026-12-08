/**
 * `<WardicProvider>` (probe: behaviour-runes, the scopes round, the gap grill's Q45): a utility over
 * `createWardicScope`, built from the hooks' public names alone (HU1), as an app could write it. Its
 * props are the scope's options, read where the scope reads them: `reducedMotion` as each animation
 * starts, so a prop that changes is followed; the rest once, as it's made. What it's around is built
 * inside the scope's `within`.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import { untrack } from "solid-js"
import { createWardicScope, type WardicScopeOptions } from "./wardic-scope.tsx"

/** `<WardicProvider>`'s props: a Wardic scope's options as a provider took them, and what it's around. */
export interface WardicProviderProps extends Pick<WardicScopeOptions, "reducedMotion" | "appear" | "nonce" | "noscript" | "scaleCorrectors" | "features" | "strict"> {
  /**
   * The Environment Wardic runs in: `DomLive` in a browser, from `@wardic/dom`, with Effect's own Layers merged beside it, and
   * `WardicSpans` for Wardic's spans. Read once, and built at once: a Layer that waits as it builds fails it.
   */
  readonly env: NonNullable<WardicScopeOptions["env"]>
  readonly children?: JSX.Element
}

/**
 * Puts Wardic in your app: every Wardic element sits under one. Give it the Environment, `DomLive` in
 * a browser, and the Features your elements use.
 *
 * @example
 * <WardicProvider env={DomLive} features={[domAnimation]}>
 *   <App />
 * </WardicProvider>
 * @see https://wardic.dev/reference/solid/provider/wardic-provider
 */
export function WardicProvider(props: WardicProviderProps): JSX.Element {
  // Made untracked, as a scope reads its options as it's made; `reducedMotion` a getter, read where it's used.
  const scope = untrack(() =>
    createWardicScope({
      env: props.env,
      appear: props.appear,
      nonce: props.nonce,
      noscript: props.noscript,
      scaleCorrectors: props.scaleCorrectors,
      features: props.features,
      strict: props.strict,
      get reducedMotion() {
        return props.reducedMotion
      },
    }),
  )
  // eslint-disable-next-line solid/reactivity -- read inside `within`'s JSX, where it tracks, as today's `{props.children}` was
  return scope.within(() => props.children)
}
