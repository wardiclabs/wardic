import { LAGOON_ARTICLE } from "@wardic/example-storefront-shared/stories"
import { createScroll, createTransform } from "@wardic/solid"
import { createWard } from "@wardic/solid/hooks"
import { For } from "solid-js"

/**
 * A reading bar's motion and state, with no markup: how far `container` is scrolled, as a bar scaled
 * across from its left edge, and the minutes left of `minutes`. Without a `container`, the page's
 * scroll. Spread `bar` on the bar.
 */
export function createReadingProgress(options: { readonly container?: () => HTMLElement | undefined; readonly minutes: number }) {
  // How far it's scrolled, from 0 to 1.
  const { scrollYProgress } = createScroll({ container: options.container })
  // The minutes left, read from the same progress.
  const minutesLeft = createTransform(scrollYProgress, [0, 1], [options.minutes, 0])
  // The bar is the scroll itself: no animation of its own.
  const bar = createWard({ style: { scaleX: scrollYProgress } })
  return { bar, minutesLeft, progress: scrollYProgress }
}

export default function ReadingProgress() {
  let panel!: HTMLDivElement
  const reading = createReadingProgress({ container: () => panel, minutes: LAGOON_ARTICLE.minutes })

  return (
    <div class="reading">
      <div class="reading-head">
        <strong>{LAGOON_ARTICLE.title}</strong>
        <span class="muted" aria-live="polite">
          {Math.ceil(reading.minutesLeft())} min left
        </span>
      </div>
      <div class="reading-bar" {...reading.bar} />
      <div class="reading-panel" ref={panel} tabindex="0" aria-label={LAGOON_ARTICLE.title}>
        <For each={LAGOON_ARTICLE.sections}>
          {(section) => (
            <section>
              <h3>{section.heading}</h3>
              <For each={section.paragraphs}>{(paragraph) => <p>{paragraph}</p>}</For>
            </section>
          )}
        </For>
      </div>
    </div>
  )
}
