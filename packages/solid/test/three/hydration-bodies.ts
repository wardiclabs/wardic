// What `@wardic/solid/three`'s hydration seams share (S10): a scene component's body for each of a scene's
// hooks, run in a browser's build (`hydration.three.test.tsx`) and in a server's (`hydration.ssr.test.tsx`),
// and how many of its owner's hydration ids each takes, which is the same number on both or the page's
// elements after it miss the server's.
//
// A scene's hooks take none: a server's Stage runs nothing, so a browser's makes what it makes under ids of
// its own. The few that do take one are made where the component's body runs on both, by the same code.
import { createFrameEffect, createGrip, createPresence, createRune, createWard, createWards, type ThreeStage } from "@wardic/solid/three"
import { createMemo, createRenderEffect, createRoot, getOwner, untrack } from "solid-js"
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Scene } from "three"

/** What a body is given: a Stage to attach on, its scene and a mesh in it. */
export interface Parts {
  readonly stage: Pick<ThreeStage, "attach">
  readonly scene: Scene
  readonly mesh: Mesh<BoxGeometry, MeshBasicMaterial>
}

const meshOf = (): Mesh<BoxGeometry, MeshBasicMaterial> => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())
const LINEAR = { type: "tween", duration: 0.2, ease: "linear" } as const
/** A `show` that's on: an accessor, as a signal's is. */
const OPEN = (): boolean => true

/** A scene component's body, by the hook it's a case of. */
export const BODIES = {
  "a ward attached": ({ stage, mesh }: Parts) => {
    stage.attach(createWard({ initial: { x: 0 }, animate: { x: 1 }, whileHover: { scale: 1.1 }, transition: LINEAR }), mesh)
  },
  "a ward attached to an accessor's Subject": ({ stage, mesh }: Parts) => {
    stage.attach(createWard({ animate: { x: 1 }, transition: LINEAR }), () => mesh)
  },
  "a ward with a `show`, hidden where it is": ({ stage, mesh }: Parts) => {
    stage.attach(createWard({ show: OPEN, initial: { x: 0 }, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR }), mesh)
  },
  "a ward with a `show` that joins the scene": ({ stage, scene }: Parts) => {
    stage.attach(createWard({ show: OPEN, animate: { x: 1 }, exit: { x: 0 }, transition: LINEAR }), meshOf(), { parent: scene, dispose: true })
  },
  "a function rune": ({ stage, mesh }: Parts) => {
    const lifts = createRune((ward) => {
      ward.on("settled", () => undefined)
      void ward.next("settled")
      return { animate: () => ({ y: Number(ward.hovering()) }), ref: () => undefined }
    })
    stage.attach(createWard(lifts, { transition: LINEAR }), mesh)
  },
  "a function rune with a `when` taken in its body": ({ stage, mesh }: Parts) => {
    const watched = createRune((ward) => {
      void ward.when("settled")
      return { animate: { x: 1 } }
    })
    stage.attach(createWard(watched, { transition: LINEAR }), mesh)
  },
  "a Frame effect over a ward's read, and one that names its Stage": ({ stage, mesh }: Parts) => {
    const crate = createWard({ animate: { x: 1 }, transition: LINEAR })
    createFrameEffect(crate.read("x"), () => undefined)
    createFrameEffect(
      () => (crate.read("x")() as number) * 2,
      () => undefined,
    )
    stage.attach(crate, mesh)
    createFrameEffect(
      stage,
      () => 1,
      () => undefined,
    )
  },
  "a list's rows, read by a renderer's effect": ({ stage, scene }: Parts) => {
    const shelf = new Group()
    scene.add(shelf)
    const items = [meshOf(), meshOf()]
    const rows = createWards(() => items, (row) => ({ animate: () => ({ x: row.index() }) }), { initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR })
    stage.attach(rows, (row) => row.item, { parent: shelf })
    createRenderEffect(
      () => rows(),
      () => undefined,
    )
  },
  "a presence": ({ stage, scene }: Parts) => {
    const label = meshOf()
    const swaps = createWard({ initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 }, transition: LINEAR })
    const shown = createPresence(swaps, (): string | undefined => "a")
    const subject = (): Mesh | undefined => {
      if (shown() === undefined) return undefined
      return label
    }
    stage.attach(swaps, subject, { parent: scene })
  },
  "a ward that drags, and its grip": ({ stage, mesh }: Parts) => {
    const knob = meshOf()
    mesh.add(knob)
    const crate = createWard({ drag: "x" })
    stage.attach(crate, mesh)
    stage.attach(createWard(createGrip(crate)), knob)
  },
} satisfies Record<string, (parts: Parts) => void>

export type Case = keyof typeof BODIES

/**
 * The ids each body takes of its owner's, in a browser and on a server alike. None, but for what's made in
 * the body itself by code both run: a `when` (a memo over its events), a presence's value on show (a memo),
 * and the app's own effect that reads a list's rows.
 */
export const TAKEN: Readonly<Record<Case, number>> = {
  "a ward attached": 0,
  "a ward attached to an accessor's Subject": 0,
  "a ward with a `show`, hidden where it is": 0,
  "a ward with a `show` that joins the scene": 0,
  "a function rune": 0,
  "a function rune with a `when` taken in its body": 1,
  "a Frame effect over a ward's read, and one that names its Stage": 0,
  "a list's rows, read by a renderer's effect": 1,
  "a presence": 1,
  "a ward that drags, and its grip": 0,
}

/** The id the next computation made here takes: a memo's own, read from inside it. */
export const nextId = (): string | undefined => {
  const probe = createMemo(() => (getOwner() as { readonly id?: string } | null)?.id)
  return untrack(probe)
}

/** `count` of the owner's ids, taken as a body would take them. */
export const taking = (count: number): void => {
  for (let i = 0; i < count; i++) {
    const taken = createMemo(() => i)
    void taken
  }
}

/** The id left after `body`, run as a component's body under an owner that counts them. `keep`: its root's disposer. */
export const idAfter = (body: () => void, keep: (dispose: () => void) => void = () => undefined): string | undefined =>
  createRoot(
    (dispose) => {
      keep(dispose)
      body()
      return nextId()
    },
    { id: "scene" },
  )
