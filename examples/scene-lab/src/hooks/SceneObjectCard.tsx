/**
 * The Solid hooks' second card (#885's PR 2; the Stage API rethink's step 8): a scene's lists, and joining
 * the scene. Crates in a row, a row each of `createWards`: one added drops in, one removed plays its exit
 * before it leaves the scene, and the rest move up. A swap, a `createPresence`, plays the last shape's
 * exit before the next one enters. Attached with a `parent`, each joins the scene while it's on show.
 *
 * @module
 */
import { createPresence, createStage, createWard, createWards } from "@wardic/solid/three"
import { createSignal, onSettled } from "solid-js"
import * as THREE from "three"

const SPRING = { type: "spring", bounce: 0.3, visualDuration: 0.45 } as const
const EXIT = { scale: 0, y: -1.2, transition: { type: "tween", duration: 0.35, ease: "easeIn" } } as const
const GAP = 1.15

/** A crate of its own: its geometry and material its own too, disposed once it has left. */
const crateMesh = (): THREE.Mesh => new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: "#ff8a3d", roughness: 0.5 }))

export const SceneObjectCard = () => {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color("#10131a")
  scene.add(new THREE.AmbientLight("#ffffff", 0.6))
  const sun = new THREE.DirectionalLight("#ffffff", 2.2)
  sun.position.set(3, 5, 6)
  scene.add(sun)
  const camera = new THREE.PerspectiveCamera(45, 480 / 300, 0.1, 100)
  camera.position.set(0, 1.2, 7.5)
  camera.lookAt(0, 0.2, 0)
  const row = new THREE.Group()
  scene.add(row)
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: "#4fd1c5" }))
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 16), new THREE.MeshStandardMaterial({ color: "#a78bfa" }))
  const shapes = new THREE.Group()
  shapes.position.set(0, 1.6, 0)
  scene.add(shapes)
  const stage = createStage({
    renderer: () => {
      const renderer = new THREE.WebGLRenderer({ antialias: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      return renderer
    },
    scene,
    camera,
    frameloop: "demand",
  })

  const [crates, setCrates] = createSignal<ReadonlyArray<THREE.Mesh>>([crateMesh(), crateMesh(), crateMesh()])
  const [shape, setShape] = createSignal<"box" | "ball">("box")
  // What's in the scene now, read twice a second: a crate that's exiting is still in it.
  const [inScene, setInScene] = createSignal(0)
  const [shapesIn, setShapesIn] = createSignal(0)
  onSettled(() => {
    const timer = setInterval(() => {
      setInScene(row.children.length)
      setShapesIn(shapes.children.length)
    }, 100)
    return () => clearInterval(timer)
  })

  // A crate: drops in at its place in the row, moves when the row does, and sinks away as it leaves.
  const rows = createWards(crates, (each) => ({ animate: () => ({ scale: 1, y: 0, x: (each.index() - (crates().length - 1) / 2) * GAP }) }), {
    initial: { scale: 0, y: 1.5 },
    exit: EXIT,
    transition: SPRING,
  })
  // Each row's ward to its crate, which joins the row while it's on show and is disposed once it has left.
  stage.attach(rows, (each) => each.item, { parent: row, dispose: true })
  // The shape there: the next one enters once the last has gone. Both are kept, so neither is disposed.
  const swaps = createWard({ initial: { scale: 0, rotateY: -90 }, animate: { scale: 1, rotateY: 0 }, exit: { scale: 0, rotateY: 90 }, transition: SPRING })
  const current = createPresence(swaps, shape)
  const SHAPES = { box, ball }
  // The one ward's Subject follows the shape on show: the one leaving, until it has gone.
  stage.attach(
    swaps,
    () => {
      const now = current()
      if (now === undefined) return undefined
      return SHAPES[now]
    },
    { parent: shapes },
  )
  const shown = () => {
    const now = current()
    if (now === undefined) return "none"
    return now
  }

  return (
    <article class="card" data-scenario="scene-objects">
      <header>
        <h2>A scene's lists: joining and leaving</h2>
        <p>
          <code>createWards(crates, …)</code> makes a ward for each crate, and <code>stage.attach(rows, (row) =&gt; row.item, {"{"} parent {"}"})</code> joins each to the row
          while it's on show: when its item goes, its <code>exit</code> plays before it leaves the scene. The shape above is a <code>createPresence</code>: the next shape
          enters once the last has gone.
        </p>
      </header>
      <div class="viewport" ref={stage} />
      <div class="controls">
        <button type="button" onClick={() => setCrates((list) => [...list, crateMesh()])}>
          Add a crate
        </button>
        <button type="button" onClick={() => setCrates((list) => list.slice(0, -1))}>
          Remove the last
        </button>
        <button
          type="button"
          onClick={() =>
            setShape((now) => {
              if (now === "box") return "ball"
              return "box"
            })
          }
        >
          Swap the shape
        </button>
      </div>
      <output data-listed={crates().length} data-rows={rows().length} data-in-scene={inScene()} data-shapes={shapesIn()} data-shape={shown()}>
        {crates().length} crates listed · {rows().length} rows · {inScene()} in the scene · {shapesIn()} shapes · the {shown()}
      </output>
    </article>
  )
}
