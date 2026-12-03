// P7's driver: `node run.mjs p7-bench --production --timeout 600000` (BENCH_N=1000 BENCH_RUNS=7).
// Each run opens a fresh page per cell, cells interleaved so a slow spell of the host spreads over
// all of them. Per page: GC, heap before; mount N rows (time to every mount registered, then the
// next frame); GC, heap after; then 10 consumer re-renders that change nothing the wards read,
// each timed from the click to the next frame. Writes p7-bench/bench.json and prints medians.
import { writeFileSync } from "node:fs"

const N = Number(process.env.BENCH_N ?? 1000)
const RUNS = Number(process.env.BENCH_RUNS ?? 7)
const CELLS = ["plain", "mount", "single", "list"]
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

export const drive = async (page) => {
  const url = page.url()
  const context = page.context()
  const samples = Object.fromEntries(CELLS.map((c) => [c, []]))
  for (let run = 0; run < RUNS; run++) {
    for (const cell of CELLS) {
      const p = await context.newPage()
      await p.goto(url)
      const cdp = await context.newCDPSession(p)
      const heap = async () => {
        await cdp.send("HeapProfiler.collectGarbage")
        await cdp.send("HeapProfiler.collectGarbage")
        return (await cdp.send("Runtime.getHeapUsage")).usedSize
      }
      const before = await heap()
      const { mountMs, registered } = await p.evaluate(([c, n]) => window.__start(c, n), [cell, N])
      await p.waitForTimeout(100)
      const after = await heap()
      const ticks = []
      for (let i = 0; i < 10; i++) ticks.push(await p.evaluate(() => window.__tick()))
      samples[cell].push({ mountMs, registered, heapKB: (after - before) / 1024, tickMs: median(ticks) })
      await p.close()
    }
  }
  const summary = Object.fromEntries(
    CELLS.map((c) => [
      c,
      {
        mountMs: median(samples[c].map((s) => s.mountMs)),
        heapKB: median(samples[c].map((s) => s.heapKB)),
        tickMs: median(samples[c].map((s) => s.tickMs)),
        registered: samples[c][0].registered,
      },
    ]),
  )
  const perRow = (c) => ({
    mountMsPerRow: (summary[c].mountMs - summary.plain.mountMs) / N,
    heapKBPerRow: (summary[c].heapKB - summary.plain.heapKB) / N,
  })
  const out = { N, RUNS, summary, overPlain: { mount: perRow("mount"), single: perRow("single"), list: perRow("list") }, samples }
  writeFileSync(new URL("./bench.json", import.meta.url), JSON.stringify(out, null, 2))
  await page.evaluate((o) => {
    window.__log.push(o)
    window.__done = true
  }, { N, RUNS, summary, overPlain: out.overPlain })
}
