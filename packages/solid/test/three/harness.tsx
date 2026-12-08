// What `@wardic/solid/three`'s seams share: a scene on a `TestStage`, a component mounted in it, and
// frames pumped with Solid's updates applied before each.
import type { JSX } from "@solidjs/web"
import { TestStage } from "@wardic/solid/three"
import { type Accessor, children, createRenderEffect, createRoot, DEV, flush } from "solid-js"
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"
import { afterEach } from "vitest"

const disposers: Array<() => void> = []
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
})

/** What a renderer does with the tree: read it inside a root, tracked. What it returns ends it. */
export const mountTree = (tree: () => JSX.Element): (() => void) =>
  createRoot((dispose) => {
    const resolved = children(tree)
    createRenderEffect(
      () => resolved(),
      () => undefined,
    )
    disposers.push(dispose)
    return dispose
  })

/** Reads `value` where a renderer would, so a list's rows are made and kept as on the page. */
export const rendered = <A,>(value: Accessor<A>): void => {
  createRenderEffect(
    () => value(),
    () => undefined,
  )
}

/** `body` run in a component, mounted; what it returns ends it. */
export const mounted = (body: () => void): (() => void) => {
  const Hooks = () => {
    body()
    return null
  }
  return mountTree(() => <Hooks />)
}

export const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** 0.2 s: twelve frames. */
export const LINEAR = { type: "tween", duration: 0.2, ease: "linear" } as const

/**
 * What a scene's misuse says, for `toThrow` and `toMatch`: its `code` first, then `text`, on the development
 * build; `text` alone on the production one, where a scene's misuse throws its message with no code.
 */
export const coded = (code: string, text: RegExp): RegExp => {
  if (DEV) return new RegExp(`\\[${code}\\].*${text.source}`)
  return text
}

export const meshOf = (): Mesh<BoxGeometry, MeshBasicMaterial> => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())

/** A scene with a mesh in it, on a wards-first `TestStage`, and its frames. `more`: what else its Stage is given. */
export const stageOf = (features?: Parameters<typeof TestStage.make>[0]["features"], more?: Pick<Parameters<typeof TestStage.make>[0], "reducedMotion">) => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 800 / 600, 0.1, 100)
  camera.position.set(0, 0, 8)
  camera.updateMatrixWorld()
  const mesh = meshOf()
  scene.add(mesh)
  const stage = TestStage.make({ scene, camera, size: { width: 800, height: 600 }, features, ...more })
  disposers.push(() => stage.dispose())
  /** `n` frames of the Host loop, Solid's updates applied before each, and the promises they settle after. */
  const frames = async (n: number): Promise<void> => {
    flush()
    await later()
    for (let i = 0; i < n; i++) {
      flush()
      stage.frame()
    }
    flush()
    await later()
  }
  return { scene, camera, mesh, stage, frames }
}
