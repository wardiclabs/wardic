// THROWAWAY PROBE: second leaves of a ward createPresence takes inside a <Presence>. Delete before any commit.
import { DomLive } from "@wardic/dom"
import { domAnimation, layout } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createSignal, flush, Show } from "solid-js"
import { describe, it } from "vitest"
import { createPresence, createRune, type HookWard, makeWard, Presence } from "../src/hooks/index.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation, layout] })
const fade = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.1, ease: "linear" } })
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const report = (label: string, log: ReadonlyArray<string>): void => console.log(`PROBE ${label}: ${JSON.stringify(log)}`)

describe("second leaves", () => {
  it("next per leave, component ward and rune (ref), createPresence inside a <Presence>, three leaves", async () => {
    const log: Array<string> = []
    const [tab, setTab] = createSignal<string | undefined>("a")
    let leave = 0
    const listens = createRune((ward) => ({
      ref: () => {
        const n = leave
        ward.next("exitStart").then(() => void log.push(`rune ${n}: exitStart`), (e: Error) => void log.push(`rune ${n}: exitStart ${e.name}`))
        ward.next("exitComplete").then(() => void log.push(`rune ${n}: exitComplete`), (e: Error) => void log.push(`rune ${n}: exitComplete ${e.name}`))
      },
    }))
    let panel!: HookWard
    const Tabs = (): JSX.Element => {
      panel = createWard(fade, listens)
      const shown = createPresence(panel, tab)
      return (
        <Show when={shown()} keyed>
          {(name) => <p {...panel}>{name}</p>}
        </Show>
      )
    }
    const { unmount } = mount(() => (
      <Presence>
        <Tabs />
      </Presence>
    ))
    flush()
    for (const next of ["b", "c"]) {
      await wait(300)
      const n = leave
      panel.next("exitStart").then(() => void log.push(`panel ${n}: exitStart`), (e: Error) => void log.push(`panel ${n}: exitStart ${e.name}`))
      panel.next("exitComplete").then(() => void log.push(`panel ${n}: exitComplete`), (e: Error) => void log.push(`panel ${n}: exitComplete ${e.name}`))
      setTab(undefined)
      flush()
      await wait(400)
      leave += 1
      setTab(next)
      flush()
    }
    await wait(300)
    report("next per leave, two leaves", log)
    unmount()
  })
})
