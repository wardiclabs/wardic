/**
 * `bun run pack:check [fixture …] [--no-build]` (#554): the seven packages as npm will have them, checked
 * before anything is published.
 *
 * 1. `bun run build`, then each package packed with `bun pm pack`, which writes `workspace:*`
 *    dependencies as the version they point at (npm's own pack would leave them).
 * 2. `are-the-types-wrong` on each tarball (ESM only: the packages ship no CommonJS), and `publint`.
 * 3. Each fixture (`fixtures/`), copied outside the workspace, installs the tarballs with npm, the rest
 *    from the registry, and builds:
 *    - `solid1-vite`: Solid 1 on Vite, client-rendered, through the `solid` condition;
 *    - `solid1-start`: SolidStart with Solid 1, rendered on the server and hydrated;
 *    - `solid2-start`: Solid 2 in `@solidjs/vite-plugin`'s start mode, the same, on the hooks
 *      (`@wardic/solid/hooks`, solid-next): `#enter` with nothing set up, `#drag` a `makeWard`'s whose
 *      `drag` loads lazily, through the deprecated `/unstable/v2` alias (#566);
 *    - `solid1-compiled` and `solid2-compiled`: Vite with no Solid plugin, so `@wardic/solid/v1` and the hooks
 *      are their compiled browser builds (#566), Solid 2's with nothing set up: its `#drag` fetches `drag`,
 *      a chunk of its own, at the ward's first use;
 *    - `foldkit-vite`: Foldkit on Vite, client-rendered, on `@wardic/foldkit` (#791);
 *    - `foldkit-ssr`: Foldkit rendered on a server (Node, at build time, into the client build's page)
 *      and hydrated through the Handle's `hydrate`, its Appear animation playing from first paint (#794);
 *    - `object-vite`: a plain object on frames the page pumps (#882);
 *    - `three-vite`: a mesh's shared material faded on them, its production build checked for no dev-only
 *      code, the shared-material warning (#883);
 *    - `three-solid`: `@wardic/solid/three` in a Solid 2 app, a Stage, a ward attached and a Frame effect, on
 *      the one `@wardic/three` it takes as a peer (1.3, #564; the Stage API rethink's step 8).
 *    `solid2-start` and `three-vite` list only the `@wardic/*` package they use, as an app does, and no
 *    `effect`: the rest reach them as that package's dependencies (#1066). `solid2-start` is installed by npm,
 *    pnpm, yarn (which installs no peers) and bun, `three-vite` by npm and yarn. `solid2-compiled` and
 *    `three-solid` list `effect` themselves, in Wardic's range: one copy is installed, and their bundle has one
 *    Effect.
 * 4. Each served by `vite preview` and opened in Chromium: no error in the console (a hydration
 *    mismatch is one), `#enter` animates to its target (from the `opacity: 0` the server rendered,
 *    where it renders), its Appear animation running at load and handed to its ward where the server
 *    sampled one, and `#drag`, whose `drag` loads lazily (Solid 1's under a `LazyWardic`, Solid 2's a
 *    hook ward's), drags once it arrives.
 *    On the hooks (solid2-start and solid2-compiled, solid-next), each Feature a chunk of its own, none
 *    in what the page loads at once, read from the client build's Vite manifest.
 * 5. Node imports each binding's server build from a fixture, as a server would without a bundler:
 *    Solid's `dist/server`, Foldkit's `node` condition.
 *
 * Exits 1 when a step fails. It installs from the registry, so it needs the network. Its work folder,
 * in the system's temp folder, goes at the end unless `--keep`.
 */
import { execFileSync, spawn } from "node:child_process"
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { chromium } from "playwright"

const ROOT = join(import.meta.dirname, "..", "..")
const FIXTURES = join(import.meta.dirname, "fixtures")
const PACKAGES = ["core", "dom", "solid", "test", "foldkit", "object", "three"] as const

type Package = (typeof PACKAGES)[number]

/** A package manager a fixture is installed and built with (#1066). */
type Manager = "npm" | "pnpm" | "yarn" | "bun"

interface Fixture {
  readonly name: string
  /** Its folder in `fixtures/`, where it's another's installed another way: its name by default. */
  readonly source?: string | undefined
  /** The `@wardic/*` packages it installs. */
  readonly installs: ReadonlyArray<Package>
  /**
   * The ones the app lists itself (#1066), as an app lists the one it uses: the rest of `installs` reach it as
   * their dependencies only, each pointed at its tarball by the manager's overrides. All of `installs` by default.
   */
  readonly lists?: ReadonlyArray<Package> | undefined
  /** What installs and builds it: npm by default. */
  readonly manager?: Manager | undefined
  /**
   * Whether the app lists `effect` itself, in the `@wardic/*` packages' range (#1066): one copy is installed, and
   * one Effect is in its client bundle. Read with npm's `query`, so an npm fixture's.
   */
  readonly oneEffect?: boolean | undefined
  /** Whether the server renders the page. */
  readonly ssr: boolean
  /** What Node imports from it, to load a binding's server build: the specifier, and what the resolved path carries. */
  readonly nodeImport?: { readonly spec: string; readonly dist: string } | undefined
  /** Whether it has `#drag`, a lazily loaded drag element: the Foldkit fixtures don't until slice 3 (#791). */
  readonly drag?: boolean | undefined
  /** Whether the server samples `#enter`'s Appear animation (ADR-0044): running at load, handed to its ward. */
  readonly appear?: boolean | undefined
  /** Text only a package's dev build carries: its production build, under the `development` condition's other half, mustn't. */
  readonly devOnly?: string | undefined
  /**
   * Its client build's Vite manifest, for an app on the hooks (solid-next), whose wards fetch each Feature
   * the first time one asks for it: each must be a chunk of its own, none in what the page loads at once.
   */
  readonly lazyFeatures?: string | undefined
}

/** The Features a hook ward fetches at its first use (`@wardic/solid`'s `hooks/auto.ts`). */
const LAZY_FEATURES = ["Hover", "Press", "Focus", "InView", "Pan", "Drag", "Layout", "Colors"] as const

/** A Vite manifest's chunk: its file, its name, and the chunks it imports statically. */
interface ManifestChunk {
  readonly file: string
  readonly name?: string
  readonly isEntry?: boolean
  readonly imports?: ReadonlyArray<string>
}

/**
 * How each package manager is run (#1066): pnpm and yarn (4, `@yarnpkg/cli-dist`) at a pinned version through
 * npx, so the check needs neither installed.
 */
const RUNS: Record<Manager, ReadonlyArray<string>> = {
  npm: ["npm"],
  pnpm: ["npx", "--yes", "pnpm@12.26.0"],
  yarn: ["npx", "--yes", "-p", "@yarnpkg/cli-dist@4.19.0", "yarn"],
  bun: ["bun"],
}

/** Each one's install. On CI, pnpm refuses to write a lockfile unless told to, and a fixture has none. */
const INSTALLS: Record<Manager, ReadonlyArray<string>> = {
  npm: ["install", "--no-audit", "--no-fund", "--loglevel=error"],
  pnpm: ["install", "--no-frozen-lockfile"],
  yarn: ["install"],
  bun: ["install"],
}

/** Points each `@wardic/*` a fixture installs at its tarball, where the manager reads its overrides. */
const POINT_AT: Record<Manager, (dir: string, manifest: Record<string, unknown>, local: Record<string, string>) => void> = {
  npm: (_dir, manifest, local) => void (manifest.overrides = local),
  bun: (_dir, manifest, local) => void (manifest.overrides = local),
  pnpm: (dir, _manifest, local) => {
    const entries = Object.entries(local).map(([name, spec]) => `  ${JSON.stringify(name)}: ${JSON.stringify(spec)}`)
    writeFileSync(join(dir, "pnpm-workspace.yaml"), `overrides:\n${entries.join("\n")}\n`)
  },
  yarn: (dir, manifest, local) => {
    manifest.resolutions = local
    // Its own node_modules, as npm's (the check serves `node_modules/.bin/vite`), and on CI a lockfile it may write.
    writeFileSync(join(dir, ".yarnrc.yml"), "nodeLinker: node-modules\nenableImmutableInstalls: false\nenableTelemetry: false\n")
  },
}

/** Runs `manager` with `args` in `dir`. */
const runWith = (manager: Manager, args: ReadonlyArray<string>, dir: string): string => {
  const [command, ...rest] = RUNS[manager]
  return sh(command!, [...rest, ...args], dir)
}

/** A key Effect's core defines once (`effect/internal/core`): its count in a bundle is the Effects in it. */
const EFFECT_CORE = "effect/Effect/Yield"

const SOLID2_START: Fixture = {
  name: "solid2-start",
  installs: ["core", "dom", "solid"],
  lists: ["solid"],
  ssr: true,
  nodeImport: { spec: "@wardic/solid", dist: "/dist/server/index.js" },
  lazyFeatures: "dist/client/.vite/manifest.json",
  // A coded diagnostic's footer (solid-next): development's alone.
  devOnly: "next.wardic.dev/diagnostics",
}

// `@wardic/three` on Vite (#883): a mesh's shared material faded, drawn onto `#enter`; its dev warning out of the production build.
const THREE_VITE: Fixture = { name: "three-vite", installs: ["core", "object", "three"], lists: ["three"], ssr: false, drag: false, devOnly: "other meshes share" }

const ALL: ReadonlyArray<Fixture> = [
  { name: "solid1-vite", installs: ["core", "dom", "solid"], ssr: false },
  { name: "solid1-start", installs: ["core", "dom", "solid", "test"], ssr: true, nodeImport: { spec: "@wardic/solid/v1", dist: "/dist/server/v1/" } },
  SOLID2_START,
  // The same app installed by the others (#1066): yarn installs no peers, so it gets `effect` only as `@wardic/solid`'s.
  ...(["pnpm", "yarn", "bun"] as const).map((manager): Fixture => ({ ...SOLID2_START, name: `solid2-start-${manager}`, source: SOLID2_START.name, manager })),
  { name: "solid1-compiled", installs: ["core", "dom", "solid"], ssr: false },
  // An app that uses Effect itself (#1066): its `effect` and `@wardic/solid`'s are one copy.
  { name: "solid2-compiled", installs: ["core", "dom", "solid"], lists: ["solid"], oneEffect: true, ssr: false, lazyFeatures: "dist/.vite/manifest.json", devOnly: "next.wardic.dev/diagnostics" },
  // `@wardic/foldkit` on Vite, client-rendered (#791, Q12), packed and installed as the others.
  { name: "foldkit-vite", installs: ["core", "dom", "foldkit"], ssr: false, drag: false },
  // `@wardic/foldkit` server-rendered and hydrated (#794, Q12): Node's import reads the package's `node` condition.
  { name: "foldkit-ssr", installs: ["core", "dom", "foldkit"], ssr: true, nodeImport: { spec: "@wardic/foldkit/internal/server", dist: "/dist/internal/server.node.js" }, drag: false, appear: true },
  // `@wardic/object` on Vite (#882): a plain object on frames the page pumps, drawn onto `#enter` after each frame's writes.
  { name: "object-vite", installs: ["core", "object"], ssr: false, drag: false },
  THREE_VITE,
  { ...THREE_VITE, name: "three-vite-yarn", source: THREE_VITE.name, manager: "yarn" },
  // `@wardic/solid/three` in a Solid 2 app on Vite (1.3, #564; the Stage API rethink's step 8): a ward attached to a mesh
  // on a Stage over a stand-in renderer, faded onto `#enter` by a Frame effect; `@wardic/three` the app's own, through
  // `@wardic/solid`'s peer. Its `effect` too, one copy with both packages' (#1066).
  { name: "three-solid", installs: ["core", "dom", "solid", "object", "three"], lists: ["solid", "three"], oneEffect: true, ssr: false, drag: false, devOnly: "other meshes share" },
]

const asked = process.argv.slice(2).filter((arg) => !arg.startsWith("--"))
const fixtures = ALL.filter((f) => asked.length === 0 || asked.includes(f.name))
const results: Array<{ readonly step: string; readonly problem?: string | undefined }> = []

/** Runs a step, recording it: ok, or the problem it threw. */
const step = async (name: string, run: () => Promise<void> | void): Promise<boolean> => {
  try {
    await run()
    results.push({ step: name })
    console.log(`ok    ${name}`)
    return true
  } catch (error) {
    let problem = String(error).slice(0, 600)
    if (error instanceof Error) problem = error.message.slice(0, 600)
    results.push({ step: name, problem })
    console.log(`FAIL  ${name}\n      ${problem.replaceAll("\n", "\n      ")}`)
    return false
  }
}

const sh = (command: string, args: ReadonlyArray<string>, cwd: string): string =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "" } })

/** A built app's client assets: a client-rendered one's, or a server-rendered one's client half (SolidStart's `dist/client`). */
const clientAssets = (dir: string): string => [join(dir, "dist", "assets"), join(dir, "dist", "client", "assets")].find((path) => existsSync(path))!

const work = mkdtempSync(join(tmpdir(), "wardic-pack-check-"))
const tarballs = join(work, "tarballs")
console.log(`pack:check in ${work}`)

if (!process.argv.includes("--no-build")) await step("build", () => void sh("bun", ["run", "build"], ROOT))

const tarballOf: Record<string, string> = {}
for (const pkg of PACKAGES) {
  await step(`pack @wardic/${pkg}`, () => {
    sh("bun", ["pm", "pack", "--destination", tarballs, "--quiet"], join(ROOT, "packages", pkg))
    const file = readdirSync(tarballs).find((name) => name.startsWith(`wardic-${pkg}-`))
    if (file === undefined) throw new Error("no tarball")
    tarballOf[pkg] = join(tarballs, file)
  })
  await step(`are-the-types-wrong @wardic/${pkg}`, () => void sh(join(ROOT, "node_modules", ".bin", "attw"), [tarballOf[pkg]!, "--profile", "esm-only", "--format", "ascii"], ROOT))
  await step(`publint @wardic/${pkg}`, () => {
    const out = sh(join(ROOT, "node_modules", ".bin", "publint"), [join(ROOT, "packages", pkg), "--pack", "bun", "--level", "warning"], ROOT)
    if (/Errors:|Warnings:/.test(out)) throw new Error(out)
  })
}

/** Waits until `url` answers, or `ms` pass. */
const answers = async (url: string, ms: number): Promise<void> => {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const ok = await fetch(url).then((r) => r.ok).catch(() => false)
    if (ok) return
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`${url} didn't answer in ${ms} ms`)
}

const browser = await chromium.launch()
let port = 4141
for (const fixture of fixtures) {
  const dir = join(work, fixture.name)
  const manager = fixture.manager ?? "npm"
  const ready = await step(`${fixture.name}: install and build`, () => {
    cpSync(join(FIXTURES, fixture.source ?? fixture.name), dir, { recursive: true })
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
    // The tarballs: the app lists its own, and the overrides point each package's dependencies at theirs.
    const local = Object.fromEntries(fixture.installs.map((pkg) => [`@wardic/${pkg}`, `file:${tarballOf[pkg]}`]))
    const listed = (fixture.lists ?? fixture.installs).map((pkg) => [`@wardic/${pkg}`, local[`@wardic/${pkg}`]!])
    manifest.dependencies = { ...manifest.dependencies, ...Object.fromEntries(listed) }
    POINT_AT[manager](dir, manifest, local)
    writeFileSync(join(dir, "package.json"), JSON.stringify(manifest, null, 2))
    runWith(manager, INSTALLS[manager], dir)
    runWith(manager, ["run", "build"], dir)
  })
  if (!ready) continue

  if (fixture.devOnly !== undefined) {
    const text = fixture.devOnly
    await step(`${fixture.name}: its production build carries no dev-only code`, () => {
      const assets = clientAssets(dir)
      const found = readdirSync(assets).filter((name) => name.endsWith(".js") && readFileSync(join(assets, name), "utf8").includes(text))
      if (found.length > 0) throw new Error(`"${text}" is in ${found.join(", ")}`)
    })
  }

  if (fixture.oneEffect === true) {
    await step(`${fixture.name}: one copy of effect installed, and one Effect in its bundle`, () => {
      // Every `effect` npm placed, a deduped one once.
      const copies = (JSON.parse(sh("npm", ["query", "#effect"], dir)) as ReadonlyArray<{ readonly location: string; readonly version: string }>).map((node) => `${node.location} (${node.version})`)
      if (copies.length !== 1) throw new Error(`${copies.length} copies of effect: ${copies.join(", ")}`)
      const assets = clientAssets(dir)
      const effects = readdirSync(assets)
        .filter((name) => name.endsWith(".js"))
        .reduce((count, name) => count + readFileSync(join(assets, name), "utf8").split(EFFECT_CORE).length - 1, 0)
      if (effects !== 1) throw new Error(`Effect's core is in the client bundle ${effects} times`)
    })
  }

  if (fixture.lazyFeatures !== undefined) {
    const file = fixture.lazyFeatures
    await step(`${fixture.name}: each Feature a chunk of its own, none in the page's first load`, () => {
      const manifest = JSON.parse(readFileSync(join(dir, file), "utf8")) as Record<string, ManifestChunk>
      // What the page loads at once: each entry's chunk and every chunk those import statically.
      const atOnce = new Set<string>()
      const visit = (key: string): void => {
        const chunk = manifest[key]!
        if (atOnce.has(chunk.file)) return
        atOnce.add(chunk.file)
        for (const imported of chunk.imports ?? []) visit(imported)
      }
      for (const [key, chunk] of Object.entries(manifest)) if (chunk.isEntry === true) visit(key)
      // A Feature's chunk: its module's own, or, where two lazy imports share it (solid2-start's `drag`), the
      // shared chunk named for it. None of either is a Feature built into another chunk.
      const bundled = LAZY_FEATURES.filter((name) => {
        const key = Object.keys(manifest).find((source) => source.endsWith(`/unstable/features/${name}.js`) || (source.startsWith("_") && manifest[source]!.name === name))
        return key === undefined || atOnce.has(manifest[key]!.file)
      })
      if (bundled.length > 0) throw new Error(`in the page's first load, or no chunk of their own: ${bundled.join(", ")}`)
    })
  }

  if (fixture.nodeImport !== undefined) {
    const { spec, dist } = fixture.nodeImport
    await step(`${fixture.name}: node imports ${spec}'s server build`, () => {
      const out = sh("node", ["--input-type=module", "-e", `const m = await import(${JSON.stringify(spec)}); console.log(import.meta.resolve(${JSON.stringify(spec)}), Object.keys(m).length)`], dir)
      if (!out.includes(dist)) throw new Error(`resolved elsewhere: ${out}`)
    })
  }

  const base = `http://127.0.0.1:${port}`
  const server = spawn(join(dir, "node_modules", ".bin", "vite"), ["preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: dir, stdio: "ignore", detached: true })
  port += 1
  try {
    await step(`${fixture.name}: serves`, () => answers(base, 30_000))
    if (fixture.ssr) {
      await step(`${fixture.name}: the server renders the page`, async () => {
        const html = await fetch(base).then((r) => r.text())
        const enter = /<div[^>]*id="enter"[^>]*>/.exec(html)?.[0]
        if (enter === undefined) throw new Error("no #enter in the server's HTML")
        if (!/opacity:\s*0(;|")/.test(enter)) throw new Error(`#enter isn't rendered at its initial opacity: ${enter}`)
      })
    }
    const page = await browser.newPage()
    const errors: Array<string> = []
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text().slice(0, 300))
    })
    page.on("pageerror", (error) => errors.push(error.message.slice(0, 300)))
    if (fixture.appear === true) {
      // The server's Appear animation (ADR-0044): read at the page's first paint, before any script. A
      // production page hydrates as soon as its script runs, so the script's request is answered a
      // second late, as a slow network would, and the element is read while the markup alone is there.
      await page.route(/\.js(\?.*)?$/, (route) => {
        setTimeout(() => void route.continue(), 1000)
      })
      await page.goto(base, { waitUntil: "commit" })
      await step(`${fixture.name}: #enter plays its Appear animation from first paint`, async () => {
        await page.waitForSelector("#enter")
        const running = await page.evaluate(() => {
          const enter = document.getElementById("enter")!
          return { animations: enter.getAnimations().length, inline: enter.style.animation }
        })
        if (running.animations === 0 || !running.inline.startsWith("var(--wardic-a")) throw new Error(`no Appear animation running at first paint: ${JSON.stringify(running)}`)
      })
      await page.waitForLoadState("load")
    } else {
      await page.goto(base, { waitUntil: "load" })
    }
    await step(`${fixture.name}: #enter animates to its target`, async () => {
      await page.waitForFunction(() => Number(getComputedStyle(document.getElementById("enter")!).opacity) > 0.99, undefined, { timeout: 5000 })
    })
    if (fixture.appear === true) await step(`${fixture.name}: #enter is handed to its ward`, async () => {
      await page.waitForFunction(() => {
        const enter = document.getElementById("enter")!
        return enter.style.animation === "" && enter.getAnimations().length === 0
      }, undefined, { timeout: 5000 })
    })
    if (fixture.drag !== false) await step(`${fixture.name}: #drag drags once its lazy \`drag\` arrives`, async () => {
      const until = Date.now() + 5000
      const target = page.locator("#drag")
      const start = (await target.boundingBox())!
      while (Date.now() < until) {
        const box = (await target.boundingBox())!
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down()
        await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 12 })
        await page.mouse.up()
        await page.waitForTimeout(150)
        const moved = (await target.boundingBox())!
        if (moved.x - start.x > 40) return
      }
      throw new Error("it never moved")
    })
    await step(`${fixture.name}: no error in the console`, () => {
      if (errors.length > 0) throw new Error(errors.join("\n"))
    })
    await page.close()
  } finally {
    if (server.pid !== undefined) process.kill(-server.pid)
  }
}
await browser.close()
if (!process.argv.includes("--keep")) rmSync(work, { recursive: true, force: true })

const failed = results.filter((r) => r.problem !== undefined)
let summary = `pack:check: ${results.length - failed.length} of ${results.length} steps passed`
if (failed.length > 0) summary += `; failed: ${failed.map((r) => r.step).join(", ")}`
console.log(`\n${summary}`)
process.exit(Math.min(failed.length, 1))
