---
"@wardic/solid": patch
---

A function rune's ward hears its exits under a `<Presence>` (#1098). Its `next("exitStart")` rejected with an `AbortError`, as the ward had been disposed, and an `each("exitStart")` loop ended without an event, while the component's own ward heard the leave: under a `<Presence>`, a ward hears its exits from the presence, as its component has ended by then, and only the component's ward did. A rune's `when`, `next` and `each` are now the component's ward's own, and its `next` and `each` of an exit, and its `hold()`, hear that ward even when the rune takes them in its body, before that ward is made. So a rune that makes a leaving element `inert` with `next("exitStart")` works under a `<Presence>` as it does through `show`. In development, a rune's `when` of an exit read in its body under a `<Presence>` is said, as the component's ward's is (`WARDIC_EXIT_WHEN_UNDER_PRESENCE`).
