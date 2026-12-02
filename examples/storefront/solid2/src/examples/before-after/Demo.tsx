import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { createAnimate, createDrag, createTransform } from "@wardic/solid"
import { type Accessor, createEffect, createMemo, createSignal, For, onSettled } from "solid-js"
import { wordOf } from "~/lib/words.ts"
import { createRune, createWard } from "@wardic/solid/hooks"

/** The pieces to compare, before and after their glaze. */
const PIECES = ["celadon-bowl", "moon-vase", "painted-jug"].map((id) => PRODUCTS.find((product) => product.id === id)!)

/** A label's look, by whether the handle is held: shown, or tucked up out of sight. */
const SHOWN = { true: { opacity: 1, y: 0 }, false: { opacity: 0, y: -6 } } as const

/** A label that shows while the handle is held. */
const showsWhile = (held: Accessor<boolean>) => createRune({ animate: () => SHOWN[wordOf(held())] })

/**
 * A before-and-after slider, as state: the frame it slides across and the handle the keyboard moves
 * (`frameRef`, `knobRef`, given to their elements), the frame's `width()`, and `slides`, the handle's
 * rune: it drags across the frame and stays where it's let go. A function rune, since it reads where
 * its handle is drawn and hears its drag. `onKeyDown` is the handle's key handler: it moves the handle a
 * tenth of the photo from where it's drawn, Home and End to either side, each press stepping on from
 * where the last one was sending it, until it gets there; a drag takes over from the keys.
 */
export function createCompare() {
  let frame!: HTMLDivElement
  let knob!: HTMLDivElement
  const [width, setWidth] = createSignal(480)
  onSettled(() => {
    const observer = new ResizeObserver(() => setWidth(frame.clientWidth))
    observer.observe(frame)
    return () => observer.disconnect()
  })
  const [, animate] = createAnimate()
  let aimed: number | undefined
  // Where the handle is drawn, from its ward once it's made.
  let drawnAt: Accessor<number> = () => 0
  const slides = createRune((handle) => {
    drawnAt = handle.read("x")
    // A drag takes over from the keys.
    createEffect(createDrag(handle), (sample) => {
      if (sample?.phase === "start") aimed = undefined
    })
    return { drag: "x", dragConstraints: () => frame, dragElastic: 0, dragMomentum: false, whileDrag: { scale: 1.1 } }
  })
  const onKeyDown = (event: KeyboardEvent) => {
    const room = width() / 2 - knob.offsetWidth / 2
    const from = aimed ?? drawnAt()
    const steps: Record<string, number> = { ArrowRight: from + width() / 10, ArrowLeft: from - width() / 10, Home: -room, End: room }
    const to = steps[event.key]
    if (to === undefined) return
    event.preventDefault()
    const target = Math.max(-room, Math.min(room, to))
    aimed = target
    void animate(knob, { x: target }, { type: "spring", bounce: 0, visualDuration: 0.25 }).then(() => {
      if (aimed === target) aimed = undefined
    })
  }
  return {
    width,
    frameRef: (el: Element) => void (frame = el as HTMLDivElement),
    knobRef: (el: Element) => void (knob = el as HTMLDivElement),
    slides,
    onKeyDown,
  }
}

/** A piece before its glaze and after the kiln: drag the handle, or move it with the arrow keys. */
export default function BeforeAfter() {
  const [piece, setPiece] = createSignal(PIECES[0]!)
  const slider = createCompare()
  const handle = createWard(slider.slides)
  // Where Wardic draws the handle, as it moves: the photo splits there, through a custom property.
  const x = handle.read("x")
  const frame = createWard({ style: { "--split": createTransform(x, (offset: number) => `calc(50% + ${offset}px)`) } })
  // The handle's own drag, as state: the labels show while it's held, both by one rune.
  const drag = createDrag(handle)
  const held = createMemo(() => {
    const sample = drag()
    return sample !== null && sample.phase !== "end"
  })
  const showsHeld = showsWhile(held)
  const before = createWard(showsHeld)
  const after = createWard(showsHeld)
  // The handle's place as the slider role says it, 0 to 100.
  const percent = createMemo(() => Math.round(50 + (x() / slider.width()) * 100))
  // Each element's props: its ward, and the element the hook measures or the keyboard moves.
  const frameProps = frame.with({ ref: slider.frameRef })
  const handleProps = handle.with({ ref: slider.knobRef })
  // The piece's photo, read by both images.
  const photo = createMemo(() => photoOf(piece().id))

  return (
    <div class="compare-demo">
      <div class="chips" role="group" aria-label="Piece">
        <For each={PIECES}>
          {(one) => (
            <button class="chip" aria-pressed={wordOf(piece() === one)} onClick={() => setPiece(one)}>
              {one.name}
            </button>
          )}
        </For>
      </div>
      <div class="compare" {...frameProps}>
        <img class="compare-after" src={photo().large} srcset={srcsetOf(photo())} sizes="(max-width: 640px) 100vw, 520px" alt={`${piece().name}, glazed`} />
        <img class="compare-before" src={photo().large} srcset={srcsetOf(photo())} sizes="(max-width: 640px) 100vw, 520px" alt="" />
        <span class="compare-label before" {...before}>
          Before the glaze
        </span>
        <span class="compare-label after" {...after}>
          After the kiln
        </span>
        <div
          class="compare-handle"
          {...handleProps}
          role="slider"
          tabindex="0"
          aria-label="Before the glaze, and after the kiln"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent()}
          aria-valuetext={`${percent()}% before the glaze`}
          onKeyDown={slider.onKeyDown}
        >
          <span class="compare-knob" aria-hidden="true">
            ◂ ▸
          </span>
        </div>
      </div>
    </div>
  )
}
