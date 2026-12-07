---
"@wardic/solid": patch
---

`@wardic/solid/three`'s lists and presence, with the page's arguments.

- **`createWards(list, ...runes)`** makes a row's ward for each item, and **`stage.attachEach(rows, (row) => subject, options?)`** gives each its Subject as the row is made: with `parent`, the row's Subject joins it and leaves once its exit has landed; without, a row that goes is hidden. A row's ward has its `stage()`. Before the attach the list has no rows.
- **`createPresence(ward, value)`** shows one value at a time on one ward: the last value's Subject leaves before the next one's enters. It returns the value on show, for the ward's Subject to follow: `stage.attach(() => SHAPES[shown()], ward, { parent })`.
- Neither needs a feature given to `createStage`: a scene with no list carries none of the lists' code.
- A list's rows are checked by the Subject each row is given, as a ward's runes are: a name a light doesn't take is an error on the `attachEach` line.
