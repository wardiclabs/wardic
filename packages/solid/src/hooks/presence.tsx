/**
 * `<Presence>` (probe: hooks-first): the hooks' one boundary, for what its author doesn't take away
 * themselves. A hook covers a thing whose coming and going its author writes (`show`, `createWards`,
 * `createPresence(ward, value)`): the ward is made where the decision is. A router's page, children
 * handed to a component, another library's component are ended by someone else, and everything made
 * inside them with it, so what keeps them on the page while they leave has to be above them.
 *
 * ```tsx
 * // The layout: a navigation ends the page it hands over.
 * <Presence pop>{props.children}</Presence>
 *
 * // A page: its motion is its own, a ward on its own root.
 * const page = createWard(fade)
 * return <ul {...page}>…</ul>
 * ```
 *
 * It's `<AnimatePresence>` in the hooks' words, and nothing else: `pop` and `wait` where that has
 * `mode`, `pop`'s corner where it has `anchorX` and `anchorY`, `enter` where it has `initial`. A ward
 * under it, a hook's or a component's, leaves by its own `exit`.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import type { PopAnchors, PresenceMode } from "@wardic/dom/unstable/PresenceController"
import * as Predicate from "effect/Predicate"
import { AnimatePresence } from "../presence.tsx"
import { createPresence as makeRef, type Presence as Handle } from "../presence-handle.ts"
import type { PopCorner } from "./part.ts"
import { popAnchorsOf } from "./ward.ts"

/**
 * A `<Presence>`'s exits, heard: `exiting()`, and `next`, `each` and `when` of `"exitStart"` and
 * `"exitComplete"`, a ward's own words for its own exit.
 */
export type PresenceRef = Handle

/**
 * A handle for a `<Presence>`'s `ref`, made before the boundary is: it hears that boundary's exits
 * from then on. For the exits of what its author doesn't take away; a ward a hook shows hears its own.
 *
 * ```tsx
 * const pages = createPresenceRef()
 * <Presence ref={pages} pop>{props.children}</Presence>
 * <nav inert={pages.exiting()}>…</nav>
 * ```
 */
export const createPresenceRef: () => PresenceRef = makeRef

/** What a `<Presence>` takes, however its children come and go. */
interface PresenceShared {
  readonly children?: JSX.Element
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
  readonly presenceAffectsLayout?: boolean | undefined
  /** Its exits, heard: a {@link createPresenceRef} handle, or a callback handed the boundary's own. */
  readonly ref?: ((presence: PresenceRef) => void) | undefined
}

/**
 * {@link Presence}'s props. With neither `pop` nor `wait`, a child enters at once, beside the one
 * leaving. One or the other, not both.
 */
export type PresenceProps = PresenceShared &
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
 * The boundary round what its author doesn't take away: each child that leaves stays until its
 * wards' exits have landed. See the module.
 *
 * @example
 * <Presence pop>{props.children}</Presence>
 */
export function Presence(props: PresenceProps): JSX.Element {
  return (
    <AnimatePresence
      mode={modeOf(props.wait, popAnchorsOf(props.pop))}
      anchorX={xOf(popAnchorsOf(props.pop))}
      anchorY={yOf(popAnchorsOf(props.pop))}
      initial={props.enter !== false}
      custom={props.custom}
      propagate={props.propagate === true}
      presenceAffectsLayout={props.presenceAffectsLayout}
      ref={props.ref}
    >
      {props.children}
    </AnimatePresence>
  )
}
