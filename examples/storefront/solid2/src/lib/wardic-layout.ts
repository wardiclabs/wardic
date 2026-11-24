/**
 * The elements of a page that lays out (#516), for the examples still on `w.*`: `layout` beside the
 * storefront's own Features. Only the pages that import it ship the projection system with their
 * elements; its `useAnimateLayout` brings `layout` too.
 */
import { layout } from "@wardic/solid"
import { wardic } from "~/lib/wardic.ts"

export const { w, useAnimateLayout } = wardic.with(layout)
