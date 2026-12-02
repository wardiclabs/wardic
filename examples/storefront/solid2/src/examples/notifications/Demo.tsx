import type { Notice } from "@wardic/example-storefront-shared/server"
import { createRune, createWard, createWards, type RowWard } from "@wardic/solid/hooks"
import { revalidate } from "@solidjs/router"
import { type Accessor, action, createEffect, createMemo, createOptimistic, createSignal, For, Loading, refresh, Show, type SourceAccessor } from "solid-js"
import { notices } from "~/lib/store.ts"
import { dismissNotice, restoreNotices } from "~/server/store.ts"

type Side = "left" | "right"

// A card rests in place, or has flown off to a side: from the throw, at its speed, and settled as
// soon as it's out of sight, so "Undo" comes up as it goes. Faded out by 0.2 s and past the edge, it
// can rest coarser than a spring's default (Motion's, 0.5 px and 2 px/s): "Undo" about 500 ms after
// the release, against 650.
const flyOut = { x: { type: "spring", stiffness: 300, damping: 35, restDelta: 1, restSpeed: 20 }, opacity: { type: "tween", duration: 0.2 } } as const
const sides = { shown: { x: 0, opacity: 1 }, left: { x: -420, opacity: 0, transition: flyOut }, right: { x: 420, opacity: 0, transition: flyOut } } as const
const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
// A row that goes leaves the list at once (`pop`), and the rows below close the gap, each a layout
// element.
const stepsAside = createRune({ layout: true, pop: true })

/** Far enough, or fast enough: a release that throws the card away. */
const FLING_OFFSET = 120
const FLING_VELOCITY = 600
/** How long "Undo" is offered, once the card has flown off. */
const UNDO_MS = 4000

/**
 * One notice's swipe, as state. `swipes` is its card's rune: the card drags sideways and snaps back,
 * unless it's let go far enough or fast enough: then it's thrown that way, "Undo" is offered once it has
 * landed out of sight, and after `undoFor` ms the swipe waits for `request()`, the store's own dismissal,
 * then calls `done()` inside the same action, where the list is read again, so the row goes as the
 * action ends. An undo, or a request that fails, ends it, and the card flies back.
 *
 * `out()` says which side it's off to, `undoable()` whether "Undo" is offered, and `undoNow()` is the
 * "Undo" button's. `leaving` is whether its row is going: the card then stays off the side it left by,
 * where its own state would bring it back.
 */
export function createNotice(options: { readonly leaving: Accessor<boolean>; readonly request: () => Promise<unknown>; readonly done: () => void; readonly failed: () => void; readonly undoFor?: number }) {
  // Optimistic: shown at once, and back to nothing when the action ends, whichever way it ends.
  // Where the card is thrown, and "Undo".
  const [out, setOut] = createOptimistic<Side | undefined>(undefined)
  const [undoable, setUndoable] = createOptimistic(false)
  // The side it leaves by, once the store has it: its row then goes, and the card stays off.
  const [left, setLeft] = createSignal<Side>("right")
  const side = (): keyof typeof sides => {
    if (options.leaving()) return left()
    return variantOf(out())
  }
  let undoNow = () => {}

  // The card's rune: a function rune, since it waits on and listens to the ward it's part of.
  const swipes = createRune((card) => {
    // A gesture, its animation and a request, as one sequence: the request goes only once the card
    // has landed off to the side and the undo window has passed.
    const dismiss = action(function* (to: Side) {
      setOut(to)
      yield card.next("settled")
      setUndoable(true)
      const undone: boolean = yield new Promise<boolean>((resolve) => {
        undoNow = () => resolve(true)
        setTimeout(() => resolve(false), options.undoFor ?? UNDO_MS)
      })
      if (undone) return
      yield options.request()
      setLeft(to)
      options.done()
    })
    // Each release, through `when` (#355): an effect that throws the card on a fling, from the first
    // release on, on any page.
    createEffect(card.when("dragEnd"), (release) => {
      const flung = Math.abs(release.offset.x) >= FLING_OFFSET || Math.abs(release.velocity.x) >= FLING_VELOCITY
      if (flung) dismiss(sideOf(release.offset.x)).catch(options.failed)
    })
    return { drag: "x", dragSnapToOrigin: true, variants: sides, initial: "shown", animate: side }
  })

  return { swipes, out, undoable, undoNow: () => undoNow() }
}

export default function Notifications() {
  const list = createMemo(() => notices())
  const [problem, setProblem] = createSignal<string>()
  // A ward for each notice, one that's gone kept until it has faded. The notices there as the page
  // opens don't fade in.
  const rows = createWards({ each: list, key: (notice) => notice.id, initial: false }, fades, stepsAside)

  const restore = action(function* () {
    setProblem(undefined)
    yield restoreNotices()
    revalidate(notices.key)
  })

  return (
    <div class="notices">
      <header class="notices-head">
        <p class="muted">Swipe one aside, either way.</p>
        <button class="button quiet" onClick={() => restore().catch((error: unknown) => setProblem(messageOf(error)))}>
          Bring them back
        </button>
      </header>
      <Loading fallback={<p class="muted">Loading your notifications…</p>}>
        <ul class="notice-list">
          {/* Each row with the list as itself, which the row refreshes. */}
          <For each={rows()}>{(row) => <NoticeRow row={row} list={list} onProblem={setProblem} />}</For>
        </ul>
        <Show when={list().length === 0}>
          <p class="muted notices-empty">You're all caught up.</p>
        </Show>
      </Loading>
      <Show when={problem()}>
        {(message) => (
          <p class="error-line" role="alert">
            {message()}
          </p>
        )}
      </Show>
    </div>
  )
}

function NoticeRow(props: { readonly row: RowWard<Notice>; readonly list: SourceAccessor<ReadonlyArray<Notice>>; readonly onProblem: (message: string) => void }) {
  const row = props.row
  const notice = createNotice({
    // Its row going: the list no longer has it.
    leaving: () => !row.shown(),
    request: () => dismissNotice(row.item.id),
    // The list without it, read in the swipe's action: the row goes as the action ends.
    done: () => {
      revalidate(notices.key)
      refresh(props.list)
    },
    failed: () => props.onProblem("Couldn't dismiss it. It's back."),
  })
  const card = createWard(notice.swipes)
  const undo = createWard({ show: notice.undoable }, fades)

  return (
    <li class="notice-row" data-id={row.item.id} {...row}>
      <p class="notice-undo" {...undo}>
        Dismissed ·{" "}
        <button class="link-button" onClick={notice.undoNow}>
          Undo
        </button>
      </p>
      <article class={["notice", { out: notice.out() !== undefined }]} data-kind={row.item.kind} {...card}>
        <strong>{row.item.title}</strong>
        <span class="muted">{row.item.body}</span>
      </article>
    </li>
  )
}

function variantOf(side: Side | undefined): keyof typeof sides {
  if (side === undefined) return "shown"
  return side
}

function sideOf(offset: number): Side {
  if (offset < 0) return "left"
  return "right"
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
