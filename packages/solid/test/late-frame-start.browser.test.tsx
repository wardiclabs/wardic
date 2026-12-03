// An animation started in a long task begins at its first painted frame (#1026). A long task delays the
// frame after it, whose timestamp is the time it was due, from before the task ran on, so the next frame's
// dt holds the task's time. The DOM's Frame loop tells a frame whose callback ran more than 25 ms after its
// timestamp (40 before #1028), and a run made in the task leaves that frame's lateness out of its second
// step. Real frames.
//
// - HL1: a list's rows entering in a task that then runs on for 60 ms, as a filter's mount of nine cards
//   and their layout did, fade in smoothly: no step between frames more than 0.15 of opacity. The frame
//   after such a task carried its time, and the rows took it on their second frame, from 0.04 to a third.
// - HL2 (#1028): a Batch's members, the same: a filter's cards entering in a task that runs on for 60 ms while
//   the cards before them still fade in, those moving to their new places. A Batch is one run, so before #1028
//   members joining it while it ran took the task's time on their second frame, 0 → 0.06 → 0.28.
// - HL3 (#1028): HL1's rows, in a task that delays the frame due during it 36 ms. Past two 60 Hz frames, the
//   frame after it is stamped a frame late, so its dt holds a frame of the task's time; short of the old 40 ms
//   line, the rows took it at their second frame, 0.06 → 0.17. The hold is timed from the frames' timestamps:
//   a plain 30 ms task delayed the frame from under one frame to just past two, by where in a frame it began,
//   and hitched in 4 runs of 14. Their second step is held to 0.1, a frame's 0.056 and not two; the rest of
//   the fade to HL1's 0.15, which a frame dropped on a loaded host stays under.
// - HL4 (#1050): a row mounted after a frame a 100 ms task delayed, before the next, while another fades in.
//   Chromium stamps the frame after a late one at the last vsync the late one ran past, so its dt holds the
//   task's time, and the row took it as its first step, 0 → 0.28. Its gap is more than one and a half of the
//   frames' interval, so the frame is late, and a first step there is one interval: no step over 0.1.
import { DomLive } from "@wardic/dom"
import type { JSX } from "@solidjs/web"
import { createBatch, wardic, WardicProvider } from "@wardic/solid"
import { createMemo, createSignal, flush, For } from "solid-js"
import { describe, expect, it } from "vitest"
import { afterPaint, busy, raf } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const FADE = { type: "tween", duration: 0.3, ease: "linear" } as const

/**
 * How long HL3's task holds its frame, in ms: past two 60 Hz frames, so the frame after it takes a frame of
 * the task's time, and short of 40 ms, the DOM's line before #1028.
 */
const HELD = 36

/** HL1's and HL3's list: three rows, each fading in as it mounts, long past their entrances; `setItems` adds more. */
const rows = async () => {
  const [items, setItems] = createSignal<ReadonlyArray<number>>([1, 2, 3])
  const { host, unmount } = mount(() => (
    <WardicProvider env={DomLive}>
      <ul>
        <For each={items()}>
          {(item) => <wardic.li data-row={String(item)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={FADE} />}
        </For>
      </ul>
    </WardicProvider>
  ))
  // Long past the first rows' entrances: the loop goes idle, as it was on the shelf before a filter.
  await new Promise((resolve) => setTimeout(resolve, 400))
  return { host, setItems, unmount }
}

/** Each step between frames of `seen`. */
const stepsOf = (seen: ReadonlyArray<number>): ReadonlyArray<number> => seen.slice(1).map((value, i) => value - seen[i]!)

/** `seen`, to two places, for a failure's message. */
const printed = (seen: ReadonlyArray<number>): string => seen.map((value) => value.toFixed(2)).join(" ")

/** `element`'s opacity at each frame for `ms`. */
const opacities = async (element: Element, ms: number): Promise<ReadonlyArray<number>> => {
  const seen: Array<number> = []
  const end = performance.now() + ms
  while (performance.now() < end) {
    seen.push(Number(getComputedStyle(element).opacity))
    await raf()
  }
  return seen
}

describe("an animation started in a long task begins at its first painted frame (#1026)", () => {
  it("HL1: a list's rows entering in a task that runs on for 60 ms fade in smoothly, no step between frames more than 0.15", async () => {
    const { host, setItems, unmount } = await rows()
    // The new rows, mounted and their entrances begun, then 60 ms more of the same task.
    setItems([1, 2, 3, 4, 5, 6])
    flush()
    busy(60)
    const seen = await opacities(host.querySelector("[data-row='5']")!, 450)
    expect(Math.max(...stepsOf(seen)), `no jump between frames: ${printed(seen)}`).toBeLessThan(0.15)
    expect(seen.at(-1), "in").toBeGreaterThan(0.99)
    unmount()
  })

  it("HL3: a list's rows entering in a task that holds the next frame 36 ms take no jump at their second frame, no step there over 0.1 (#1028)", async () => {
    const { host, setItems, unmount } = await rows()
    // The frames' interval, from two timestamps, and the frame due during the task: the hold doesn't hang on
    // where in a frame the task began.
    const previous = await raf()
    const latest = await afterPaint()
    const interval = latest - previous
    const due = latest + interval * Math.max(1, Math.ceil((performance.now() - latest) / interval))
    setItems([1, 2, 3, 4, 5, 6])
    flush()
    busy(due + HELD - performance.now())
    const seen = await opacities(host.querySelector("[data-row='5']")!, 450)
    const steps = stepsOf(seen)
    const first = seen.findIndex((value) => value > 0)
    expect(steps[first], `their second step, a frame's: ${printed(seen)}`).toBeLessThan(0.1)
    expect(Math.max(...steps), `no jump between frames: ${printed(seen)}`).toBeLessThan(0.15)
    expect(seen.at(-1), "in").toBeGreaterThan(0.99)
    unmount()
  })

  it("HL4: a row mounted between a frame a long task delayed and the next, while another fades in, takes a frame's step first, not the task's (#1050)", async () => {
    const { host, setItems, unmount } = await rows()
    // Row 4 fades in: the loop runs.
    setItems([1, 2, 3, 4])
    flush()
    await raf()
    await afterPaint()
    // A task that holds the next frame 100 ms; row 5 mounts in a task after it, from its frame's callback.
    busy(100)
    await raf()
    await new Promise<void>((resolve) =>
      setTimeout(() => {
        setItems([1, 2, 3, 4, 5])
        flush()
        resolve()
      }, 0),
    )
    const seen = await opacities(host.querySelector("[data-row='5']")!, 450)
    const steps = stepsOf(seen)
    const first = seen.findIndex((value) => value > 0)
    expect(steps[first - 1], `its first step, a frame's: ${printed(seen)}`).toBeLessThan(0.1)
    expect(Math.max(...steps), `no jump between frames: ${printed(seen)}`).toBeLessThan(0.15)
    expect(seen.at(-1), "in").toBeGreaterThan(0.99)
    unmount()
  })

  it("HL2: a Batch's members joining its run in a task that runs on for 60 ms fade in smoothly, no step between frames more than 0.15 (#1028)", async () => {
    const cards = [
      { id: 1, tag: "shoes" },
      { id: 2, tag: "bags" },
      { id: 3, tag: "shoes" },
      { id: 4, tag: "bags" },
      { id: 5, tag: "shoes" },
      { id: 6, tag: "bags" },
    ] as const
    const [filter, setFilter] = createSignal<"all" | "shoes">("shoes")
    const shown = createMemo(() => cards.filter((card) => filter() === "all" || card.tag === filter()))
    const Shelf = (): JSX.Element => {
      const list = createBatch({ each: shown, key: "id", initial: { opacity: 0 }, animate: (_, i) => ({ opacity: 1, y: i * 40 }), transition: FADE })
      return (
        <ul>
          <For each={shown()}>{(card) => <li data-card={String(card.id)} {...list.member(card.id)} />}</For>
        </ul>
      )
    }
    const { host, unmount } = mount(() => (
      <WardicProvider env={DomLive}>
        <Shelf />
      </WardicProvider>
    ))
    // The first cards' entrances under way: the Batch's run goes on, as it does when a filter follows another.
    await new Promise((resolve) => setTimeout(resolve, 100))
    setFilter("all")
    flush()
    busy(60)
    const seen = await opacities(host.querySelector("[data-card='4']")!, 450)
    expect(Math.max(...stepsOf(seen)), `no jump between frames: ${printed(seen)}`).toBeLessThan(0.15)
    expect(seen.at(-1), "in").toBeGreaterThan(0.99)
    unmount()
  })
})
