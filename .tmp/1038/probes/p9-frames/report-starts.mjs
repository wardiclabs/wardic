// PROTOTYPE, throwaway (#1038 slice 0, P9 follow-up): summarizes starts-<browser>-production.json.
//   node p9-frames/report-starts.mjs [chromium firefox webkit]
// Per browser, page setting (warm: the sentinel's rAF loop running; idle: none) and trigger, for each cell:
// how many starts drew their first step in the first frame after the handler (offset 0, dom's promise) and
// how many later; where the handler's timeline stood (tl==last: the last frame's time; tl==ref: already the
// next frame's; between: neither, live or advanced); and, warm, the timestamp gap from the frame before the
// handler to the frame after it (Firefox's extra frame after an input would show as a short gap or a repeat).
import { readFileSync, existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const browsers = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ["chromium", "firefox", "webkit"]
const q = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]
}
for (const b of browsers) {
  const file = join(here, `starts-${b}-production.json`)
  if (!existsSync(file)) continue
  const pages = JSON.parse(readFileSync(file, "utf8"))
  console.log(`\n## ${b}: ${pages[0]?.env?.ua} coi ${pages[0]?.env?.crossOriginIsolated} step ${pages[0]?.env?.timerStepMs} ms`)
  const late = {}
  for (const page of pages) {
    const s = page.summary
    if (s === undefined) {
      console.log(`  ${page.warm} ${page.trigger} ${page.cell}: NO SUMMARY ${JSON.stringify(page.error)} ${page.errors?.join(" / ")}`)
      continue
    }
    const recs = page.records ?? []
    const ok = s.offsets["0"] ?? 0
    const lateN = s.starts - ok
    const key = `${page.cell}`
    late[key] = late[key] ?? { starts: 0, late: 0 }
    late[key].starts += s.starts
    late[key].late += lateN
    const gaps = recs.filter((r) => r.lastT > 0 && r.refT !== undefined).map((r) => r.refT - r.lastT)
    const shortGaps = gaps.filter((g) => g < 12)
    const warmInfo =
      page.warm === "1"
        ? ` | ts gap last->ref p5/p50/p95 ${q(gaps, 0.05)?.toFixed(2)}/${q(gaps, 0.5)?.toFixed(2)}/${q(gaps, 0.95)?.toFixed(2)} ms, <12 ms ${shortGaps.length}, repeats ${s.refRepeatsLast} | sentinel frames ${s.sentinel?.frames} repeats ${s.sentinel?.repeats} tl!=t ${s.sentinel?.tlMismatch}`
        : ""
    console.log(
      `  ${page.warm === "1" ? "warm" : "idle"} ${page.trigger.padEnd(10)} ${page.cell.padEnd(7)} n ${String(s.starts).padStart(3)}: on time ${String(ok).padStart(3)}, late ${String(lateN).padStart(3)} ${lateN ? JSON.stringify(s.offsets) : ""} | tl ${JSON.stringify(s.tlVsRef)} | x ${JSON.stringify(s.firstStepX)}${warmInfo}${page.errors?.length ? ` | errors ${page.errors.join(" / ")}` : ""}`,
    )
  }
  console.log(`  late starts per cell, all settings: ${Object.entries(late).map(([c, v]) => `${c} ${v.late}/${v.starts}`).join(", ")}`)
}
