import { ARCHIVE, search } from "@wardic/example-storefront-shared/archive"
import { colourOf } from "@wardic/example-storefront-shared/glazes"
import { createBatch, stagger } from "@wardic/solid"
import { Presence } from "@wardic/solid/hooks"
import { createMemo, createSignal, For, isPending, onSettled, Show, untrack } from "solid-js"

/** A result card's size and the gap after it. */
const CARD = { width: 172, height: 56, gap: 8 }
/** Searches to try, a click each. */
const SUGGESTIONS = ["celadon", "jug", "matte", "1987", "copper vase"]

/** Where the card at `i` goes, `across` to a row. */
const placeAt = (i: number, across: number) => ({ x: (i % across) * (CARD.width + CARD.gap), y: Math.floor(i / across) * (CARD.height + CARD.gap) })

// A card as it comes and as it goes: a little smaller, and faded out.
const SMALL = { scale: 0.8, opacity: 0 }
// The pieces travel on one spring, a moment apart: `stagger()` counts the pieces moving together,
// so hundreds go as one short wave.
const WAVE = { type: "spring", visualDuration: 0.4, bounce: 0.15, delay: stagger(0.0008) } as const
// And leave quicker than they came, in a wave of their own.
const AWAY = { duration: 0.18, delay: stagger(0.0008) } as const

/** What the status line says of the pieces, by whether any is on its way. */
const STATUS = { true: "Moving…", false: "Ready" } as const

/**
 * The studio's archive and a search of it, as state.
 *
 * - `query()` is what's searched for, `search(text)` sets it, and `shown()` is what it finds.
 * - `columns()` is how many columns the results have room for, and `height()` their height in as
 *   many; `fit(element)` takes the element whose width says how many that is.
 */
export function createArchiveSearch() {
  const [query, setQuery] = createSignal("")
  const shown = createMemo(() => search(query()))
  // As many columns as the results have room for.
  const [columns, setColumns] = createSignal(4)
  let scroller: HTMLElement | undefined
  onSettled(() => {
    const el = scroller
    if (el === undefined) return
    const observer = new ResizeObserver(() => setColumns(Math.max(1, Math.floor((el.clientWidth + CARD.gap) / (CARD.width + CARD.gap)))))
    observer.observe(el)
    return () => observer.disconnect()
  })
  const height = createMemo(() => Math.ceil(shown().length / columns()) * (CARD.height + CARD.gap))
  return {
    query,
    search: (text: string) => void setQuery(text),
    shown,
    columns,
    height,
    fit: (element: HTMLElement) => {
      scroller = element
    },
  }
}

export default function ArchiveSearch() {
  const archive = createArchiveSearch()
  // 600 pieces in one Batch, so each search is one change, and the pieces that leave go together:
  // `pieces.member(id)` is a piece's handle, spread on its card. Keyed by piece: one that stays moves to
  // its new place, at the speed it has; one that comes back before its exit lands turns round where it is.
  const pieces = createBatch({
    each: archive.shown,
    key: "id",
    initial: (_, i) => ({ ...placeAt(i, untrack(archive.columns)), ...SMALL }),
    animate: (_, i) => ({ ...placeAt(i, archive.columns()), scale: 1, opacity: 1 }),
    transition: WAVE,
    exit: { ...SMALL, transition: AWAY },
  })
  // Whether any piece is on its way: read once, in the status line.
  const moving = () => isPending(() => pieces.settled())

  return (
    <div class="archive">
      <input
        class="archive-search"
        type="search"
        value={archive.query()}
        onInput={(event) => archive.search(event.currentTarget.value)}
        placeholder={`Search ${ARCHIVE.length} pieces: celadon, jug, 1987…`}
        aria-label="Search the archive"
      />
      <div class="search-suggestions" role="group" aria-label="Try">
        <For each={SUGGESTIONS}>
          {(suggestion) => (
            <button class="chip" aria-pressed={String(archive.query() === suggestion) as "true" | "false"} onClick={() => archive.search(suggestion)}>
              {suggestion}
            </button>
          )}
        </For>
        <button class="chip" disabled={archive.query() === ""} onClick={() => archive.search("")}>
          Clear
        </button>
      </div>
      <div class="archive-scroll" ref={archive.fit}>
        <div class="archive-results" role="list" style={{ height: `${archive.height()}px` }}>
          {/* The one boundary here. A Batch plays its members' exits itself, 600 of them as one change,
              and what keeps a leaving piece's card on the page until its exit lands is above it. */}
          <Presence>
            <For each={archive.shown()}>
              {(piece) => (
                <div class="archive-card" role="listitem" {...pieces.member(piece.id)}>
                  <span class="archive-chip" style={{ background: colourOf(piece.glaze) }} />
                  <span class="archive-words">
                    <strong>{piece.name}</strong>
                    <span class="muted">
                      {piece.year}, {piece.glaze.finish}
                    </span>
                  </span>
                </div>
              )}
            </For>
          </Presence>
        </div>
      </div>
      <p class="archive-status muted" aria-live="polite">
        {archive.shown().length} of {ARCHIVE.length}
        <Show when={archive.query() !== ""}> for “{archive.query()}”</Show> · {STATUS[String(moving()) as "true" | "false"]}
      </p>
    </div>
  )
}
