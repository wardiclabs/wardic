// P8's driver. Functional part (Q1, Q2, Q4, Q5's counters) always; Q5's timing when P8_BENCH=1:
//
//   node run.mjs p8-child
//   P8_BENCH=1 node run.mjs p8-child --production --timeout 600000   (BENCH_N, BENCH_RUNS)
//
// The hovers come before the Next click: once index > 0 the track's translateX moves it off
// screen, and Playwright can't hover it.
import { writeFileSync } from "node:fs"

const wait = (page, ms) => page.waitForTimeout(ms)
const mark = (page, ev, extra = {}) =>
  page.evaluate(([ev, extra]) => window.__log.push({ at: Math.round(performance.now() * 10) / 10, ev, ...extra }), [ev, extra])
const snap = (page, tag) => page.evaluate((tag) => window.__snap(tag), tag)
const countsMark = (page) => page.evaluate(() => window.__countsMark())
const countsDelta = (page, tag) => page.evaluate((tag) => window.__countsDelta(tag), tag)
const away = (page) => page.mouse.move(790, 590)

const step = async (page, tag, act) => {
  await countsMark(page)
  await mark(page, "driver", { step: tag })
  await act()
  await wait(page, 200)
  await countsDelta(page, tag)
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 === 1 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

const bench = async (page) => {
  const N = Number(process.env.BENCH_N ?? 1000)
  const RUNS = Number(process.env.BENCH_RUNS ?? 7)
  const CELLS = ["own", "consumer"]
  const url = page.url().split("#")[0]
  const context = page.context()
  const samples = Object.fromEntries(CELLS.map((c) => [c, []]))
  for (let run = 0; run < RUNS; run++) {
    for (const cell of run % 2 === 0 ? CELLS : [...CELLS].reverse()) {
      const p = await context.newPage()
      await p.goto(`${url}#bench-${cell}`)
      const { mountMs } = await p.evaluate((n) => window.__start(n), N)
      await p.waitForTimeout(150)
      // 3 warm-ups, then 10 timed: each on a fresh row, so each is a real change
      const times = []
      let delta
      for (let i = 0; i < 13; i++) {
        const r = await p.evaluate((i) => window.__hover(i), (i * 73 + 11) % N)
        if (i >= 3) times.push(r.ms)
        delta = r.delta
      }
      const meanMs = times.reduce((a, b) => a + b, 0) / times.length
      samples[cell].push({ mountMs, medianMs: median(times), meanMs, times, deltaOfLast: delta })
      await p.close()
    }
  }
  // performance.now() is coarsened to 0.1 ms on a file:// page, so the mean of the 10 is given too.
  const round = (x) => Math.round(x * 1000) / 1000
  const summary = Object.fromEntries(
    CELLS.map((c) => {
      const ms = samples[c].map((s) => s.medianMs)
      const means = samples[c].map((s) => s.meanMs)
      return [
        c,
        {
          medianOfMedians: round(median(ms)),
          min: round(Math.min(...ms)),
          max: round(Math.max(...ms)),
          medianOfMeans: round(median(means)),
          meansMin: round(Math.min(...means)),
          meansMax: round(Math.max(...means)),
          deltaOfLast: samples[c][0].deltaOfLast,
        },
      ]
    }),
  )
  const out = { N, RUNS, summary, samples }
  writeFileSync(new URL("./bench.json", import.meta.url), JSON.stringify(out, null, 2))
  await mark(page, "bench", { N, RUNS, summary })
}

export const drive = async (page) => {
  await page.waitForSelector("#track")
  await wait(page, 200)
  await snap(page, "mounted")

  // Q5: the ward's own message under the carousel, then the single Card's, then the App's
  await step(page, "Hovered (the carousel's ward, pointerenter on #track)", () => page.hover("#track"))
  await step(page, "Left (the carousel's ward, pointerleave)", () => away(page))
  await step(page, "Hovered (the single Card ward, pointerenter on #card)", () => page.hover("#card"))
  await step(page, "Left (the single Card ward)", () => away(page))
  await step(page, "ClickedTick (App)", () => page.click("#tick"))

  // Q2 (+ Q5): the carousel's Next, by its `next` part
  await step(page, "Next (the carousel, click on #next)", () => page.click("#next"))
  await snap(page, "after Next")

  // Q4: the carousel's own keydown part on the ward's element
  await page.focus("#track")
  await step(page, "Next (the carousel, ArrowRight on #track)", () => page.keyboard.press("ArrowRight"))
  await snap(page, "after ArrowRight")
  await step(page, "Prev (the carousel, ArrowLeft on #track)", () => page.keyboard.press("ArrowLeft"))

  // Q1: removal
  await step(page, "ClickedRemove (App)", () => page.click("#remove"))
  await snap(page, "removed")

  if (process.env.P8_BENCH === "1") await bench(page)

  await page.evaluate(() => {
    window.__done = true
  })
}
