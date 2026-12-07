/**
 * `createPresenceScope(options)` (probe: hooks-first, the gap grill's Q9): the boundary round what its
 * author doesn't take away themselves, a router's page or children handed in, as a value an app holds.
 *
 * ```tsx
 * const pages = createPresenceScope({ pop: true })
 * // The layout: a navigation ends the page it hands over.
 * pages.within(() => props.children)
 * // Anywhere:
 * createEffect(pages.when("exitComplete"), () => window.scrollTo(0, 0))
 * ```
 *
 * `within(build)` builds what it's given under the scope, and keeps a child that leaves on the page
 * until the exits of the wards inside it have landed. Each ward made there, at any depth, registers
 * its exit with the scope as it mounts; once its child leaves, the scope runs that exit itself, from
 * what the ward registered, so it runs after Solid has ended the child. The scope hears each leave, by
 * `exiting()` and its `"exitStart"` and `"exitComplete"`, and so does each ward inside, by a watch of its
 * own (`watchedUnder`, `ward.ts`): its `next` and `each`, and its `hold()`. An effect the child made over a
 * ward's `when` has ended with the child, before the leave is told.
 *
 * The value is a presence handle, so it can be a `<Presence>`'s own, or another's `ref`. It's
 * today's presence controller as a hook: `within` is `<AnimatePresence>` round what it builds, its
 * exits told to the scope. `<AnimatePresence>` is internal now, its export deleted (after the scopes
 * round); its body may come here.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import type { PopAnchors, PresenceMode } from "@wardic/dom/unstable/PresenceController"
import * as Predicate from "effect/Predicate"
import { DEV, getOwner, onCleanup } from "solid-js"
import { AnimatePresence } from "../presence.tsx"
import { report } from "../diagnostics.ts"
import { createPresence as makeRef, ownPresenceHandle, type Presence as Handle } from "../presence-handle.ts"
import type { PopCorner } from "./rune.ts"
import { popAnchorsOf } from "./ward.ts"

/**
 * A presence's exits, heard: `exiting()`, and `next`, `each` and `when` of `"exitStart"` and
 * `"exitComplete"`, a ward's own words for its own exit.
 */
export type PresenceRef = Handle

/**
 * A handle for a `<Presence>`'s `ref`, made before the boundary is: it hears that boundary's exits
 * from then on. A presence scope is one already.
 */
export const createPresenceRef: () => PresenceRef = makeRef

/** What a presence scope takes, however its children come and go. */
interface ScopeShared {
  /**
   * `false`: what's there as the boundary is made has no entrance, and starts at its `animate`. What
   * comes later enters from its `initial`. A ward's own `enter: false`, said for everything inside.
   */
  readonly enter?: false | undefined
  /** What a leaving child's dynamic `exit` resolves with: it has left, and can't be handed anything new. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly custom?: any
  /** Inside another boundary's child: as that child leaves, this one's children leave too, each by its exit. */
  readonly propagate?: boolean | undefined
  /** `false`: its children's coming and going moves no `layout` element around them. */
  readonly affectsLayout?: boolean | undefined
  /**
   * `true`: a child that leaves is inert while its exit runs: it takes no clicks, which pass to what's
   * beneath it, no focus, and isn't read out. Return the focus yourself, as a dialog does to its button.
   */
  // #1109.
  readonly inert?: boolean | undefined
}

/**
 * What {@link createPresenceScope} takes. With neither `pop` nor `wait`, a child enters at once,
 * beside the one leaving. One or the other, not both.
 */
export type PresenceScopeOptions = ScopeShared &
  (
    | {
        /**
         * A leaving child is taken out of the flow where it was, so the next is in its place at once: a
         * ward's `pop`, said for whatever leaves here. `true` pins it by its top left; a corner, by that.
         */
        readonly pop?: boolean | PopCorner | undefined
        readonly wait?: never
      }
    | {
        /** A child enters once the one before it has gone: one thing at a time, `createPresence`'s. */
        readonly wait?: boolean | undefined
        readonly pop?: never
      }
  )

/** A presence scope: its exits heard, as a presence handle's, and `within`, the boundary itself. */
export type PresenceScope = PresenceRef & {
  /**
   * The boundary: `build`'s children, built under this scope, each one that leaves kept on the page
   * until the wards inside it have run their exits. One boundary a scope.
   */
  readonly within: (build: () => JSX.Element) => JSX.Element
}

/** How a child enters while another leaves: `wait`, else `pop`, else beside it. */
const modeOf = (wait: boolean | undefined, anchors: PopAnchors | undefined): PresenceMode => {
  if (wait === true) return "wait"
  if (Predicate.isNotUndefined(anchors)) return "popLayout"
  return "sync"
}

/** The inline edge a popped child is pinned by: none without a `pop`. */
const xOf = (anchors: PopAnchors | undefined): PopAnchors["x"] | undefined => {
  if (Predicate.isUndefined(anchors)) return undefined
  return anchors.x
}

/** The block edge a popped child is pinned by: none without a `pop`. */
const yOf = (anchors: PopAnchors | undefined): PopAnchors["y"] | undefined => {
  if (Predicate.isUndefined(anchors)) return undefined
  return anchors.y
}

/**
 * A presence scope, with `options`: what its boundary keeps on the page while it leaves, and what's
 * heard of it. See the module.
 */
export const createPresenceScope = (options: PresenceScopeOptions = {}): PresenceScope => {
  const scope = ownPresenceHandle()
  // Its boundaries on the page now, for the warning in development: one a scope (Q9). One made again,
  // its old one ended by its owner, is still one.
  let live = 0
  let warned = false
  const counted = (): void => {
    live += 1
    if (Predicate.isNotNull(getOwner())) onCleanup(() => void (live -= 1))
    if (!DEV || warned || live < 2) return
    warned = true
    report("WARDIC_PRESENCE_SCOPE_REUSED", ONE_BOUNDARY)
  }
  // Read where the boundary reads each: `options` may be a component's props.
  const within = (build: () => JSX.Element): JSX.Element => {
    counted()
    return withinOf(scope, options, build)
  }
  return Object.defineProperty(scope, "within", { value: within }) as PresenceScope
}

const ONE_BOUNDARY =
  "createPresenceScope: a scope is one boundary, and this one's `within` is round a second while the first is on the page. Its `exiting()`, `next` and `when` are told of both as one: make a scope for each boundary."

/** The boundary `within` puts round what `build` builds: `<AnimatePresence>`'s controller, telling `scope`. */
const withinOf = (scope: Handle, options: PresenceScopeOptions, build: () => JSX.Element): JSX.Element => (
    <AnimatePresence
      mode={modeOf(options.wait, popAnchorsOf(options.pop))}
      anchorX={xOf(popAnchorsOf(options.pop))}
      anchorY={yOf(popAnchorsOf(options.pop))}
      initial={options.enter !== false}
      custom={options.custom}
      propagate={options.propagate === true}
      presenceAffectsLayout={options.affectsLayout}
      inert={options.inert}
      ref={scope}
    >
      {build()}
    </AnimatePresence>
  )
