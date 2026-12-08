/**
 * `<AnimatePresence>` on Solid 2 (#209, ADR-0007): exit-before-unmount for its children (many since
 * #277, ADR-0048), and `mode="wait"`, as the Solid 1 binding's. Internal since its export was deleted
 * (probe: behaviour-runes, after the scopes round): the hooks' `createPresenceScope` and `<Presence>` are
 * built on it. Its work (each retained node, its parent-driven exit,
 * the twins it hands back) is Solid-free, in dom's `unstable/PresenceController`. What's Solid 2's:
 *
 * - **The children are resolved with `children()`** under the presence's context, so each child's
 *   ward registers its exit record with it.
 * - **An effect tells the controller which elements are present,** in its apply: after Solid 2's
 *   flush has applied the change, the leaving nodes removed. The controller puts them back before
 *   the flush ends, so no paint shows them gone.
 * - **Once settled** (`onSettledClientOnly`), the first render has ended, for `initial={false}` (#134).
 *
 * @module
 */
import { isServer, type JSX } from "@solidjs/web"
import * as Bool from "effect/Boolean"
import { constUndefined } from "effect/Function"
import * as Option from "effect/Option"
import * as UndefinedOr from "effect/UndefinedOr"
import { children, createContext, createEffect, createMemo, createSignal, onCleanup, untrack, useContext } from "solid-js"
import * as PresenceController from "@wardic/dom/unstable/PresenceController"
import { useBuiltProjection, useWardicDefaultTransition, useWardicPositionalKeys, useWardicReducedMotion, useWardicRenderer, useWardicRuntime } from "./provider.tsx"
import { CLIENT_ONLY, onSettledClientOnly } from "./solid-reactivity.ts"
import { hasRef, makePresenceHandle, type Presence, serverPresenceHandle } from "./presence-handle.ts"

/**
 * The nearest `<AnimatePresence>`'s registrar, `null` outside one: Solid 2 takes an `undefined`
 * default for none and then throws in `useContext`.
 */
export const PresenceContext = createContext<PresenceController.PresenceContextValue | null>(null)

/** The nearest `<AnimatePresence>`'s registrar, `undefined` outside one. */
export const usePresenceContext = (): PresenceController.PresenceContextValue | undefined => Option.getOrUndefined(Option.fromNullishOr(useContext(PresenceContext)))

/** {@link AnimatePresence}'s props. */
export interface AnimatePresenceProps {
  readonly children?: JSX.Element
  /**
   * `false`: the child present at this presence's first render starts at its `animate`, with no
   * enter animation (it and every Wardic element under it, as Motion's); a child that enters later
   * animates in from its `initial`. Exits are unchanged.
   */
  readonly initial?: boolean
  /**
   * Its exits, heard: a `createPresence()` handle, or a callback handed the
   * presence's own handle. Optional: left out, no handle is made. Read once.
   */
  readonly ref?: ((presence: Presence) => void) | undefined
  /**
   * How a child enters while another exits, Motion's `mode`: `"sync"` (the default),
   * at once, beside the leaver; `"popLayout"`, at once, the leaver popped out of the flow where it was
   * (`position: absolute`, its size kept), so the children after it take their places, a `layout`
   * one animating there; `"wait"`, once every leaver has animated out and been removed. A
   * waiting child is built at once, as Solid builds it, so its own code (its effects included) runs
   * then, off the page; its Wardic elements start once it's on the page. An `<svg>` root is popped too
   * (#744), beyond Motion's, though a rotated or skewed ancestor puts it off its place; the SVG
   * elements inside an `<svg>` exit where they are (#702).
   */
  readonly mode?: PresenceController.PresenceMode | undefined
  /**
   * What a leaving child's dynamic `exit` resolves with (Motion's `custom`), over the
   * child's own `custom`: a child that has left can't take new props, so the presence hands it the
   * latest. Read as each child leaves.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly custom?: any
  /**
   * Where `mode="popLayout"` pins a leaver (Motion's): by its inline start (`"left"`,
   * the default) or end (`"right"`), which a right-to-left layout flips, as Motion's does, and by its
   * `"top"` (the default) or `"bottom"`. Each edge keeps its distance from its container's while the
   * leaver exits, so one pinned by the bottom right stays in that corner as the container resizes.
   * Read as each leaver pops.
   */
  readonly anchorX?: "left" | "right" | undefined
  readonly anchorY?: "top" | "bottom" | undefined
  /**
   * Whether its children's going and coming moves the `layout` elements around them (Motion's
   * prop): `true` (the default) tells the projection when a child enters, a leaver pops or a leaver is
   * removed, so a `layout` sibling animates into or out of the space; `false` tells it nothing, and a
   * sibling animates only when something else measures it. Read at each change.
   */
  readonly presenceAffectsLayout?: boolean | undefined
  /**
   * Motion's `propagate`: inside another presence's child, when that child
   * leaves, this presence's children all leave too, each running its exit, and that child goes once
   * they've all gone. Without it (the default), its children go with that child, as they are. Read
   * once.
   */
  readonly propagate?: boolean
  /**
   * `true`: each child that leaves is inert while its exit runs, so it takes no clicks, which pass to what's
   * beneath it, no focus, and isn't read out. Return the focus to where it belongs yourself, as a dialog
   * does to the button that opened it. Read as each child leaves.
   */
  // #1109: Wardic's own; Motion's `AnimatePresence` sets nothing.
  readonly inert?: boolean | undefined
}

/**
 * Wraps its children (a conditional one, `<Show>`, or a `<For>`'s) and animates each one's exit
 * before it's removed: each that leaves exits in its place, and one that comes back mid-exit
 * is a new node, entering beside the leaver, or, with the leaver's `key` on its Wardic element,
 * taking over from where the leaver is.
 * A leaving child runs its own `exit` if it's a `wardic.*` element or an element with a ward on
 * it, and the exits of the Wardic elements inside it either way, staying until they've ended; a
 * plain child with nothing inside it to wait for goes at once. Inside a `<WardicProvider>`.
 */
export function AnimatePresence(props: AnimatePresenceProps): JSX.Element {
  // A server render has no exit to drive: the same boundaries, a context that registers nothing.
  // eslint-disable-next-line solid/components-return-once -- `isServer` is a constant: the component takes one path for its life
  if (isServer) return serverPresence(props)
  // Its own handle, made only when `ref` is given (#257): its exits are told to it, and it's handed to `ref`.
  const ref = untrack(() => props.ref)
  const own = Bool.match(hasRef(ref), { onTrue: makePresenceHandle, onFalse: constUndefined })
  // `mode="wait"`'s held children may go on the page (#277): the children are rendered again.
  const [released, setReleased] = createSignal<undefined>(undefined, { equals: false })
  // Whether the controller is presenting the children now, in the effect below (#987).
  let presenting = false
  // The presence above, if any (#277's PR 5c): read before this one provides its own.
  const parent = usePresenceContext()
  const presence = PresenceController.makePresence({
    runtime: useWardicRuntime(),
    renderer: useWardicRenderer(),
    projection: useBuiltProjection(),
    reducedMotion: useWardicReducedMotion(),
    positionalKeys: useWardicPositionalKeys(),
    defaultTransition: useWardicDefaultTransition(),
    initial: () => untrack(() => props.initial),
    events: UndefinedOr.map(own, (handle) => handle.events),
    mode: () => props.mode,
    custom: () => untrack(() => props.custom),
    anchorX: () => untrack(() => props.anchorX),
    anchorY: () => untrack(() => props.anchorY),
    presenceAffectsLayout: () => untrack(() => props.presenceAffectsLayout),
    inert: () => untrack(() => props.inert),
    // #987 (ADR-0048, *Amendment (#987)*): a release made inside `present` (a leaver with nothing to play
    // goes at once there, or a take-over cuts the last exit short) is in the effect below, whose source
    // `shown` reads `released`. Set there, the effect re-ran on its own write (EFFECT_WRITES_OWN_SOURCE),
    // so it's a microtask later, still before the paint. Any other, an exit's end in a tick, is at once:
    // the held child starts in that tick's Late window (#680).
    release: () =>
      Bool.match(presenting, {
        onTrue: () => queueMicrotask(() => setReleased(undefined)),
        onFalse: () => setReleased(undefined),
      }),
  })
  UndefinedOr.map(own, (handle) => (ref as (presence: Presence) => void)(handle.handle))
  onSettledClientOnly(presence.mounted)
  // `propagate` (#277's PR 5c): with a presence above, its teardown waits to hear whether this one's
  // child left. Read before this presence provides its own context.
  onCleanup(PresenceController.propagateTo(parent, untrack(() => props.propagate) === true, presence))

  // Resolved under the context, so the child's ward sees it.
  const Tracker = (): JSX.Element => {
    const resolved = children(() => props.children)
    // What goes on the page (#277): every child, but under `mode="wait"` one entering is held off it
    // while a child exits. The controller is told what went on.
    const shown = createMemo(() => {
      released()
      return presence.shown(resolved())
    }, CLIENT_ONLY)
    createEffect(
      shown,
      (current) => {
        presenting = true
        try {
          presence.present(current)
        } finally {
          presenting = false
        }
      },
      CLIENT_ONLY,
    )
    return shown as unknown as JSX.Element
  }

  // Its `custom`, reactive, for `usePresenceData` (#277's PR 5b).
  const context: PresenceController.PresenceContextValue = { ...presence.context, data: () => props.custom }
  return (
    <PresenceContext value={context}>
      <Tracker />
    </PresenceContext>
  )
}

/** {@link AnimatePresence} during a server render: the client's boundaries, nothing to track. */
const serverPresence = (props: AnimatePresenceProps): JSX.Element => {
  // A `ref` is handed the server's handle, on which nothing exits (#257).
  const ref = untrack(() => props.ref)
  if (hasRef(ref)) ref(serverPresenceHandle())
  // A server renders once: every child is set up with the first render (#134).
  const context: PresenceController.PresenceContextValue = { register: () => () => {}, blocksInitial: () => untrack(() => props.initial) === false, data: () => props.custom }
  const Tracker = (): JSX.Element => children(() => props.children) as unknown as JSX.Element
  return (
    <PresenceContext value={context}>
      <Tracker />
    </PresenceContext>
  )
}
