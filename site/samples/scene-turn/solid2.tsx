import { animate, createFrameEffect, createRune, createStage, createWard, type StageWard } from "@wardic/solid/three"
import { createSignal, For } from "solid-js"
import * as THREE from "three"

const COLOURS = ["#e6dfd3", "#2f63b0", "#c2502f", "#4f8a63"]

/** A vase's profile, as [radius, height]: its outside up from the foot to a rolled lip, then its inside back down. */
const PROFILE = new THREE.SplineCurve(
  [
    [0.36, 0],
    [0.62, 0.3],
    [0.78, 0.75],
    [0.6, 1.2],
    [0.3, 1.5],
    [0.32, 1.7],
    [0.26, 1.66],
    [0.22, 1.4],
  ].map(([radius, height]) => new THREE.Vector2(radius, height)),
).getPoints(64)

/** Degrees the vase turns a pixel the pointer moves. */
const TURN = 0.5

/**
 * Turning `turns` by a pan on its own Subject, which moves nothing itself: a behaviour, as a rune. Each
 * move turns it by how far the pointer has gone since the pan began, and the release glides on at the
 * pointer's speed. Both in its Stage's frame, the end after the last move, so a quick flick lands in order.
 */
const turnsByPan = (turns: StageWard) =>
  createRune((ward) => {
    // The turn it has, read as a number: what a pan starts from.
    const turned = turns.read("rotateY")
    let from: number | undefined
    const turnedBy = (offset: number): number => {
      if (from === undefined) from = turned() as number
      return from + offset * TURN
    }
    createFrameEffect(ward.when("pan"), (pan) => {
      void animate(turns, { rotateY: turnedBy(pan.offset.x) }, { duration: 0 })
    })
    createFrameEffect(ward.when("panEnd"), (end) => {
      const rotateY = turnedBy(end.offset.x)
      from = undefined
      void animate(turns, { rotateY }, { type: "inertia", velocity: end.velocity.x * TURN, timeConstant: 700 })
    })
    return {}
  })

/** A vase on a turntable: hover lifts it, a drag turns it, and its glaze is the colour picked. */
function Scene(props: { readonly colour: string }) {
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight("#ffffff", "#8c8173", 2.2))
  const key = new THREE.DirectionalLight("#ffffff", 2)
  key.position.set(-3, 5, 4)
  scene.add(key)
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 50)
  camera.position.set(0, 1.7, 6.4)
  camera.lookAt(0, 0.85, 0)
  // Fourteen facets, flat-shaded: a turn shows as the light moves across them.
  const vase = new THREE.Mesh(new THREE.LatheGeometry(PROFILE, 14), new THREE.MeshStandardMaterial({ color: COLOURS[0], roughness: 0.3, flatShading: true, side: THREE.DoubleSide }))
  const turntable = new THREE.Group()
  turntable.add(vase)
  scene.add(turntable)

  // What moves, as data, with no Stage and no Subject yet: the turntable's turn; and the vase, lifted under
  // the pointer, its glaze springing to the colour picked in linear light, and turning the turntable by a
  // pan on it.
  const turns = createWard()
  const lifted = createWard(
    {
      whileHover: { y: 0.15 },
      animate: () => ({ color: props.colour }),
      transition: { type: "spring", bounce: 0.3, visualDuration: 0.4 },
    },
    turnsByPan(turns),
  )

  // The scene's Stage: its renderer, made in the browser, and a frame drawn only when something moves.
  const stage = createStage({ renderer: () => new THREE.WebGLRenderer({ antialias: true, alpha: true }), scene, camera, frameloop: "demand" })

  // Where each ward meets its Subject.
  stage.attach(turns, turntable)
  stage.attach(lifted, vase)

  return <div class="sample-scene" ref={stage} />
}

export default function TurnIt() {
  const [colour, setColour] = createSignal(COLOURS[0]!)
  return (
    <div class="sample-stack">
      <Scene colour={colour()} />
      <div class="sample-actions" role="group" aria-label="Glaze">
        <For each={COLOURS}>
          {(choice) => <button type="button" class="sample-glaze" style={{ background: choice }} aria-label={choice} aria-pressed={String(colour() === choice) as "true" | "false"} onClick={() => setColour(choice)} />}
        </For>
      </div>
    </div>
  )
}
