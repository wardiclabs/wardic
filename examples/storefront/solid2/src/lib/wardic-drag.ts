/**
 * The hooks of a page that drags (#516): `drag` beside the storefront's own Features. Only the pages
 * that import it ship the drag track.
 */
import { drag } from "@wardic/solid"
import { wardic } from "~/lib/wardic.ts"

export const { w, createWard, createWards, createSwap } = wardic.with(drag)
