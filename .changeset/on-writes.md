---
"@wardic/solid": minor
---

`ward.on(name, fn)`'s listener can write the app's state. Each call runs with no owner, as an event handler does. Solid 2's development build refuses a write under an owner (`REACTIVE_WRITE_IN_OWNED_SCOPE`), so a listener such as `ward.on("exitComplete", () => setRaised(false))` used to throw, and Wardic reported `WARDIC_CALLBACK_THREW` and dropped the write. A function the listener returns is that call's cleanup, run as the next call begins and once the listener ends. This holds for every `on`: a hooks ward's, a function rune's ward's, a Stage ward's and a Scene object's, the list `createWards` returns, `createPresence`'s value, and a presence handle or scope.

**Breaking, for anyone on 3.0.0-next.6:** an effect or an `onCleanup` made inside a listener is no longer owned, and Solid says so (`NO_OWNER_EFFECT`, `NO_OWNER_CLEANUP`, or `PRIMITIVE_IN_EFFECT_CALLBACK` for an event told while it runs its effects). Return the cleanup instead of calling `onCleanup`. For an effect, make it in the component, over a signal the listener writes.
