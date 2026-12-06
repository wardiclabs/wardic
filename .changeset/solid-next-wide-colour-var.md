---
"@wardic/dom": patch
"@wardic/solid": patch
---

A colour a `var()` gives, such as a Tailwind 4 theme colour's `oklch(…)`, now asks for the `colors` Feature from a hook's ward (#1092). What the hooks ask for is read from a ward's config as written, and a `var()` names no colour space, so on a page where nothing else asked for `colors`, every such colour switched at the first frame. The ward asks for it as the animation that resolves the `var()` starts: that one may still jump while `colors` loads, and every animation after reads the colour. With it comes main's fix from 1.4.3: once the colour spaces register, every provider on the page reads them, where only the one that loaded `colors` did, and in development a `var()` resolving to a wide-gamut colour says it needs `colors` under a provider that chose its Features, as a colour written out does.
