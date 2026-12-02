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

/** How far a tile is turned about its own upright, by whether it shows its recipe. */
const TURNED = { true: { rotateY: 180 }, false: { rotateY: 0 } } as const

/** The wall's depth, by whose depth the tiles turn in, and each tile's own: one or the other is none. */
const WALL_DEPTH = { wall: DEPTH, tile: "none" } as const
const OWN_DEPTH = { tile: DEPTH, wall: 0 } as const

// A tile's motion, in runes that each do one thing.

// Pressed, it gives a little, as a slab does under a thumb.
const give = createRune({ whileTap: { scale: 0.96 } })

/**
 * How it's seen: in a depth of its own, `depth()` px, `transformPerspective`, a perspective() at the head of
 * its transform, so it turns as if held in front of you wherever it sits (0 is none, and the wall's is the
 * depth then); its faces in its glaze's colour, which the stylesheet reads as `--glaze`.
 */
const seenAs = (depth: Accessor<number>, glaze: string) => createRune({ style: () => ({ transformPerspective: depth(), "--glaze": glaze }) })

/**
 * A test tile, as state: `turned()` is whether it shows its recipe, and `turns` the tile's rune, which
 * turns it over on a tap, Enter or Space (#355): a function rune, since it listens to the ward it's
 * part of.
 */
export function createTestTile() {
  const [turned, setTurned] = createSignal(false)
  const turns = createRune((tile) => {
    createEffect(tile.when("tap"), () => {
      setTurned((was) => !was)
    })
    // Turned over about its own upright while it's turned, on the turn's spring.
    return { animate: () => TURNED[String(turned()) as "true" | "false"], transition: { rotateY: TURN } }
  })
  return { turned, turns }
}

/** A wall of glaze test tiles: a tap turns one over to its recipe, in a depth of its own or the wall's. */
export default function TestTiles() {
  const [depth, setDepth] = createSignal<Depth>("tile")
  // The wall's depth, `perspective`, is its children's: every tile seen from the wall's middle. A bare
  // number is px, as on any length.
  const wall = createWard({ style: () => ({ perspective: WALL_DEPTH[depth()] }) })
  return (
    <div class="test-tiles">
      <div class="segmented depth-switch" role="group" aria-label="Depth">
        <For each={DEPTHS}>
          {(one) => (
            <button aria-pressed={String(depth() === one.id) as "true" | "false"} onClick={() => setDepth(one.id)}>
              {one.label}
            </button>
          )}
        </For>
      </div>
      <ul class="test-tile-wall" {...wall}>
        <For each={TILES}>{(tile) => <Tile tile={tile} ownDepth={OWN_DEPTH[depth()]} />}</For>
      </ul>
    </div>
  )
}

/** A tile, `ownDepth` its own depth in px, or 0 for none: then the wall's is the one it turns in. */
function Tile(props: { readonly tile: TestTile; readonly ownDepth: number }) {
  const made = createTestTile()
  // It turns, presses in under a tap, and turns in its own depth.
  const tile = createWard(made.turns, give, seenAs(() => props.ownDepth, colourOf(props.tile.glaze)))
  const recipeId = `recipe-${props.tile.glaze.id}`
  // Turned, its recipe describes it.
  const describedBy = () => {
    if (made.turned()) return recipeId
    return undefined
  }
  return (
    <li>
      <button
        class="test-tile"
        {...tile}
        // Its name stays the glaze's as it turns, as a toggle's should; turned, its recipe describes it.
        aria-label={`${props.tile.glaze.name}, ${props.tile.glaze.finish}`}
        aria-describedby={describedBy()}
        aria-pressed={String(made.turned()) as "true" | "false"}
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
