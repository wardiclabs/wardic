/**
 * The site frame's Wardic instance that lays out (#516): `layout` beside `domAnimation`, for the
 * sidebar's marker, which slides to the page you're on. `makeWard`'s, since `createWardic` was deleted
 * from Solid 2 (probe: behaviour-runes, after the scopes round).
 */
import { domAnimation, layout } from "@wardic/solid"
import { elements, makeWard } from "@wardic/solid/hooks"

export const { w } = makeWard({ features: [domAnimation, layout], elements })
