import { photoOf } from "@wardic/example-storefront-shared/images"
import { STUDIO_CHAPTERS } from "@wardic/example-storefront-shared/stories"
import { createRune, createWard } from "@wardic/solid/hooks"
import { For } from "solid-js"

/**
 * A chapter names "shown" once a third of it is in view inside `root`, and stays shown: what follows it
 * rises in, a tenth of a second after the one before.
 */
const showsIn = (root: () => Element | undefined) =>
  createRune({
    variants: { hidden: {}, shown: { followers: { stagger: 0.1 } } },
    initial: "hidden",
    whileInView: "shown",
    // Once, so scrolling back up doesn't hide it.
    viewport: { root, once: true, amount: 0.35 },
  })

// What follows a chapter rises in as it's shown.
const risesIn = createRune({
  variants: {
    hidden: { opacity: 0, y: 28 },
    shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 160, damping: 22 } },
  },
})

export default function Reveals() {
  let panel!: HTMLDivElement
  // Every chapter is shown by the story's own scroll.
  const showsInStory = showsIn(() => panel)
  return (
    <div class="story" ref={panel} tabindex="0" aria-label="The studio's story">
      <For each={STUDIO_CHAPTERS}>
        {(story) => {
          const photo = photoOf(story.photo)
          // Each chapter's ward, and what follows it: its photo, then its title, then its words.
          const section = createWard(showsInStory)
          const picture = createWard({ follow: section }, risesIn)
          const title = createWard({ follow: section }, risesIn)
          const text = createWard({ follow: section }, risesIn)
          return (
            <section class="chapter" {...section}>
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
