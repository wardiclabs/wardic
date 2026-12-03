// PROTOTYPE, throwaway (#1038 slice 0, P9 follow-up): Firefox's extra frame after an input (ADR-0017
// *Amendment (#2)*: it runs 7-11 ms after the frame before, right after a click, with that frame's
// timestamp), simulated against each adapter variant. `bun p9-frames/sim-repeat.ts`.
//
// A fake AnimationFrames drives the adapter; `timeline` is what document.timeline.currentTime reads at each
// moment, set by the script. Native rAF (dom's source) runs every ask made before a frame's callbacks in
// that frame, so "on time" here means: run in the extra frame N'. Two readings of the timeline in N' are
// tried, since Firefox's is unknown there: it repeats too (t_N), or it moves on (t_N + 9).
import { fromAnimationFrames, type Options } from "./adapter.ts"

type Listener = (t: number) => void
const variants: Record<string, (tl: () => number) => Options> = {
  eui: () => ({}),
  "eui-tl": (tl) => ({ frameTime: tl }),
  "eui-tl2": (tl) => ({ frameTime: tl, sinceLast: true }),
  "eui-tl3": (tl) => ({ frameTime: tl, sinceLast: true, against: "stamp" }),
}

interface Sim {
  /** Ask the source with the timeline at `stamp`; "clock" starts a loop that re-asks in its own callback. */
  readonly ask: (label: string, stamp: number) => void
  /** A frame named `name` at time `t`, the timeline at `tl`; `early` runs first, as an earlier rAF chain. */
  readonly frame: (name: string, t: number, tl: number, early?: () => void) => void
  readonly stopClock: () => void
}

const T = 1000 // frame N's timestamp
const scenarios = (x: number): Array<[string, (s: Sim) => void]> => [
  [
    "a: Wardic idle. A click's task asks (tl = t_N), then the extra frame N' (t = t_N)",
    (s) => {
      s.frame("N", T, T)
      s.ask("click", T)
      s.frame("N'", T, x)
      s.frame("N+1", T + 16.7, T + 16.7)
    },
  ],
  [
    "b: the Clock running (its ask made in N's callback). A click's task asks (tl = t_N), then N'",
    (s) => {
      s.ask("clock", T - 16.7)
      s.frame("N-1", T - 16.7, T - 16.7)
      s.frame("N", T, T)
      s.ask("click", T)
      s.frame("N'", T, x)
      s.stopClock()
      s.frame("N+1", T + 16.7, T + 16.7)
    },
  ],
  [
    "c: as b, the click's task reading an advanced timeline (t_N + 3: #673's 'neither' in Firefox tasks)",
    (s) => {
      s.ask("clock", T - 16.7)
      s.frame("N-1", T - 16.7, T - 16.7)
      s.frame("N", T, T)
      s.ask("click", T + 3)
      s.frame("N'", T, x)
      s.stopClock()
      s.frame("N+1", T + 16.7, T + 16.7)
    },
  ],
  [
    "d: the Clock running. Inside N', an earlier rAF chain asks (native: the frame after, N+1)",
    (s) => {
      s.ask("clock", T - 16.7)
      s.frame("N-1", T - 16.7, T - 16.7)
      s.frame("N", T, T)
      s.frame("N'", T, x, () => s.ask("early-chain", x))
      s.stopClock()
      s.frame("N+1", T + 16.7, T + 16.7)
    },
  ],
]

for (const x of [T, T + 9]) {
  console.log(`\n### the extra frame N' at t = t_N = ${T}; its timeline ${x === T ? "repeats too (t_N)" : "moves on (t_N + 9)"}`)
  for (const [title, run] of scenarios(x)) {
    console.log(`  ${title}`)
    for (const [vname, opts] of Object.entries(variants)) {
      let listener: Listener | undefined
      let timeline = 0
      let current = ""
      let clockOn = true
      const ticks: Array<string> = []
      const ran: Record<string, string> = {}
      const fake = {
        now: () => 0,
        listen: (l: Listener) => {
          listener = l
          return () => {
            listener = undefined
          }
        },
      }
      const source = fromAnimationFrames(fake, opts(() => timeline))
      const clock = (): void => {
        ticks.push(current)
        if (clockOn) source.requestFrame(clock)
      }
      const sim: Sim = {
        ask: (label, stamp) => {
          timeline = stamp
          if (label === "clock") source.requestFrame(clock)
          else
            source.requestFrame(() => {
              ran[label] = current
            })
        },
        frame: (name, t, tl, early) => {
          current = name
          timeline = tl
          early?.()
          listener?.(t)
        },
        stopClock: () => {
          clockOn = false
        },
      }
      run(sim)
      const asks = Object.entries(ran).map(([k, v]) => `${k} ran in ${v}`)
      const missing = ["click", "early-chain"].filter((k) => title.includes(k === "click" ? "click" : "earlier rAF chain") && ran[k] === undefined)
      console.log(`    ${vname.padEnd(7)} ${[...asks, ...missing.map((k) => `${k} never ran`)].join(", ")}${ticks.length ? ` | clock ticked in ${ticks.join(" ")}` : ""}`)
    }
  }
}
