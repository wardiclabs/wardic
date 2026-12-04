// PROTOTYPE, throwaway (#1038, P4b on main): opens dist/index.html (written by server.ts) in
// Playwright's Chromium, waits for `window.__done`, prints the log, the CSP violations and the
// console, and writes result.json.
import { writeFileSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import { chromium } from "playwright"

const dir = fileURLToPath(new URL(".", import.meta.url))
const browser = await chromium.launch()
const page = await (await browser.newContext()).newPage()
const consoleLines = []
const pageErrors = []
page.on("console", (m) => consoleLines.push(`${m.type()}: ${m.text()}`))
page.on("pageerror", (e) => pageErrors.push(String(e?.stack ?? e)))
await page.goto(pathToFileURL(dir + "dist/index.html").href)
let timedOut = false
try {
  await page.waitForFunction(() => window.__done === true, null, { timeout: 15000 })
} catch {
  timedOut = true
}
const log = await page.evaluate(() => window.__log ?? [])
const csp = await page.evaluate(() => window.__csp ?? [])
await browser.close()
writeFileSync(dir + "result.json", JSON.stringify({ timedOut, log, csp, console: consoleLines, pageErrors }, null, 2))
for (const entry of log) console.log(JSON.stringify(entry, null, 1))
console.log("--- csp violations\n" + csp.map((v) => JSON.stringify(v)).join("\n"))
if (consoleLines.length > 0) console.log("--- console\n" + consoleLines.join("\n"))
if (pageErrors.length > 0) console.log("--- page errors\n" + pageErrors.join("\n"))
if (timedOut) console.log("--- TIMED OUT")
