// A leave under `w.Presence` under reduced motion (#1108, ADR-0029 *Amendment (#1108)*), on Foldkit in a real
// browser: its Positional keys hold where they are while the rest of its exit plays, and land as the rest
// lands. They landed at its first frame (Motion's rule), so an exit to `{ opacity: 0, y: 16 }` jumped 16px,
// then faded where it landed.
//
// - RXF1: a keyed item removed: `y` stays at 0 while it fades, then it goes.
import { DomLive } from "@wardic/dom"
import * as Arr from "effect/Array"
import * as Schema from "effect/Schema"
import type { Html, HtmlBuilder } from "foldkit/html"
import { defineMessageUnion } from "foldkit/message"
import { afterEach, describe, expect, it } from "vitest"
import * as Wardic from "@wardic/foldkit/Wardic"
import { Features } from "@wardic/foldkit"
import { paintedReads, until } from "../../solid/test/browser-helpers.ts"
import { embed, type Embedded, matrixOf, opacityOf } from "./harness.ts"

const Model = Schema.Struct({ items: Schema.Array(Schema.String) })
type Model = typeof Model.Type
const Message = defineMessageUnion({ Items: { items: Schema.Array(Schema.String) } })
type Message = typeof Message.Type

const update = (model: Model, message: Message) => Message.match(message, { Items: ({ items }) => ({ model: { ...model, items } }) })

const wardic = Wardic.make({ env: DomLive, features: [Features.presence] })

/** A keyed list under a presence, each item under reduced motion: it leaves the way it came, 16px down, fading over 400 ms. */
const view = (model: Model, h: HtmlBuilder<Message>): Html => {
  const w = wardic.html(h)
  return w.ul([h.Id("list"), w.Presence({})], Arr.map(model.items, (key) =>
    w.keyed("li")(key, [
      h.Id(`item-${key}`),
      w.Config({ reducedMotion: "always" }),
      w.Initial({ opacity: 1, y: 0 }),
      w.Exit({ opacity: 0, y: 16 }),
      w.Transition({ type: "tween", duration: 0.4, ease: "linear" }),
      h.Style({ height: "20px" }),
    ], [key])))
}

const embedList = (items: ReadonlyArray<string>): Embedded<ReadonlyArray<string>> =>
  embed<Model, Message, ReadonlyArray<string>>({ Model, Set: Schema.Array(Schema.String), init: { items }, update, view, toMessage: (items) => Message.Items({ items }) })

let app: Pick<Embedded<never>, "dispose"> | undefined
afterEach(() => {
  app?.dispose()
  app = undefined
})

describe("w.Presence under reduced motion", () => {
  it("RXF1: a removed item fades where it stands, then goes", async () => {
    const held = embedList(["a", "b"])
    app = held
    await until(() => held.container.querySelector("#item-b") !== null, 2000, "the list renders")
    const b = held.container.querySelector<HTMLElement>("#item-b")!
    await paintedReads(() => undefined, 3)
    held.send(["a"])
    const frames = await paintedReads(() => ({ on: b.isConnected, y: matrixOf(b).m42, opacity: opacityOf(b) }), 45)
    const seen = frames.filter((frame) => frame.on && frame.opacity > 0.01)
    expect(seen.some((frame) => frame.opacity > 0.2 && frame.opacity < 0.8), "the fade played").toBe(true)
    expect(Math.max(0, ...seen.map((frame) => Math.abs(frame.y))), "y held where it stood").toBeLessThan(0.5)
    expect(frames.at(-1)?.on, "gone once it faded").toBe(false)
  })
})
