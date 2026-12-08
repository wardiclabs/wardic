// `@wardic/solid/three` and Solid 2's hydration ids, in a browser's build (S10), on `TestStage` in Node, on
// both of Solid's builds. Solid matches a server's element to its component by an id counted off its
// owner: each memo, effect and root made under it takes the next. A server's scene makes almost none of
// them (its Stage runs nothing, its wards stay as they were made), so what a scene's hooks make in a
// browser must take as many and no more, or every element after them asks for an id the server never
// wrote: Solid can't claim them, and the page is left with markup nothing drives.
//
// - S10: each of a scene's hooks takes the ids `TAKEN` says, as it's called and once its frames have run.
//   The same bodies run in a server's build beside this (`hydration.ssr.test.tsx`), held to the same counts.
// - S10: the Stage itself, its renderer a factory, takes none: its wait for the page to settle is an effect
//   a server's Stage never makes.
import { createStage, stageDrag } from "@wardic/solid/three"
import { getOwner, type Owner, runWithOwner } from "solid-js"
import { PerspectiveCamera, Scene } from "three"
import { afterEach, describe, expect, it } from "vitest"
import { stageOf } from "./harness.tsx"
import { BODIES, type Case, idAfter, nextId, TAKEN, taking } from "./hydration-bodies.ts"

const disposers: Array<() => void> = []
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
})

/** The ids left after `body`: the one a computation made right after it takes, and the one made once `frames` have run. */
const idsAfter = async (body: () => void, frames: (n: number) => Promise<void>): Promise<{ readonly atOnce: string | undefined; readonly later: string | undefined }> => {
  let owner: Owner | null = null
  const atOnce = idAfter(
    () => {
      owner = getOwner()
      body()
    },
    (dispose) => void disposers.push(dispose),
  )
  await frames(3)
  return { atOnce, later: runWithOwner(owner, nextId) }
}

describe("a scene's hooks take the hydration ids a server's do (S10)", () => {
  it("S10: the count counts: a memo made in a body takes one of its owner's ids", async () => {
    const { frames } = stageOf()
    const none = await idsAfter(() => undefined, frames)
    expect(none.atOnce, "an owner given an id counts its children").toBeDefined()
    const one = await idsAfter(() => taking(1), frames)
    expect(one.atOnce, "a memo took the id").not.toBe(none.atOnce)
  })

  for (const name of Object.keys(BODIES) as ReadonlyArray<Case>) {
    it(`S10: ${name}`, async () => {
      const { scene, mesh, stage, frames } = stageOf([stageDrag])
      const left = await idsAfter(() => BODIES[name]({ stage, scene, mesh }), frames)
      expect(left).toEqual(await idsAfter(() => taking(TAKEN[name]), frames))
    })
  }

  it("S10: the Stage itself, its renderer a factory, takes none", () => {
    const scene = new Scene()
    const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
    let end: () => void = () => undefined
    const left = idAfter(
      () => {
        createStage({
          // Ended below before the page settles, so it's never called.
          renderer: () => {
            throw new Error("the page never settled")
          },
          scene,
          camera,
        })
      },
      (dispose) => {
        end = dispose
      },
    )
    end()
    expect(left).toBe(idAfter(() => undefined))
  })
})
