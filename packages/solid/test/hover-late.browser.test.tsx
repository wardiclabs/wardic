// A ward given an element the pointer is already over, in a real browser with a real mouse: a page-wide
// pointer's ward, given the document after hydration with the pointer on the page as it loaded. Its enter came
// before the ward listened, so its hover starts at the pointer's first move over it (core's hover fold), where
// it never started until the pointer left and came back.
//
// - HL1: no `hoverStart` while the pointer rests; at its first move, `hoverStart`, and `hover` at that move's
//   point, and each move after it a `hover`.
import { DomLive } from "@wardic/dom"
import { ward, WardicProvider } from "@wardic/solid"
import { createEffect } from "solid-js"
import { afterEach, expect, it } from "vitest"
import { commands } from "vitest/browser"
import "./browser-commands.ts"
import { until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

const ended: Array<() => void> = []
afterEach(async () => {
  for (const end of ended.splice(0)) end()
  await commands.realMouse("move", 5, 5)
})

it("HL1: a ward given an element the pointer is already over starts its hover at the pointer's first move", async () => {
  const area = document.body.appendChild(document.createElement("div"))
  Object.assign(area.style, { position: "absolute", left: "40px", top: "40px", width: "200px", height: "200px" })
  ended.push(() => area.remove())
  // The pointer comes over it while nothing listens: its enter is gone by the time the ward is given it.
  await commands.realMouse("move", 100, 100)
  await new Promise((resolve) => setTimeout(resolve, 50))
  const heard: Array<string> = []
  const Listening = () => {
    const page = ward({ whileHover: {} })
    createEffect(page.when("hoverStart"), () => {
      heard.push("start")
    })
    createEffect(page.when("hover"), (info) => {
      heard.push(`hover ${Math.round(info.point.x)}`)
    })
    // Given the element by a call, as an element the app doesn't render is.
    page(area)
    return null
  }
  const { unmount } = mount(() => (
    <WardicProvider env={DomLive}>
      <Listening />
    </WardicProvider>
  ))
  ended.push(unmount)
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(heard, "nothing while the pointer rests").toEqual([])
  await commands.realMouse("move", 120, 110)
  await until(() => heard.includes("hover 120"), 2000, "its first move heard")
  expect(heard.slice(0, 2), "the start, then that move's point").toEqual(["start", "hover 120"])
  await commands.realMouse("move", 140, 110)
  await until(() => heard.includes("hover 140"), 2000, "the next move heard")
})
