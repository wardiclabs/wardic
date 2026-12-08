// A scene, wards first, rendered on a server and hydrated (`scene.hydrate.browser.test.tsx`; S10): one
// module for both renders, loaded with Solid 2's server compile in Node and its hydratable client compile
// in the browser.
import type { JSX } from "@solidjs/web"
import { createFrameEffect, createPresence, createRune, createStage, createWard, createWards, type RendererLike } from "@wardic/solid/three"
import { createMemo, createSignal } from "solid-js"
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from "three"

/** What the scene did in the browser: where its crate's ward drew it, each rune's `ref`, and its rows. */
export const seen: { x: number; refs: Array<string>; rows: number; joined: number } = { x: 0, refs: [], rows: 0, joined: 0 }

const meshOf = (): Mesh => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial())

/** A renderer that draws nothing, its loop the browser's frames: made in the browser alone, once the page has settled. */
const standIn = (): RendererLike => {
  let looping: ((time: number) => void) | null = null
  const tick = (time: number): void => {
    if (looping === null) return
    looping(time)
    requestAnimationFrame(tick)
  }
  return {
    domElement: document.createElement("canvas"),
    setSize: () => undefined,
    setAnimationLoop: (callback) => {
      looping = callback
      if (callback !== null) requestAnimationFrame(tick)
    },
    render: () => undefined,
  }
}

/** A button that counts its clicks, after the scene's hooks: live only where hydration claimed the server's own. */
const Counter = (): JSX.Element => {
  const [count, setCount] = createSignal(0)
  return (
    <button data-k="after" onClick={() => setCount((n) => n + 1)}>
      clicked {count()}
    </button>
  )
}

/** A component after the scene's, with a memo of its own: its key comes after whatever the scene's hooks took. */
const Tail = (): JSX.Element => {
  const label = createMemo(() => "tail")
  return <b data-k="tail">{label()}</b>
}

/** The smallest scene: a Stage whose renderer is a factory, and one ward attached. */
export const HPlain = (): JSX.Element => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 4 / 3, 0.1, 100)
  camera.position.set(0, 0, 8)
  const mesh = meshOf()
  scene.add(mesh)
  const stage = createStage({ renderer: standIn, scene, camera })
  const crate = createWard({ initial: { x: 0 }, animate: { x: 1 }, transition: { type: "tween", duration: 0.1 } })
  stage.attach(crate, mesh)
  createFrameEffect(crate.read("x"), (x) => {
    seen.x = x as number
  })
  return (
    <section>
      <div data-k="viewport" ref={stage} />
      <Counter />
      <Tail />
    </section>
  )
}

/**
 * A scene with a `show` ward that has a function rune and a Frame effect, a list's rows and a presence,
 * each attached, before a viewport, a button and a component: what a scene's hooks make takes the ids a
 * server's took, or what's after them would miss the server's.
 */
export const HScene = (): JSX.Element => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 4 / 3, 0.1, 100)
  camera.position.set(0, 0, 8)
  const crateMesh = meshOf()
  scene.add(crateMesh)
  const shelf = new Group()
  scene.add(shelf)
  const items = [meshOf(), meshOf()]
  const label = meshOf()
  const open = (): boolean => true
  const value = (): string => "a"

  const watched = createRune((ward) => {
    createFrameEffect(ward.read("x"), (x) => {
      seen.x = x as number
    })
    return { ref: () => void seen.refs.push("a function rune's") }
  })
  const crate = createWard({ show: open, initial: { x: 0 }, animate: { x: 1 }, exit: { x: 0 }, transition: { type: "tween", duration: 0.1 } }, watched, {
    ref: () => void seen.refs.push("a constant's"),
  })
  const rows = createWards(() => items, { initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 } })
  const swaps = createWard({ initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 } })
  const shown = createPresence(swaps, value)

  const stage = createStage({ renderer: standIn, scene, camera })
  stage.attach(crate, crateMesh)
  stage.attach(rows, (row) => row.item, { parent: shelf })
  stage.attach(
    swaps,
    () => {
      if (shown() === undefined) return undefined
      return label
    },
    { parent: scene },
  )
  createFrameEffect(stage, rows, (now) => {
    seen.rows = now.length
    seen.joined = shelf.children.length
  })

  return (
    <section>
      <div data-k="viewport" ref={stage} />
      <Counter />
      <Tail />
    </section>
  )
}
