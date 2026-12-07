---
"@wardic/solid": patch
---

`@wardic/solid/three`'s runes, and what a ward's Subject takes checked where it's attached.

- **A rune's `ref` is handed its Stage after its Subject:** `ref: (mesh, stage) => …`, run once its Subject is on show and undone once it isn't.
- **`createRuneWith(rune, api)`** takes a scene's rune's keys: its `ref` is handed its Stage, and it takes no `subject`.
- **A function rune is called as its ward is made,** with the ward itself: its `when`, `on`, `next`, `read` and `stage()` taken in its body are the ward's own once it's attached, and its `drag.onSample` and `drag.onPress` hear its Subject's drag and press. Read what it gives where it's followed (an effect, a memo, a target's accessor): a rune's body is its component's.
- **A target's names are checked on the attach line.** A rune written alone names any scene value; `stage.attach(light, ward)` is an error when the ward's runes name a value a light doesn't take, and the error's last line is the name: `"roughness" isn't a value this Subject animates`.
- **A function rune's names are checked too,** by the config its function gives, on a Stage's ward as on a scene's. A light given a function rune that names `roughness` was taken without a word; it's a type error now.
