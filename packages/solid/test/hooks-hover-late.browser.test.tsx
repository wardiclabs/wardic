// A ward given an element the pointer is already over, in a real browser with a real mouse: a page-wide
// pointer's ward, given the document after hydration with the pointer on the page as it loaded. Its enter came
// before the ward listened, so its hover starts at the pointer's first move over it (core's hover fold), where
// it never started until the pointer left and came back.
//
// - HL1: no `hoverStart` while the pointer rests; at its first move, `hoverStart`, and `hover` at that move's
//   point, and each move after it a `hover`.
import { DomLive } from "@wardic/dom"
import { domAnimation } from "@wardic/solid"
import { createEffect, createRoot } from "solid-js"
import { afterEach, expect, it } from "vitest"
import { commands } from "vitest/browser"
import { makeWard } from "../src/hooks/index.ts"
import "./browser-commands.ts"
import { until } from "./browser-helpers.ts"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation] })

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
  createRoot((dispose) => {
    ended.push(dispose)
    // Given its Subject by a rune's `subject`, as the document is, which nothing of the app's renders.
    const page = createWard({ subject: area, whileHover: {} })
    createEffect(page.when("hoverStart"), () => {
      heard.push("start")
    })
    createEffect(page.when("hover"), (info) => {
      heard.push(`hover ${Math.round(info.point.x)}`)
    })
  })
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(heard, "nothing while the pointer rests").toEqual([])
  await commands.realMouse("move", 120, 110)
  await until(() => heard.includes("hover 120"), 2000, "its first move heard")
  expect(heard.slice(0, 2), "the start, then that move's point").toEqual(["start", "hover 120"])
  await commands.realMouse("move", 140, 110)
  await until(() => heard.includes("hover 140"), 2000, "the next move heard")
})
