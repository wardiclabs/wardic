/**
 * The Solid hooks' seventh card (#885's PR 6; the Stage API rethink's step 8): a pan on a mesh. The dial's
 * own ward hears a pan on it, which moves nothing: the app turns the dial itself, in a Frame effect over
 * `turner.when("pan")`, as the pointer goes round its centre. The ward's `hovering()` and `pressing()`
 * tell the pointer over it and down on it.
 *
 * @module
 */
import { createFrameEffect, createStage, createWard } from "@wardic/solid/three"
import { createEffect, createSignal, onSettled, Show } from "solid-js"
import * as THREE from "three"

/** How near the dial's centre, in pixels, the pointer turns nothing: there its angle around the centre jumps. */
const DEAD_ZONE = 12

export const PanCard = () => {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color("#10131a")
  scene.add(new THREE.AmbientLight("#ffffff", 0.6))
  const sun = new THREE.DirectionalLight("#ffffff", 2.2)
  sun.position.set(2, 4, 6)
  scene.add(sun)
  const camera = new THREE.PerspectiveCamera(45, 480 / 300, 0.1, 100)
  camera.position.set(0, 0, 6)
  // The dial faces the camera, its notch showing how far it's turned.
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#3a4456", roughness: 0.5 }))
  const notch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.1), new THREE.MeshStandardMaterial({ color: "#ffd166" }))
  notch.position.set(0, 0.62, 0.2)
  dial.add(notch)
  scene.add(dial)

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

  // The dial's angle, in degrees, read ten times a second.
  let angle = 0
  const [shown, setShown] = createSignal(0)
  onSettled(() => {
    const timer = setInterval(() => setShown(angle), 100)
    return () => clearInterval(timer)
  })

  let viewport!: HTMLDivElement
  const centre = new THREE.Vector3()

  /** The pointer's angle around the dial's centre on the screen, in degrees, clockwise; `undefined` too near the centre. */
  const aroundDial = (x: number, y: number): number | undefined => {
    camera.updateMatrixWorld()
    centre.setFromMatrixPosition(dial.matrixWorld).project(camera)
    const rect = viewport.getBoundingClientRect()
    const dx = x - (rect.left + ((centre.x + 1) / 2) * rect.width)
    const dy = y - (rect.top + ((1 - centre.y) / 2) * rect.height)
    if (Math.hypot(dx, dy) < DEAD_ZONE) return undefined
    return THREE.MathUtils.radToDeg(Math.atan2(dy, dx))
  }

  // The dial's own ward: it hears the pointer on the dial, and a pan moves nothing.
  const turner = createWard()
  stage.attach(turner, dial)
  // Where the pan is: none yet, moving, or ended.
  const [phase, setPhase] = createSignal<"none" | "move" | "end">("none")
  // The app's own turn, from the pan: the dial turns as the pointer goes round its centre, from where the
  // pan went down. Where the pointer was around it at the last move, through the pan.
  let last: number | undefined
  createFrameEffect(turner.when("pan"), (info) => {
    // The pan's first move: from its down, where `point` less `offset` was.
    if (last === undefined) last = aroundDial(info.point.x - info.offset.x, info.point.y - info.offset.y)
    const now = aroundDial(info.point.x, info.point.y)
    if (last !== undefined && now !== undefined) {
      // The shorter way round, so crossing ±180° turns on rather than back.
      const step = ((now - last + 540) % 360) - 180
      // Clockwise on the screen is a negative turn about z, which faces the camera.
      angle -= step
      dial.rotation.z = THREE.MathUtils.degToRad(angle)
    }
    if (now !== undefined) last = now
  })
  // The pan over, in the Stage's frame too, and made after the turn: Frame effects run in the order they're
  // made, so a pan that ends before the frame after its last move still turns the dial by that move first.
  // An effect would clear it at once, and that frame's turn would start from the pan's down again.
  createFrameEffect(turner.when("panEnd"), () => {
    last = undefined
  })
  createEffect(turner.when("pan"), () => {
    setPhase("move")
  })
  createEffect(turner.when("panEnd"), () => {
    setPhase("end")
  })

  return (
    <article class="card" data-scenario="pan">
      <header>
        <h2>A pan on a mesh</h2>
        <p>
          The dial's own ward, attached with <code>stage.attach(turner, dial)</code>, hears a pan on it through the scene's raycast, and a pan moves nothing: the app turns
          the dial in a Frame effect over <code>turner.when("pan")</code>, as the pointer goes round its centre. The ward's <code>hovering()</code> and <code>pressing()</code> tell the pointer over it
          and down on it.
        </p>
      </header>
      <div class="viewport" ref={[stage, (element: HTMLDivElement) => (viewport = element)]} />
      <output data-hovered={String(turner.hovering())} data-pressed={String(turner.pressing())} data-phase={phase()} data-angle={shown().toFixed(0)}>
        <Show when={turner.hovering()} fallback="point at the dial">
          over the dial
        </Show>
        {" · "}
        <Show when={turner.pressing()} fallback="not pressed">
          pressed
        </Show>
        {` · pan ${phase()} · ${shown().toFixed(0)}°`}
      </output>
    </article>
  )
}
