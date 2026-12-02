/**
 * `createAnimationControls()` on Solid 2 (#433, Motion's `useAnimationControls`): core's controls, under
 * a doc of their own, so a hover shows how a Solid app gives them to its elements.
 *
 * @module
 */
// #1053: core's doc names no binding's markup, and a re-export shows the declaration's doc, so the
// binding declares the export itself.
import * as AnimationControls from "@wardic/core/unstable/AnimationControls"

/**
 * Makes animation controls, which animate elements from code by their variants or targets: give them
 * to each element as `animate={controls}`, on a `w.*` element, in a ward's config or on a
 * `Reorder.Item`, then `start`, `set` or `stop` them. Needs no owner. Motion's `useAnimationControls`.
 *
 * @example
 * const controls = createAnimationControls()
 * <w.ul initial="hidden" animate={controls} variants={list}>…</w.ul>
 * await controls.start("visible")
 * @see https://wardic.dev/reference/solid/animation/create-animation-controls
 */
export const createAnimationControls: () => AnimationControls.WardicAnimationControls = AnimationControls.createAnimationControls
