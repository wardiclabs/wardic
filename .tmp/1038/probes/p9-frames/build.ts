// PROTOTYPE, throwaway (#1038 slice 0, P9). Bundles `app.ts` into `app-dist/app.js` (IIFE, browser), with
// the worktree's Wardic packages from their source. `bun p9-frames/build.ts [--production]`; `drive.mjs`
// runs it, with `--production` when `run.mjs` got it.
//
// Why a script and not the harness's `bun build`: this worktree has no `node_modules`, so nothing
// resolves `@wardic/*` (the packages' `exports` give `src` under `@wardic/source`), and `culori`, dom's
// one runtime dependency, is only in the main checkout's `packages/dom/node_modules`. The plugin maps:
//   @wardic/<pkg>[/<mod>]  -> <worktree>/packages/<pkg>/src/<mod or index>.ts
//   effect[/...]           -> the probes' effect 4.1.6, the one Effect UI uses: ONE copy in the bundle,
//                             as an app that installs both would dedupe it (Wardic asks ^4.1.4)
//   any other bare import from <worktree>/packages/<pkg>/ (dom's `culori`, core's `bezier-easing`)
//                          -> resolved from the main checkout's packages/<pkg>/ (its installed deps), read only
// `--production` gives what `bun build --production` gives: the `production` condition (Effect UI's
// `#dev` and `#hot` off), NODE_ENV=production, minified.
import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

const here = import.meta.dir
const probes = resolve(here, "..")
const worktree = resolve(here, "../../../..")
const mainCheckout = "/home/bench/dev/wardic"
const production = process.argv.includes("--production")

const wardicSource: import("bun").BunPlugin = {
  name: "wardic-source",
  setup(build) {
    build.onResolve({ filter: /^@wardic\// }, (args) => {
      const m = /^@wardic\/([^/]+)(?:\/(.+))?$/.exec(args.path)
      if (m === null) throw new Error(`p9 build: can't map ${args.path}`)
      return { path: join(worktree, "packages", m[1]!, "src", `${m[2] ?? "index"}.ts`) }
    })
    build.onResolve({ filter: /^effect(\/|$)/ }, (args) => ({ path: Bun.resolveSync(args.path, probes) }))
    build.onResolve({ filter: /^[a-z]/ }, (args) => {
      const m = new RegExp(`^${worktree}/packages/([^/]+)/`).exec(args.importer)
      if (m === null) return undefined
      return { path: Bun.resolveSync(args.path, join(mainCheckout, "packages", m[1]!)) }
    })
  },
}

const out = join(here, "app-dist")
mkdirSync(out, { recursive: true })
const result = await Bun.build({
  entrypoints: [join(here, "app.ts")],
  target: "browser",
  format: "iife",
  minify: production,
  conditions: production ? ["production"] : ["development"],
  define: { "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development") },
  plugins: [wardicSource],
})
if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}
writeFileSync(join(out, "app.js"), await result.outputs[0]!.text())
writeFileSync(
  join(out, "index.html"),
  `<!doctype html><html><head><meta charset="utf-8"><title>p9</title><style>body{margin:0}.b{display:inline-block;width:8px;height:8px;margin:1px;background:#36c}.s{width:40px;height:40px;margin:4px;background:#c63}</style></head><body><div id="app"></div><script src="app.js"></script></body></html>`,
)
console.log(`p9 build: ${production ? "production" : "development"}, ${(result.outputs[0]!.size / 1024).toFixed(1)} KB`)
