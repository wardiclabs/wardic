/**
 * `Projection`'s key and its value at rest, in a module of their own (probe: hooks-first), apart from
 * `Projection.ts`'s box maths. Every app's renderer reads these two; the maths is the layout
 * Feature's alone. A bundler splits by module, not by function: with both in one module, an app that
 * might fetch the layout Feature later carried the maths in its first chunk.
 *
 * @module
 */
import type { AxisDelta, Value } from "../Projection.ts"

/**
 * The key a projection pass writes each node's `Value` under, each frame, for its Environment's renderer
 * to draw as one transform with the Subject's own rotation and skew. Namespaced, `@projection`, so it
 * never collides with an animated key.
 */
// ADR-0009. `@wardic/dom`'s renderer's `project()` reads it in place of its normal transform grouping.
// The contract between the binding's coordinator (the writer) and the renderer (the reader); it lives in
// core because that is their only shared dependency.
export const KEY = "@projection"

/** An axis with nothing to project: no shift, no scale. */
const REST_AXIS: AxisDelta = { translate: 0, scale: 1, origin: 0.5, originPoint: 0 }

/**
 * A node drawn at its own box: no delta, no ancestors' scale. The renderer draws it with the Subject's
 * own rotation, skew and scale, and leaves its own move out, as it draws a layout node at rest. What a
 * server, which measures nothing, draws a layout node's starting style and mount animation with.
 */
// #245; the projection owns its translate (ADR-0016); ADR-0021 (the server measures nothing): the
// Starting style and the Appear animation.
export const AT_REST: Value = { delta: { x: REST_AXIS, y: REST_AXIS }, treeScale: { x: 1, y: 1 } }
