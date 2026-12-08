---
"@wardic/dom": minor
"@wardic/solid": minor
"@wardic/foldkit": minor
---

`noscript: "css"`: a server-rendered page without JavaScript shows what its CSS gives each element, not the element's starting look, which nothing takes over with no script. A switch's thumb follows its checkbox's `:checked` style, and an entrance that waits for the JavaScript shows as the CSS draws it. With JavaScript, the page is the same either way. Opt-in: `"starting"`, today's, is the default.

- **Where:**
  - Solid 2: the page's `setupWard` and `makeWard`, `createWardicScope` and `<WardicProvider>`;
  - Solid 1: `<WardicProvider noscript>`;
  - Foldkit: `Wardic.make({ noscript })`.
- **How:** each key Wardic draws reads its value through a switch, which one rule in the page's head turns off under `@media (scripting: none)`. The key then falls back to the app's classes, layered or not. The rule carries the page's `nonce`. The app's own `style` keys stay as written. A Batch's members are switched too.
- **Appear animations** still play with no script. Through a stagger's delay, they show their first frame.
- **Not covered:**
  - a custom property Wardic animates, which keeps its starting value (Firefox can't give a class's back);
  - a page whose script fails before it hydrates;
  - a browser without the `scripting` media feature, which shows the starting look as before.
- **dom:** `Style.forNoscript`, `Style.NOSCRIPT_RULE`, `Style.NOSCRIPT_ATTRIBUTE` and the `Style.Noscript` type, for binding authors; `LiveStyle.isRouted`; and a server Batch's `noscript`.
