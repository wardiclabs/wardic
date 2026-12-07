---
"@wardic/dom": patch
"@wardic/solid": patch
---

A colour only the `colors` Feature reads that an animation reads off the page as it starts, such as a Tailwind 4 class's `oklch()`, now brings `colors` to a hook ward, as one written out or given by a `var()` does (#1106). The animation that first meets such a colour on a hook ward holds it at its start while `colors` loads: it eases from where it has got to once `colors` is there, or switches after 100 ms if it isn't, where it used to switch at once. On a ward whose Features were chosen, development's `WARDIC_FEATURE_MISSING` now names such a colour too. `@wardic/dom/unstable/Feature`'s `TellUnreadColor` is told the key, the colour and the end as written, and says whether `colors` is on its way.
