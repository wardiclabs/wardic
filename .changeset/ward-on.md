---
"@wardic/solid": minor
"@wardic/three": patch
---

`ward.on(name, fn)`: a ward's events and its exits, each to `fn` as it's told, wherever the ward is, its component ended or not, until the stop it returns or the ward has gone. Each call runs under an owner Wardic keeps for it, so an effect or an `onCleanup` made in `fn` is owned: ended as the next call begins, and once the listener ends. A hooks ward has it, a function rune's ward (from its body too), a Stage's ward and a Scene object's, and so do the list `createWards` returns, `createPresence`'s value and a presence handle or scope. On a server it's a no-op.

**Breaking, for anyone on 3.0.0-next.5:** a ward's `when` no longer takes its exits. An effect over `when("exitStart")` or `when("exitComplete")` ran only while its component lived, and a leave often outlasts it: under a `<Presence>`, Solid ends the component as its exit starts, and the last ward to land in a leaving row or presence value ends with it, so the effect never ran. It's a type error now, and in plain JavaScript it throws `WARDIC_EXIT_WHEN`, naming `on`. Move `createEffect(ward.when("exitStart"), fn)` to `ward.on("exitStart", fn)`. A list's and a presence's own `when` of their exits are as they were. `WARDIC_EXIT_WHEN_UNDER_PRESENCE` is gone with the case it warned of.
