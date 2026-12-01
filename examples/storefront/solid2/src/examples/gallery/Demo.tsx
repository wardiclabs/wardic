import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createRuneWith, createWards } from "@wardic/solid/hooks"
import { createEffect, createMemo, createSignal, For } from "solid-js"
import { useReducedMotion } from "~/lib/preferences.tsx"

// A photo's motion, in runes that each do one thing. The first names what a photo is as it comes,
// shows and goes; the next two each say something of those names, and join by them.

// What a photo is called: "enter" as it comes, "center" while it shows, "exit" as it goes.
const stages = createRune({ initial: "enter", animate: "center", exit: "exit" })

// Where each name puts it: in from the side you're heading to, and out by the other. Both photos read
// which way you went from the one `custom` the slideshow gives them (below), each as it moves: a photo's
// ward is the hook's, not the photo's, so it's still there to read the way while its photo leaves.
const travels = createRune({
  variants: {
    enter: (way: number) => ({ x: way * 320 }),
    center: { x: 0 },
    exit: (way: number) => ({ x: way * -320 }),
  },
})

// How each name shows it: faded out at either side.
const fades = createRune({ variants: { enter: { opacity: 0 }, center: { opacity: 1 }, exit: { opacity: 0 } } })

// It travels on a spring, and fades on a short tween.
const glides = createRune({
  transition: {
    x: { type: "spring", stiffness: 300, damping: 32 },
    opacity: { type: "tween", duration: 0.2 },
  },
})

// A photo drags across, held at the centre and followed all the way: let go, it springs back.
const held = createRune({ drag: "x", dragConstraints: { left: 0, right: 0 }, dragElastic: 1 })

// In the hand, it gives a little.
const grabbed = createRune({ whileDrag: { scale: 0.97 } })

// A swipe, as Motion's slideshow judges one: the release's distance times its speed, across. A
// throw to the left goes forward, to the right back; anything softer springs back to the centre.
const SWIPE = 10_000
const swipeOf = (offset: number, velocity: number) => Math.abs(offset) * velocity
const stepOf = (offset: number, velocity: number) => {
  const swipe = swipeOf(offset, velocity)
  if (swipe < -SWIPE) return 1
  if (swipe > SWIPE) return -1
  return 0
}

const PIECES = ["lagoon-vase", "moon-vase", "bottle-vase", "tulip-bowl", "blossom-jar"].map((id) => {
  const piece = PRODUCTS.find((product) => product.id === id)
  if (piece === undefined) throw new Error(`No product "${id}"`)
  return piece
})

/**
 * A slideshow over `pieces`: one value that's both a rune, given to each photo's ward, and the controls
 * that step it (`createRuneWith`). A utility of this kind is how a hook hands back motion and an API
 * together: the photos take the rune beside their own, and the buttons and keys call the controls.
 *
 * - The rune gives each photo which way you went, its `custom`, and hears its release: a photo dragged
 *   and thrown far enough steps on, going out the way it was thrown.
 * - `piece()` is the photo showing and `at()` its place. `go(to)` shows another, round the ends, and
 *   says which way it went: the new photo comes in from that side and the old one leaves by the other.
 */
export function createSlideshow(pieces: ReadonlyArray<Product>) {
  const [at, setAt] = createSignal(0)
  // +1 forward, -1 back: set as the photo changes, so both photos read it.
  const [direction, setDirection] = createSignal(1)
  // Under reduced motion the photos cross-fade in place: the slide has no distance. (Left to the
  // rule for positional values, a leaving photo would jump aside at once and fade there.) The
  // system's setting, or the header's switch.
  const reduced = useReducedMotion()
  const way = createMemo(() => direction() * Number(!reduced()))
  const piece = createMemo(() => pieces[at()] as Product)
  const go = (to: number) => {
    if (to === at()) return
    setDirection(Math.sign(to - at()))
    setAt((to + pieces.length) % pieces.length)
  }
  return createRuneWith(
    // Each photo's release, heard on its own ward: a swipe steps. Only the photo showing counts: one
    // already on its way out has been swiped.
    createRune((ward) => {
      createEffect(ward.when("dragEnd"), ({ offset, velocity }) => {
        if (ward.exiting()) return
        const step = stepOf(offset.x, velocity.x)
        if (step !== 0) go(at() + step)
      })
      return { custom: way }
    }),
    { piece, at, go },
  )
}

/**
 * A gallery of `pieces`, one photo at a time, as motion and state with no markup: `photos()` is a ward
 * for each photo on the stage, the one showing and the one it took the place of until that has slid
 * off, and `slideshow` steps them. The first photo is there as the page opens; only a change slides.
 */
export function createGallery(pieces: ReadonlyArray<Product>) {
  const slideshow = createSlideshow(pieces)
  const photos = createWards({ value: slideshow.piece, key: (shown) => shown.id, initial: false }, stages, travels, fades, glides, held, grabbed, slideshow)
  return { photos, slideshow }
}

export default function Gallery() {
  const { photos, slideshow } = createGallery(PIECES)

  return (
    <div class="gallery">
      <div
        class="gallery-stage"
        tabindex="0"
        role="region"
        aria-roledescription="carousel"
        aria-label="Photos: left and right arrow keys move between them"
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") slideshow.go(slideshow.at() + 1)
          if (event.key === "ArrowLeft") slideshow.go(slideshow.at() - 1)
        }}
      >
        <For each={photos()}>
          {(slide) => {
            // A row's item follows its key: read where it's followed.
            const photo = createMemo(() => photoOf(slide.item.id))
            return (
              // No `draggable` here: a ward that drags sets `draggable="false"` itself, so the browser
              // doesn't start a drag of the image and cancel the ward's. `draggable={false}` written
              // after the spread takes that off again: Solid drops an attribute that's `false`.
              <img
                class="gallery-photo"
                {...slide}
                src={photo().large}
                srcset={srcsetOf(photo())}
                sizes="(max-width: 640px) 100vw, 560px"
                width={photo().width}
                height={photo().height}
                alt={slide.item.name}
              />
            )
          }}
        </For>
        <button class="icon-button gallery-prev" aria-label="Previous photo" onClick={() => slideshow.go(slideshow.at() - 1)}>
          ‹
        </button>
        <button class="icon-button gallery-next" aria-label="Next photo" onClick={() => slideshow.go(slideshow.at() + 1)}>
          ›
        </button>
      </div>
      <p class="gallery-caption" aria-live="polite">
        <strong>{slideshow.piece().name}</strong> · {slideshow.at() + 1} of {PIECES.length}
      </p>
      <ol class="thumbs">
        <For each={PIECES}>
          {(piece, index) => {
            const photo = photoOf(piece.id)
            return (
              <li>
                <button class="thumb" aria-label={`Show ${piece.name}`} aria-pressed={String(index() === slideshow.at()) as "true" | "false"} onClick={() => slideshow.go(index())}>
                  <img src={photo.small} width={photo.width} height={photo.height} alt="" />
                </button>
              </li>
            )
          }}
        </For>
      </ol>
    </div>
  )
}
