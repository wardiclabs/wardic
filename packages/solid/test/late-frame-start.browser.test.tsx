// An animation started in a long task begins at its first painted frame (#1026). A long task delays the
// frame after it, whose timestamp is the time it was due, from before the task ran on, so the next frame's
// dt holds the task's time. The DOM's Frame loop tells a frame whose callback ran more than 40 ms after its
// timestamp, and a run made in the task leaves what that frame was held out of its second step. Real frames.
//
// - HL1: a list's rows entering in a task that then runs on for 60 ms, as a filter's mount of nine cards
//   and their layout did, fade in smoothly: no step between frames more than 0.15 of opacity. The frame
//   after such a task carried its time, and the rows took it on their second frame, from 0.04 to a third.
// - HL2 (#1028): a Batch's members, the same: a filter's cards entering in a task that runs on for 60 ms while
//   the cards before them still fade in, those moving to their new places. A Batch is one run, so before #1028
//   members joining it while it ran took the task's time on their second frame, 0 → 0.06 → 0.28.
import { DomLive } from "@wardic/dom"
import type { JSX } from "@solidjs/web"
import { createBatch, wardic, WardicProvider } from "@wardic/solid"
import { createMemo, createSignal, flush, For } from "solid-js"
import { describe, expect, it } from "vitest"
import { busy, raf } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const FADE = { type: "tween", duration: 0.3, ease: "linear" } as const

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
    // The new rows, mounted and their entrances begun, then 60 ms more of the same task.
    setItems([1, 2, 3, 4, 5, 6])
    flush()
    busy(60)
    const seen = await opacities(host.querySelector("[data-row='5']")!, 450)
    const steps = seen.slice(1).map((value, i) => value - seen[i]!)
    expect(Math.max(...steps), `no jump between frames: ${seen.map((value) => value.toFixed(2)).join(" ")}`).toBeLessThan(0.15)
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
    const steps = seen.slice(1).map((value, i) => value - seen[i]!)
    expect(Math.max(...steps), `no jump between frames: ${seen.map((value) => value.toFixed(2)).join(" ")}`).toBeLessThan(0.15)
    expect(seen.at(-1), "in").toBeGreaterThan(0.99)
    unmount()
  })
})
