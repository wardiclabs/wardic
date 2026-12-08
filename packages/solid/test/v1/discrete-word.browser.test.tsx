// #1107 on Solid 1: an element's Discrete pair, one end of which an interpolator reads on its own, says so in
// development (`WARDIC_CANT_BLEND`), once per key and pair on the page, two elements easing it alike and a second
// leg too. Solid 1's runtime reports on Effect's logger, so the console is read. A file of its own: what's been
// said is the page's.
import { cleanup, render } from "@solidjs/testing-library"
import { DomLive } from "@wardic/dom"
import { wardic, WardicProvider } from "@wardic/solid/v1"
import * as Bool from "effect/Boolean"
import { createSignal } from "solid-js"
import { afterEach, expect, it, vi } from "vitest"
import { until } from "../browser-helpers.ts"

afterEach(() => cleanup())

const LINEAR = { type: "tween", duration: 0.05, ease: "linear" } as const

/** `margin-left` at 10px, or `auto`. */
const marginOf = (right: boolean): string => Bool.match(right, { onTrue: () => "10px", onFalse: () => "auto" })

it("DW1 (Solid 1): margin-left from auto to 10px says WARDIC_CANT_BLEND once, for two elements and a second leg; its way back once", async () => {
  const logged: Array<string> = []
  const spies = (["log", "info", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation((...args: Array<unknown>) => void logged.push(args.map(String).join(" "))),
  )
  const [right, setRight] = createSignal(true)
  const { container } = render(() => (
    <WardicProvider env={DomLive}>
      <wardic.p data-one initial={{ "margin-left": "auto" }} animate={{ "margin-left": marginOf(right()) }} transition={LINEAR} />
      <wardic.p data-two initial={{ "margin-left": "auto" }} animate={{ "margin-left": "10px" }} transition={LINEAR} />
    </WardicProvider>
  ))
  const marginAt = (selector: string): string | undefined => container.querySelector<HTMLElement>(selector)?.style.marginLeft
  await until(() => marginAt("[data-one]") === "10px" && marginAt("[data-two]") === "10px", 2000, "both landed")
  setRight(false)
  await until(() => marginAt("[data-one]") === "auto", 2000, "back to auto")
  setRight(true)
  await until(() => marginAt("[data-one]") === "10px", 2000, "to 10px again")
  await new Promise((resolve) => setTimeout(resolve, 50))
  for (const spy of spies) spy.mockRestore()
  const said = logged.filter((line) => line.includes("WARDIC_CANT_BLEND") && line.includes("`margin-left`"))
  expect(said.filter((line) => line.includes("`auto` into `10px`")), "once for both elements and both legs").toHaveLength(1)
  expect(said.filter((line) => line.includes("`10px` into `auto`")), "its way back, once").toHaveLength(1)
})
