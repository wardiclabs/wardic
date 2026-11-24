import { photoOf } from "@wardic/example-storefront-shared/images"
import { STUDIO_CHAPTERS } from "@wardic/example-storefront-shared/stories"
import { ward } from "~/lib/wardic.ts"
import { For } from "solid-js"

// Each chapter names a variant as it comes into view; its photo and words follow, one after another.
const chapter = {
  hidden: {},
  shown: { followers: { stagger: 0.1 } },
}

const piece = {
  hidden: { opacity: 0, y: 28 },
  shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 160, damping: 22 } },
} as const

export default function Reveals() {
  let panel!: HTMLDivElement
  return (
    <div class="story" ref={panel} tabindex="0" aria-label="The studio's story">
      <For each={STUDIO_CHAPTERS}>
        {(story) => {
          const photo = photoOf(story.photo)
          // In view once a third of it shows in the panel; once, so scrolling back up doesn't hide it.
          const section = ward({ variants: chapter, initial: "hidden", whileInView: "shown", viewport: { root: () => panel, once: true, amount: 0.35 } })
          const picture = ward({ follow: section, variants: piece })
          const title = ward({ follow: section, variants: piece })
          const text = ward({ follow: section, variants: piece })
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
