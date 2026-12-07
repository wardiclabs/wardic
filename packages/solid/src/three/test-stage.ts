/**
 * `TestStage`, wards first: `@wardic/three/solid`'s test Stage, a scene on frames the test pumps with no
 * renderer, with `attach` and its scene, camera and canvas.
 *
 * ```tsx
 * const stage = TestStage.make({ scene, camera, size: { width: 800, height: 600 } })
 * stage.attach(crate, createWard({ whileHover: { scale: 1.08 } }))
 * stage.pointer.over(crate)
 * stage.frame()
 * ```
 *
 * @module
 */
import { TestStage as RoundTestStage } from "@wardic/three/solid"
import { cameraNow, type ThreeStage, wardsFirst, withDragOnFirstUse } from "./stage.ts"

/** A test's scene that's also a wards-first Stage. */
export type TestStage = RoundTestStage.TestStage & Pick<ThreeStage, "attach" | "attachEach" | "scene" | "camera" | "canvas">

/** A test's scene, on a stand-in canvas of `options.size`, that's also a wards-first Stage. */
export const make = (options: Parameters<typeof RoundTestStage.make>[0]): TestStage =>
  wardsFirst(RoundTestStage.make({ ...options, features: withDragOnFirstUse(options.features) }) as RoundTestStage.TestStage, {
    scene: () => options.scene,
    camera: () => cameraNow(options.camera),
    canvas: () => undefined,
  })
