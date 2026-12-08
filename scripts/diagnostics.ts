/**
 * `bun run diagnostics` (solid-next, the skill grill's Q12, Q13 and Q23): Wardic's coded diagnostics,
 * generated from each package's registry (core's `Diagnostic.Entry`s, kept beside the package's
 * source): the `wardic-diagnostics` skill `@wardic/solid` ships, one section a code, and the docs'
 * pages, an index and one page a code. `scripts/test/diagnostics.test.ts` fails when a reported code
 * has no entry, an entry no report, or what's on disk isn't what this writes.
 *
 *   bun scripts/diagnostics.ts
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type * as Diagnostic from "../packages/core/src/unstable/Diagnostic.ts"
import { CODES as CORE } from "../packages/core/src/internal/diagnostic-codes.ts"
import { CODES as DOM } from "../packages/dom/src/internal/diagnostic-codes.ts"
import { CODES as SOLID } from "../packages/solid/src/diagnostic-codes.ts"

const ROOT = join(import.meta.dirname, "..")

/** The skill, from the repo's root. */
const SKILL = "packages/solid/skills/wardic-diagnostics/SKILL.md"

/** The docs' pages, from the repo's root: `/diagnostics` and `/diagnostics/<code>`. */
const PAGES = "site/src/content/diagnostics"

/** The sources whose `"WARDIC_…"` literals are reports. */
const SOURCES = ["packages/core/src", "packages/dom/src", "packages/solid/src"]

/** The registries, which name each code without reporting it. */
const REGISTRIES = ["packages/core/src/internal/diagnostic-codes.ts", "packages/dom/src/internal/diagnostic-codes.ts", "packages/solid/src/diagnostic-codes.ts"]

/** The groups, in the index's order; one no entry names isn't shown. */
const GROUPS = ["Features", "Presence", "Refs and spread", "Follow, variants and config", "Grips and reorder", "Animating from code", "Scenes", "Style", "Runtime and page", "App callbacks"]

/** A note at the top of each generated file. */
const GENERATED = "Generated from the packages' registries by scripts/diagnostics.ts (`bun run diagnostics`): edit the registry, not this file."

/** Every registered code, each package's. */
export const registered = (): ReadonlyArray<Diagnostic.Entry> => [...CORE, ...DOM, ...SOLID]

/** The `.ts` and `.tsx` files under `dir`, at any depth. */
const filesUnder = (dir: string): ReadonlyArray<string> =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return filesUnder(path)
    if (/\.tsx?$/.test(entry.name)) return [path]
    return []
  })

/** Every code the packages' sources report: each `"WARDIC_…"` literal outside the registries. */
export const reportedCodes = (): ReadonlyArray<string> => {
  const registries = new Set(REGISTRIES.map((path) => join(ROOT, path)))
  const found = SOURCES.flatMap((dir) => filesUnder(join(ROOT, dir)))
    .filter((file) => !registries.has(file))
    .flatMap((file) => [...readFileSync(file, "utf8").matchAll(/"(WARDIC_[A-Z0-9_]+)"/g)].map((match) => match[1]!))
  return [...new Set(found)].sort()
}

/** A code's anchor and page name: the code in lowercase, as Solid's are. */
const anchorOf = (code: string): string => code.toLowerCase()

/** `text` for MDX: outside its code spans, what MDX would read as markup (`<`, `{`) escaped. */
const mdx = (text: string): string =>
  text
    .split("`")
    .map((part, i) => {
      if (i % 2 === 1) return part
      return part.replace(/[<>{}]/g, (char) => `&#${char.charCodeAt(0)};`)
    })
    .join("`")

/** A double-quoted YAML string. */
const yaml = (text: string): string => JSON.stringify(text)

/** The entries by group, in the index's order. */
const grouped = (entries: ReadonlyArray<Diagnostic.Entry>): ReadonlyArray<readonly [string, ReadonlyArray<Diagnostic.Entry>]> => {
  const named = [...new Set(entries.map((entry) => entry.group))]
  const order = [...GROUPS.filter((group) => named.includes(group)), ...named.filter((group) => !GROUPS.includes(group)).sort()]
  return order.map((group) => [group, entries.filter((entry) => entry.group === group).sort((a, b) => a.code.localeCompare(b.code))] as const)
}

/** An entry's before and after: the before shown, not compiled (it's wrong on purpose); the after compiled with the site's samples. */
const exampleOf = (entry: Diagnostic.Entry, escape: (text: string) => string): ReadonlyArray<string> => {
  if (entry.example === undefined) return []
  return [escape("**Before:**"), "", "```tsx before", entry.example.before, "```", "", escape("**After:**"), "", "```tsx solid2", entry.example.after, "```", ""]
}

/** An entry's what, why and fix, for the skill or a page. */
const bodyOf = (entry: Diagnostic.Entry, escape: (text: string) => string): ReadonlyArray<string> => [
  escape(entry.summary),
  "",
  `**Why:** ${escape(entry.why)}`,
  "",
  `**Fix:** ${escape(entry.repair)}`,
  "",
  ...exampleOf(entry, escape),
]

/** The `wardic-diagnostics` skill: how to read a report, then one section a code, by group. */
const skillOf = (entries: ReadonlyArray<Diagnostic.Entry>): string =>
  [
    "---",
    "name: wardic-diagnostics",
    "description: Map a Wardic diagnostic code to its repair. Use when a console warning, a thrown error, a test failure or a captured Solid artifact names a `[WARDIC_…]` code.",
    "---",
    "",
    `<!-- ${GENERATED} -->`,
    "",
    "# Repairing Wardic code from its diagnostic codes",
    "",
    "In development, Wardic reports a broken rule as Solid reports its own: a code, `[WARDIC_…]`, then what happened and how to fix it. Each section below is one code: what it means, why it matters, and the repair. Fix the cause. A code a test makes on purpose is named to its test's gate, never hidden.",
    "",
    "## Reading a report",
    "",
    "```",
    "[WARDIC_GRIP_ROW_DOESNT_DRAG] createGrip(row): row doesn't drag; give it `drag`, or a behaviour that does.",
    "  in <App> › <Wishlist> › <Row>",
    "  at src/Row.tsx:18:3",
    "```",
    "",
    "- **The first line:** the code, then what happened and the fix.",
    "- **`in`:** the components it happened under, root first. A finding from Wardic's frame loop has none.",
    "- **`at`:** where, when the build wrote source locations.",
    "- **A misuse that throws** has the same lines as its error's message.",
    "- **On Solid's diagnostics channel** it's an event with the code, at `warn`, so `@solidjs/diagnostics`' `captureArtifact` records it and a test's `expectDiagnostic` can name it.",
    "",
    ...grouped(entries).flatMap(([group, members]) => [`## ${group}`, "", ...members.flatMap((entry) => [`### ${entry.code}`, "", ...bodyOf(entry, (text) => text)])]),
  ].join("\n")

/** The docs' index: every code, by group, each linking its page. */
const indexOf = (entries: ReadonlyArray<Diagnostic.Entry>): string =>
  [
    "---",
    "title: Diagnostics",
    `description: ${yaml("Every code Wardic reports in development: what it means and how to fix it.")}`,
    "---",
    "",
    `{/* ${GENERATED} */}`,
    "",
    "# Diagnostics",
    "",
    mdx(
      "In development, Wardic reports a broken rule as Solid reports its own: a code, `[WARDIC_…]`, then what happened and how to fix it, and the components it happened under. Each code has a page here. A coding agent has the same text in the `wardic-diagnostics` skill that `@wardic/solid` ships.",
    ),
    "",
    ...grouped(entries).flatMap(([group, members]) => [`## ${group}`, "", ...members.map((entry) => `- [\`${entry.code}\`](/diagnostics/${anchorOf(entry.code)}): ${mdx(entry.summary)}`), ""]),
  ].join("\n")

/** A code's page. */
const pageOf = (entry: Diagnostic.Entry): string =>
  [
    "---",
    `title: ${entry.code}`,
    `description: ${yaml(entry.summary)}`,
    "---",
    "",
    `{/* ${GENERATED} */}`,
    "",
    `# ${entry.code}`,
    "",
    ...bodyOf(entry, mdx),
    "[Every diagnostic](/diagnostics)",
    "",
  ].join("\n")

/** Every generated file, by its path from the repo's root, and its text. */
export const generated = (): ReadonlyMap<string, string> => {
  const entries = registered()
  return new Map([
    [SKILL, skillOf(entries)],
    [`${PAGES}/index.mdx`, indexOf(entries)],
    ...entries.map((entry) => [`${PAGES}/${anchorOf(entry.code)}.mdx`, pageOf(entry)] as const),
  ])
}

/** A file's text on disk, by its path from the repo's root, if it's there. */
export const onDisk = (path: string): string | undefined => {
  const file = join(ROOT, path)
  if (!existsSync(file)) return undefined
  return readFileSync(file, "utf8")
}

/** The pages on disk no code generates: a code gone from its registry leaves its page behind. */
export const strays = (): ReadonlyArray<string> => {
  const dir = join(ROOT, PAGES)
  if (!existsSync(dir)) return []
  const made = generated()
  return readdirSync(dir)
    .map((name) => `${PAGES}/${name}`)
    .filter((path) => !made.has(path))
}

if (import.meta.main) {
  for (const [path, text] of generated()) {
    const file = join(ROOT, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  for (const stray of strays()) console.log(`diagnostics: ${stray} is a page no code generates: remove it`)
  console.log(`diagnostics: ${generated().size} files, ${registered().length} codes`)
}
