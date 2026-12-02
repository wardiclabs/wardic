// `<AnimatePresence>`'s `mode` and anchors as `<Presence>`'s props, for the tests that pick one as they run:
// its export was deleted from Solid 2 at the owner's word (probe: behaviour-runes, after the scopes round), and
// its tests moved to `<Presence>`, which wraps the same component (`hooks/presence-scope.tsx`).
import type { PresenceMode } from "@wardic/solid"
import { identity } from "effect/Function"
import * as UndefinedOr from "effect/UndefinedOr"
import type { PresenceScopeOptions } from "../src/hooks/index.ts"

const MODES: Readonly<Record<PresenceMode, PresenceScopeOptions>> = { sync: {}, wait: { wait: true }, popLayout: { pop: true } }

/** `mode` as `<Presence>`'s props: `wait`, `pop`, or neither, for `sync` or none. */
export const modeProps = (mode: PresenceMode | undefined): PresenceScopeOptions =>
  UndefinedOr.match(mode, { onUndefined: () => MODES.sync, onDefined: (given) => MODES[given] })

/** A popped child's anchors as `<Presence>`'s `pop` corner: top and left where none is given, as `<AnimatePresence>`'s. */
export const popCorner = (anchorX: "left" | "right" | undefined, anchorY: "top" | "bottom" | undefined): PresenceScopeOptions => {
  const x = UndefinedOr.match(anchorX, { onUndefined: (): "left" | "right" => "left", onDefined: identity })
  const y = UndefinedOr.match(anchorY, { onUndefined: (): "top" | "bottom" => "top", onDefined: identity })
  return { pop: `${y}-${x}` }
}
