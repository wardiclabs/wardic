/**
 * The hooks of a page that drags and lays out (#516): `drag` and `layout` beside the storefront's own
 * Features.
 */
import { drag, layout } from "@wardic/solid"
import { wardic } from "~/lib/wardic.ts"

export const { w, createWard, createWards, createSwap } = wardic.with([drag, layout])
