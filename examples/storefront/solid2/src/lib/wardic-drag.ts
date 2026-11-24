/**
 * The Wardic instance of a page that drags (#516): `drag` beside `domAnimation`. Only the pages that
 * import it ship the drag track.
 */
import { domAnimation, drag } from "@wardic/solid"
import { createWardic } from "@wardic/solid/hooks"

export const { w, ward, wards, swap } = createWardic([domAnimation, drag])
