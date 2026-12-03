/** The showcase's gallery (#296 Q3): each area, with its examples. */
import { AREAS, examplesIn, routeOf, wordsOf } from "@wardic/example-storefront-shared/examples"
import { CARD, TAG } from "@wardic/example-storefront-shared/micro"
import { createWard } from "@wardic/solid/hooks"
import { For, Show } from "solid-js"

export default function Home() {
  const ready = AREAS.filter((area) => examplesIn(area.id, "solid2").length > 0)
  const next = AREAS.filter((area) => examplesIn(area.id, "solid2").length === 0)
  return (
    <main class="page">
      <section class="hero">
        <div class="hero-badges">
          <p class="eyebrow">Wardic on</p>
          <span class="badge badge-binding">Solid 2</span>
        </div>
        <h1>A small shop built to show what Wardic does.</h1>
        <p>Each example is a feature of the shop, with the code that makes it move and why it's worth reaching for.</p>
      </section>
      <For each={ready}>
        {(area) => (
          <section class="area" aria-labelledby={`area-${area.id}`}>
            <div class="area-head">
              <h2 id={`area-${area.id}`}>{area.title}</h2>
              <p class="muted">{area.blurb}</p>
            </div>
            <div class="example-cards">
              <For each={examplesIn(area.id, "solid2")}>
                {(example) => {
                  // The card names a variant under the pointer, the focus or a press; each tag follows it, in turn.
                  const card = createWard({ variants: CARD, initial: "rest", animate: "rest", whileHover: "hover", whileFocus: "hover", whileTap: "press" })
                  // Its words on Solid 2: the shared ones, or this app's own where they differ.
                  const words = wordsOf("solid2", example)
                  return (
                    <a class="example-card" href={routeOf(example)} {...card}>
                      <h3>{words.title}</h3>
                      <p class="muted">{words.summary}</p>
                      <ul class="tags">
                        <For each={words.uses}>
                          {(use) => {
                            const tag = createWard({ follow: card, variants: TAG })
                            return <li {...tag}>{use}</li>
                          }}
                        </For>
                      </ul>
                    </a>
                  )
                }}
              </For>
            </div>
          </section>
        )}
      </For>
      <Show when={next.length > 0}>
        <section class="area" aria-labelledby="area-next">
          <div class="area-head">
            <h2 id="area-next">Coming next</h2>
            <p class="muted">{next.map((area) => area.title).join(", ")}.</p>
          </div>
        </section>
      </Show>
    </main>
  )
}
