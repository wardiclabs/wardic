// @vitest-environment jsdom
import { type JSX, render } from "@solidjs/web"
import { DomLive } from "@wardic/dom"
import { createRune, createWard, createWardicScope, type WardicScopeOptions } from "@wardic/solid/hooks"
import { createEffect } from "solid-js"
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest"

const fadesIn = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.2, ease: "linear" } })
const growsOnHover = createRune({ whileHover: { scale: 1.1 } })
const pressesIn = createRune({ whileTap: { scale: 0.95 } })

/** What's under test: a notice that fades in, and a button that grows under the pointer and undoes when it's tapped. */
function Notice(props: { readonly onUndo?: () => void }) {
  const notice = createWard(fadesIn)
  const undo = createWard(growsOnHover, pressesIn)
  // The button's taps, heard on its ward.
  createEffect(undo.when("tap"), () => {
    props.onUndo?.()
  })
  return (
    <>
      <p role="status" {...notice}>
        Saved
      </p>
      <button {...undo}>Undo</button>
    </>
  )
}

/**
 * Renders `ui` in a page of its own, and takes it away after the test: its runtime is made as it
 * renders, on the test's fake timers, and ends with it. `settings` are the page's.
 */
const show = (ui: () => JSX.Element, settings: Omit<WardicScopeOptions, "env"> = {}) => {
  const host = document.body.appendChild(document.createElement("div"))
  const dispose = render(() => createWardicScope({ env: DomLive, ...settings }).within(ui), host)
  onTestFinished(() => {
    dispose()
    host.remove()
  })
  return host
}

// Wardic draws on animation frames, which fake timers fake too: the test moves time itself.
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it("fades the notice in", async () => {
  const notice = show(() => <Notice />).querySelector<HTMLElement>("[role=status]")!
  expect(notice.style.opacity).toBe("0")
  await vi.advanceTimersByTimeAsync(100)
  expect(Number(notice.style.opacity)).toBeCloseTo(0.5, 1)
  await vi.advanceTimersByTimeAsync(150)
  expect(notice.style.opacity).toBe("1")
})

it("grows the button under the pointer", async () => {
  const button = show(() => <Notice />).querySelector("button")!
  // The ward fetches `hover` and `press` as it's made: a module's import, which fake timers don't move.
  await vi.dynamicImportSettled()
  button.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }))
  await vi.advanceTimersByTimeAsync(1000)
  expect(button.style.transform).toBe("scale(1.1)")
})

it("undoes when the button is tapped", async () => {
  const onUndo = vi.fn()
  const button = show(() => <Notice onUndo={onUndo} />).querySelector("button")!
  await vi.dynamicImportSettled()
  button.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "mouse", isPrimary: true, button: 0, bubbles: true }))
  await vi.advanceTimersByTimeAsync(1000)
  expect(button.style.transform).toBe("scale(0.95)")
  button.dispatchEvent(new PointerEvent("pointerup", { pointerType: "mouse", isPrimary: true, button: 0, bubbles: true }))
  await vi.advanceTimersByTimeAsync(20)
  expect(onUndo).toHaveBeenCalledOnce()
})

it("shows the notice at once with the animations skipped", async () => {
  const host = show(() => <Notice />, { skipAnimations: true })
  await vi.advanceTimersByTimeAsync(20)
  expect(host.querySelector<HTMLElement>("[role=status]")!.style.opacity).toBe("1")
})
