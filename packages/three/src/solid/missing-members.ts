/**
 * Development's stand-ins for the members a Stage's features didn't bring (the Stage round's Q19): each
 * throws, naming the feature that brings it, where a member that isn't there would say only that it
 * isn't a function. Called under `DEV` alone, so a build drops it, and a Stage without a feature
 * carries nothing of it.
 *
 * @internal
 */
import * as Diagnostic from "@wardic/core/unstable/Diagnostic"
import * as Arr from "effect/Array"

/** The members a feature brings, each with its feature's name. */
const BROUGHT: ReadonlyArray<readonly [member: string, feature: string]> = [
  ["createWards", "stageLists"],
  ["createPresence", "stageLists"],
  ["createGrip", "stageDrag"],
]

/** What a stand-in says: the member, and the feature that brings it. */
const missingOf = (member: string, feature: string): string =>
  `stage.${member}: this Stage wasn't given \`${feature}\`, the feature that brings it. Give it to the Stage: \`createStage({ …, features: [${feature}] })\`.`

/** A stand-in on `stage` for each member a feature brings that it lacks: enumerable, as a member is, so a TestStage's spread keeps it. */
export const standInsOn = (stage: object): void =>
  Arr.forEach(BROUGHT, ([member, feature]) => {
    if (member in stage) return
    Object.defineProperty(stage, member, {
      enumerable: true,
      value: () => {
        throw new Error(Diagnostic.line("WARDIC_FEATURE_MISSING", missingOf(member, feature)))
      },
    })
  })
