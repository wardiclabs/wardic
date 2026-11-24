/**
 * The Wardic instance of a page that lays out (#516): `layout` beside `domAnimation`. Only the pages
 * that import it ship the projection system; its `useAnimateLayout` brings `layout` too.
 */
import { domAnimation, layout } from "@wardic/solid"
import { createWardic } from "@wardic/solid/hooks"

export const { w, ward, wards, swap, useAnimateLayout } = createWardic([domAnimation, layout])
