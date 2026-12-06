/**
 * `stageLists` (the Stage round's Q19, a working name): a Stage's lists as its members,
 * `stage.createWards` and `stage.createPresence`, the hooks' own lists over the Stage's wards. A scene that
 * uses no list carries none of their code.
 *
 * ```tsx
 * const stage = createStage({ renderer, scene, camera, features: [stageLists] })
 * const crates = stage.createWards(list, (row) => ({ subject: row.item.mesh }), { initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 } })
 * ```
 *
 * @module
 */
import { type StageListMembers, stageListsOf } from "@wardic/solid"
import type { StageFeature } from "./feature.ts"

/** A Stage's lists: give it to `createStage`'s `features` for `stage.createWards` and `stage.createPresence`. */
export const stageLists: StageFeature<StageListMembers> = { members: stageListsOf }
