// PROTOTYPE, throwaway (#1038 slice 0, P6 b/c/e): run `node run.mjs p6-subscription`.
// The driver (drive.mjs) clicks rerender, swap key, swap tag, detach, reattach, remove.
import { BrowserHost } from "@effect/ui/html"
import { Effect, Layer } from "effect"
import { Consumer, note } from "./components.ts"

const app = document.getElementById("app")!
note("page-start")
Layer.launch(BrowserHost.mount(Consumer, {}, app)).pipe(Effect.runFork)
