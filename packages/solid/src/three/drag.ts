/**
 * A scene's drag, as the chunk a Stage fetches the first time a ward that drags is attached (the Stage API
 * rethink's Q11): `@wardic/three`'s `ThreeDrag` on the Stage's camera and canvas, as `stageDrag` makes it.
 * Its own module, reached by a dynamic import alone, so a scene that drags nothing fetches none of it.
 *
 * @module
 */
import * as Spine from "@wardic/core/unstable/Spine"
import * as ThreeDrag from "@wardic/three/ThreeDrag"
import type { StageParts, StageView } from "@wardic/three/solid"
import type { StageDrag } from "../stage.ts"

/** The Stage's drag over `runtime`, on `view`'s camera and canvas. */
export const dragOf = (runtime: StageParts["runtime"], view: StageView): StageDrag =>
  ThreeDrag.make({
    animate: runtime.animate as unknown as ThreeDrag.Options["animate"],
    camera: view.camera,
    canvas: view.canvas,
    unitScale: Spine.unitScaleOf(runtime.stageEnvironment.runtime),
  }) as unknown as StageDrag
