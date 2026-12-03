// PROTOTYPE, throwaway (#1038 slice 0, P9): prints checks.json compactly, one line per frame per section,
// the dom cell's beside the eui cell's. `node p9-frames/report.mjs [checks.json|checks-production.json]`.
// Ask and cancel numbers differ between cells only by counting; names are `gate#n` / `clock#n`.
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const checks = JSON.parse(readFileSync(join(here, process.argv[2] ?? "checks.json"), "utf8"))

const sectionsOf = (log) => {
  const out = []
  let cur = { title: "(setup)", entries: [] }
  for (const e of log) {
    if (typeof e.ev === "string" && e.ev.startsWith("===")) {
      out.push(cur)
      cur = { title: e.ev.slice(4), entries: [] }
    } else cur.entries.push(e)
  }
  out.push(cur)
  return out
}

const short = (e) => {
  const strip = (s) => String(s).replace(/#\d+/, "")
  if (e.ev === "run") return `run ${strip(e.name)}${e.t === undefined ? "" : ` t=${e.t}`}${e.timelineEqualsT === false ? " (TIMELINE != t)" : ""}`
  if (e.ev === "ask" || e.ev === "cancel") return `${e.ev} ${strip(e.name)}`
  if (e.ev === "draw") {
    const x = /translateX\(([-\d.e]+)px\)/.exec(e.transform)
    return `DRAW ${e.el} ${x ? `x=${Number(x[1]).toFixed(3)}` : e.transform}${e.drawnIn === "this frame" ? "" : " (AFTER PAINT)"}`
  }
  if (e.ev === "frames") return `frames ${e.frames.join(" ")}`
  if (e.ev.startsWith("call")) return `${e.ev.toUpperCase()} ${e.what ?? ""}`
  const { at, frame, ev, ...rest } = e
  return `${ev} ${Object.keys(rest).length ? JSON.stringify(rest) : ""}`
}

const byFrame = (entries, base) => {
  const lines = new Map()
  for (const e of entries) {
    if (e.ev === "frames") continue
    const k = e.frame - base
    if (!lines.has(k)) lines.set(k, [])
    lines.get(k).push(short(e))
  }
  return lines
}

const CELLS = ["dom", "eui", "eui-tl", "eui-tl2", "eui-tl3", "eui-ev"].filter((c) => checks[`cold-${c}`] !== undefined)
for (const mode of ["rules", "cold"]) {
  const dom = sectionsOf(checks[`${mode}-dom`].log)


  for (let i = 0; i < dom.length; i++) {
    console.log(`\n### ${mode}: ${dom[i].title}`)
    for (const [name, sec] of CELLS.map((c) => [c, sectionsOf(checks[`${mode}-${c}`].log)[i]])) {
      if (sec.entries.length === 0) continue
      const base = sec.entries[0].frame
      const lines = byFrame(sec.entries, base)
      // Collapse the steady frames of a running animation: keep the first 4 frames, and the last 2.
      const keys = [...lines.keys()].sort((a, b) => a - b)
      console.log(`  [${name}] (frame offsets from ${base})`)
      keys.forEach((k, j) => {
        if (j >= 5 && j < keys.length - 2) {
          if (j === 5) console.log(`    ... ${keys.length - 7} frames ...`)
          return
        }
        console.log(`    +${k}: ${lines.get(k).join(" | ")}`)
      })
    }
  }
}
for (const page of Object.keys(checks)) {
  if (checks[page].errors.length > 0) console.log(`\n${page} errors: ${checks[page].errors.join(" / ")}`)
}

// S6: each real pointer move written to the gate, and the frame that draws it (b at that x).
console.log("\n### S6: pointer moves written to the gate (frame = the sentinel's number at the handler; drawn = the frame whose callbacks drew it)")
for (const cell of CELLS) {
  for (const sec of sectionsOf(checks[`cold-${cell}`].log)) {
    if (!sec.title.startsWith("S6")) continue
    const moves = sec.entries.filter((e) => e.ev === "pointermove")
    const rows = moves.map((m) => {
      const drawn = sec.entries.find((e) => e.ev === "draw" && e.el === "b" && e.at >= m.at && e.transform === `translateX(${m.x}px)`)
      const offset = drawn === undefined ? "never" : `+${drawn.frame - m.frame}`
      return `${offset}${m.timelineAdvanced ? "(tl advanced)" : ""}${drawn !== undefined && drawn.drawnIn !== "this frame" ? "(AFTER PAINT)" : ""}`
    })
    console.log(`  ${cell.padEnd(6)} ${sec.title.slice(0, 3)} ${rows.join(" ")}`)
  }
}

// The first drawn step of each Cold start or Retarget: the call's frame, the frame of the first draw of a
// moved value (what that frame paints), its timestamp, the value, and the frames between.
console.log("\n### first drawn step (frame = the sentinel's number; the call runs in a task after that frame, or for S5 inside it)")
const starts = { S1: ["a", 0], S2: ["a", null], S4: ["c", 0], S5a: ["c", 100], S5b: ["c", 0] }
const xOf = (e) => {
  const m = /translateX\(([-\d.e]+)px\)/.exec(e.transform)
  return m ? Number(m[1]) : 0
}
for (const cell of CELLS) {
  const log = checks[`cold-${cell}`].log
  for (const sec of sectionsOf(log)) {
    const key = Object.keys(starts).find((k) => sec.title.startsWith(`${k}:`))
    if (key === undefined) continue
    const [el, given] = starts[key]
    const call = sec.entries.find((e) => e.ev.startsWith("call-in") || e.ev === "call")
    const callFrame = key === "S5b" ? call.frame + 1 : call.frame
    const prior = log.filter((e) => e.ev === "draw" && e.el === el && e.at <= call.at).pop()
    const from = given ?? xOf(prior)
    const first = sec.entries.find((e) => e.ev === "draw" && e.el === el && e.at > call.at && Math.abs(xOf(e) - from) > 1e-6)
    const runIn = sec.entries.find((e) => e.ev === "run" && e.frame === first.frame)
    console.log(
      `  ${cell.padEnd(7)} ${key.padEnd(4)} call frame ${callFrame} -> first step drawn in frame ${first.frame} (+${first.frame - callFrame}), t=${runIn?.t} ms, x ${from.toFixed(3)} -> ${xOf(first).toFixed(3)}, ${first.drawnIn}`,
    )
  }
}

// Each page's environment and its sentinel's per-frame facts: frames, timeline != rAF timestamp, repeated timestamps.
console.log("\n### pages: isolation, timer step | sentinel frames, timeline != timestamp, repeated timestamps | rules runs with timeline == t")
for (const page of Object.keys(checks)) {
  const env = checks[page].log.find((e) => e.ev === "env")
  const facts = checks[page].log.find((e) => e.ev === "frame facts")
  const runs = checks[page].log.filter((e) => e.ev === "run" && e.timelineEqualsT !== undefined)
  const moves = checks[page].log.filter((e) => e.ev === "pointermove")
  console.log(
    `  ${page.padEnd(14)} coi ${env?.crossOriginIsolated} step ${env?.timerStepMs} ms | frames ${facts?.frames} tl!=t ${facts?.tlMismatch} repeats ${facts?.repeats}` +
      `${runs.length ? ` | rules runs tl==t ${runs.filter((r) => r.timelineEqualsT).length}/${runs.length}` : ""}` +
      `${moves.length ? ` | pointermove: tl advanced ${moves.filter((m) => m.timelineAdvanced).length}/${moves.length}, last frame painted ${moves.filter((m) => m.lastFramePainted).length}/${moves.length}` : ""}` +
      `${facts?.repeatSamples?.length ? ` | repeats ${JSON.stringify(facts.repeatSamples.slice(0, 4))}` : ""}` +
      `${facts?.mismatchSamples?.length ? ` | mismatches ${JSON.stringify(facts.mismatchSamples.slice(0, 3))}` : ""}`,
  )
}
