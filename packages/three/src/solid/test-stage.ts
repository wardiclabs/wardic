/**
 * `TestStage` as a Stage (ADR-0073 decision 26): `@wardic/three/TestStage`'s scene on frames the test
 * pumps, with no renderer, that is also the `Stage` its hooks find. A test mounts its tree under it and
 * drives the scene through it:
 *
 * ```tsx
 * const stage = TestStage.make({ scene, camera, size: { width: 800, height: 600 } })
 * render(() => <WardicStage value={stage}><Crate mesh={crate} /></WardicStage>)
 * stage.pointer.over(crate)
 * stage.frame()
 * expect(crate.scale.x).toBeCloseTo(1.08)
 * ```
 *
 * @module
 */
// #885's PR 1 (ADR-0073, *Amendment (#885)*, Q10): the Solid entry's, so `@wardic/three/TestStage` stays free of Solid.
import type { Stage, StageMembers } from "@wardic/solid"
import * as UndefinedOr from "effect/UndefinedOr"
import * as Plain from "../TestStage.ts"
import type { CanvasRect } from "../ThreeDrag.ts"
import type { MembersOf, StageFeature } from "./feature.ts"
import { landExits, SCENE, type SceneOf, stageOver } from "./stage.ts"
import type { ThreeStageMembers } from "./stage-member.ts"

export type { Options, TestPointer } from "../TestStage.ts"

/**
 * A test's scene that's also a Stage: `@wardic/three/TestStage`'s, with the `Stage` the hooks under it
 * find, its members, and `Members`, what its features add (`stageLists`' lists).
 */
// Its `animate` the Stage's member (the Stage round's Q12), which takes the place of its runtime's.
export type TestStage<Members = unknown> = Omit<Plain.TestStage, "animate"> & Stage & StageMembers & ThreeStageMembers & { readonly [SCENE]: SceneOf } & Members

/** A test's scene, on a stand-in canvas of `options.size`, that's also a Stage. */
export const make = <const Features extends ReadonlyArray<StageFeature<object>> = []>(options: Plain.Options & { readonly features?: Features | undefined }): TestStage<MembersOf<Features>> => {
  const plain = Plain.make(options)
  // A TestStage is made with its stand-in canvas, so it always has its input.
  const over = stageOver(plain as never, UndefinedOr.getOrThrow(plain.input), options.scene, { camera: options.camera, canvas: () => plain.canvas as unknown as CanvasRect }, options.features)
  // Its end lands the exits still in flight, as `createStage`'s does.
  const dispose = (): void => {
    landExits(over)
    plain.dispose()
  }
  return { ...plain, ...over, dispose } as TestStage<MembersOf<Features>>
}
