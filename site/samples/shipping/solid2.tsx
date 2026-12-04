import { createRune, createWard } from "@wardic/solid/hooks"
import { createEffect, createSignal, Show } from "solid-js"

const liftsWhileDragged = createRune({ whileDrag: { scale: 1.15 } })

/** A ball that drags once you ask: its ward is made on the press, and fetches `drag` then, not with the page. */
export default function Shipping() {
  const [wanted, setWanted] = createSignal(false)
  // How long `drag` took to arrive, from the press: absent until it has.
  const [arrivedIn, setArrivedIn] = createSignal<number>()
  let arena!: HTMLDivElement
  let pressedAt = 0

  const load = () => {
    pressedAt = performance.now()
    setWanted(true)
  }

  return (
    <div class="sample-stack">
      <button class="sample-button" disabled={wanted()} onClick={load}>
        Load drag
      </button>
      <div class="sample-arena" ref={arena}>
        <Show when={wanted()} fallback={<div class="sample-ball" />}>
          <Ball arena={() => arena} onReady={() => setArrivedIn(Math.round(performance.now() - pressedAt))} />
        </Show>
      </div>
      <p class="sample-note" aria-live="polite">
        <Show when={wanted()} fallback={<>No drag yet: the ball stays put.</>}>
          <Show when={arrivedIn() !== undefined} fallback={<>Loading drag…</>}>
            Drag arrived in {arrivedIn()} ms.
          </Show>
        </Show>
      </p>
    </div>
  )
}

/** The ball that drags: the first ward on the page to use `drag`, so its ward asks for it. */
function Ball(props: { readonly arena: () => HTMLElement; readonly onReady: () => void }) {
  const heldIn = createRune({ drag: true, dragConstraints: props.arena })
  const ball = createWard(heldIn, liftsWhileDragged)
  // Told once every Feature its config uses is on the page.
  createEffect(ball.when("ready"), () => {
    props.onReady()
  })
  return <div class="sample-ball" {...ball} />
}
