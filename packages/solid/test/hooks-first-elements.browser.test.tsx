// What a component did for an element that the hooks do too, in a browser (probe: hooks-first, the gap
// grill's elements, Q26 to Q33).
//
// - DW1: a ward spread on a component that never calls its `ref` warns once in development, by the
//   time its owner has settled (Q29): today's `create(Component)` fails such a component loudly.
// - DW2: one spread on a component that forwards its `ref`, or on an element, warns nothing.
// - DW3: one spread on a component that renders its element only later, behind a `<Show>` that opens
//   after the page has settled, warns nothing, before or after it opens: its `style` isn't read until
//   then, as a closed dialog's isn't.
import type { JSX } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createSignal, flush, Show } from "solid-js"
import { describe, expect, it, type MockInstance, vi } from "vitest"
import { makeWard } from "../src/hooks/index.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

/** The props a component takes a ward's spread by. */
interface Spreadable {
  readonly ref?: unknown
  readonly style?: JSX.CSSProperties | string
}

/** The warnings for a `ref` that wasn't forwarded, given to `warn` so far. */
const unforwardedIn = (warn: MockInstance<typeof console.warn>): ReadonlyArray<string> =>
  warn.mock.calls.map((call) => String(call[0])).filter((message) => /props\.ref/.test(message))

/** A few frames: long past the page's settling. */
const aFewFrames = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 100))

describe("a hook ward on what a component renders, in a browser (probe: hooks-first)", () => {
  it("DW1: a ward spread on a component that never calls its ref warns once in development, once its owner has settled", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      // It renders the element and gives it the spread's style, but keeps the ref to itself.
      const Dropping = (props: Spreadable): JSX.Element => <div class="dropping" style={props.style} />
      const Card = (): JSX.Element => {
        const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return <Dropping {...card} />
      }
      const { unmount } = mount(() => <Card />)
      await until(() => unforwardedIn(warn).length > 0, 1000, "a warning for the ref it dropped")
      await aFewFrames()
      expect(unforwardedIn(warn).length, "one").toBe(1)
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  it("DW2: a ward spread on a component that forwards its ref, or on an element, warns nothing", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const Forwarding = (props: Spreadable): JSX.Element => <div class="forwarding" ref={props.ref as (el: HTMLDivElement) => void} style={props.style} />
      const Cards = (): JSX.Element => {
        const forwarded = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        const plain = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } })
        return (
          <section>
            <Forwarding {...forwarded} />
            <div class="plain" {...plain} />
          </section>
        )
      }
      const { host, unmount } = mount(() => <Cards />)
      await aFewFrames()
      expect(unforwardedIn(warn), "nothing").toEqual([])
      expect(host.querySelector(".forwarding"), "the forwarded ward is on its element").not.toBeNull()
      unmount()
    } finally {
      warn.mockRestore()
    }
  })

  it("DW3: a ward spread on a component that renders its element only after the page has settled warns nothing, before or after", async () => {
    const warn = vi.spyOn(console, "warn")
    try {
      const [open, setOpen] = createSignal(false)
      // A dialog's content: nothing while closed, its element, ref forwarded, once open.
      const Later = (props: Spreadable): JSX.Element => (
        <Show when={open()}>
          <div class="later" ref={props.ref as (el: HTMLDivElement) => void} style={props.style} />
        </Show>
      )
      const Dialog = (): JSX.Element => {
        const content = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.1 } })
        return <Later {...content} />
      }
      const { host, unmount } = mount(() => <Dialog />)
      await aFewFrames()
      expect(unforwardedIn(warn), "nothing while it's closed").toEqual([])
      setOpen(true)
      flush()
      const later = host.querySelector<HTMLElement>(".later")!
      await until(() => Number(getComputedStyle(later).opacity) > 0.99, 1000, "its ward on it, entered")
      await aFewFrames()
      expect(unforwardedIn(warn), "nor once it's open").toEqual([])
      unmount()
    } finally {
      warn.mockRestore()
    }
  })
})
