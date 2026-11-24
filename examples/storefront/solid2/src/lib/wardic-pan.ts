/**
 * The Wardic instance of a page that pans (#516): `pan` beside `domAnimation`.
 */
import { domAnimation, pan } from "@wardic/solid"
import { createWardic } from "@wardic/solid/hooks"

export const { w, ward, wards, swap } = createWardic([domAnimation, pan])
