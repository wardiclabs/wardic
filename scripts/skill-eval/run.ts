/**
 * The wardic-solid skill's eval (solid-next, the skill grill's Q14 and Q15): fresh agents write five tasks
 * with the skill and without it, each in a Solid 2 app of its own, and each result is scored on its types,
 * a Chromium run of its development build (the `[WARDIC_…]` codes and Solid's own it fires), and a blind
 * reviewer's checklist. Run by hand, before shipping the skill and after each change to its text; out of CI.
 *
 *   bun scripts/skill-eval/run.ts prepare [--no-build]
 *   bun scripts/skill-eval/run.ts run [--tasks a,b] [--arms with,without] [--reps 1] [--concurrency 5] [--model m]
 *   bun scripts/skill-eval/run.ts score <stamp> [--concurrency 3] [--model m] [--again]
 *   bun scripts/skill-eval/run.ts browse <stamp>   (the browser pass again, each review kept)
 *
 * Everything it makes is under `~/skill-eval`, outside the repo, so an agent there reads none of the repo's
 * own instructions or skills; nothing is deleted, each prepare and run a fresh stamped directory. `prepare`
 * builds and packs @wardic/core, dom and solid, and installs two apps from `template/`: one with
 * `@wardic/solid`'s skills in its `node_modules/@wardic/solid/skills`, as a published package will carry
 * them, and one with none. `run` copies an app for each task, arm and rep (its `node_modules` a link to its
 * arm's) and runs one headless `claude -p` in it: no user settings, plugins or MCP servers, only file tools
 * and `tsc`. `score` writes `results/<stamp>.json` and `.md` here, the scores of that run.
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process"
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { chromium } from "playwright"

const ROOT = join(import.meta.dirname, "../..")
const HERE = import.meta.dirname
const EVAL = join(homedir(), "skill-eval")
const LATEST = join(EVAL, "latest.json")
const RESULTS = join(HERE, "results")

type Arm = "with" | "without"
const ARMS: ReadonlyArray<Arm> = ["with", "without"]

const args = process.argv.slice(2)
const command = args[0]
const option = (name: string, fallback: string): string => {
  const at = args.indexOf(`--${name}`)
  if (at === -1) return fallback
  return args[at + 1] ?? fallback
}
const flag = (name: string): boolean => args.includes(`--${name}`)
const stampNow = (): string => new Date().toISOString().replace(/[:.]/g, "-")

/** Runs `cmd` in `cwd` to its end, its output shown; throws on a failure. */
const sh = (cmd: string, argv: ReadonlyArray<string>, cwd: string): string => {
  const out = spawnSync(cmd, argv, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  if (out.status !== 0) throw new Error(`${cmd} ${argv.join(" ")} in ${cwd}: ${out.stderr || out.stdout}`)
  return out.stdout
}

/**
 * Runs `cmd` to its end without throwing: its exit code, stdout and stderr, written to `<log>.out`,
 * `<log>.err` and `<log>.code` by a shell around it, and read back once the code is there. Files, not pipes,
 * and the code file, not the child's events: a pipe a child's own child held open, and then a child that had
 * exited but was never reaped (its `exit` never told), each kept a run waiting long after the agent was done.
 * `cmd` and `argv` reach the shell as its arguments (`"$0" "$@"`), never inside its script.
 */
const run = (cmd: string, argv: ReadonlyArray<string>, cwd: string, timeoutMs: number, log: string): Promise<{ readonly code: number | null; readonly out: string; readonly err: string }> =>
  new Promise((resolve) => {
    const started = Date.now()
    // A name of this run's own, so a code file an earlier run left can't answer for it.
    const codeFile = `${log}.${started}.code`
    const script = `"$0" "$@" > "${log}.out" 2> "${log}.err"; echo $? > "${codeFile}"`
    // Its own process group, so the deadline stops the agent and whatever it started.
    const child = spawn("sh", ["-c", script, cmd, ...argv], { cwd, stdio: "ignore", detached: true })
    const poll = setInterval(() => {
      const done = existsSync(codeFile)
      if (!done && Date.now() - started < timeoutMs) return
      clearInterval(poll)
      if (!done && child.pid !== undefined) process.kill(-child.pid, "SIGTERM")
      const read = (file: string): string => (existsSync(file) ? readFileSync(file, "utf8") : "")
      const code = done ? Number(readFileSync(codeFile, "utf8").trim()) : null
      resolve({ code, out: read(`${log}.out`), err: read(`${log}.err`) })
    }, 2000)
  })

/** `items`, each through `work`, `limit` at a time, in order. */
const pooled = async <A, B>(items: ReadonlyArray<A>, limit: number, work: (item: A, index: number) => Promise<B>): Promise<ReadonlyArray<B>> => {
  const results: Array<B> = []
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index]!, index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

/** The tasks, by name: each file in `tasks/`, its text the prompt and its "Done when" the reviewer's. */
const TASKS = Object.fromEntries(
  readdirSync(join(HERE, "tasks"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => [name.replace(/\.md$/, ""), readFileSync(join(HERE, "tasks", name), "utf8")]),
)

/** The headless agent's command line: no user settings, plugins or MCP servers; file tools and `tsc` alone. */
const agentArgs = (prompt: string, model: string, tools: ReadonlyArray<string>, readable: string): ReadonlyArray<string> => [
  "-p",
  prompt,
  "--model",
  model,
  "--setting-sources",
  "project",
  "--strict-mcp-config",
  "--permission-mode",
  "dontAsk",
  "--allowedTools",
  ...tools,
  "--add-dir",
  readable,
  "--no-session-persistence",
  "--output-format",
  "json",
]

// ── prepare ─────────────────────────────────────────────────────────────────────────────────────────────

const prepare = (): void => {
  const stamp = stampNow()
  const base = join(EVAL, `prepared-${stamp}`)
  const packs = join(base, "packs")
  mkdirSync(packs, { recursive: true })
  if (!flag("no-build")) sh("bun", ["run", "build"], ROOT)
  const tarballOf: Record<string, string> = {}
  for (const pkg of ["core", "dom", "solid"]) {
    const before = new Set(readdirSync(packs))
    sh("bun", ["pm", "pack", "--destination", packs, "--quiet"], join(ROOT, "packages", pkg))
    tarballOf[pkg] = join(packs, readdirSync(packs).find((name) => !before.has(name))!)
  }
  const local = Object.fromEntries(Object.entries(tarballOf).map(([pkg, file]) => [`@wardic/${pkg}`, `file:${file}`]))
  const templates: Record<string, string> = {}
  for (const arm of ARMS) {
    const dir = join(base, `template-${arm}`)
    cpSync(join(HERE, "template"), dir, { recursive: true })
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
    manifest.dependencies = { ...manifest.dependencies, ...local }
    manifest.overrides = local
    writeFileSync(join(dir, "package.json"), JSON.stringify(manifest, null, 2))
    sh("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], dir)
    const shipped = join(dir, "node_modules/@wardic/solid/skills")
    if (arm === "with") cpSync(join(ROOT, "packages/solid/skills"), shipped, { recursive: true })
    // A package that ships its skills keeps none in the arm without: moved out of it, never deleted.
    if (arm === "without" && existsSync(shipped)) renameSync(shipped, join(base, "skills-kept-out"))
    // Nor its README's pointer to them: the section cut, up to the next heading or the end.
    const readme = join(dir, "node_modules/@wardic/solid/README.md")
    if (arm === "without" && existsSync(readme)) {
      const text = readFileSync(readme, "utf8")
      const start = text.indexOf("## For LLMs / AI assistants")
      const next = text.indexOf("\n## ", start + 1)
      if (start >= 0) writeFileSync(readme, text.slice(0, start).trimEnd() + "\n" + (next >= 0 ? "\n" + text.slice(next + 1) : ""))
    }
    templates[arm] = dir
  }
  writeFileSync(LATEST, JSON.stringify({ stamp, templates, tarballs: tarballOf }, null, 2))
  console.log(`skill-eval: prepared ${base}`)
}

// ── run ─────────────────────────────────────────────────────────────────────────────────────────────────

/** What every task's prompt ends with; the arm with the skill is told where it is, as a README would. */
const instructions = (arm: Arm): string =>
  [
    "",
    "This is a Solid 2 app with Wardic installed (`@wardic/solid`; its hooks are `@wardic/solid/hooks`). Use Wardic for the motion. Write the app under `src/`: `src/App.tsx` exports `App`, which `src/index.tsx` renders.",
    "Typecheck with `npx tsc --noEmit -p .` until it passes. Don't start a server or install anything.",
    ...(arm === "with" ? ["Wardic ships agent skills in `node_modules/@wardic/solid/skills/`, each folder's `SKILL.md` saying when to use it: read the ones that fit before writing the app."] : []),
  ].join("\n")

interface RunEntry {
  readonly task: string
  readonly arm: Arm
  readonly rep: number
  readonly dir: string
}

const runAgents = async (): Promise<void> => {
  const latest = JSON.parse(readFileSync(LATEST, "utf8")) as { readonly templates: Record<Arm, string> }
  const tasks = option("tasks", Object.keys(TASKS).join(",")).split(",")
  const arms = option("arms", ARMS.join(",")).split(",") as ReadonlyArray<Arm>
  const reps = Number(option("reps", "1"))
  const model = option("model", "claude-opus-5-5")
  const stamp = stampNow()
  const base = join(EVAL, "runs", stamp)
  const entries: Array<RunEntry> = []
  for (const task of tasks) for (const arm of arms) for (let rep = 1; rep <= reps; rep++) entries.push({ task, arm, rep, dir: join(base, `${task}-${arm}-${rep}`) })
  for (const entry of entries) {
    const template = latest.templates[entry.arm]
    mkdirSync(entry.dir, { recursive: true })
    for (const name of ["package.json", "tsconfig.json", "vite.config.ts", "index.html", "src"]) cpSync(join(template, name), join(entry.dir, name), { recursive: true })
    symlinkSync(join(template, "node_modules"), join(entry.dir, "node_modules"))
  }
  writeFileSync(join(base, "runs.json"), JSON.stringify({ stamp, model, entries }, null, 2))
  console.log(`skill-eval: ${entries.length} runs in ${base}`)
  await pooled(entries, Number(option("concurrency", "5")), async (entry) => {
    const prompt = TASKS[entry.task]! + instructions(entry.arm)
    const started = Date.now()
    // `cd` beside `tsc`: an agent typechecks as `cd <its app> && npx tsc …`, which `tsc` alone was refused.
    // Nothing that reads outside its app (`cat`, `ls`, `grep`): the arm without the skills could read them so.
    const tools = ["Read", "Edit", "Write", "Glob", "Grep", "Bash(cd:*)", "Bash(npx tsc:*)", "Bash(npm run typecheck:*)"]
    const result = await run("claude", agentArgs(prompt, model, tools, latest.templates[entry.arm]), entry.dir, 40 * 60_000, join(entry.dir, "agent"))
    writeFileSync(join(entry.dir, "agent.json"), result.out)
    console.log(`skill-eval: ${entry.task}-${entry.arm}-${entry.rep} ended (${result.code}) in ${Math.round((Date.now() - started) / 1000)} s`)
  })
  console.log(`skill-eval: score it with \`bun scripts/skill-eval/run.ts score ${stamp}\``)
}

// ── score ───────────────────────────────────────────────────────────────────────────────────────────────

interface Verdict {
  readonly item: string | number
  readonly verdict: "pass" | "fail" | "na"
  readonly reason?: string
}

/** One run's score, as `score.json` keeps it. */
interface Scored extends RunEntry {
  readonly agentCost: number | undefined
  readonly agentFailed: boolean
  readonly typechecks: boolean
  readonly typeErrors: ReadonlyArray<string>
  readonly loaded: boolean
  readonly wardicCodes: ReadonlyArray<string>
  readonly solidCodes: ReadonlyArray<string>
  readonly pageErrors: ReadonlyArray<string>
  readonly behaviour: ReadonlyArray<Verdict>
  readonly conventions: ReadonlyArray<Verdict>
  readonly reviewed: boolean
  /** How many visits it took to warm the page, the judged one after them; absent from scores before it was counted. */
  readonly warmVisits?: number
  /** The browser pass's tries, each in a browser of its own; absent from scores before it was counted. */
  readonly attempts?: number
}

/** Waits until `url` answers, or `ms` pass. */
const answers = async (url: string, ms: number): Promise<boolean> => {
  const until = Date.now() + ms
  while (Date.now() < until) {
    if (await fetch(url).then((r) => r.ok).catch(() => false)) return true
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  return false
}

/** How long a page has to load, be passed over and report, before it's taken to have stopped answering. */
const PAGE_DEADLINE_MS = 20_000

/** `work`, or `undefined` once `ms` have passed without it. */
const within = <A,>(work: Promise<A>, ms: number): Promise<A | undefined> =>
  Promise.race([work, new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms))])

/** The run's development build in Chromium: what its console said (the codes among it) and the page's errors. */
const browse = async (dir: string, port: number): Promise<Browsed> => {
  // Vite itself, in a process group of its own, so stopping the group stops it: `npx`'s child outlived `npx`.
  // What it says goes to the run's `vite.log`: a dependency it optimizes again reloads the page.
  const log = openSync(join(dir, "vite.log"), "w")
  const server: ChildProcess = spawn(join(dir, "node_modules/.bin/vite"), ["--port", String(port), "--strictPort"], { cwd: dir, stdio: ["ignore", log, log], detached: true })
  try {
    const url = `http://localhost:${port}/`
    if (!(await answers(url, 30_000))) return { loaded: false, codes: [], errors: ["the dev server never answered"], warmVisits: 0, attempts: 0 }
    // Up to three tries, each in a browser launched afresh: a judged visit here timed out at random, in either
    // arm, the same app loading on the next try, with Vite quiet and the host idle. An app that fails every try is
    // reported with its errors; the tries it took are counted, so a flaky app shows too.
    const codes = new Set<string>()
    let last: { readonly errors: ReadonlyArray<string>; readonly warmVisits: number } = { errors: ["never visited"], warmVisits: 0 }
    let attempts = 0
    while (attempts < 3) {
      attempts++
      last = await visit(url, codes)
      if (last.errors.length === 0) break
    }
    return { loaded: true, codes: [...codes], errors: last.errors, warmVisits: last.warmVisits, attempts }
  } finally {
    if (server.pid !== undefined) process.kill(-server.pid, "SIGTERM")
    closeSync(log)
  }
}

/** One try at the page in a browser of its own: its warm visits, then the judged one. The console's codes go into `codes`. */
const visit = async (url: string, codes: Set<string>): Promise<{ readonly errors: ReadonlyArray<string>; readonly warmVisits: number }> => {
  const browser = await within(chromium.launch(), 30_000)
  if (browser === undefined) return { errors: ["the browser didn't launch within 30 s"], warmVisits: 0 }
  try {
    {
      const page = await browser.newPage()
      const lines: Array<string> = []
      const errors: Array<string> = []
      let navigations = 0
      page.on("console", (message) => lines.push(message.text()))
      page.on("pageerror", (error) => errors.push(String(error)))
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) navigations++
      })
      // Warm visits until one loads and stays: Vite optimizes a cold cache's dependencies as the page asks for
      // them, and reloads the page after, so the visit judged comes once a visit ran 3 s with no navigation.
      let warmVisits = 0
      for (; warmVisits < 4; ) {
        warmVisits++
        const loaded = await within(page.goto(url, { waitUntil: "load", timeout: 30_000 }).then(() => true, () => false), 35_000)
        const before = navigations
        await page.waitForTimeout(3000)
        if (loaded === true && navigations === before) break
      }
      // Its console's codes are kept from every visit; its errors are the judged visit's alone.
      errors.length = 0
      const passed = await within(
        (async () => {
          await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 })
          await page.waitForTimeout(2000)
          // A pass over the page, so a hover or an in-view sensor has its say too.
          const size = page.viewportSize() ?? { width: 1280, height: 720 }
          for (let step = 0; step <= 10; step++) await page.mouse.move((size.width * step) / 10, size.height / 2)
          await page.waitForTimeout(1500)
          return true
        })().catch((error: unknown) => {
          errors.push(String(error))
          return true
        }),
        PAGE_DEADLINE_MS,
      )
      if (passed === undefined) errors.push(`the page stopped answering within ${PAGE_DEADLINE_MS / 1000} s`)
      for (const line of lines) for (const match of line.matchAll(/\[([A-Z][A-Z0-9_]{3,})\]/g)) codes.add(match[1]!)
      return { errors, warmVisits }
    }
  } finally {
    await within(browser.close(), 10_000)
  }
}

/** What the browser pass saw of one run. */
interface Browsed {
  readonly loaded: boolean
  readonly codes: ReadonlyArray<string>
  readonly errors: ReadonlyArray<string>
  readonly warmVisits: number
  /** The tries it took, each in a browser of its own; the last one's errors are the ones kept. */
  readonly attempts: number
}

/** The reviewer's prompt: the task, the checklist, and where to look. It isn't told which arm wrote the app. */
const reviewPrompt = (task: string): string =>
  [
    "Review the Solid 2 app in this directory. Read only the files under `src/`: judge them, nothing else.",
    "",
    "The task it was written for:",
    "",
    task,
    "",
    readFileSync(join(HERE, "checklist.md"), "utf8"),
  ].join("\n")

/** The JSON a reviewer answered with, read out of its result. */
const verdictsOf = (result: string): { readonly behaviour: ReadonlyArray<Verdict>; readonly conventions: ReadonlyArray<Verdict> } | undefined => {
  const text = (JSON.parse(result) as { readonly result?: string }).result ?? ""
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)
  try {
    return JSON.parse(json)
  } catch {
    return undefined
  }
}

const passed = (verdicts: ReadonlyArray<Verdict>): string => `${verdicts.filter((v) => v.verdict === "pass").length}/${verdicts.filter((v) => v.verdict !== "na").length}`

const score = async (): Promise<void> => {
  const stamp = args[1]
  if (stamp === undefined) throw new Error("score: give the run's stamp")
  const base = join(EVAL, "runs", stamp)
  const { entries } = JSON.parse(readFileSync(join(base, "runs.json"), "utf8")) as { readonly entries: ReadonlyArray<RunEntry> }
  const model = option("model", "claude-opus-5-5")
  // A run scored already keeps its score, so a scoring stopped part way is finished, not done again.
  const scoredOf = (entry: RunEntry) => join(entry.dir, "score.json")
  const left = entries.filter((entry) => flag("again") || !existsSync(scoredOf(entry)))
  // One run's dev server at a time: the runs of an arm share its `node_modules`, where Vite keeps its cache.
  const browsedOf = await pooled(left, 1, (entry, index) => browse(entry.dir, 4300 + index))
  await pooled(left, Number(option("concurrency", "3")), async (entry, index) => {
    const agent = existsSync(join(entry.dir, "agent.json")) ? (JSON.parse(readFileSync(join(entry.dir, "agent.json"), "utf8") || "{}") as { readonly total_cost_usd?: number; readonly is_error?: boolean }) : {}
    const typecheck = spawnSync("npx", ["tsc", "--noEmit", "-p", "."], { cwd: entry.dir, encoding: "utf8" })
    const browsed = browsedOf[index]!
    const review = await run("claude", agentArgs(reviewPrompt(TASKS[entry.task]!), model, ["Read", "Glob", "Grep"], entry.dir), entry.dir, 20 * 60_000, join(entry.dir, "review"))
    writeFileSync(join(entry.dir, "review.json"), review.out)
    const verdicts = verdictsOf(review.out || "{}")
    const scored: Scored = {
      ...entry,
      agentCost: agent.total_cost_usd,
      agentFailed: agent.is_error === true,
      typechecks: typecheck.status === 0,
      typeErrors: typecheck.stdout.split("\n").filter((line) => line.includes("error TS")).slice(0, 10),
      ...browsedFields(browsed),
      behaviour: verdicts?.behaviour ?? [],
      conventions: verdicts?.conventions ?? [],
      reviewed: verdicts !== undefined,
    }
    writeFileSync(join(entry.dir, "score.json"), JSON.stringify(scored, null, 2))
    console.log(`skill-eval: scored ${entry.task}-${entry.arm}-${entry.rep}`)
  })
  writeResults(stamp, entries)
}

/** A score's fields from the browser pass. */
const browsedFields = (browsed: Browsed) => ({
  loaded: browsed.loaded,
  wardicCodes: browsed.codes.filter((code) => code.startsWith("WARDIC_")),
  solidCodes: browsed.codes.filter((code) => !code.startsWith("WARDIC_")),
  pageErrors: browsed.errors,
  warmVisits: browsed.warmVisits,
  attempts: browsed.attempts,
})

/** The browser pass again over a run's scored apps, each `score.json`'s browser fields replaced, its review kept. */
const browseAgain = async (): Promise<void> => {
  const stamp = args[1]
  if (stamp === undefined) throw new Error("browse: give the run's stamp")
  const { entries } = JSON.parse(readFileSync(join(EVAL, "runs", stamp, "runs.json"), "utf8")) as { readonly entries: ReadonlyArray<RunEntry> }
  const scored = entries.filter((entry) => existsSync(join(entry.dir, "score.json")))
  await pooled(scored, 1, async (entry, index) => {
    const file = join(entry.dir, "score.json")
    const browsed = await browse(entry.dir, 4300 + index)
    writeFileSync(file, JSON.stringify({ ...(JSON.parse(readFileSync(file, "utf8")) as Scored), ...browsedFields(browsed) }, null, 2))
    console.log(`skill-eval: browsed ${entry.task}-${entry.arm}-${entry.rep}: ${browsed.errors.length} errors, ${browsed.attempts} tries, ${browsed.warmVisits} warm visits`)
  })
  writeResults(stamp, entries)
}

/** `results/<stamp>.json` and `.md`, from every run's `score.json`. */
const writeResults = (stamp: string, entries: ReadonlyArray<RunEntry>): void => {
  const scores = entries.filter((entry) => existsSync(join(entry.dir, "score.json"))).map((entry) => JSON.parse(readFileSync(join(entry.dir, "score.json"), "utf8")) as Scored)
  mkdirSync(RESULTS, { recursive: true })
  writeFileSync(join(RESULTS, `${stamp}.json`), JSON.stringify(scores, null, 2))
  const rows = scores.map(
    (s) =>
      `| ${s.task} | ${s.arm} | ${s.rep} | ${s.typechecks ? "yes" : "no"} | ${s.loaded ? "yes" : "no"} | ${s.wardicCodes.join(", ") || "none"} | ${s.solidCodes.join(", ") || "none"} | ${s.pageErrors.length} | ${passed(s.behaviour)} | ${passed(s.conventions)} | ${s.agentCost?.toFixed(2) ?? "?"} |`,
  )
  const table = [
    `# The wardic-solid skill's eval, ${stamp}`,
    "",
    "| task | arm | rep | types | loads | Wardic codes | Solid codes | page errors | behaviour | conventions | cost ($) |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n")
  writeFileSync(join(RESULTS, `${stamp}.md`), table)
  console.log(table)
}

if (command === "prepare") prepare()
else if (command === "run") await runAgents()
else if (command === "score") await score()
else if (command === "browse") await browseAgain()
else console.log("skill-eval: prepare | run | score <stamp> | browse <stamp>")
// Done: a handle something left open (a browser's, a server's) kept the process alive after its results.
process.exit(0)
