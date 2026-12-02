import { photoOf } from "@wardic/example-storefront-shared/images"
import { createSpring, createTransform, type WardPointInfo } from "@wardic/solid"
import { createRune, createWard } from "@wardic/solid/hooks"
import { createEffect, createSignal, untrack } from "solid-js"
import { useReducedMotion } from "~/lib/preferences.tsx"

// Hover or press names a variant on the photo; the lens follows it, and grows in.
const lookStates = { rest: {}, looking: {} }
const growIn = {
  rest: { opacity: 0, scale: 0.6 },
  looking: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 400, damping: 28 } },
} as const

/**
 * A magnifier, as state: give it any image. `tracks` is the photo's rune, for the element the image sits
 * in: a hover or a press there names "looking", and the pointer over it places the lens. `magnifies` is
 * the lens's, which follows the photo's ward: it grows in as it looks, under the pointer. `zoom` is how
 * much larger the lens shows it, and `size` the lens's width, as the stylesheet draws it.
 */
export function createMagnifier(options: { readonly image: string; readonly zoom?: number; readonly size?: number }) {
  const zoom = options.zoom ?? 2.5
  const size = options.size ?? 160
  const reduced = useReducedMotion()
  // Where the pointer is over the photo, from its corner, and how wide the photo is drawn.
  const [pointerX, setPointerX] = createSignal(size)
  const [pointerY, setPointerY] = createSignal(size)
  const [width, setWidth] = createSignal(0)
  // The lens follows the pointer on a spring: it glides after it, and settles where it stops.
  const x = createSpring(pointerX, { stiffness: 380, damping: 32 })
  const y = createSpring(pointerY, { stiffness: 380, damping: 32 })
  // The photo inside the lens, placed so its centre shows what's under the lens, `zoom` times larger:
  // a custom property each, which the stylesheet's `background-position` reads.
  const insideX = createTransform(x, (at: number) => `${size / 2 - at * zoom}px`)
  const insideY = createTransform(y, (at: number) => `${size / 2 - at * zoom}px`)

  // The lens, put over a point in the viewport, on the photo it's over (#397: no `ref`).
  const follow = ({ point, element }: WardPointInfo) => {
    const box = element.getBoundingClientRect()
    const atX = point.x - box.left
    const atY = point.y - box.top
    setWidth(box.width)
    setPointerX(atX)
    setPointerY(atY)
    // Under reduced motion the lens doesn't glide: it's where the pointer is. Read as the pointer
    // moves, not followed: an effect's callback doesn't track.
    if (untrack(reduced)) {
      x.jump(atX)
      y.jump(atY)
    }
  }

  return {
    // The photo's rune: a function rune, since it listens to the ward it's part of.
    tracks: createRune((photo) => {
      // A mouse over the photo, through `when` (#355): from where it came in, and at each move (#397).
      createEffect(photo.when("hover"), follow)
      // A finger, which never hovers: where it pressed, then each move of its pan. The photo's
      // `touch-action: none` keeps the page from scrolling under it.
      createEffect(photo.when("pressStart"), follow)
      createEffect(photo.when("pan"), follow)
      // A hover or a press names "looking".
      return { variants: lookStates, initial: "rest", animate: "rest", whileHover: "looking", whileTap: "looking" }
    }),
    // The lens's: it takes the photo's name, and its `style` puts it under the pointer.
    magnifies: createRune({
      variants: growIn,
      style: () => ({
        x,
        y,
        "--inside-x": insideX,
        "--inside-y": insideY,
        "--inside-size": `${width() * zoom}px`,
        "background-image": `url(${options.image})`,
      }),
    }),
  }
}

export default function Magnifier() {
  const vase = photoOf("lagoon-vase")
  const magnifier = createMagnifier({ image: vase.large })
  const photo = createWard(magnifier.tracks)
  const lens = createWard({ follow: photo }, magnifier.magnifies)
  return (
    <div class="magnifier">
      <div class="magnifier-photo" {...photo}>
        <img src={vase.large} width={vase.width} height={vase.height} alt="The Lagoon Vase, up close" draggable={false} />
        <div class="lens" aria-hidden="true" {...lens} />
      </div>
      <p class="muted">Hover over the vase to look closer, or press and drag on a phone.</p>
    </div>
  )
}
