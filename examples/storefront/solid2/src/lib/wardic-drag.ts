/**
 * The elements of a page that drags (#516), for the examples still on `w.*`: `drag` beside the
 * storefront's own Features. Only the pages that import it ship the drag track with their elements.
 */
import { drag } from "@wardic/solid"
import { wardic } from "~/lib/wardic.ts"

export const { w } = wardic.with(drag)
