---
"@wardic/solid": minor
---

Coded diagnostics, and skills for coding agents (solid-next, a prerelease to try):

- **The hooks' and Solid 2's elements' development warnings and misuse errors have codes,** `[WARDIC_…]`, as Solid's own do: what happened and how to fix it, the components it happened under, and on a code's first report a link to its page (https://next.wardic.dev/diagnostics) and its section in the `wardic-diagnostics` skill. They're on Solid's diagnostics channel too, where `@solidjs/diagnostics` records them. A production build drops their development text. A Stage's and a Batch's messages, and core's option errors, aren't coded yet.
- **An app's function that throws** (a callback, a mixer, an easing, a function variant) is logged as `[WARDIC_CALLBACK_THREW]`, with its cause, at Error and to the app's `ErrorReporter`s, not on Solid's channel.
- **Two new checks:** a ward made with no owner (`WARDIC_WARD_WITHOUT_OWNER`), and a `style` beside a ward's spread that replaces the ward's own (`WARDIC_STYLE_BESIDE_SPREAD`).
- **Skills ship in the package,** in `node_modules/@wardic/solid/skills/`: `wardic-solid`, how to write motion with the hooks; `wardic-migrate`, porting Wardic 2.x's components to them; and `wardic-diagnostics`, the repair for each code. See the README's "For LLMs / AI assistants".
- Solid 1's binding, `@wardic/solid/v1`, logs the codes the binding shares with it through the app's logger.
