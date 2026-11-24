/**
 * The hooks of a page that lays out (#516): `layout` beside the storefront's own Features. Only the
 * pages that import it ship the projection system; its `useAnimateLayout` brings `layout` too.
 */
import { layout } from "@wardic/solid"
import { wardic } from "~/lib/wardic.ts"

export const { w, createWard, createWards, createSwap, useAnimateLayout } = wardic.with(layout)
