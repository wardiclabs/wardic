---
"@wardic/core": minor
"@wardic/dom": minor
---

Coded diagnostics, what `@wardic/solid`'s are built on (solid-next, a prerelease to try), each an addition:

- `@wardic/core/unstable/Diagnostic`: a code (`WARDIC_…`), a registry entry's shape, and `report(code, message)`, through a `Reporter` service whose default logs `[CODE] message` at Warning. A binding gives its own, as `@wardic/solid` does to put a finding on Solid's diagnostics channel.
- `Report.failure` and `Report.failureOn` take an optional code, and `Report.callbackFailed` and `callbackFailedOn` (also `@wardic/dom/Report`'s) report an app's function that throws (a callback, a mixer, an easing, a function variant, an `onUpdate`) as `[WARDIC_CALLBACK_THREW] <what threw>`, its cause and the app's `ErrorReporter`s as before.
- dom's warnings carry codes and say how to fix them: a `transform` string dropped beside transform keys, an item remounted with the same value in one task, `dragConstraints`' container missing at a drag's start, `animateLayout`'s callback returning a promise. A blend two values can't make names both. A Feature registry's `warnOnce` takes an optional code.
