---
"@wardic/dom": patch
"@wardic/solid": patch
---

A colour pair resolved before the `colors` Feature arrived now reads the colour spaces once they register, in every provider on the page (#1092). Registering them (`Color.registerSpaces()`, which the Feature calls) has every Wardic registry forget the pairs it had resolved, where only the registry of the provider that loaded the Feature did, so a pair another provider resolved first, `oklab(… / 0.4)` → `#f9bd09` say, kept switching at the first frame. An animation already running keeps its blend. In development, a `var()` that resolves to a wide-gamut colour, a Tailwind 4 theme variable's `oklch(…)` or a registered `<color>` the browser computes as `oklab(…)`, now says it needs the `colors` Feature, naming the variable and what it resolved to, as a colour written out does.
