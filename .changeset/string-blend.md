---
"@wardic/core": patch
"@wardic/dom": patch
---

A string value's numbers blend in their own units, and a colour's name blends as a colour (#1086). Two ends in different units blended as one number before: `blur(1em)` → `blur(4px)` started at `blur(1px)`, not the 16px it was. Such a pair now switches at the first frame, with a warning: give both ends in one unit. A zero takes the other end's unit, so `inset(10%)` → `inset(0px)` passes `inset(5%)`, and on the DOM so does a zero written with no unit: `inset(0)`, or Tailwind's `shadow-none` (`0 0 #0000`), animated to from a value in a CSS unit, moves on every frame, where the browser dropped the frames on the way and the value held until the end. In a shadow, a gradient or a drop-shadow, a colour's name, `red` or `transparent`, now fades into the other end's colour, where the colour switched at the first frame and the lengths blended alone. A name or a digit inside a `url()` or a quoted string stays as written. A shadow animated to one with fewer lengths, `0 0 #0000` from `0 1px 3px …`, now blends its blur and spread to 0, as the browser does, where they went at the first frame.
