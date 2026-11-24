import { photoOf } from "@wardic/example-storefront-shared/images"
import { STUDIO_CHAPTERS } from "@wardic/example-storefront-shared/stories"
import { createWard } from "@wardic/solid/hooks"
import { For } from "solid-js"

const rise = {
  hidden: { opacity: 0, y: 28 },
  shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 160, damping: 22 } },
} as const

/**
 * A reveal's motion, with no markup: a section that names "shown" once `amount` of it is in view inside
 * `root`, and stays shown; each `piece()` follows it, `stagger` seconds after the one before. Spread
 * `section` on the section, and call `piece()` once for each element that rises in.
 */
export function createReveal(options: { readonly root: () => Element | undefined; readonly amount?: number; readonly stagger?: number }) {
  const section = createWard({
    variants: { hidden: {}, shown: { followers: { stagger: options.stagger ?? 0.1 } } },
    initial: "hidden",
    whileInView: "shown",
    // Once, so scrolling back up doesn't hide it.
    viewport: { root: options.root, once: true, amount: options.amount ?? 0.35 },
  })
  const piece = () => createWard({ follow: section, variants: rise })
  return { section, piece }
}

export default function Reveals() {
  let panel!: HTMLDivElement
  return (
    <div class="story" ref={panel} tabindex="0" aria-label="The studio's story">
      <For each={STUDIO_CHAPTERS}>
        {(story) => {
          const photo = photoOf(story.photo)
          // One reveal a chapter: its photo, then its title, then its words.
          const reveal = createReveal({ root: () => panel })
          const picture = reveal.piece()
          const title = reveal.piece()
          const text = reveal.piece()
          return (
            <section class="chapter" {...reveal.section}>
              <img {...picture} src={photo.small} width={photo.width} height={photo.height} alt="" />
              <div>
                <h3 {...title}>{story.title}</h3>
                <p {...text}>{story.text}</p>
              </div>
            </section>
          )
        }}
      </For>
    </div>
  )
}
