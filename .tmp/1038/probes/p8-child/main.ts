// PROTOTYPE, throwaway (#1038 slice 0, P8, Q6): the server half. Run from the probes dir:
//
//   bun p8-child/main.ts
//
// Renders components.ts's App (a Carousel built on a ward with `p.child`, and a single Card ward)
// with `HtmlServer.renderToHtml` under Bun, and prints the HTML, the encoded state, failures,
// warnings, what ran on the server (init/parts/mount entries), and the view-function counters.
import { HtmlServer } from "@effect/ui/html"
import { Effect, Logger } from "effect"
import { App, counts, log } from "./components.ts"

const warnings: Array<string> = []
const capture = Logger.make<unknown, void>(({ logLevel, message }) => {
  warnings.push(`${logLevel}: ${Array.isArray(message) ? message.join(" ") : String(message)}`)
})

const program = Effect.gen(function* () {
  const rendered = yield* HtmlServer.renderToHtml(App, {})
  // let any forked fiber run (none should: no mount runs on the server)
  yield* Effect.sleep("20 millis")
  return rendered
}).pipe(Effect.provide(Logger.layer([capture])))

const rendered = await Effect.runPromise(program)
console.log("html:", rendered.html)
console.log("state:", JSON.stringify(rendered.state))
console.log("failures:", JSON.stringify(rendered.failures.map(String)))
console.log("warnings:", JSON.stringify(warnings))
console.log("ran on the server:")
for (const entry of log) console.log("  ", JSON.stringify(entry))
console.log("counts:", JSON.stringify(counts))
console.log("mount entries on the server:", log.filter((e) => e.ev.startsWith("mount") || e.ev === "changes").length)
const html = rendered.html
const checks = {
  trackStartingStyle: html.includes('style="transform:translateX(0%);opacity:1"'),
  trackDataWard: html.includes('data-ward="Carousel"'),
  trackCarouselAttrs: html.includes('tabindex="0"') && html.includes('data-carousel="Carousel"'),
  cardStartingStyle: html.includes('style="opacity:0.5"'),
}
console.log("checks:", JSON.stringify(checks))
