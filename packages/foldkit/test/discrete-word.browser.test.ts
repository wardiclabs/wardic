// #1107 on Foldkit: an element's Discrete pair, one end of which an interpolator reads on its own, says so in its
// development build (`WARDIC_CANT_BLEND`), once per key and pair on the page, two elements easing it alike. Its
// runtime reports on Effect's logger, so the console is read. A file of its own: what's been said is the page's.
import { DomLive } from "@wardic/dom"
import * as Schema from "effect/Schema"
import { defineMessageUnion } from "foldkit/message"
import { afterEach, expect, it, vi } from "vitest"
import * as Wardic from "@wardic/foldkit/Wardic"
import { until } from "../../solid/test/browser-helpers.ts"
import { embed, type Embedded } from "./harness.ts"

const Model = Schema.Struct({ x: Schema.Number })
type Model = typeof Model.Type
const Message = defineMessageUnion({ Set: { x: Schema.Number } })
type Message = typeof Message.Type
const update = (model: Model, message: Message) => Message.match(message, { Set: ({ x }) => ({ model: { ...model, x } }) })

const wardic = Wardic.make({ env: DomLive })

let app: Pick<Embedded<never>, "dispose"> | undefined
afterEach(() => {
  app?.dispose()
  app = undefined
})

it("DW1 (Foldkit): margin-left from auto to 10px says WARDIC_CANT_BLEND once, for two elements easing it", async () => {
  const logged: Array<string> = []
  const spies = (["log", "info", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation((...args: Array<unknown>) => void logged.push(args.map(String).join(" "))),
  )
  const held = embed<Model, Message, number>({
    Model,
    Set: Schema.Number,
    init: { x: 0 },
    update,
    view: (_model, h) => {
      const w = wardic.html(h)
      const eased = [w.Initial({ "margin-left": "auto" }), w.Animate({ "margin-left": "10px" }), w.Transition({ duration: 0.05, ease: "linear" })]
      return h.div([], [w.p([h.Id("one"), ...eased]), w.p([h.Id("two"), ...eased])])
    },
    toMessage: (x) => Message.Set({ x }),
  })
  app = held
  const landed = (id: string): boolean => held.container.querySelector<HTMLElement>(`#${id}`)?.style.marginLeft === "10px"
  await until(() => landed("one") && landed("two"), 2000, "both landed")
  await new Promise((resolve) => setTimeout(resolve, 50))
  for (const spy of spies) spy.mockRestore()
  const said = logged.filter((line) => line.includes("WARDIC_CANT_BLEND") && line.includes("`auto` into `10px`"))
  expect(said, "once for both").toHaveLength(1)
  expect(said[0]).toContain("`margin-left`")
})
