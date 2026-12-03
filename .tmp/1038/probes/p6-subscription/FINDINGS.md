# P6: a Subscription for behaviours (Effect UI 9a74c82, effect 4.1.6)

Rerun:
- `node run.mjs p6-subscription` (output in `output-browser.txt` and `result.json`: 53 entries, no page errors);
- `bun p6-subscription/server.ts` (`output-server.txt`);
- `tsc -p p6-subscription/tsconfig.json` (`output-tsc.txt`). It exits 2 with 7 errors, all on lines marked `EXPECT ERROR` in `types.ts`; `components.ts`, `page.ts` and `server.ts` are clean.

**Setup:**
- `components.ts` defines the headless `Ward`:
  - Its part `subject` carries `Track({ label, pid: p.id("subject"), token: model.token })`. The mount registers its node in a `Registry` and needs `Registry` and `Tilt`.
  - `subscriptions` is `[Subscription.make("behaviours", [$.props.label, $.model.token], …)]`. Its Stream (`fromEffectDrain`) needs `Tilt` and `Registry`. It logs its start, adds a finalizer, forks a 100 ms ticker that logs the registered element, then runs `Effect.never`.
  - `init` makes the token (`t${++n}`).
- The consumer is `Component.provide(ConsumerNoDeps, [Tilt.layer, Registry.layer])`.
- The driver clicks rerender, swap-key, swap-tag, detach (no part applied), reattach and remove, 350 ms apart.

## a. Does the behaviours' requirement reach the consumer's type? Yes

Checked in `types.ts`, with a minimal `TiltWard` and `TiltConsumer`:
1. The ward's requirements are `Tilt`: `(37,14): error TS2322: Type 'string' is not assignable to type 'Tilt'.`
2. The consumer's requirements are `Tilt`: `(46,14): … to type 'Tilt'.`
3. Mounting without `Tilt` fails: `(51,86): error TS2345: Argument of type '<A, E>(effect: Effect<A, E, never>, options?: RunOptions | undefined) => Fiber<A, E>' is not assignable to parameter of type '(_: Effect<never, never, Tilt>) => Fiber<never, never>'. … Type 'Tilt' is not assignable to type 'never'.`
4. `Component.provide(TiltConsumer, Tilt.layer)` passes.
5. `BrowserHost.mount(TiltConsumer, {}, el).pipe(Layer.provide(Tilt.layer))` passes.
6. **`Component.provide(TiltWard, Tilt.layer)` is refused.** A headless component isn't `Mountable`: `(63,47): error TS2769: No overload matches this call. … Argument of type 'Headless<{}, never, { subject: Part<string, [], never>; }, Tilt, …>' is not assignable to parameter of type 'Any'. … missing the following properties from type 'Mountable<any, any, any, never>': view, layer, layerKeys, layerFailure, and 3 more.` See `Component.ts:1769-1770` and the provide overloads (`Mountable.Members`, e.g. `:5398`).
7. **A service a part's mount needs (`Gauge`) also shows up in the ward's requirements** (`(84,14) … 'Gauge'`) and in the consumer's (`(90,14) … 'Gauge'`).

`Scope`, which `addFinalizer` needs, appears in neither. It's a `Command.FrameworkService`.

## b. Does it run for as long as the ward lives? Yes

- **Start:** `ward-subscriptions-fn` 66.6 → `mount-start` 67.1 (`div#subject-k0`, connected) → `sub-start` 69.6, which already sees `div#subject-k0`. The mount forks inline (`mountRun.ts:91`, `fork.ts:49`). The Subscription forks through `Effect.andThen(Effect.yieldNow, …)` (`subscriptionRun.ts:245`, `fork.ts:50`).
- **While it lives:** it ticked continuously (n=1…22) through every step.
- **Removal:** `consumer-update` 2287.6 → `mount-end` 2287.9 (node still connected) → `sub-end` 2288.0. `Tilt` and `Registry` weren't released, because the consumer still lives.

## c. Does the mount restart on a new element while the Subscription keeps running? Yes

- **swap-key:** `mount-end div#subject-k0` → `mount-start div#subject-k1`.
- **swap-tag:** → `section#subject-section`.
- **detach:** `mount-end`, then the ticks show `"element":null`.
- **reattach:** `mount-start div#subject-k1`.
- **Through all of them:** one `sub-start`, no `sub-end` until removal, one `ward-init`, and the token `t1` every time.
- **A plain re-render:** no mount restart and no new `args`.

## d. Does it run on a server render? No

`server.ts` runs `HtmlServer.renderToHtml(Consumer, {})`:
- The HTML contains `<div id="subject-k0">div 0</div>`.
- The log is `tilt-build`, `registry-build`, `ward-init`, `registry-release`, `tilt-release`, `render-returned`, then nothing after 400 ms. There's no `ward-subscriptions-fn`, no `sub-start` and no mount.
- `subscriptionRun.ts:41-45` returns before calling `subscriptions` for a child on the server. See also `Subscription.ts:170`.

## e. What identity can the mount and the Subscription share? Partly

**What works:**
- They resolve the same service instances (`registry-1` and `tilt-1`). A part's mount runs in the ward instance's Scope (`Component.ts:1786-1788`).
- Both see the props: `p.props.label` in the mount's args, `$.props.label` in the deps.
- A Model token made in `init`: `parts: (p, model)` and `$.model` both see `t1`. The `Registry`, keyed by it, gave the Subscription the current element on every tick.

**What doesn't:**
- `p.id("subject")` (= `_1b_Consumer_1b_Ward_2j_w1_2l_-subject`) reaches only the mount. `$.id` fails: `(102,60): error TS2339: Property 'id' does not exist on type 'Current<{}, {}, QueryResults<QueryEntries<{}, {}>>>'` (`Component.ts:3636`).
- There's no service per ward instance (see a.6).

## Caveats

- The Layers were synchronous. The case where a Layer is still building wasn't tested.
- On first mount the element was registered before the behaviours started. That order comes from the scheduler (an inline fork against a yield), not from anything the API promises.
- A token made in an impure `init` comes from the server's Model after hydration, and from the saved Model after a history restore. That's inferred from AGENTS.md's *History restore*, not tested.
- A module-level `Map` would behave like the `Registry`, but wasn't run separately.
