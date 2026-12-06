/**
 * The Solid hooks' second card (#885's PR 2; the Stage round, step 10): a Stage's lists and its
 * membership. Crates in a row, a row each of `stage.createWards`: one added drops in, one removed plays
 * its exit before it leaves the scene, and the rest move up. A swap, a `stage.createPresence`, plays the
 * last shape's exit before the next one enters. `stage.member()` joins each to the scene while it's on
 * show.
 *
 * @module
 */
import { createStage, stageLists } from "@wardic/three/solid"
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
    features: [stageLists],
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
  const rows = stage.createWards(
    crates,
    (row) => ({ subject: row.item, animate: () => ({ scale: 1, y: 0, x: (row.index() - (crates().length - 1) / 2) * GAP }) }),
    stage.member({ parent: row, dispose: true }),
    { initial: { scale: 0, y: 1.5 }, exit: EXIT, transition: SPRING },
  )
  // The shape there: the next one enters once the last has gone. Both are kept, so neither is disposed.
  const current = stage.createPresence(
    shape,
    (row) => {
      if (row.item === "box") return { subject: box }
      return { subject: ball }
    },
    stage.member({ parent: shapes }),
    { initial: { scale: 0, rotateY: -90 }, animate: { scale: 1, rotateY: 0 }, exit: { scale: 0, rotateY: 90 }, transition: SPRING },
  )
  // The shape whose ward is there: the one leaving, until it has gone.
  const shown = () => {
    const ward = current()
    if (ward === undefined) return "none"
    return ward.item
  }

  return (
    <article class="card" data-scenario="scene-objects">
      <header>
        <h2>A Stage's lists: joining and leaving</h2>
        <p>
          <code>stage.createWards(crates, …)</code> makes a ward for each crate, and <code>stage.member()</code> joins it to the row while it's on show: when its item goes,
          its <code>exit</code> plays before it leaves the scene. The shape above is a <code>stage.createPresence</code>: the next shape enters once the last has gone.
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
