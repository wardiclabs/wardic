import { LAGOON_ARTICLE } from "@wardic/example-storefront-shared/stories"
import { createScroll, createTransform } from "@wardic/solid"
import { createRune, createWard } from "@wardic/solid/hooks"
import { createMemo, For } from "solid-js"

/**
 * A reading bar, as state: how far `container` is scrolled, `progress`, and the minutes left of
 * `minutes`. Without a `container`, the page's scroll. `grows` is the bar's rune: scaled across from its
 * left edge as far as it's read.
 */
export function createReadingProgress(options: { readonly container?: () => HTMLElement | undefined; readonly minutes: number }) {
  // How far it's scrolled, from 0 to 1.
  const { scrollYProgress } = createScroll({ container: options.container })
  // The minutes left, read from the same progress.
  const minutesLeft = createTransform(scrollYProgress, [0, 1], [options.minutes, 0])
  // The bar is the scroll itself: no animation of its own.
  return { grows: createRune({ style: { scaleX: scrollYProgress } }), minutesLeft, progress: scrollYProgress }
}

export default function ReadingProgress() {
  let panel!: HTMLDivElement
  const reading = createReadingProgress({ container: () => panel, minutes: LAGOON_ARTICLE.minutes })
  const bar = createWard(reading.grows)
  // Whole minutes: the words change only as one passes, not at each step of the scroll.
  const minutes = createMemo(() => Math.ceil(reading.minutesLeft()))

  return (
    <div class="reading">
      <div class="reading-head">
        <strong>{LAGOON_ARTICLE.title}</strong>
        <span class="muted" aria-live="polite">
          {minutes()} min left
        </span>
      </div>
      <div class="reading-bar" {...bar} />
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
