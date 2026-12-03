// Wardic's spans on Solid 2, an app's to give (#746, ADR-0067 *Amendment (#746)*, decision 8): `WardicSpans` merged
// beside the Environment opens them under the tracer installed. With a tracer and no `WardicSpans`,
// the provider says so once, in development.
//
// - SPWV1: a tracer in the env without `WardicSpans` warns once, its code on Solid's channel
//   (WARDIC_TRACER_WITHOUT_SPANS); no Wardic span opens.
// - SPWV2: with `WardicSpans`, no warning, and the element's animation opens its span under the tracer.
import { mount } from "./mount.tsx"
import { DomLive, WardicSpans } from "@wardic/dom"
import { w, WardicProvider } from "@wardic/solid"
import * as Layer from "effect/Layer"
import * as Tracer from "effect/Tracer"
import { type DiagnosticEvent, OBSERVE } from "solid-js"
import { expect, it, vi } from "vitest"
import { until, waitAtMost } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"

const CODE = "WARDIC_TRACER_WITHOUT_SPANS"

/** DomLive with a tracer that records each span's name. */
const tracing = (names: Array<string>) =>
  Layer.mergeAll(
    DomLive,
    Layer.succeed(
      Tracer.Tracer,
      Tracer.make({
        span(options) {
          names.push(options.name)
          return Tracer.nativeTracer.span(options)
        },
      }),
    ),
  )

/** How many of `events` are {@link CODE}'s. */
const saidIn = (events: ReadonlyArray<DiagnosticEvent>): number => events.filter((event) => (event.code as string) === CODE).length

/** Solid's channel, watched for {@link CODE}: how many so far, and the capture's end, with the count it ended on. */
const watching = (): { readonly said: () => number; readonly stop: () => number } => {
  const capture = OBSERVE!.diagnostics.capture()
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  return {
    said: () => saidIn(capture.events),
    stop: () => {
      warn.mockRestore()
      return saidIn(capture.stop())
    },
  }
}

it("SPWV1: a tracer in the env without WardicSpans warns once in development, and no Wardic span opens", async () => {
  allowDiagnostic(CODE, "SPWV1 makes it on purpose")
  const names: Array<string> = []
  const channel = watching()
  let said = 0
  try {
    mount(() => (
      <WardicProvider env={tracing(names)}>
        <w.div animate={{ opacity: 0.5 }} transition={{ duration: 0.05 }} />
      </WardicProvider>
    ))
    await until(() => channel.said() > 0, 3000)
    await waitAtMost(200)
  } finally {
    said = channel.stop()
  }
  expect(said, "once, on Solid's channel").toBe(1)
  expect(names.filter((n) => n.startsWith("wardic."))).toEqual([])
})

it("SPWV2: with WardicSpans, no warning, and the element's animation opens its span under the tracer", async () => {
  const names: Array<string> = []
  const channel = watching()
  let said = 0
  try {
    mount(() => (
      <WardicProvider env={Layer.merge(tracing(names), WardicSpans)}>
        <w.div animate={{ opacity: 0.5 }} transition={{ duration: 0.05 }} />
      </WardicProvider>
    ))
    await until(() => names.some((n) => n.startsWith("wardic.")), 3000)
    await waitAtMost(1500)
  } finally {
    said = channel.stop()
  }
  expect(said).toBe(0)
})
