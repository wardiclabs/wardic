/**
 * `TestStage`, wards first (ADR-0073 decision 26): `@wardic/three/TestStage`'s scene on frames the test
 * pumps, with no renderer, that is also a Stage: `attach`, and its scene, camera and canvas.
 *
 * ```tsx
 * const stage = TestStage.make({ scene, camera, size: { width: 800, height: 600 } })
 * stage.attach(createWard({ whileHover: { scale: 1.08 } }), crate)
 * stage.pointer.over(crate)
 * stage.frame()
 * expect(crate.scale.x).toBeCloseTo(1.08)
 * ```
 *
 * @module
 */
// #885's PR 1 (ADR-0073, *Amendment (#885)*, Q10): the Solid entry's, so `@wardic/three/TestStage` stays free
// of Solid. The Stage API rethink's step 7: moved here from `@wardic/three/solid`.
import * as Plain from "@wardic/three/TestStage"
import type { CanvasRect } from "@wardic/three/ThreeDrag"
import * as UndefinedOr from "effect/UndefinedOr"
import type { Stage } from "../stage.ts"
import type { StageFeature } from "./feature.ts"
import { cameraNow, stageOver } from "./host.ts"
import { type ThreeStage, wardsFirst } from "./stage.ts"

export type { Options, TestPointer } from "@wardic/three/TestStage"

/** A test's scene that's also a wards-first Stage. Its `animate` is the scene's own, on its Subjects. */
export type TestStage = Plain.TestStage & Stage & Pick<ThreeStage, "attach" | "scene" | "camera" | "canvas">

/** A test's scene, on a stand-in canvas of `options.size`, that's also a wards-first Stage. */
export const make = (options: Plain.Options & { readonly features?: ReadonlyArray<StageFeature> | undefined }): TestStage => {
  const plain = Plain.make(options)
  // A TestStage is made with its stand-in canvas, so it always has its input.
  const over = stageOver(plain as never, UndefinedOr.getOrThrow(plain.input), options.scene, { camera: options.camera, canvas: () => plain.canvas as unknown as CanvasRect }, options.features)
  return wardsFirst(
    { stage: { ...plain, ...over.stage }, report: over.report },
    {
      scene: () => options.scene,
      camera: () => cameraNow(options.camera),
      canvas: () => undefined,
    },
  ) as unknown as TestStage
}
