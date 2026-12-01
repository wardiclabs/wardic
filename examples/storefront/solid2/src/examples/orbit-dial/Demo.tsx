import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { arc, createAnimationFrame, createSpring, createTransform, createVelocity } from "@wardic/solid"
import { createPresence, createRune, createRuneWith, createWard, createWards, type Rune } from "@wardic/solid/hooks"
import { type Accessor, createMemo, createSignal, For, Show } from "solid-js"
import { holdsFocus, inertAsItLeaves, modal } from "~/lib/behaviours.ts"
import { useReducedMotion } from "~/lib/preferences.tsx"

// The dial turns on a spring: heavy enough to feel, settling with a small click past its card.
const TURN = { stiffness: 210, damping: 26 }
// How far a release's speed carries the dial on, in seconds of that speed, and the most cards one throw turns.
const THROW = 0.3
const MOST_THROWN = 6
// A wheel's travel for one card, in pixels, and how long it's quiet before the dial settles on a card.
const NOTCH = 120
const WHEEL_SETTLE = 140
// A wheel's delta in pixels, lines or pages: its `deltaMode`.
const WHEEL_UNIT = [1, 33, 400] as const
// How long autoplay rests at each card, in milliseconds.
const EVERY = 4500

/** `n` round a dial of `count`, from 0: -1 round 12 is 11. */
const around = (n: number, count: number) => ((n % count) + count) % count

/** How far card `index` is from the front when the dial has turned `spin` cards: the short way round, -count/2 to count/2. */
const offsetOf = (index: number, spin: number, count: number) => around(index - spin + count / 2, count) - count / 2

const clamp = (n: number, most: number) => Math.min(most, Math.max(-most, n))

/**
 * A dial of `count` cards on a wheel: one value that's both a rune, given to the stage the dial turns
 * in, and the dial's controls and parts (`createRuneWith`).
 *
 * - **The rune** is the stage's behaviour. A drag turns the dial under the hand, and a release throws
 *   it on by its speed to settle on a card. A sideways scroll turns it, and the wheel too once the
 *   stage has focus. The arrow keys, Home and End step it. Over the stage, autoplay waits.
 * - **`wheel`** is a rune for the wheel the cards ride: it turns, and says how big it's drawn.
 * - **`spoke(index)`** is a rune for the spoke each card rides: the nearer the front, the higher it
 *   stacks. A spoke is turned to its card's place, so it stacks its card on its own: the card's own
 *   stacking would count only inside it.
 * - **`card(index)`** is a rune for each card: it grows and comes clear toward the front, and a
 *   click on it (not a drag's) turns it there. A click on the card at the front chooses it, as Enter
 *   and Space on the stage do: what choosing does is the page's, its `choose(index)` option.
 * - **`place(index)`** is how far a card is from the front, in cards, as it turns: below 0 to the left.
 * - **`at()`** is the card at the front, or the one the dial's heading to, and **`way()`** which way
 *   it last turned. **`speed()`** is how fast it turns, in cards a second: 0 under reduced motion.
 * - **`go(index)`** turns the short way round to a card, **`next()`** and **`prev()`** a card on or
 *   back. Each stops autoplay, as anything the visitor does does.
 * - **`playing()`**, **`toggle()`** and **`progress()`**: autoplay, which steps every few seconds,
 *   and how far it is to the next step, 0 to 1. Off to begin with under reduced motion.
 */
export function createOrbit(count: number, options: { readonly every?: number; readonly choose?: (index: number) => void } = {}) {
  const every = options.every ?? EVERY
  const step = 360 / count
  const reduced = useReducedMotion()

  // Where the dial's heading, in cards turned: never wrapped, so it turns on round the back. `aim` is
  // the same, for the handlers, which a signal's write reaches a microtask later.
  const [target, setTarget] = createSignal(0)
  let aim = 0
  // +1 as it turns on, -1 as it turns back.
  const [direction, setDirection] = createSignal(1)
  // Where it is: on a spring to the target, so a turn keeps the speed it had.
  const spin = createSpring(target, TURN)
  const velocity = createVelocity(spin)
  const speed = createMemo(() => velocity() * Number(!reduced()))
  const at = createMemo(() => around(Math.round(target()), count))
  const way = createMemo(() => direction() * Number(!reduced()))
  // The wheel's radius as it's drawn: a card's arc there is how far the hand moves the dial one card.
  const [radius, setRadius] = createSignal(400)

  const turnTo = (next: number) => {
    if (next !== aim) setDirection(Math.sign(next - aim))
    aim = next
    setTarget(next)
    // Under reduced motion, a turn lands at once; the hand still moves it as it goes.
    if (reduced()) spin.jump(next)
  }

  // Autoplay: the visitor's choice, once they've made one; until then, on unless motion is reduced.
  const [choice, setChoice] = createSignal<boolean | undefined>(undefined)
  const playing = createMemo(() => choice() ?? !reduced())
  const [progress, setProgress] = createSignal(0)
  const [hovered, setHovered] = createSignal(false)
  const [focused, setFocused] = createSignal(false)
  const [inHand, setInHand] = createSignal(false)
  const stop = () => {
    setChoice(false)
    setProgress(0)
  }
  createAnimationFrame((_, delta) => {
    if (!playing() || hovered() || focused() || inHand()) return
    const next = progress() + delta / every
    if (next < 1) return setProgress(next)
    setProgress(0)
    turnTo(Math.round(aim) + 1)
  })

  const go = (index: number) => {
    stop()
    const from = Math.round(aim)
    turnTo(from + offsetOf(index, from, count))
  }
  const next = () => {
    stop()
    turnTo(Math.round(aim) + 1)
  }
  const prev = () => {
    stop()
    turnTo(Math.round(aim) - 1)
  }
  const toggle = () => setChoice(!playing())
  const choose = (index: number) => {
    stop()
    options.choose?.(index)
  }

  // Whether the press that ended was a drag's: its click turns nothing.
  let dragged = false

  // The stage's behaviour: the hand, the keys, the wheel, and the pointer over it.
  const dial = createRune((ward) => {
    let grabbed = 0
    ward.drag.onPress(() => {
      dragged = false
    })
    ward.drag.onSample((sample) => {
      if (sample.phase === "start") {
        grabbed = aim
        dragged = true
        setInHand(true)
        stop()
        return
      }
      // Under the hand, the dial turns a card for each card's arc it's moved across.
      const pitch = (radius() * Math.PI * 2) / count
      if (sample.phase === "move") return turnTo(grabbed - sample.offset.x / pitch)
      // Let go, it's thrown on by its speed and settles on the card nearest where that takes it. A drag
      // the page took away, or one cancelled, settles where it is.
      setInHand(false)
      const thrown = clamp((-sample.velocity.x / pitch) * THROW, MOST_THROWN) * Number(sample.endedBy === "release")
      turnTo(Math.round(aim + thrown))
    })
    ward.drag.onKey((key) => {
      if (key.type !== "down" || key.handled) return
      if (key.key === "left") prev()
      else if (key.key === "right") next()
      else if (key.key === "home") go(0)
      else if (key.key === "end") go(count - 1)
      // On the stage itself: a card's button, focused by a click, has its own Enter and Space.
      else if ((key.key === "enter" || key.key === "space") && key.fromTarget) choose(at())
      else return
      key.handle()
    })
    return {
      // It drags across, but stays where it is: the drag's samples turn the dial.
      drag: "x",
      dragConstraints: { left: 0, right: 0 },
      dragElastic: 0,
      ref: (stage: HTMLElement) => {
        let quiet: ReturnType<typeof setTimeout> | undefined
        // A sideways scroll turns the dial, as Shift and the wheel do. Down the page, the wheel scrolls
        // the page, until the stage has focus.
        const onWheel = (event: WheelEvent) => {
          const across = Math.abs(event.deltaX) > Math.abs(event.deltaY)
          if (!across && !event.shiftKey && !stage.contains(document.activeElement)) return
          event.preventDefault()
          stop()
          const delta = Math.max(Math.abs(event.deltaX), Math.abs(event.deltaY)) * Math.sign(event.deltaX + event.deltaY)
          turnTo(aim + (delta * WHEEL_UNIT[event.deltaMode as 0 | 1 | 2]) / NOTCH)
          clearTimeout(quiet)
          quiet = setTimeout(() => turnTo(Math.round(aim)), WHEEL_SETTLE)
        }
        const onEnter = () => setHovered(true)
        const onLeave = () => setHovered(false)
        const onFocusIn = () => setFocused(true)
        const onFocusOut = (event: FocusEvent) => setFocused(stage.contains(event.relatedTarget as Node | null))
        stage.addEventListener("wheel", onWheel, { passive: false })
        stage.addEventListener("pointerenter", onEnter)
        stage.addEventListener("pointerleave", onLeave)
        stage.addEventListener("focusin", onFocusIn)
        stage.addEventListener("focusout", onFocusOut)
        return () => {
          clearTimeout(quiet)
          stage.removeEventListener("wheel", onWheel)
          stage.removeEventListener("pointerenter", onEnter)
          stage.removeEventListener("pointerleave", onLeave)
          stage.removeEventListener("focusin", onFocusIn)
          stage.removeEventListener("focusout", onFocusOut)
        }
      },
    }
  })

  // The wheel turns back as the dial turns on, so the card it's heading to comes up to the front.
  const wheel = createRune({
    style: { rotate: createMemo(() => -spin() * step) },
    ref: (element: HTMLElement) => {
      const observer = new ResizeObserver(() => setRadius(element.offsetWidth / 2))
      observer.observe(element)
      return () => observer.disconnect()
    },
  })

  // Each card's place: how far it is from the front, in cards, the short way round.
  const places = Array.from({ length: count }, (_, index) => createMemo(() => offsetOf(index, spin(), count)))
  const place = (index: number): Accessor<number> => places[index] ?? (() => 0)
  // How many cards each is from the front, either way.
  const distances = places.map((one) => createMemo(() => Math.abs(one())))
  const distance = (index: number): Accessor<number> => distances[index] ?? (() => 0)

  const spoke = (index: number) => createRune({ style: { "z-index": createTransform(distance(index), (d) => 24 - Math.round(d * 4)) } })

  const card = (index: number) => {
    return createRune({
      style: {
        scale: createTransform(distance(index), [0, 1, 2], [1, 0.74, 0.56]),
        opacity: createTransform(distance(index), [0, 1, 2, 2.6], [1, 0.84, 0.42, 0]),
      },
      ref: (element: HTMLElement) => {
        // A click turns it to the front, or chooses it there; a drag's, which ends on it, does neither.
        // A key's click has no `detail`.
        const onClick = (event: MouseEvent) => {
          if (dragged && event.detail > 0) return
          if (at() === index) return choose(index)
          go(index)
        }
        element.addEventListener("click", onClick)
        return () => element.removeEventListener("click", onClick)
      },
    })
  }

  return createRuneWith(dial, { wheel, spoke, card, place, at, way, speed, go, next, prev, playing, toggle, progress })
}

// A card's look, in runes that each do one thing, beside the place on the dial the orbit gives it.

// Under the pointer it lifts off the wheel.
const lifts = createRune({ whileHover: { y: -12 } })

// It lifts on a quick spring.
const springy = createRune({ transition: { type: "spring", stiffness: 420, damping: 26 } })

// The name under the dial rolls over as the dial turns, like a counter: the new one comes up from the
// side the dial's turning from, the last one goes out by the other.
const rolls = createRune({ initial: "coming", animate: "shown", exit: "going" })
const counter = createRune({
  variants: {
    coming: (way: number) => ({ y: way * 26, opacity: 0 }),
    shown: { y: 0, opacity: 1 },
    going: (way: number) => ({ y: way * -26, opacity: 0 }),
  },
  transition: { y: { type: "spring", stiffness: 380, damping: 32 }, opacity: { type: "tween", duration: 0.18 } },
})

// The glow behind the front card takes on its glaze, slowly.
const GLAZES: Readonly<Record<string, string>> = {
  "moon-vase": "#b3ae9e",
  "bottle-vase": "#a0522d",
  "lagoon-vase": "#4f8fb0",
  "blossom-jar": "#2b5cc4",
  "painted-jug": "#5f8f88",
  "cut-carafe": "#8aa6b0",
  "celadon-dish": "#7f9a5a",
  "poppy-plate": "#6d7f95",
  "slip-dish": "#c0661c",
  "tulip-bowl": "#2f5d9e",
  "white-bowl": "#9a948a",
  "celadon-bowl": "#8c9a6a",
}
const glazeOf = (piece: Product) => GLAZES[piece.id] ?? "#88c0d0"

// A dot's pill: long while its card is at the front.
const PILL = { true: { width: 44 }, false: { width: 24 } } as const

/** How full a dot's pill is: autoplay's way to the next card on the front card's, full while it's stopped. */
const fillOf = (front: boolean, playing: boolean, progress: number) => {
  if (!front) return 0
  if (!playing) return 1
  return progress
}

// The play button's icon is two shapes: the pause's two bars while the dial turns on its own, the two
// halves of the play's triangle while it's still. Each has the same four corners in both, so one
// morphs into the other.
const ICON = { true: "pause", false: "play" } as const
// The button names the two, so its icon's shapes can follow it: it says them from a function, which
// a follower can't see into, and draws nothing of its own in either.
const says = createRune({ variants: { pause: {}, play: {} } })
const leftHalf = createRune({ tag: "path", variants: { pause: { d: "M6 5 L9 5 L9 19 L6 19 Z" }, play: { d: "M7 5 L13 8.5 L13 15.5 L7 19 Z" } } })
const rightHalf = createRune({ tag: "path", variants: { pause: { d: "M15 5 L18 5 L18 19 L15 19 Z" }, play: { d: "M13 8.5 L19 12 L19 12 L13 15.5 Z" } } })
const morphs = createRune({ transition: { type: "spring", stiffness: 300, damping: 24 } })
// The button gives a little as it's pressed.
const gives = createRune({ whileTap: { scale: 0.88 } })

// A piece's photo flies between the dial and its details along an arc (#438): one arc, made once, so
// it bows to the same side both ways, out along the curve and back along it. On a spring, so it lands
// with a little give.
const TOSS = arc({ strength: 0.3 })
const tossed = createRune({ transition: { layout: { type: "spring", visualDuration: 0.6, bounce: 0.18, path: TOSS } } })
// The details' photo flies alone: the dial's it takes over from is hidden as it goes, rather than the
// two crossfading. On the way back the dial's takes over and the two fly together, the dial's fading in
// under the details' over the first half, and the details' fading out over the second as they land.
const alone = createRune({ layoutCrossfade: false })

// The details come and go with their frame, which says "closed" and "open". The backdrop dims the page,
// and clears quickly as they close, so the photo's way back to the dial is in sight.
const dims = createRune({
  variants: {
    closed: { opacity: 0, transition: { type: "tween", duration: 0.2 } },
    open: { opacity: 1, transition: { type: "tween", duration: 0.3 } },
  },
})
// The sheet behind them unfolds from a little smaller.
const unfolds = createRune({
  variants: {
    closed: { opacity: 0, scale: 0.95, transition: { type: "tween", duration: 0.18 } },
    open: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 340, damping: 30 } },
  },
})
// The close button fades in with the sheet, and out at once.
const fades = createRune({
  variants: {
    closed: { opacity: 0, transition: { type: "tween", duration: 0.1 } },
    open: { opacity: 1, transition: { type: "tween", duration: 0.2, delay: 0.1 } },
  },
})
// Their text rises in as the photo lands, and goes at once.
const risesIn = createRune({
  initial: { opacity: 0, y: 12 },
  variants: {
    closed: { opacity: 0, transition: { type: "tween", duration: 0.1 } },
    open: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 260, damping: 28, delay: 0.22 } },
  },
})

/**
 * A piece's details in a dialog over the dial, as motion and state with no markup.
 *
 * - `showing()` is the piece whose details are on the page: the open one, and still it while they
 *   leave (`createPresence`), so they have their piece to draw until they've gone.
 * - `frame` is the details' ward, and its presence's: it says "closed" and "open", and is out of reach
 *   as it leaves. The `backdrop`, the `sheet`, the `text` and the `closer` (the close button) follow it
 *   in and out.
 * - `photo(piece, ...runes)` is a piece's photo's ward, made where its card is on the dial and again
 *   in its details. The two share a `layoutId`, so the photo is tossed from the dial into the details
 *   along an arc, and back as they close: a leaving ward hands the twins inside it to their others, and
 *   stays on the page until they've landed.
 * - `dialog()` is the dialog's own ward, made where it's drawn: `modal(close)`, which says it's a
 *   dialog and has Escape close it, and the focus, while it's open.
 */
export function createPieceDetails() {
  const [open, setOpen] = createSignal<Product>()
  const close = () => setOpen(undefined)
  const frame = createWard({ initial: "closed", animate: "open" }, inertAsItLeaves)
  const backdrop = createWard({ follow: frame }, dims)
  const sheet = createWard({ follow: frame }, unfolds)
  const text = createWard({ follow: frame }, risesIn)
  const closer = createWard({ follow: frame }, fades)
  const showing = createPresence(frame, open)
  const photo = (piece: Product, ...runes: ReadonlyArray<Rune>) => createWard({ layoutId: `orbit-photo-${piece.id}` }, tossed, ...runes)
  const dialog = () => createWard(modal(close), holdsFocus)
  return { showing, open: setOpen, close, frame, backdrop, sheet, text, closer, photo, dialog }
}

/**
 * The collection on an orbit dial, as motion and state with no markup: the stage, the wheel and a
 * card for each piece, each card's look runes beside the place the orbit gives it, and its photo,
 * which flies into the piece's details as the card at the front is chosen; the glow; the piece's name
 * rolling over as the dial turns; a dot for each piece, the front one filling up as autoplay counts
 * down; and the play button's icon, morphing between pause and play.
 */
export function createOrbitDial(pieces: ReadonlyArray<Product>) {
  const details = createPieceDetails()
  const orbit = createOrbit(pieces.length, { choose: (index) => details.open(pieces[index]) })
  const piece = createMemo(() => pieces[orbit.at()] as Product)

  // The cards sway on the wheel as it turns, as if they hung from it: the faster, the further.
  const sways = createRune({ style: { rotate: createTransform(orbit.speed, [-8, 0, 8], [10, 0, -10]) } })

  // A glint crosses a card as it turns past the front, the light staying where it is as the card goes
  // by: brighter the faster the dial turns, and gone once it stops.
  const glints = (place: Accessor<number>) =>
    createRune({
      style: {
        x: createTransform(place, [-1, 1], ["120%", "-120%"]),
        opacity: createMemo(() => Math.min(1, Math.abs(orbit.speed()) / 2.5) * Math.max(0, 1 - Math.abs(place()))),
      },
    })

  const stage = createWard(orbit)
  const wheel = createWard(orbit.wheel)
  const cards = pieces.map((one, index) => ({
    piece: one,
    index,
    spoke: createWard(orbit.spoke(index)),
    ward: createWard(orbit.card(index), sways, lifts, springy),
    photo: details.photo(one),
    glint: createWard(glints(orbit.place(index))),
  }))
  const glow = createWard({ animate: () => ({ "background-color": glazeOf(piece()) }), transition: { type: "tween", duration: 0.9, ease: "easeOut" } })
  const names = createWards({ value: piece, key: (shown) => shown.id, initial: false }, rolls, counter, createRune({ custom: orbit.way }))
  const dots = pieces.map((one, index) => {
    const front = createMemo(() => orbit.at() === index)
    return {
      piece: one,
      index,
      pill: createWard({ animate: () => PILL[String(front()) as "true" | "false"], transition: { type: "spring", stiffness: 500, damping: 36 } }),
      fill: createWard({ style: { scaleX: createMemo(() => fillOf(front(), orbit.playing(), orbit.progress())) } }),
    }
  })
  // The play button says "pause" and "play" by autoplay; its icon's two shapes follow it.
  const play = createWard({ initial: false, animate: () => ICON[String(orbit.playing()) as "true" | "false"] }, says, gives)
  const icon = { left: createWard({ follow: play }, leftHalf, morphs), right: createWard({ follow: play }, rightHalf, morphs) }
  return { orbit, piece, details, stage, wheel, cards, glow, names, dots, play, icon }
}

const PIECES = PRODUCTS

const pad = (n: number) => String(n).padStart(2, "0")

// While autoplay turns it, the name isn't read out at each turn (the carousel pattern's advice).
const LIVE = { true: "off", false: "polite" } as const
const PLAY_LABEL = { true: "Stop turning", false: "Turn on its own" } as const
// The card at the front opens its details; another turns to the front.
const CARD_LABEL = { true: "Open", false: "Show" } as const

export default function OrbitDial() {
  const { orbit, piece, details, stage, wheel, cards, glow, names, dots, play, icon } = createOrbitDial(PIECES)

  return (
    <>
      <div class="orbit" style={{ "--count": PIECES.length }}>
        <div class="orbit-stage" {...stage} role="region" aria-roledescription="carousel" aria-label="The collection on a dial: drag it, scroll it sideways, or use the arrow keys">
          <div class="orbit-glow" {...glow} />
          <div class="orbit-wheel" {...wheel}>
            <For each={cards}>
              {(card) => {
                const photo = photoOf(card.piece.id)
                return (
                  <div class="orbit-spoke" {...card.spoke.with({ style: { "--i": card.index } })}>
                    <button
                      class="orbit-card"
                      {...card.ward}
                      tabindex="-1"
                      aria-label={`${CARD_LABEL[String(orbit.at() === card.index) as "true" | "false"]} ${card.piece.name}`}
                      aria-current={String(orbit.at() === card.index) as "true" | "false"}
                    >
                      <span class="orbit-photo" {...card.photo}>
                        <img src={photo.small} srcset={srcsetOf(photo)} sizes="220px" width={photo.width} height={photo.height} alt="" draggable="false" />
                        <span class="orbit-glint" {...card.glint} />
                      </span>
                    </button>
                    <span class="orbit-mark" aria-hidden="true" />
                    <span class="orbit-numeral" aria-hidden="true">
                      {pad(card.index + 1)}
                    </span>
                  </div>
                )
              }}
            </For>
          </div>
          <span class="orbit-notch" aria-hidden="true" />
        </div>
        <div class="orbit-readout" aria-live={LIVE[String(orbit.playing()) as "true" | "false"]}>
          <span class="orbit-count">
            {pad(orbit.at() + 1)} / {pad(PIECES.length)}
          </span>
          <div class="orbit-names">
            <For each={names()}>
              {(name) => (
                <strong class="orbit-name" {...name}>
                  {name.item.name}
                </strong>
              )}
            </For>
          </div>
          <span class="orbit-price">{formatPrice(piece().price)}</span>
        </div>
        <div class="orbit-controls">
          <button class="icon-button" aria-label="Turn back a piece" onClick={() => orbit.prev()}>
            ‹
          </button>
          <ol class="orbit-dots">
            <For each={dots}>
              {(dot) => (
                <li>
                  <button class="orbit-dot" {...dot.pill} aria-label={`Show ${dot.piece.name}`} aria-pressed={String(orbit.at() === dot.index) as "true" | "false"} onClick={() => orbit.go(dot.index)}>
                    <span class="orbit-pill">
                      <span class="orbit-fill" {...dot.fill} />
                    </span>
                  </button>
                </li>
              )}
            </For>
          </ol>
          <button class="icon-button" aria-label="Turn on a piece" onClick={() => orbit.next()}>
            ›
          </button>
          <button class="icon-button orbit-play" {...play} aria-label={PLAY_LABEL[String(orbit.playing()) as "true" | "false"]} onClick={() => orbit.toggle()}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path {...icon.left} />
              <path {...icon.right} />
            </svg>
          </button>
        </div>
        <p class="muted orbit-hint">
          Drag the dial and let it go, or flick it. Scroll sideways over it; once it has focus, the wheel and the arrow keys turn it too. Press the piece at the front, or Enter, for its details.
        </p>
      </div>
      {/* Outside the dial: it's a size container, which would hold a fixed frame inside its own box. */}
      <Show when={details.showing()} keyed>
        {(shown) => {
          const photo = photoOf(shown.id)
          const dialog = details.dialog()
          const twin = details.photo(shown, alone)
          return (
            <>
              <div class="backdrop orbit-backdrop" {...details.backdrop} onClick={() => details.close()} />
              {/* A position: fixed frame: the twins meet where each is drawn, however far the page has scrolled. */}
              <div class="detail-frame" {...details.frame}>
                <article class="orbit-detail" {...dialog} aria-label={shown.name}>
                  <div class="orbit-detail-sheet" {...details.sheet}>
                    <span class="orbit-detail-glow" style={{ "background-color": glazeOf(shown) }} />
                  </div>
                  <div class="orbit-detail-photo" {...twin}>
                    <img src={photo.small} srcset={srcsetOf(photo)} sizes="(max-width: 640px) 220px, 320px" width={photo.width} height={photo.height} alt={shown.name} />
                  </div>
                  <div class="orbit-detail-text" {...details.text}>
                    <p class="orbit-detail-kicker">
                      {shown.category} · {pad(PIECES.indexOf(shown) + 1)} of {pad(PIECES.length)}
                    </p>
                    <h2 class="orbit-detail-name">{shown.name}</h2>
                    <p class="orbit-detail-price">{formatPrice(shown.price)}</p>
                    <p>{shown.description}</p>
                    <ul class="details">
                      <For each={shown.details}>{(line) => <li>{line}</li>}</For>
                    </ul>
                  </div>
                  <button class="icon-button close" {...details.closer} onClick={() => details.close()} aria-label="Close">
                    ✕
                  </button>
                </article>
              </div>
            </>
          )
        }}
      </Show>
    </>
  )
}
