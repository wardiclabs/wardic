import { FAMILIES, familyName, GLAZES, type Glaze } from "@wardic/example-storefront-shared/glazes"
import { createReducedMotion } from "@wardic/solid"
import { animate, createFrameEffect, createRune, createStage, createWard, type StageWard } from "@wardic/solid/three"
import { type Accessor, createSignal, For, untrack } from "solid-js"
import { wordOf } from "~/lib/words.ts"
import * as THREE from "three"
import { contactShadow, FINISH, hexOf, lightStudio, moonVase } from "~/lib/pottery.ts"
import { onFirstDraw, SceneView } from "~/lib/scene-view.tsx"

/** The vase's own satin white, then the middle gloss of each of the glaze library's families, under the family's name. */
const MOON_WHITE: Glaze = { id: "moon-white", name: "Moon white", family: "ash", finish: "satin", hue: 80, saturation: 10, lightness: 90 }
const CHOICES: ReadonlyArray<Glaze> = [
  MOON_WHITE,
  ...FAMILIES.map((family) => {
    const glosses = GLAZES.filter((glaze) => glaze.family === family.id && glaze.finish === "gloss")
    return { ...glosses[Math.floor(glosses.length / 2)]!, name: familyName(family.id) }
  }),
]

/** Degrees the vase turns a pixel the pointer moves. */
const TURN = 0.5
const LEAN = { type: "spring", bounce: 0.2, visualDuration: 0.6 } as const

/** Where the pointer is over the view, from -1 to 1 on each axis: the vase leans toward it. */
interface Lean {
  readonly x: number
  readonly y: number
}

/** Lifted under the pointer, on a lively spring. */
const lifts = createRune({ whileHover: { y: 0.12 }, transition: { type: "spring", bounce: 0.35, visualDuration: 0.4 } })

/** Glazed with what `glaze` gives, flowing over it in linear light. */
const glazedWith = (glaze: Accessor<Glaze>) =>
  createRune({
    animate: () => ({ color: hexOf(glaze()), ...FINISH[glaze().finish] }),
    transition: { type: "tween", duration: 0.7, ease: "easeInOut" },
  })

/** Leaning toward where `lean` says the pointer is. */
const leaningTo = (lean: Accessor<Lean>) => createRune({ animate: () => ({ rotateX: lean().y * 6, rotateZ: -lean().x * 6 }), transition: LEAN })

/**
 * Turning `turns` by a pan on its own Subject, which moves nothing itself: a behaviour, as a rune. Each
 * move turns it by how far the pointer has gone since the pan began, and the release glides on at the
 * pointer's speed. Both in its Stage's frame, the end after the last move, so a quick flick lands in order.
 */
const turnsByPan = (turns: StageWard) =>
  createRune((ward) => {
    const turned = turns.read("rotateY")
    let from: number | undefined
    /** Where `offset` pixels of the pan turn it to, from where it stood as the pan began. */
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
      void animate(turns, { rotateY }, { type: "inertia", velocity: end.velocity.x * TURN, power: 0.5, timeConstant: 700 })
    })
    return {}
  })

/** The scene: the vase on a turntable, which leans toward the pointer; drawn once this browser can. */
function Scene(props: { readonly glaze: Accessor<Glaze>; readonly lean: Accessor<Lean>; readonly onDrawn: () => void }) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 50)
  camera.position.set(0, 2.3, 8.2)
  camera.lookAt(0, 0.95, 0)
  // The vase turns on its turntable, and the two lean as one toward the pointer.
  const { piece, body } = moonVase(untrack(props.glaze))
  const turntable = new THREE.Group()
  const lean = new THREE.Group()
  turntable.add(piece)
  lean.add(turntable)
  const shadow = contactShadow(1.5)
  scene.add(lean, shadow)
  onFirstDraw(body, props.onDrawn)

  // What moves, as data, with no Stage and no Subject yet: the turntable's turn; the vase, which lifts
  // under the pointer and turns the turntable by a pan on it; its body, which takes the glaze picked;
  // and the lean of the two toward the pointer.
  const turns = createWard()
  const vase = createWard(lifts, turnsByPan(turns))
  const glaze = createWard(glazedWith(() => props.glaze()))
  const leans = createWard(leaningTo(() => props.lean()))

  const stage = createStage({
    renderer: () => {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      lightStudio(scene, renderer)
      return renderer
    },
    scene,
    camera,
    frameloop: "demand",
  })

  // Where each ward meets its Subject: the scene's `<div {...ward} />`.
  stage.attach(turns, turntable)
  stage.attach(vase, piece)
  stage.attach(glaze, body)
  stage.attach(leans, lean)

  // The shadow under it, in the frame the vase lifts in: smaller and fainter the higher it is.
  createFrameEffect(vase.read("y"), (y) => {
    shadow.scale.setScalar(1 - (y as number) * 0.9)
    shadow.material.opacity = 1 - (y as number) * 3
  })

  // Until the visitor first takes it, the vase turns slowly on its own.
  const still = createReducedMotion()
  if (!untrack(still)) void animate(turns, { rotateY: [0, 360] }, { duration: 40, ease: "linear", repeat: Infinity })

  return <div class="scene-stage" ref={stage} />
}

/** The Moon Vase in 3D: drag it round, and pick a glaze. */
export default function TurnTheVase() {
  const [glaze, setGlaze] = createSignal(MOON_WHITE)
  const [lean, setLean] = createSignal<Lean>({ x: 0, y: 0 })
  const onPointerMove = (event: PointerEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    setLean({ x: ((event.clientX - box.left) / box.width) * 2 - 1, y: ((event.clientY - box.top) / box.height) * 2 - 1 })
  }

  return (
    <div class="scene-demo">
      <SceneView piece="moon-vase" alt="The Moon Vase" onPointerMove={onPointerMove} onPointerLeave={() => setLean({ x: 0, y: 0 })}>
        {(drawn) => <Scene glaze={glaze} lean={lean} onDrawn={drawn} />}
      </SceneView>
      <div class="chips" role="group" aria-label="Glaze">
        <For each={CHOICES}>
          {(choice) => (
            <button type="button" class="chip" aria-pressed={wordOf(glaze().id === choice.id)} onClick={() => setGlaze(choice)}>
              <span class="swatch" style={{ background: hexOf(choice) }} />
              {choice.name}
            </button>
          )}
        </For>
      </div>
      <p class="scene-readout">
        {glaze().name}, {glaze().finish} · <span class="muted">drag the vase to turn it</span>
      </p>
    </div>
  )
}
