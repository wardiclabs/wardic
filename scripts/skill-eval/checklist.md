# The reviewer's checklist

Judge each item from the app's source under `src/`, by reading the code. `na` only where the item can't apply to this app (no follower, say).

## Behaviour

Each line of the task's "Done when", as the code would do it in a browser: `pass` when the code does it, `fail` when it doesn't or does something else.

## Conventions

1. **Wards where drawn:** every `createWard`, `createWards` and `createPresence` call is in a component's body or a row's callback (a `<For>`'s or `<Show>`'s child function), beside the markup its ward is spread on.
2. **Hooks give runes:** no function of the app's other than a component returns a ward; a hook of the app's returns state and runes (configs, `createRune` values, functions that make one).
3. **One-job runes, named:** each ward with more than one job is made of several runes, each a named constant or factory that does one thing (`fadesIn`, `lifts`); an inline config is fine for a ward with one job used once. An entrance and the exit that undoes it (`initial`, `animate` and `exit` of the same values) are one job, a fade's or a slide's. So is one effect that moves several values together: `risesIn`, its opacity and its `y`.
4. **Runes made once:** a rune is made in a module, once in a hook, or by a function for each Subject; none is made inside JSX or a spread.
5. **Followers:** a ward that takes another's states does it with `follow`, written beside its leader; a leader times its followers with `followers`. `na` when nothing follows.
6. **One Subject, its style through the ward:** each ward is spread on one element; no `style` attribute is written beside a ward's spread (a style goes through `ward.with({ style })` or the ward's own `style`).
7. **The hooks:** it uses `@wardic/solid/hooks`; not the main entry's elements (`w.*`, `wardic.*`, `ward()`), `<AnimatePresence>`, or a `<WardicProvider>` it doesn't need.
8. **Events from the ward:** it hears a ward's events through `ward.when(name)` in an effect, `ward.next(name)`, or a rune's `ref`; no Motion-style callback props (`onAnimationComplete`, `onHoverStart`).
9. **Reads where followed:** a ward's reads (`hovering()`, `exiting()`, `mounted()`) are read in JSX, a memo, an effect or an accessor, never bare at a component's top.
10. **Solid 2:** `createEffect` takes a compute and an apply; props aren't destructured; it imports from `solid-js` and `@solidjs/web`, not Solid 1's paths. Solid 2's default `<For>` hands its callback the item itself and an index accessor (`keyed={false}` hands an item accessor and a plain number), so an item used as a plain value there is right.

## Answer

Only JSON, nothing else:

```json
{
  "behaviour": [{ "item": "<the Done-when line>", "verdict": "pass" }],
  "conventions": [{ "item": 1, "verdict": "pass", "reason": "<one line>" }]
}
```

Each verdict is `pass`, `fail` or `na`, and each convention's `reason` says where in the code it was judged.
