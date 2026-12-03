// PROTOTYPE, throwaway (#1038 slice 0, P9): the driver. `node run.mjs p9-frames [--production] --timeout 1200000`
// with P9_MODE=check|bench|all (default all), P9_RUNS (default 9), P9_N (default 1000), P9_FRAMES (default 300).
//
// 1. Builds app.ts (`bun p9-frames/build.ts`, `--production` when run.mjs got it) into app-dist/.
// 2. Serves app-dist/ on 127.0.0.1 with COOP/COEP, so each page is cross-origin isolated (performance.now()
//    at 5 µs, where the harness's file:// page has 100 µs).
// 3. check: for each mode (rules, cold) and cell (dom, eui), a fresh page; its log goes to checks.json and
//    the harness's log.
// 4. bench: P9_RUNS runs; before each, `wardic-quiet` (its output kept); each run a fresh page per cell,
//    the order alternating. Per page: N boxes mount (Effect UI), the Wardic provider builds, `animate`
//    starts every box on x and opacity (15 s, linear), 30 frames of warm-up, then P9_FRAMES frames sampled:
//    CDP Performance.getMetrics before and after (ScriptDuration, TaskDuration, RecalcStyleDuration,
//    LayoutDuration, over the frames the sentinel counted between them), and the page's own per-frame
//    records (instruments.ts). Writes bench.json and prints the summary.
import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, extname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const production = process.argv.includes("--production")
const MODE = process.env.P9_MODE ?? "all"
const RUNS = Number(process.env.P9_RUNS ?? 9)
const N = Number(process.env.P9_N ?? 1000)
const SAMPLE = Number(process.env.P9_FRAMES ?? 300)
const WARM = 30
const CELLS = ["dom", "eui", "eui-tl"]

const sorted = (xs) => [...xs].sort((a, b) => a - b)
const quantile = (xs, q) => {
  const s = sorted(xs)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}
const median = (xs) => {
  const s = sorted(xs)
  const m = Math.floor(s.length / 2)
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const r2 = (x) => Math.round(x * 100) / 100
const r3 = (x) => Math.round(x * 1000) / 1000

const serve = (root) =>
  new Promise((resolve) => {
    const types = { ".html": "text/html", ".js": "text/javascript" }
    const server = createServer((req, res) => {
      const path = join(root, new URL(req.url, "http://x").pathname)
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
    server.listen(0, "127.0.0.1", () => resolve(server))
  })

const metricsOf = (result) => Object.fromEntries(result.metrics.map((m) => [m.name, m.value]))

export const drive = async (page) => {
  const build = spawnSync("bun", [join(here, "build.ts"), ...(production ? ["--production"] : [])], { encoding: "utf8" })
  if (build.status !== 0) throw new Error(`p9 build failed:\n${build.stdout}${build.stderr}`)
  const server = await serve(join(here, "app-dist"))
  const base = `http://127.0.0.1:${server.address().port}/index.html`
  const context = page.context()
  const out = { production, build: build.stdout.trim(), N, SAMPLE, RUNS, checks: {}, bench: undefined }
  const push = (entry) => page.evaluate((e) => window.__log.push(e), entry)
  await push({ build: out.build, base })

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

  if (MODE === "all" || MODE === "check") {
    for (const mode of ["rules", "cold"]) {
      for (const cell of CELLS) {
        const { p, errors } = await open(`mode=${mode}&cell=${cell}`)
        // S6: the page asks for real pointer moves; 8 moves, 45 ms apart, so they land at any phase of a frame.
        if (mode === "cold") {
          for (const phase of ["S6a", "S6b"]) {
            await p.waitForFunction((ph) => window.__wantMoves === ph, phase, { timeout: 60000, polling: 50 })
            for (let i = 0; i < 8; i++) {
              await p.mouse.move(100 + 10 * i + (phase === "S6b" ? 5 : 0), 300)
              await p.waitForTimeout(45)
            }
            await p.waitForTimeout(100)
            await p.evaluate(() => window.__movesDone())
          }
        }
        await p.waitForFunction(() => window.__done === true, null, { timeout: 60000, polling: 50 })
        const log = await p.evaluate(() => window.__log)
        await p.close()
        out.checks[`${mode}-${cell}`] = { log, errors }
        await push({ page: `${mode}-${cell}`, entries: log.length, errors })
        for (const entry of log) await push({ page: `${mode}-${cell}`, ...entry })
      }
    }
    writeFileSync(join(here, `checks${production ? "-production" : ""}.json`), JSON.stringify(out.checks, null, 2))
  }

  if (MODE === "micro") {
    const { p, errors } = await open("mode=micro&cell=eui")
    await p.waitForFunction(() => window.__done === true, null, { timeout: 120000, polling: 100 })
    const log = await p.evaluate(() => window.__log)
    await p.close()
    const m = log.find((e) => String(e.ev).startsWith("micro"))
    const stats = Object.fromEntries(["baseline", "adapter", "adapterFrameTime", "burst", "rafRequestAndCancel"].map((k) => [k, { median: r3(median(m[k])), min: r3(Math.min(...m[k])), max: r3(Math.max(...m[k])) }]))
    writeFileSync(join(here, "micro.json"), JSON.stringify({ stats, raw: m, errors }, null, 2))
    await push({ micro: stats, errors })
  }

  if (MODE === "all" || MODE === "bench") {
    const samples = Object.fromEntries(CELLS.map((c) => [c, []]))
    const quiet = []
    for (let run = 0; run < RUNS; run++) {
      const q = spawnSync("wardic-quiet", [], { encoding: "utf8" })
      quiet.push({ run, status: q.status, out: (q.stdout + q.stderr).trim() })
      await push({ run, wardicQuiet: q.status === 0 ? "quiet" : "NOT QUIET", line: q.stdout.split("\n")[0] })
      // Each run a rotation of the cells, so each cell takes each place in turn.
      const order = CELLS.map((_, i) => CELLS[(i + run) % CELLS.length])
      for (const cell of order) {
        const { p, errors } = await open(`mode=cost&cell=${cell}&n=${N}`)
        await p.waitForFunction(() => window.__ready === true, null, { timeout: 60000, polling: 50 })
        const cdp = await context.newCDPSession(p)
        await cdp.send("Performance.enable")
        await p.evaluate((w) => window.__start(w), WARM)
        const m0 = metricsOf(await cdp.send("Performance.getMetrics"))
        const f0 = await p.evaluate(() => window.__frameIndex())
        const s = await p.evaluate((k) => window.__sample(k), SAMPLE)
        const m1 = metricsOf(await cdp.send("Performance.getMetrics"))
        const f1 = await p.evaluate(() => window.__frameIndex())
        await p.close()
        const cdpFrames = f1 - f0
        const nominal = median(s.intervals)
        const late = s.intervals.filter((iv) => iv > 1.5 * nominal)
        const sample = {
          run,
          cell,
          errors,
          crossOriginIsolated: s.crossOriginIsolated,
          frames: s.frames,
          moved: s.moved,
          cdpFrames,
          scriptMsPerFrame: ((m1.ScriptDuration - m0.ScriptDuration) * 1000) / cdpFrames,
          taskMsPerFrame: ((m1.TaskDuration - m0.TaskDuration) * 1000) / cdpFrames,
          styleMsPerFrame: ((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000) / cdpFrames,
          layoutMsPerFrame: ((m1.LayoutDuration - m0.LayoutDuration) * 1000) / cdpFrames,
          rafJsMedian: median(s.js),
          rafJsP95: quantile(s.js, 0.95),
          rafJsMean: mean(s.js),
          workMedian: median(s.work),
          workP95: quantile(s.work, 0.95),
          intervalMedian: nominal,
          intervalMax: Math.max(...s.intervals),
          lateFrames: late.length,
          droppedFrames: late.reduce((a, iv) => a + Math.max(0, Math.round(iv / nominal) - 1), 0),
          startDelayMedian: median(s.startDelays),
          startedPast25ms: s.startDelays.filter((d) => d > 25).length,
          rafRequestsPerFrame: s.counts.rafRequests / s.frames,
          rafCancelsPerFrame: s.counts.rafCancels / s.frames,
          listens: s.counts.listens,
          offs: s.counts.offs,
        }
        samples[cell].push(sample)
        await push({
          run,
          cell,
          scriptMsPerFrame: r3(sample.scriptMsPerFrame),
          taskMsPerFrame: r3(sample.taskMsPerFrame),
          rafJsMedian: r3(sample.rafJsMedian),
          rafJsP95: r3(sample.rafJsP95),
          workMedian: r3(sample.workMedian),
          late: sample.lateFrames,
          dropped: sample.droppedFrames,
          moved: `${sample.moved}/${sample.frames}`,
          reqPerFrame: r2(sample.rafRequestsPerFrame),
          cancelPerFrame: r2(sample.rafCancelsPerFrame),
          coi: sample.crossOriginIsolated,
          errors,
        })
      }
    }
    const keys = [
      "scriptMsPerFrame",
      "taskMsPerFrame",
      "styleMsPerFrame",
      "layoutMsPerFrame",
      "rafJsMedian",
      "rafJsP95",
      "rafJsMean",
      "workMedian",
      "workP95",
      "intervalMedian",
      "intervalMax",
      "lateFrames",
      "droppedFrames",
      "startDelayMedian",
      "startedPast25ms",
      "rafRequestsPerFrame",
      "rafCancelsPerFrame",
      "moved",
    ]
    const summary = Object.fromEntries(
      CELLS.map((cell) => [
        cell,
        Object.fromEntries(
          keys.map((k) => {
            const xs = samples[cell].map((s) => s[k])
            return [k, { median: r3(median(xs)), min: r3(Math.min(...xs)), max: r3(Math.max(...xs)) }]
          }),
        ),
      ]),
    )
    // Paired by run: each adapter cell over dom.
    const ratios = Object.fromEntries(
      ["eui", "eui-tl"].map((cell) => [
        cell,
        Object.fromEntries(
          ["scriptMsPerFrame", "taskMsPerFrame", "rafJsMedian", "rafJsMean", "workMedian"].map((k) => {
            const xs = samples[cell].map((s) => s[k] / samples.dom.find((d) => d.run === s.run)[k])
            return [k, { median: r3(median(xs)), min: r3(Math.min(...xs)), max: r3(Math.max(...xs)), above1: xs.filter((x) => x > 1).length }]
          }),
        ),
      ]),
    )
    out.bench = { quiet, summary, ratios, samples }
    writeFileSync(join(here, `bench${production ? "" : "-dev"}.json`), JSON.stringify(out.bench, null, 2))
    await push({ summary })
    await push({ ratiosOverDom: ratios })
  }
  server.close()
  await page.evaluate(() => {
    window.__done = true
  })
}
