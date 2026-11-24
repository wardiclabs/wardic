/**
 * The Wardic instance of a page that drags and lays out (#516): `drag` and `layout` beside
 * `domAnimation`.
 */
import { domAnimation, drag, layout } from "@wardic/solid"
import { createWardic } from "@wardic/solid/hooks"

export const { w, ward, wards, swap } = createWardic([domAnimation, drag, layout])
