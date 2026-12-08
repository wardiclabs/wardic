/**
 * `stageDrag` (#885's PR 5): drag in 3D as a Stage's feature, `@wardic/three`'s `ThreeDrag` on the Stage's
 * camera and canvas. A Stage adopting a runtime has neither, and drags nothing.
 *
 * ```tsx
 * const stage = createStage({ renderer, scene, camera, features: [stageDrag] })
 * const crate = createWard({ drag: "x" })
 * stage.attach(crate, mesh)
 * stage.attach(createWard(createGrip(crate)), knob)
 * ```
 *
 * @module
 */
// The Stage API rethink's step 7: moved here from `@wardic/three/solid`. Its grips are an import (`createGrip`, Q15).
import * as Spine from "@wardic/core/unstable/Spine"
import * as ThreeDrag from "@wardic/three/ThreeDrag"
import * as UndefinedOr from "effect/UndefinedOr"
import type { StageDrag } from "../stage.ts"
import type { StageFeature } from "./feature.ts"

/** Drag in 3D: give it to `createStage`'s `features` for a ward given `drag`, and for `createGrip(row)`. */
export const stageDrag: StageFeature = {
  drag: ({ runtime, view }) =>
    UndefinedOr.map(
      view,
      (given): StageDrag =>
        ThreeDrag.make({
          animate: runtime.animate as unknown as ThreeDrag.Options["animate"],
          camera: given.camera,
          canvas: given.canvas,
          unitScale: Spine.unitScaleOf(runtime.stageEnvironment.runtime),
        }) as unknown as StageDrag,
    ),
}
