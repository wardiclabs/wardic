---
"@wardic/dom": patch
"@wardic/solid": patch
"@wardic/foldkit": patch
---

A value that switches at the first frame because nothing reads it beside its other end now says so in development, as `WARDIC_CANT_BLEND`. Examples: `margin-left` from `auto` to `10px`, `color` from `currentColor` to a hex, a `color-mix()` beside a plain colour, or a `calc()` beside a length. The warning names the key and both ends, and says what to do: write both ends the same way, or give the key `duration: 0` where switching is meant. It's said once per key and pair on the page, for an element's animations and its exit under `<Presence>` alike. A pair neither end of which Wardic reads, such as `display` from `flex` to `grid`, switches by design and says nothing. On Solid 2, Solid 1 and Foldkit; production builds carry none of it.
