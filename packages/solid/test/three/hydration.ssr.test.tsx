// `@wardic/solid/three` and Solid 2's hydration ids, in a server's build (S10): the bodies a browser's
// build runs (`hydration.three.test.tsx`), on a server's Stage, held to the same counts. A browser and a
// server that take different ids leave every element after the scene's hooks unclaimed.
//
// - S10: each of a scene's hooks takes the ids `TAKEN` says on a server: none, but for what's made in the
//   body itself by code both run. Its Stage, made here in each body, takes none.
// - S10: a server's scene runs nothing: no rune's `ref`, no Frame effect's compute or apply.
import { isServer } from "@solidjs/web"
import { createFrameEffect, createStage, createWard } from "@wardic/solid/three"
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"
import { describe, expect, it } from "vitest"
import { BODIES, type Case, idAfter, TAKEN, taking } from "./hydration-bodies.ts"

/** A scene with a mesh in it, and a Stage made for it as a component's body makes one. */
const partsOf = () => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())
  scene.add(mesh)
  const stageOf = () =>
    createStage({
      renderer: () => {
        throw new Error("a server makes no renderer")
      },
      scene,
      camera,
    })
  return { scene, mesh, stageOf }
}

describe("a scene's hooks on a server take the hydration ids a browser's do (S10)", () => {
  it("S10: this is a server's build", () => {
    expect(isServer).toBe(true)
  })

  for (const name of Object.keys(BODIES) as ReadonlyArray<Case>) {
    it(`S10: ${name}`, () => {
      const { scene, mesh, stageOf } = partsOf()
      const left = idAfter(() => BODIES[name]({ stage: stageOf(), scene, mesh }))
      expect(left).toBe(idAfter(() => taking(TAKEN[name])))
    })
  }

  it("S10: a server's scene runs nothing: no rune's ref, no Frame effect's compute or apply", () => {
    const { mesh, stageOf } = partsOf()
    const ran: Array<string> = []
    idAfter(() => {
      const stage = stageOf()
      const crate = createWard({ animate: { x: 1 }, ref: () => void ran.push("a rune's ref") })
      stage.attach(crate, mesh)
      createFrameEffect(
        () => {
          ran.push("a Frame effect's compute")
          return crate.read("x")()
        },
        () => void ran.push("a Frame effect's apply"),
      )
      createFrameEffect(
        stage,
        () => {
          ran.push("a named Stage's Frame effect's compute")
          return 1
        },
        () => void ran.push("a named Stage's Frame effect's apply"),
      )
    })
    expect(ran).toEqual([])
    expect(mesh.position.x, "nothing moved").toBe(0)
  })
})
