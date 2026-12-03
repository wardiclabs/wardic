// PROTOTYPE, throwaway (#1038 slice 0). One command per browser probe:
//
//   node run.mjs <probe-dir> [--production] [--headed] [--timeout 15000]
//
// Bundles <probe-dir>/page.ts with `bun build` (IIFE, browser target) into
// <probe-dir>/dist/page.js, writes <probe-dir>/dist/index.html (`<div id="app">` + the script),
// opens it in Playwright's Chromium (the repo root's playwright, the Nix shell's browser), runs
// <probe-dir>/drive.mjs's `drive(page)` when there is one, waits for `window.__done === true`,
// then prints every entry of `window.__log` (the full state, one JSON line each) and writes
// <probe-dir>/result.json with the log, the console and any page errors.
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { chromium } from "playwright"

const args = process.argv.slice(2)
const dir = resolve(args[0] ?? "")
const production = args.includes("--production")
const headed = args.includes("--headed")
const timeoutAt = args.indexOf("--timeout")
const timeout = timeoutAt < 0 ? 15000 : Number(args[timeoutAt + 1])
if (!existsSync(join(dir, "page.ts"))) throw new Error(`no page.ts in ${dir}`)

const dist = join(dir, "dist")
mkdirSync(dist, { recursive: true })
const build = spawnSync(
  "bun",
  [
    "build",
    join(dir, "page.ts"),
    "--outfile",
    join(dist, "page.js"),
    "--target",
    "browser",
    "--format",
    "iife",
    ...(production ? ["--production"] : []),
  ],
  { encoding: "utf8" },
)
if (build.status !== 0) {
  process.stderr.write(build.stdout + build.stderr)
  process.exit(1)
}
writeFileSync(
  join(dist, "index.html"),
  `<!doctype html><html><head><meta charset="utf-8"><title>probe</title></head><body><div id="app"></div><script src="page.js"></script></body></html>`,
)

const browser = await chromium.launch({ headless: !headed })
const context = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 })
const page = await context.newPage()
const consoleLines = []
const pageErrors = []
page.on("console", (m) => consoleLines.push(`${m.type()}: ${m.text()}`))
page.on("pageerror", (e) => pageErrors.push(String(e?.stack ?? e)))
await page.goto(pathToFileURL(join(dist, "index.html")).href)

const driver = join(dir, "drive.mjs")
if (existsSync(driver)) {
  const { drive } = await import(pathToFileURL(driver).href)
  await drive(page)
}

let timedOut = false
try {
  await page.waitForFunction(() => window.__done === true, null, { timeout })
} catch {
  timedOut = true
}
const log = await page.evaluate(() => window.__log ?? [])
await browser.close()

const result = { probe: dir, production, browser: "chromium", timedOut, log, console: consoleLines, pageErrors }
writeFileSync(join(dir, "result.json"), JSON.stringify(result, null, 2))
for (const entry of log) console.log(JSON.stringify(entry))
if (consoleLines.length > 0) console.log("--- console\n" + consoleLines.join("\n"))
if (pageErrors.length > 0) console.log("--- page errors\n" + pageErrors.join("\n"))
console.log(`--- ${log.length} log entries${timedOut ? ", TIMED OUT waiting for __done" : ""}`)
