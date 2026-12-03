// PROTOTYPE, throwaway (#1038 slice 0, P9 follow-up): each cell's result per source rule, per checks file.
//   node p9-frames/report-rules.mjs checks-chromium.json checks-firefox-production.json …
// R1: called inside requestFrame?  R2-R4: the frame's run order and e's frame.  R5: order across chains.
// R6a/R6b: the frame of the ask from the early rAF callback, against the frame it was asked in.  R8: the
// frame of k, asked at the end of a 25 ms task, against the task's frame.
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
for (const file of process.argv.slice(2)) {
  const checks = JSON.parse(readFileSync(join(here, file), "utf8"))
  console.log(`\n## ${file}`)
  for (const cell of ["dom", "eui", "eui-tl", "eui-tl2", "eui-tl3", "eui-ev"]) {
    const log = checks[`rules-${cell}`]?.log
    if (log === undefined) continue
    const sec = (title) => {
      const at = log.findIndex((e) => typeof e.ev === "string" && e.ev.startsWith(`=== ${title}`))
      const end = log.findIndex((e, i) => i > at && typeof e.ev === "string" && e.ev.startsWith("==="))
      return log.slice(at + 1, end < 0 ? undefined : end)
    }
    const runFrame = (entries, prefix) => entries.find((e) => e.ev === "run" && String(e.name).startsWith(prefix))?.frame
    const r1 = sec("R1").find((e) => e.ev === "asked r1")?.calledInsideRequestFrame
    const r24 = sec("R2-R4")
    const order = r24.filter((e) => e.ev === "run" && e.frame === r24.find((x) => x.ev === "run")?.frame).map((e) => String(e.name)[0]).join("")
    const eLate = runFrame(r24, "e") - runFrame(r24, "a")
    const r5 = sec("R5").filter((e) => e.ev === "run").map((e) => String(e.name)[0]).join("")
    const r6a = sec("R6a")
    const r6aOff = runFrame(r6a, "i") - r6a.find((e) => e.ev === "early: asked i")?.frame
    const r6b = sec("R6b")
    const r6bOff = runFrame(r6b, "j") - r6b.find((e) => e.ev === "early: asked j")?.frame
    const r8 = sec("R8")
    const asked = r8.find((e) => String(e.ev).startsWith("asked k"))
    const r8Off = runFrame(r8, "k") - asked?.frame
    console.log(
      `  ${cell.padEnd(7)} R1 inside=${r1} | R2-R4 frame order ${order}, e +${eLate} | R5 ${r5} | R6a i +${r6aOff} | R6b j +${r6bOff} | R8 k +${r8Off} (tl ${asked?.tl} vs last frame ${asked?.lastFrameT})`,
    )
  }
}
