---
"@wardic/solid": patch
---

`@wardic/solid/three`'s lists and presence, with the page's arguments.

- **`createWards(list, ...runes)`** makes a row's ward for each item, and **`stage.attach(rows, (row) => subject, options?)`**, the call a ward is attached by, gives each its Subject as the row is made: with `parent`, the row's Subject joins it and leaves once its exit has landed; without, a row that goes is hidden. A row's ward has its `stage()`. Before the attach the list has no rows.
- **`createPresence(ward, value)`** shows one value at a time on one ward: the last value's Subject leaves before the next one's enters. It returns the value on show, for the ward's Subject to follow: `stage.attach(ward, () => SHAPES[shown()], { parent })`. It takes a value, or `{ value, key }`: a value made again under its key is the same value, and nothing leaves. Call it before the ward is attached, on a ward with no `show` of its own, once: anything else is an error.
- A list's rows are attached once at a time, and again once their attach has ended. A row's ward that drags is one `createGrip(row)` takes.
- Neither needs a feature given to `createStage`: a scene with no list carries none of the lists' code.
- A list's rows are checked by the Subject each row is given, as a ward's runes are: a name a light doesn't take is an error on the `attach` line, on the rows.
