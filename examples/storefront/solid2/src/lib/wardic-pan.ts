/**
 * The hooks of a page that pans (#516): `pan` beside the storefront's own Features.
 */
import { pan } from "@wardic/solid"
import { wardic } from "~/lib/wardic.ts"

export const { w, createWard, createWards, createSwap } = wardic.with(pan)
