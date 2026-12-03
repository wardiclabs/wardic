/**
 * `bun run release` (#559): publishes the seven packages, after `bun run build`, from the release
 * workflow once its "Version Packages" PR has merged.
 *
 * 1. Each package whose version npm doesn't have yet, in dependency order (`core`, then `dom` and
 *    `test`, then `solid` and `foldkit`, then `object` and `three`), so a package never names a
 *    version of another that isn't out. A version npm has is skipped, so a run that failed halfway
 *    can run again.
 * 2. Packed by Bun, which writes `workspace:*` dependencies as the version they point at, and
 *    `workspace:^` as a caret range from it (npm's own pack would leave them), as the tarball check
 *    (#554) packs them. Bun takes that version from `bun.lock`, which `bun run version-packages` keeps
 *    in step, as it keeps each package's `VERSION` constant; a package whose `VERSION` names another
 *    version than its own, or whose tarball names a `@wardic/*` dependency at another version than
 *    that package's in the repo (a peer, a caret range from it), isn't published. `core`, `dom`,
 *    `test`, `foldkit` (since 1.2, #795), `object` and `three` (since 1.3, #564) are one fixed group,
 *    at one version; `solid` versions alone since its 2.0 (#566), and names the exact `core` and `dom`
 *    it was built with. `three` takes the app's `solid` as a peer, from the version it was built with.
 * 3. Published with npm, which brings trusted publishing (OIDC) and provenance, on `latest`. A pre
 *    release (`1.0.0-rc.N`, Changesets' pre mode) goes to `next` only once npm has a stable version
 *    of the package to keep on `latest`: until 1.0.0, the newest release candidate is what a plain
 *    `npm install` gets, as the docs' install lines say (npm made rc.1 `latest`, as a package's first
 *    publish always is, and rc.2 on `next` left it there).
 * 4. Each one published is tagged `@wardic/<name>@<version>` in git and printed as `New tag: …`,
 *    which changesets/action reads to push the tag and make it a GitHub release.
 *
 *   bun scripts/publish-packages.ts [--dry-run]
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = join(import.meta.dirname, "..")
const PACKAGES = ["core", "dom", "test", "solid", "foldkit", "object", "three"] as const
const DRY_RUN = process.argv.includes("--dry-run")

/** `command args` in `cwd`, its output passed through; throws on a non-zero exit. */
const run = (command: string, args: ReadonlyArray<string>, cwd: string = ROOT): void => {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" })
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} exited with ${result.status}`)
}

/** Whether npm has `name` at `version`: a package npm has never seen answers E404. */
const published = (name: string, version: string): boolean => {
  const result = spawnSync("npm", ["view", `${name}@${version}`, "version"], { cwd: ROOT, encoding: "utf8" })
  if (result.status === 0) return result.stdout.trim() === version
  if (result.stderr.includes("E404")) return false
  throw new Error(`npm view ${name}@${version} failed:\n${result.stderr}`)
}

/** Changesets' pre mode, read from `.changeset/pre.json`: in it, releases go to `next`. */
const inPreMode = (): boolean => {
  const file = join(ROOT, ".changeset", "pre.json")
  if (!existsSync(file)) return false
  return (JSON.parse(readFileSync(file, "utf8")) as { readonly mode: string }).mode === "pre"
}

/** Whether npm has a version of `name` that isn't a pre release: a package npm has never seen has none. */
const hasStable = (name: string): boolean => {
  const result = spawnSync("npm", ["view", name, "versions", "--json"], { cwd: ROOT, encoding: "utf8" })
  if (result.status !== 0) {
    if (result.stderr.includes("E404")) return false
    throw new Error(`npm view ${name} versions failed:\n${result.stderr}`)
  }
  // npm prints one version as a string, more as a list.
  const versions: ReadonlyArray<string> = [JSON.parse(result.stdout) as string | ReadonlyArray<string>].flat()
  return versions.some((version) => !version.includes("-"))
}

/**
 * The range a tarball should name for `dependency`, a `@wardic/*` peer of the package in `dir`: its
 * `workspace:^` as a caret range from the version in the repo, or a range the manifest writes out as it
 * is (solid-next's `@wardic/three`, which takes `@wardic/solid` 3's prereleases beside 2.x).
 */
const peerRangeOf = (dir: string, dependency: string): string => {
  const own = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { readonly peerDependencies?: Record<string, string> }
  const spec = (own.peerDependencies ?? {})[dependency] ?? "workspace:^"
  if (spec === "workspace:^") return `^${versionOf(dependency)}`
  return spec.replace(/^workspace:/, "")
}

/** The dist-tag `name`'s release goes to: `next` for a pre release of a package with a stable version on npm, else `latest`. */
const tagOf = (name: string): string => {
  if (inPreMode() && hasStable(name)) return "next"
  return "latest"
}
/** The modules a package's `VERSION` may be in: its root (`index.tsx` when it re-exports components) and `@wardic/solid`'s `v1` (#566). */
const versionModulesOf = (dir: string): ReadonlyArray<string> =>
  [join(dir, "src", "index.tsx"), join(dir, "src", "index.ts"), join(dir, "src", "v1", "index.tsx")].filter((file) => existsSync(file))

/** A workspace package's version in the repo, by its name. */
const versionOf = (name: string): string | undefined => {
  const manifest = join(ROOT, "packages", name.replace(/^@wardic\//, ""), "package.json")
  if (!existsSync(manifest)) return undefined
  return (JSON.parse(readFileSync(manifest, "utf8")) as { readonly version: string }).version
}

const tarballs = mkdtempSync(join(tmpdir(), "wardic-publish-"))

for (const pkg of PACKAGES) {
  const dir = join(ROOT, "packages", pkg)
  const { name, version } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { readonly name: string; readonly version: string }
  if (published(name, version)) {
    console.log(`${name}@${version} is on npm already: skipped`)
    continue
  }
  // In pre mode (solid-next), a stable version is main's to publish, on `latest`: one a merge from main
  // brought before main published it would go out here on `next`, and main's own run would then skip it.
  if (inPreMode() && !version.includes("-")) {
    console.log(`${name}@${version} is a stable version, main's to publish: skipped in pre mode`)
    continue
  }
  for (const module of versionModulesOf(dir)) {
    const constant = /^export const VERSION = "([^"]*)"$/m.exec(readFileSync(module, "utf8"))
    if (constant !== null && constant[1] !== version) throw new Error(`${name}@${version} exports VERSION "${constant[1]}": run bun run version-packages`)
  }
  run("bun", ["pm", "pack", "--destination", tarballs, "--quiet"], dir)
  const tarball = readdirSync(tarballs).find((file) => file.startsWith(`wardic-${pkg}-${version}`))
  if (tarball === undefined) throw new Error(`bun pm pack wrote no tarball for ${name}@${version}`)
  // Each names the others at their own versions in the repo, exactly: one group's at its own, and
  // `@wardic/solid` the `core` and `dom` it was built with (#566). A peer is a caret range from its
  // version in the repo, `@wardic/three`'s `@wardic/solid` (#564), the app's own copy, or the range
  // its manifest writes out (solid-next).
  const packed = spawnSync("tar", ["-xzOf", join(tarballs, tarball), "package/package.json"], { encoding: "utf8" })
  const manifest = JSON.parse(packed.stdout) as { readonly dependencies?: Record<string, string>; readonly peerDependencies?: Record<string, string> }
  const stale = [
    ...Object.entries(manifest.dependencies ?? {}).filter(([dependency, range]) => dependency.startsWith("@wardic/") && range !== versionOf(dependency)),
    ...Object.entries(manifest.peerDependencies ?? {}).filter(([dependency, range]) => dependency.startsWith("@wardic/") && range !== peerRangeOf(dir, dependency)),
  ]
  if (stale.length > 0) throw new Error(`${name}@${version}'s tarball names ${stale.map(([d, r]) => `${d}@${r}`).join(", ")}: run bun run version-packages`)
  const flags = ["--access", "public", "--tag", tagOf(name), "--provenance"]
  if (DRY_RUN) {
    console.log(`would publish ${join(tarballs, tarball)} ${flags.join(" ")}`)
    continue
  }
  run("npm", ["publish", join(tarballs, tarball), ...flags])
  run("git", ["tag", `${name}@${version}`])
  console.log(`New tag: ${name}@${version}`)
}
