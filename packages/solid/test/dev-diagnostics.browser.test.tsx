// Development's diagnostics on Solid 2 (#746, ADR-0067 *Amendment (#746)*, decision 6): the binding hands
// the spine what notes them under its Solid's `DEV` alone, so a production build ships none of their
// code. Under test `DEV` is on, so these pin that the binding still hands them in.
//
// - DDV1: a key started from its Base value writes one `wardic.base:` debug log.
// - DDV2: a `transform` string beside a transform key in `style` is reported once, as
//   WARDIC_TRANSFORM_STRING_DROPPED on Solid's channel (solid-next's coded diagnostics); alone, never.
import { DomLive } from "@wardic/dom"
import { w, WardicProvider } from "@wardic/solid"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as References from "effect/References"
import { OBSERVE } from "solid-js"
import { expect, it, vi } from "vitest"
import { until, waitAtMost } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

/** A log line as the tests read it. */
interface Logged {
  readonly level: string
  readonly message: string
}

/** DomLive with Debug logs kept, each message and its level pushed to `logs`. */
const capturing = (logs: Array<Logged>) =>
  Layer.mergeAll(
    DomLive,
    Logger.layer([Logger.map(Logger.formatStructured, (s) => void logs.push({ level: s.level, message: String(s.message) }))]),
    Layer.succeed(References.MinimumLogLevel, "Debug"),
  )

const BOX = { width: "20px", height: "20px" }

it("DDV1: a key started from its Base value writes one `wardic.base:` debug log in development", async () => {
  const logs: Array<Logged> = []
  mount(() => (
    <WardicProvider env={capturing(logs)}>
      <w.div animate={{ opacity: 0.5 }} transition={{ duration: 0.05 }} />
    </WardicProvider>
  ))
  await until(() => logs.some((l) => l.message.startsWith("wardic.base:")), 2000)
  expect(logs.filter((l) => l.message.startsWith("wardic.base:"))).toHaveLength(1)
})

it("DDV2: a `transform` string beside a transform key is reported once in development; alone, never", async () => {
  const code = "WARDIC_TRANSFORM_STRING_DROPPED"
  allowDiagnostic(code, "DDV2 makes it on purpose")
  const capture = OBSERVE!.diagnostics.capture()
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  const reported = (): number => warn.mock.calls.filter((call) => String(call[0]).startsWith(`[${code}]`)).length
  try {
    mount(() => (
      <WardicProvider env={DomLive}>
        <w.div style={{ ...BOX, transform: "rotate(10deg)", x: 20 }} />
        <w.div style={{ ...BOX, transform: "rotate(10deg)" }} />
      </WardicProvider>
    ))
    await until(() => reported() > 0, 2000)
    await waitAtMost(100)
    expect(reported(), "printed once").toBe(1)
  } finally {
    warn.mockRestore()
  }
  expect(capture.stop().filter((event) => (event.code as string) === code), "on Solid's channel once").toHaveLength(1)
})
