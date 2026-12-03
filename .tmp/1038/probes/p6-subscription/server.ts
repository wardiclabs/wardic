// PROTOTYPE, throwaway (#1038 slice 0, P6 d): does the ward's Subscription run on a server render?
// Run: `bun p6-subscription/server.ts` (no DOM).
import { HtmlServer } from "@effect/ui/html"
import { Effect } from "effect"
import { Consumer, log, note } from "./components.ts"

note("server-start")
const rendered = await Effect.runPromise(HtmlServer.renderToHtml(Consumer, {}))
note("render-returned")
// Give anything the render might have forked time to run (the Subscription ticks every 100 ms).
await new Promise((resolve) => setTimeout(resolve, 400))
note("after-400ms")
console.log("--- html\n" + rendered.html)
console.log("--- log")
for (const entry of log) console.log(JSON.stringify(entry))
