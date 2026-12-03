// The hooks' utility components are built from what a Wardic user has (probe: hooks-first, the gap
// grill's Q1 and Q6): each imports Solid, Effect, and the names the hooks' entry exports, and nothing
// else of Wardic's. So a utility can be written by an app the same way, and what's private can't
// creep back into one. Read with TypeScript's own parser, as `entries.ssr.test.tsx` reads the entries.
//
// - HU1: each utility's imports: Solid's, Effect's, names `hooks/index.ts` exports, or the binding's
//   coded `misuse` and `report`.
import { readFileSync } from "node:fs"
import { join } from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

const HOOKS = join(import.meta.dirname, "../src/hooks")

/** The utility components, by their file under `src/hooks/`. */
const UTILITIES: ReadonlyArray<string> = ["presence.tsx", "elements.tsx", "reorder-elements.tsx", "config.tsx", "group.tsx", "wardic-provider.tsx"]

/** What a utility may import from outside Wardic. */
const outside = (source: string): boolean => source === "solid-js" || source === "@solidjs/web" || source.startsWith("effect/")

/**
 * The binding's coded diagnostics: a utility's misuse said in Wardic's words, with its code. It gives a
 * utility no capability an app's lacks; an app's utility says its misuse its own way.
 */
const DIAGNOSTICS = "../diagnostics.ts"
const CODED = new Set(["misuse", "report"])

const parsed = (file: string): ts.SourceFile => ts.createSourceFile(file, readFileSync(join(HOOKS, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

/** The names `hooks/index.ts` exports, a type's included. */
const publicNames = (): ReadonlySet<string> =>
  new Set(
    parsed("index.ts").statements.flatMap((statement) => {
      if (!ts.isExportDeclaration(statement)) return []
      const clause = statement.exportClause
      if (clause === undefined || !ts.isNamedExports(clause)) return []
      return clause.elements.map((element) => element.name.text)
    }),
  )

/** Each import of `file`: where it's from, and the names it takes (a namespace's or a default's, by its local name). */
const importsOf = (file: string): ReadonlyArray<{ readonly from: string; readonly names: ReadonlyArray<string> }> =>
  parsed(file).statements.flatMap((statement) => {
    if (!ts.isImportDeclaration(statement)) return []
    const from = (statement.moduleSpecifier as ts.StringLiteral).text
    const clause = statement.importClause
    const names: Array<string> = []
    if (clause?.name !== undefined) names.push(clause.name.text)
    const bindings = clause?.namedBindings
    if (bindings !== undefined && ts.isNamespaceImport(bindings)) names.push(`* as ${bindings.name.text}`)
    if (bindings !== undefined && ts.isNamedImports(bindings)) names.push(...bindings.elements.map((element) => (element.propertyName ?? element.name).text))
    return [{ from, names }]
  })

describe("the hooks' utility components (probe: hooks-first)", () => {
  it.each(UTILITIES)("HU1: %s imports Solid, Effect and the hooks' public names, and nothing else of Wardic's", (file) => {
    const exported = publicNames()
    const private_ = importsOf(file).flatMap(({ from, names }) => {
      if (outside(from)) return []
      if (from === DIAGNOSTICS) return names.filter((name) => !CODED.has(name)).map((name) => `${name} from "${from}"`)
      if (!from.startsWith("./")) return [`${names.join(", ")} from "${from}"`]
      return names.filter((name) => !exported.has(name)).map((name) => `${name} from "${from}"`)
    })
    expect(private_, "imports of Wardic's that the hooks' entry doesn't export").toEqual([])
  })
})
