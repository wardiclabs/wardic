# P5: `Scene` acknowledgements (Effect UI 9a74c82, effect 4.1.6)

Rerun: `bun p5-scene-acks/main.ts` (output in `output.txt`; tsc clean).

**Setup** (`main.ts`):
- `Ward` is headless, with the part `subject` carrying `Track({ label })`.
- `ListWard` is headless, with the part `row(builder, id)` carrying `TrackRow({ id })`, applied to 3 `<li>`s.
- `Consumer` places both wards, with buttons `next` (label a→b) and `remove`.
- `ConsumerOwn` is the same plus its own `h.section.onMount(OwnMount())`.
- Each case runs under `Effect.scoped` (plus `TestHost.layer()` for a Play) and prints PASS or FAIL with `Cause.pretty`.

## Q1. Must a consumer's `Scene` acknowledge ward part mounts? No, and it can't assert on them

| Case | Steps | Result |
|---|---|---|
| S1 | make → `toHaveCount(3)` on `li` → click next → expect "b" → end | PASS |
| S4 | click remove (drops the unacknowledged ward mounts) → end | PASS |
| S2 | `expectMount(Track({label:"a"}))` | `Error: Scene.expectMount: no rendered mount matches Track({"label":"a"}); mounts: nothing` |
| S3 | `mounted(TrackRow)` | `Error: Scene.mounted: no rendered mount matches TrackRow; mounts: nothing` |
| S11 | HtmlScene, `expectMount(TrackRow({id:"r1"}))` | `Error: HtmlScene.expectMount: no rendered mount matches TrackRow({"id":"r1"}); mounts: OwnMount({})` |

The source:
- `src/testing/Scene.ts:375-377`: "Only the scene's component's mounts count: its elements', those in content it passes to a child's slots, and those of the parts it owns."
- `src/internal/scene.ts:347` tracks a part's mount only when `layer.owner.path === own`, and `own` is `"/Consumer"` (`:309`). See also `:296-300` and `:343`.
- `AGENTS.md:771`.

## Q2. Must the consumer's own mount be acknowledged? Yes

- S5, a click with no acknowledgement: `Error: Scene.click: earlier work isn't settled or acknowledged:` / `  - the mount OwnMount({}) on <section> started: end it with mounted, or acknowledge it running with expectMount`.
- S6, the end with no acknowledgement: `Error: Scene.make: the test ends with work not settled or acknowledged:` and the same line.
- S7 and S10, Scene and HtmlScene (`expectMount(OwnMount())` → clicks → end): PASS. The ward mounts were never named.
- **By contrast,** a `Scene` of the ward itself (S8) fails at the end with `… the mount Track({"label":"a"}) on <div> started: …`. With `expectMount` (S9) it passes.
- Docs: `AGENTS.md:998` and `Scene.ts:379-381`.

## Q3. Do unanswered mounts fail a `Play`? No, and the ward mounts are visible there

- P1, clicks → end with nothing answered: PASS.
- P2, `expectMount` of `Track` from a to b around a click: PASS.
- P3, `expectMount(TrackRow({id:"r2"}))`: PASS.
- P5, `mounted(Locator.text("r2"), TrackRow)`, `mounted(Track)` and `mounted(OwnMount)`: PASS.
- P4, `mounted(TrackRow)`: `Error: HtmlPlay.mounted: 3 live mounts match TrackRow; mounts: Track({"label":"a"}) at /ConsumerOwn/Ward[] on <div>, TrackRow({"id":"r1"}) at /ConsumerOwn/ListWard[] on <li>, TrackRow({"id":"r2"}) at /ConsumerOwn/ListWard[] on <li>, TrackRow({"id":"r3"}) at /ConsumerOwn/ListWard[] on <li>, OwnMount({}) at /ConsumerOwn on <section>`.
- Source: `src/testing/Play.ts:27-29`; `src/internal/play.ts:177-184`, where `findMount` filters by container only, not by owner; `AGENTS.md:1001`.

## Caveats

- Mount bodies never run in either kind of test.
- A ward placed inside slot content wasn't tested.
- `mounted` on a body that ends with `Component.noop` takes no result.
