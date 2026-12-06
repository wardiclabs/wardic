/**
 * Wardic's coded diagnostics on Solid 2 (solid-next, the skill grill's Q6, Q17 and Q21): a broken rule is
 * reported as Solid reports its own. In development it goes on Solid's channel (`OBSERVE.diagnostics`),
 * under the owner it happened in, where `@solidjs/diagnostics`' `captureArtifact` reads it, and it's
 * printed: `[WARDIC_…]` and what happened with its fix, the owners it happened under, and on its code's
 * first report a footer naming its page on next.wardic.dev and its section in the `wardic-diagnostics`
 * skill. Solid's own printer isn't used: its footer names Solid's docs and Solid's skill. A production
 * build has no channel, and reports nothing.
 *
 * @module
 */
import * as Diagnostic from "@wardic/core/unstable/Diagnostic"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as UndefinedOr from "effect/UndefinedOr"
import { DEV, type DiagnosticCode, type DiagnosticEvent, getOwner, OBSERVE } from "solid-js"

/** A Wardic diagnostic's code: `WARDIC_` and what happened, core's, dom's or the binding's own. */
export type Code = Diagnostic.Code

/** Where a code's page is, by the code in lowercase. */
const DOCS = "https://next.wardic.dev/diagnostics/"

/** Where a code's section is in the skill the package ships, by the code in lowercase. */
const SKILL = "node_modules/@wardic/solid/skills/wardic-diagnostics/SKILL.md#"

// Module state (#460, Q7): the codes whose first report has printed the footer, once a page, as Solid's footer
// is: development's alone, as `report` and `misuse` print nothing else, and a page's for its life.
const footered = new Set<string>()

/** A coded report's first line, what happened and its fix: what a thrown misuse says too. */
const coded = (code: Code, message: string): string => Diagnostic.line(code, message)

/** A code's footer, on its first report alone: its page, and its section in the skill. */
const footerOf = (code: Code): ReadonlyArray<string> => {
  if (footered.has(code)) return []
  footered.add(code)
  const anchor = code.toLowerCase()
  return [`  What it means and how to fix it: ${DOCS}${anchor}`, `  For a coding agent: ${SKILL}${anchor}`]
}

/** What's printed for `event`: its line, its owners and where, and its code's footer the first time. */
const printedOf = (code: Code, event: DiagnosticEvent): string =>
  [
    event.message,
    ...UndefinedOr.match(event.ownerPath, { onUndefined: () => [], onDefined: (path) => [`  in ${path.join(" › ")}`] }),
    ...UndefinedOr.match(event.loc, { onUndefined: () => [], onDefined: (loc) => [`  at ${loc}`] }),
    ...footerOf(code),
  ].join("\n")

/**
 * `code` on Solid's channel, under the current owner, at `warn` (Solid prints an `error` with its own
 * footer, which names its docs and its skill), and what's printed for it. Development's alone.
 */
const emittedInDev = (code: Code, message: string): string =>
  UndefinedOr.match(OBSERVE, {
    onUndefined: () => coded(code, message),
    // Solid's codes are a closed list: a Wardic one is carried as one of its own.
    onDefined: (observe) =>
      printedOf(code, observe.diagnostics.emit({ code: code as unknown as DiagnosticCode, kind: "render", severity: "warn", message: coded(code, message) }, getOwner())),
  })

/**
 * Reports `code` in development, `message` saying what happened and its fix: on Solid's channel, under
 * the current owner, and printed. Nothing in production: under `DEV`, which Solid's production build
 * leaves undefined, so a bundle drops it, the footer's text with it.
 */
export const report = (code: Code, message: string): void => {
  if (DEV) console.warn(emittedInDev(code, message))
}

/**
 * The binding's reporter, for what core and dom report on the runtime it builds (`Diagnostic.report`):
 * on Solid's channel and printed, as the binding's own are. Under no owner: it runs from a fiber.
 */
export const reporterLayer: Layer.Layer<never> = Layer.succeed(Diagnostic.Reporter, {
  report: (code, message) => Effect.sync(() => report(code, message)),
})

/**
 * A misuse that throws: on Solid's channel in development, as {@link report} puts one, and the error to
 * throw, its message `code`'s line, with its owners and its code's footer the first time. In production,
 * the line alone.
 */
export const misuse = (code: Code, message: string): Error => {
  if (DEV) return new Error(emittedInDev(code, message))
  return new Error(coded(code, message))
}

/**
 * A ward's `when` asked for `name`: thrown at where it's one of its exits, which a ward's `when` doesn't take
 * (`WARDIC_EXIT_WHEN`), a hooks ward's, a Stage's and a server's alike. A list's and a presence's `when` don't
 * ask: theirs take their exits.
 */
export const refuseExitWhen = (name: string): void => {
  if (Bool.or(name === "exitStart", name === "exitComplete")) throw exitWhenRefused(name)
}

const exitWhenRefused = (event: string): Error =>
  misuse(
    "WARDIC_EXIT_WHEN",
    `createWard: a ward's \`when\` takes no exits. An effect over \`when("${event}")\` runs only while its component lives, and a leave often outlasts it (under a \`<Presence>\`, the last ward in a leaving row). Listen with \`ward.on("${event}", fn)\`, told as it happens wherever the ward is, or \`next\` / \`each\`.`,
  )
