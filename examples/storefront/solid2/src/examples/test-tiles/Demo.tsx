import { colourOf } from "@wardic/example-storefront-shared/glazes"
import { createRune, createWard } from "@wardic/solid/hooks"
import { type Accessor, createEffect, createSignal, For } from "solid-js"
import { type TestTile, TILES } from "./tiles.ts"

/** How far the eye is from what turns, in px: each tile's own depth, or the wall's. */
const DEPTH = 800

/** Whose depth a tile turns in: its own, or the wall's, seen from the wall's middle. */
type Depth = "tile" | "wall"

const DEPTHS: ReadonlyArray<{ readonly id: Depth; readonly label: string }> = [
  { id: "tile", label: "Each tile's own" },
  { id: "wall", label: "One depth for the wall" },
]

/** A tile's turn over: a spring that lands with a little give, as a slab set down does. */
const TURN = { type: "spring", visualDuration: 0.6, bounce: 0.25 } as const

// A tile's motion, in runes that each do one thing.

/** Turned over about its own upright while `turned()`, on the turn's spring. */
const turnsOver = (turned: Accessor<boolean>) => createRune({ animate: () => ({ rotateY: turned() ? 180 : 0 }), transition: { rotateY: TURN } })

// Pressed, it gives a little, as a slab does under a thumb.
const give = createRune({ whileTap: { scale: 0.96 } })

/**
 * How it's seen: in a depth of its own, `depth()` px, `transformPerspective`, a perspective() at the head of
 * its transform, so it turns as if held in front of you wherever it sits (0 is none, and the wall's is the
 * depth then); its faces in its glaze's colour, which the stylesheet reads as `--glaze`.
 */
const seenAs = (depth: Accessor<number>, glaze: string) => createRune({ style: () => ({ transformPerspective: depth(), "--glaze": glaze }) })

/**
 * A test tile, as state with no markup: `turned()` is whether it shows its recipe, and `tile`, its ward,
 * turns it over on a tap, Enter or Space (#355), presses in under a tap, and turns in `depth()` px of its
 * own. Spread `tile` on the button.
 */
export function createTestTile(tile: TestTile, depth: Accessor<number>) {
  const [turned, setTurned] = createSignal(false)
  const ward = createWard(turnsOver(turned), give, seenAs(depth, colourOf(tile.glaze)))
  createEffect(ward.when("tap"), () => {
    setTurned((was) => !was)
  })
  return { turned, tile: ward }
}

/** A wall of glaze test tiles: a tap turns one over to its recipe, in a depth of its own or the wall's. */
export default function TestTiles() {
  const [depth, setDepth] = createSignal<Depth>("tile")
  // The wall's depth, `perspective`, is its children's: every tile seen from the wall's middle. A bare
  // number is px, as on any length.
  const wall = createWard({ style: () => ({ perspective: depth() === "wall" ? DEPTH : "none" }) })
  return (
    <div class="test-tiles">
      <div class="segmented depth-switch" role="group" aria-label="Depth">
        <For each={DEPTHS}>
          {(one) => (
            <button aria-pressed={depth() === one.id ? "true" : "false"} onClick={() => setDepth(one.id)}>
              {one.label}
            </button>
          )}
        </For>
      </div>
      <ul class="test-tile-wall" {...wall}>
        <For each={TILES}>{(tile) => <Tile tile={tile} ownDepth={depth() === "tile" ? DEPTH : 0} />}</For>
      </ul>
    </div>
  )
}

/** A tile, `ownDepth` its own depth in px, or 0 for none: then the wall's is the one it turns in. */
function Tile(props: { readonly tile: TestTile; readonly ownDepth: number }) {
  const made = createTestTile(props.tile, () => props.ownDepth)
  const recipeId = `recipe-${props.tile.glaze.id}`
  return (
    <li>
      <button
        class="test-tile"
        {...made.tile}
        // Its name stays the glaze's as it turns, as a toggle's should; turned, its recipe describes it.
        aria-label={`${props.tile.glaze.name}, ${props.tile.glaze.finish}`}
        aria-describedby={made.turned() ? recipeId : undefined}
        aria-pressed={made.turned() ? "true" : "false"}
      >
        {/* The face turned away is inert: nothing on it is reached. */}
        <span class="test-tile-face front" inert={made.turned()}>
          <span class="glaze-coat" />
          <span class="label">
            {props.tile.glaze.name} <span class="muted">· {props.tile.glaze.finish}</span>
          </span>
        </span>
        <span class="test-tile-face back" id={recipeId} inert={!made.turned()}>
          <span class="name">{props.tile.glaze.name}</span>
          <span>{props.tile.recipe.firing}</span>
          <span>
            <span class="muted">Base</span> {props.tile.recipe.base}
          </span>
          <span>
            <span class="muted">Colour</span> {props.tile.recipe.colourant}
          </span>
        </span>
      </button>
    </li>
  )
}
