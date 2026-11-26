import { createInstantTransition } from "@wardic/solid"
import { createRune, createPresence, createWard } from "@wardic/solid/hooks"
import { type Accessor, createMemo, createSignal, For, Show } from "solid-js"

const QUESTIONS = [
  {
    question: "How long does delivery take?",
    answer: "Two to three working days at home, and five to eight abroad. Each piece is wrapped by hand, so allow a day more around the holidays.",
  },
  {
    question: "What if something arrives broken?",
    answer: "Send us a photo of it within a week and we'll send another, or refund you in full. You don't need to send the pieces back.",
  },
  {
    question: "Can I return a piece?",
    answer: "Within 30 days, unused and in its box. We'll email you a label, and refund you once it's back with us.",
  },
  {
    question: "Are the pieces food safe?",
    answer: "Everything glazed inside is food safe. The burnished and unglazed pieces are for flowers or for looking at: each product's details say which.",
  },
] as const

// An answer fades in once its card has started to grow, and out quickly as it closes.
const fade = createRune({
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { type: "tween", duration: 0.2, delay: 0.1 } },
  exit: { opacity: 0, transition: { type: "tween", duration: 0.1 } },
})

// The chevron turns over as its answer opens, on a short tween: a rotate's default is a lively
// spring that swings past and back, which a chevron shouldn't (ADR-0051). With no `type`, a
// `duration` makes a tween, eased out.
const turnOver = { shut: { rotate: 0 }, open: { rotate: 180 } } as const

/**
 * One question's motion, with no markup, for whether it's `open`. Spread `item` on the card,
 * `question` on its button, `chevron` on its mark and `answer` on its answer, rendered while
 * `answering()` says there is one, in a `<Show>`.
 *
 * - The card grows as its answer opens: `layout` animates its size, its rounded corners and shadow kept
 *   as they are while it scales, and the cards below slide down to make room.
 * - The answer is there while it's open (`createPresence`): each opening is a new element, which its
 *   ward fades in where it is. A closing one leaves the flow at once (`pop`), so its card shrinks while
 *   it fades, and then it's taken off the page.
 * - `enter: false`: an answer open as the page loads doesn't fade in, and its chevron is turned already
 *   (`initial: false`). One opened later does.
 */
export function createFaqItem(open: Accessor<boolean>) {
  const state = () => {
    if (open()) return "open"
    return "shut"
  }
  const body = createWard(fade, { pop: true, layout: "position", enter: false })
  return {
    item: createWard({ layout: true }),
    question: createWard({ layout: "position" }),
    chevron: createWard({ variants: turnOver, initial: false, animate: state, transition: { duration: 0.2 } }),
    answer: body,
    answering: createPresence(body, open),
  }
}

export default function DeliveryFaq() {
  // Each answer opens on its own; the first is open as the page loads.
  const [open, setOpen] = createSignal<ReadonlySet<number>>(new Set([0]))
  const isOpen = (index: number) => open().has(index)
  const toggle = (index: number) => {
    const next = new Set(open())
    if (next.has(index)) next.delete(index)
    else next.add(index)
    setOpen(next)
  }
  // Open all and Close all land at once: an Instant change, so every card takes its new size, and
  // every answer and chevron its end, with no animation. Four cards growing together, and the rest
  // of the page sliding under them, would be a lot of motion for one click.
  const startInstant = createInstantTransition()
  const all = () => new Set(QUESTIONS.map((_, index) => index))

  return (
    <div class="faq-demo">
      <div class="chips">
        <button class="chip" onClick={() => startInstant(() => setOpen(all()))}>
          Open all
        </button>
        <button class="chip" onClick={() => startInstant(() => setOpen(new Set<number>()))}>
          Close all
        </button>
      </div>
      <ul class="faq">
        <For each={QUESTIONS}>
          {(item, index) => {
            // Whether this one is open: a memo, so a question hears its own answer open and close, not every other's.
            const opened = createMemo(() => isOpen(index()))
            const faq = createFaqItem(opened)
            return (
              <li class="faq-item" {...faq.item}>
                <button class="faq-question" {...faq.question} aria-expanded={String(opened()) as "true" | "false"} onClick={() => toggle(index())}>
                  <span>{item.question}</span>
                  <span class="chevron" {...faq.chevron} aria-hidden="true">
                    ⌄
                  </span>
                </button>
                <Show when={faq.answering()}>
                  <div class="faq-answer" {...faq.answer}>
                    <p>{item.answer}</p>
                  </div>
                </Show>
              </li>
            )
          }}
        </For>
      </ul>
    </div>
  )
}
