/**
 * A piece's scene over its photo (#934), as each of the storefront's 3D examples shows one: the photo from
 * the server, the scene once the page has settled in a browser that can draw WebGL, fading in over the
 * photo once it has drawn its first frame. Where a browser can't draw it, the photo stays.
 *
 * @module
 */
import type { JSX } from "@solidjs/web"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { createRune, createWard } from "@wardic/solid/hooks"
import { type Accessor, createSignal, onSettled, Show } from "solid-js"
import type { Object3D } from "three"
import { canDrawWebGL } from "~/lib/pottery.ts"

// The photo and the scene cross over in half a second; the scene starts unseen, over the photo.
const crossover = createRune({ transition: { duration: 0.5 } })
const unseen = createRune({ initial: { opacity: 0 } })

/**
 * The photo and the scene crossing over, as motion with no markup: spread `photo` on the photo and
 * `scene` on the scene's box. Once `drawn()` says the scene has drawn its first frame, the photo fades
 * out as the scene fades in.
 */
export function createCrossover(drawn: Accessor<boolean>) {
  const photo = createWard({ animate: () => ({ opacity: 1 - Number(drawn()) }) }, crossover)
  const scene = createWard(unseen, { animate: () => ({ opacity: Number(drawn()) }) }, crossover)
  return { photo, scene }
}

export function SceneView(props: {
  /** The catalogue piece whose photo shows until the scene has drawn. */
  readonly piece: string
  readonly alt: string
  /** The scene, given what to call once it has drawn its first frame. */
  readonly children: (drawn: () => void) => JSX.Element
  readonly onPointerMove?: (event: PointerEvent) => void
  readonly onPointerLeave?: () => void
}) {
  const photo = photoOf(props.piece)
  const [webgl, setWebgl] = createSignal(false)
  const [drawn, setDrawn] = createSignal(false)
  const crossing = createCrossover(drawn)
  onSettled(() => {
    setWebgl(canDrawWebGL())
  })
  return (
    <div class="scene-view" onPointerMove={(event) => props.onPointerMove?.(event)} onPointerLeave={() => props.onPointerLeave?.()}>
      <img class="scene-poster" src={photo.small} srcset={srcsetOf(photo)} sizes="(min-width: 760px) 640px, 100vw" alt={props.alt} {...crossing.photo} />
      <Show when={webgl()}>
        <div class="scene-canvas" {...crossing.scene}>
          {props.children(() => setDrawn(true))}
        </div>
      </Show>
    </div>
  )
}

/** Calls `onDrawn` once `mesh` has been drawn the first time: three tells each mesh it draws. */
export const onFirstDraw = (mesh: Object3D, onDrawn: () => void): void => {
  mesh.onAfterRender = () => {
    mesh.onAfterRender = () => undefined
    onDrawn()
  }
}
