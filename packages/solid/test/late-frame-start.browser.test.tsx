// An animation started in a long task begins at its first painted frame (#1026). A long task delays the
// frame after it, whose timestamp is the time it was due, from before the task ran on, so the next frame's
// dt holds the task's time. The DOM's Frame loop tells a frame whose callback ran more than 40 ms after its
// timestamp, and a run made in the task leaves what that frame was held out of its second step. Real frames.
//
// - HL1: a list's rows entering in a task that then runs on for 60 ms, as a filter's mount of nine cards
//   and their layout did, fade in smoothly: no step between frames more than 0.15 of opacity. The frame
//   after such a task carried its time, and the rows took it on their second frame, from 0.04 to a third.
import { DomLive } from "@wardic/dom"
import { wardic, WardicProvider } from "@wardic/solid"
import { createSignal, flush, For } from "solid-js"
import { describe, expect, it } from "vitest"
import { raf } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const FADE = { type: "tween", duration: 0.3, ease: "linear" } as const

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
    const until60 = performance.now() + 60
    while (performance.now() < until60) {
      // A long task: the rest of the mount's work.
    }
    const row = host.querySelector<HTMLElement>("[data-row='5']")!
    const seen: Array<number> = []
    const end = performance.now() + 450
    while (performance.now() < end) {
      seen.push(Number(getComputedStyle(row).opacity))
      await raf()
    }
    const steps = seen.slice(1).map((value, i) => value - seen[i]!)
    expect(Math.max(...steps), `no jump between frames: ${seen.map((value) => value.toFixed(2)).join(" ")}`).toBeLessThan(0.15)
    expect(seen.at(-1), "in").toBeGreaterThan(0.99)
    unmount()
  })
})
