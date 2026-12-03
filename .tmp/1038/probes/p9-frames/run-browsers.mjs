// PROTOTYPE, throwaway (#1038 slice 0, P9 follow-up): the timing checks in Chromium, Firefox and WebKit.
//
//   node p9-frames/run-browsers.mjs <chromium|firefox|webkit> [--production] [--no-build] [--check] [--starts]
//        [--n 200] [--moves 100] [--press 60] [--cells dom,eui,eui-tl,eui-tl2] [--warm 1,0]
//        [--triggers click,move,pressclick]
//
// run.mjs launches Chromium only, so this launches the browser it's given, with the same pages as drive.mjs:
// - builds app.ts (build.ts), unless --no-build;
// - serves app-dist/ on 127.0.0.1 with COOP/COEP (each page notes whether it's cross-origin isolated and
//   performance.now()'s step, `env`);
// - --check: mode=rules and mode=cold for each cell, the cold page's S6 pointer moves included, into
//   checks-<browser>[-production].json (report.mjs reads it);
// - --starts: mode=starts for each warm setting, trigger (click: --n starts; move: --moves starts) and cell,
//   one fresh page each; the clicks and moves are Playwright's mouse, 0-25 ms after the page arms; into
//   starts-<browser>[-production].json, with a summary line per page.
// WebKit on this box needs the flake's mesa as its EGL vendor, in software (see the report's rerun line).
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, extname, join } from "node:path"
import { fileURLToPath } from "node:url"
import * as playwright from "playwright"

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const name = args[0]
const flag = (f) => args.includes(f)
const opt = (f, d) => {
  const at = args.indexOf(f)
  return at < 0 ? d : args[at + 1]
}
const production = flag("--production")
const N = Number(opt("--n", "200"))
const MOVES = Number(opt("--moves", "100"))
const PRESSES = Number(opt("--press", "60"))
const CELLS = opt("--cells", "dom,eui,eui-tl,eui-tl2,eui-tl3").split(",")
const TRIGGERS = opt("--triggers", "click,move,pressclick").split(",")
const WARM = opt("--warm", "1,0").split(",")
// --tag names this run's files (starts-<browser>[-production]-<tag>.json), so a run never overwrites another's.
const tag = opt("--tag", "")
const suffix = `${name}${production ? "-production" : ""}${tag ? `-${tag}` : ""}`

if (!flag("--no-build")) {
  // Bun 1.3.13 sometimes segfaults at the start of a build (a Bun crash, not ours): retried up to 3 times.
  let build
  for (let attempt = 1; attempt <= 3; attempt++) {
    build = spawnSync("bun", [join(here, "build.ts"), ...(production ? ["--production"] : [])], { encoding: "utf8" })
    if (build.status === 0) break
    console.log(`p9 build attempt ${attempt} failed (status ${build.status}${build.stderr.includes("Segmentation fault") ? ", Bun segfault" : ""})`)
  }
  if (build.status !== 0) throw new Error(`p9 build failed:\n${build.stdout}${build.stderr}`)
  console.log(build.stdout.trim())
}

const server = await new Promise((resolve) => {
  const types = { ".html": "text/html", ".js": "text/javascript" }
  const s = createServer((req, res) => {
    const path = join(here, "app-dist", new URL(req.url, "http://x").pathname)
    if (!existsSync(path)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      "Content-Type": types[extname(path)] ?? "application/octet-stream",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cache-Control": "no-store",
    })
    res.end(readFileSync(path))
  })
  s.listen(0, "127.0.0.1", () => resolve(s))
})
const base = `http://127.0.0.1:${server.address().port}/index.html`

const browser = await playwright[name].launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 })
console.log(`${name} ${browser.version()}${production ? " production" : " development"}`)

const open = async (query) => {
  const p = await context.newPage()
  const errors = []
  p.on("pageerror", (e) => errors.push(String(e?.message ?? e)))
  p.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text()}`)
  })
  await p.goto(`${base}?${query}`)
  return { p, errors }
}

if (flag("--check")) {
  const checks = {}
  for (const mode of ["rules", "cold"]) {
    for (const cell of CELLS) {
      const { p, errors } = await open(`mode=${mode}&cell=${cell}`)
      if (mode === "cold") {
        for (const phase of ["S6a", "S6b"]) {
          await p.waitForFunction((ph) => window.__wantMoves === ph, phase, { timeout: 120000, polling: 50 })
          for (let i = 0; i < 8; i++) {
            await p.mouse.move(100 + 10 * i + (phase === "S6b" ? 5 : 0), 300)
            await p.waitForTimeout(45)
          }
          await p.waitForTimeout(100)
          await p.evaluate(() => window.__movesDone())
        }
      }
      await p.waitForFunction(() => window.__done === true, null, { timeout: 120000, polling: 50 })
      const log = await p.evaluate(() => window.__log)
      await p.close()
      checks[`${mode}-${cell}`] = { log, errors }
      const env = log.find((e) => e.ev === "env")
      const facts = log.find((e) => e.ev === "frame facts")
      const err = log.find((e) => e.ev === "error")
      console.log(`check ${mode}-${cell}: ${log.length} entries, coi ${env?.crossOriginIsolated}, timer step ${env?.timerStepMs} ms, frames ${facts?.frames} tl!=t ${facts?.tlMismatch} repeats ${facts?.repeats}${errors.length ? `, errors: ${errors.join(" / ")}` : ""}${err ? `, ERROR ${err.error}` : ""}`)
    }
  }
  writeFileSync(join(here, `checks-${suffix}.json`), JSON.stringify(checks, null, 2))
}

if (flag("--starts")) {
  const out = []
  for (const warm of WARM) {
    for (const trigger of TRIGGERS) {
      const total = trigger === "click" ? N : trigger === "move" ? MOVES : PRESSES
      for (const cell of CELLS) {
        const { p, errors } = await open(`mode=starts&cell=${cell}&warm=${warm}&trigger=${trigger}&starts=${total}`)
        // pressmove: the mouse over the button before the page arms, so the positioning move starts nothing.
        if (trigger === "pressmove") await p.mouse.move(400, 450)
        for (let i = 0; i < total; i++) {
          await p.waitForFunction((k) => window.__armed === k || window.__done === true, i, { timeout: 60000, polling: 10 })
          await p.waitForTimeout(Math.random() * 25)
          if (trigger === "move") await p.mouse.move(400 + (i % 2 === 0 ? 15 : -15), 450)
          else if (trigger === "pressmove") {
            await p.mouse.down()
            await p.mouse.move(400 + (i % 2 === 0 ? 15 : -15), 450)
            await p.mouse.up()
          } else await p.mouse.click(400, 450)
        }
        await p.waitForFunction(() => window.__done === true, null, { timeout: 60000, polling: 50 })
        const log = await p.evaluate(() => window.__log)
        await p.close()
        const env = log.find((e) => e.ev === "env")
        const s = log.find((e) => e.ev === "starts")
        const records = log.find((e) => e.ev === "start records")?.records
        const err = log.find((e) => e.ev === "error")
        out.push({ warm, trigger, cell, env, summary: s, records, errors, error: err })
        const sentinel = s?.sentinel ? ` | sentinel frames ${s.sentinel.frames}, repeats ${s.sentinel.repeats}, tl!=t ${s.sentinel.tlMismatch}, repeat at first draw ${s.sentinel.frameRepeatsAtFirstDraw}` : ""
        console.log(
          `starts warm=${warm} ${trigger} ${cell}: n=${s?.starts} offsets ${JSON.stringify(s?.offsets)} tlVsRef ${JSON.stringify(s?.tlVsRef)} refRepeatsLast ${s?.refRepeatsLast} x ${JSON.stringify(s?.firstStepX)}${sentinel}${errors.length ? ` errors: ${errors.join(" / ")}` : ""}${err ? ` ERROR ${err.error}` : ""}`,
        )
      }
    }
  }
  writeFileSync(join(here, `starts-${suffix}.json`), JSON.stringify(out, null, 2))
}

await browser.close()
server.close()
