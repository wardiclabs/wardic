// PROTOTYPE, throwaway (#1038 slice 0, P4): the server half. Run from the probes dir:
//
//   bun p4-server-render/main.ts && node run.mjs p4-server-render
//
// Renders each root of app.ts with `HtmlServer.renderToHtml` under Bun, prints what each render
// gave (html, head, state, failures, warnings) and what ran on the server (init, parts, mounts),
// and writes p4-server-render/server-output.json for page.ts to hydrate in Chromium.
import { HtmlServer } from "@effect/ui/html"
import { Effect, Logger } from "effect"
import { App, AppDeclare, AppRedacted, AppStyleEl, AppTransient, log } from "./app.ts"

const warnings: Array<string> = []
const capture = Logger.make<unknown, void>(({ logLevel, message }) => {
  warnings.push(`${logLevel}: ${Array.isArray(message) ? message.join(" ") : String(message)}`)
})

const render = <C>(name: string, component: C) =>
  Effect.gen(function* () {
    const from = log.length
    const rendered = yield* HtmlServer.renderToHtml(component as any, {})
    const ran = log.slice(from)
    return {
      name,
      html: rendered.html,
      head: rendered.head,
      htmlAttributes: rendered.htmlAttributes,
      bodyAttributes: rendered.bodyAttributes,
      state: rendered.state,
      failures: rendered.failures.map(String),
      ran,
    }
  })

const program = Effect.gen(function* () {
  const out: Record<string, unknown> = {}
  for (const [name, component] of [
    ["App", App],
    ["AppDeclare", AppDeclare],
    ["AppRedacted", AppRedacted],
    ["AppTransient", AppTransient],
    ["AppStyleEl", AppStyleEl],
  ] as const) {
    const before = warnings.length
    const r = yield* render(name, component)
    // let forked log fibers flush
    yield* Effect.sleep("20 millis")
    out[name] = { ...r, warnings: warnings.slice(before) }
  }
  return out
}).pipe(Effect.provide(Logger.layer([capture])))

const out = await Effect.runPromise(program as Effect.Effect<Record<string, unknown>>)
// (no @types/node in the probes' tsconfig)
const fs: { writeFileSync: (path: URL, data: string) => void } = await import("node:fs" as string)
fs.writeFileSync(new URL("./server-output.json", import.meta.url), JSON.stringify(out, null, 2))

for (const [name, r] of Object.entries(out) as Array<[string, any]>) {
  console.log(`\n===== ${name}`)
  console.log("html:", r.html)
  console.log("head:", r.head)
  console.log("htmlAttributes:", r.htmlAttributes, "| bodyAttributes:", r.bodyAttributes)
  console.log("state:", JSON.stringify(r.state))
  console.log("failures:", JSON.stringify(r.failures))
  console.log("warnings:", JSON.stringify(r.warnings))
  console.log("ran on the server:")
  for (const entry of r.ran) console.log("  ", JSON.stringify(entry))
}
console.log("\nmount entries on the server:", log.filter((e) => String(e.ev).startsWith("mount")).length)
