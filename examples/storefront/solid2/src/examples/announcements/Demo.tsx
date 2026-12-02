import { createAnimationFrame, createCycle, createHover, createPageInView } from "@wardic/solid"
import { createRune, createPresence, createWard } from "@wardic/solid/hooks"
import { createSignal, Show } from "solid-js"
import { wordOf } from "~/lib/words.ts"

const MESSAGES = [
  "Free delivery on orders over £60",
  "New: the Lagoon glaze, fired in small batches",
  "Every piece is wrapped by hand",
  "Free returns within 30 days",
] as const

// How long each message stays, in milliseconds of the page being seen.
const HOLD = 4000

// The message going fades up and out, then the next fades up in.
const fadesUp = createRune({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { type: "tween", duration: 0.2 },
})

/**
 * A run of announcements, as state: one message at a time, `current()`, each staying `hold` ms of being
 * seen, then the next; `progress()` is how far it is through its time, 0 to 1. Give `hovered` to the
 * element a resting pointer should pause, as its `ref`; `held()` and `toggle()` are the pause button's,
 * and `step()` the next button's.
 */
export function createAnnouncements(messages: ReadonlyArray<string>, options: { readonly hold?: number } = {}) {
  const hold = options.hold ?? HOLD
  // One message at a time: `next()` steps to the following one, the first after the last.
  const [current, next] = createCycle(...messages)
  // Whether the page is shown: a tab in the background spends no time on messages nobody sees.
  const visible = createPageInView()
  // The pointer resting on it, as state: a sensor, given to the element as its `ref`.
  const hovered = createHover()
  const [held, setHeld] = createSignal(false)
  // How far the message is through its time, 0 to 1: the bar under it, as a live value.
  const [progress, setProgress] = createSignal(0)
  let shown = 0

  const step = () => {
    shown = 0
    setProgress(0)
    next()
  }

  // Each frame, the message's time runs on by the frame's own `delta`, but only while someone can
  // read it: not while the page is hidden, the pointer rests on it, or it's paused.
  createAnimationFrame((_, delta) => {
    if (!visible() || hovered() || held()) return
    shown += delta
    if (shown >= hold) step()
    else setProgress(shown / hold)
  })

  return { current, progress, hovered, held, toggle: () => setHeld(!held()), step }
}

export default function Announcements() {
  const news = createAnnouncements(MESSAGES)
  // The message, and its presence's: `showing()` is the one on the page, so one leaves before the next
  // enters. The bar is its time, as a live value.
  const message = createWard(fadesUp)
  const showing = createPresence(message, news.current)
  const bar = createWard({ style: { scaleX: news.progress } })

  return (
    <div class="announcements" ref={news.hovered}>
      <div class="announcement">
        <Show when={showing()} keyed>
          {(text) => (
            <p class="announcement-message" {...message}>
              {text}
            </p>
          )}
        </Show>
      </div>
      <div class="announcement-bar" {...bar} />
      <div class="announcement-controls">
        <button type="button" class="button quiet" aria-pressed={wordOf(news.held())} onClick={news.toggle}>
          <Show when={news.held()} fallback="Pause">
            Play
          </Show>
        </button>
        <button type="button" class="button quiet" onClick={news.step}>
          Next
        </button>
      </div>
    </div>
  )
}
