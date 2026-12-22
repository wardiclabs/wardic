# Upgrade targets: Effect 4 and Solid 2

> **Status (2026-11-18): both halves are done.** `effect` and `@effect/vitest` are on `4.1.4`
> (§1). The Solid 2 build shipped as `@wardic/solid/unstable/v2` (ADR-0045), followed Solid 2 to
> `2.0.1` stable, and is `@wardic/solid`'s root since 2.0 (#566); §2 below is the intent it started
> from, kept as written. Since 2026-12-22 it's on `2.0.6` (#1163, the read:
> [`docs/research/solid-2-0-6-upgrade.md`](../research/solid-2-0-6-upgrade.md)).

Wardic will:

1. **Move off the Effect v4 beta onto the Effect 4 release-candidate line**, and follow it to
   4.0.0 stable. Done: 4.0.2, then 4.1.1, now 4.1.4 (§1).
2. **Ship a Solid 2 build of the Solid binding**, targeting the Solid 2.0 release candidates
   and then 2.0 stable.

## 1. Effect: `4.0.0-beta.71` → 4.x stable

> **Done (2026-09-28): `4.0.0-rc.117`**, in PR #20. What changed, the re-verified timing internals and the before/after
> numbers are in [`docs/research/effect-4-rc-upgrade.md`](../research/effect-4-rc-upgrade.md).
>
> **Done (2026-10-07): `4.0.2`**, the stable line (4.0.0 shipped on 2026-10-01), in #64. What
> changed, the timing internals re-read at 4.0.2 and the before/after numbers are in
> [`docs/research/effect-4-stable-upgrade.md`](../research/effect-4-stable-upgrade.md).
>
> **Done (2026-10-31): `4.1.1`**, in #460's first PR, with Solid `2.0.0-rc.20` and `1.9.18`. No
> code change; the read is [`docs/research/effect-4-1-upgrade.md`](../research/effect-4-1-upgrade.md).
>
> **Done (2026-11-12): `4.1.4`**, before 1.0.0, with Solid `2.0.0-rc.21`. The read is
> [`docs/research/effect-4-1-4-upgrade.md`](../research/effect-4-1-4-upgrade.md).
> Next: bump 4.x deliberately, one version at a time, re-checking with
> [the 4.0.2 doc's last section](../research/effect-4-stable-upgrade.md#re-checking-at-the-next-bump).

### Where we are

`effect` is pinned **exactly** at `4.1.4` in the root, in `@wardic/solid`'s dev dependencies and
in the examples, and `@effect/vitest` is pinned to the same exact version in the root. The
`@wardic/core`, `@wardic/dom`, `@wardic/test` and `@wardic/solid` peers take **`^4.1.4`**.

Effect is published from **`Effect-TS/effect`** (`packages/effect`; tag `effect@4.1.4` =
`289a53f7`, 4.1.1 was `bc492f09`, 4.0.2 `269a7c86`, rc.117 `14a3f140`), not from `effect-smol`. `.reference/effect`
(the local, uncommitted Effect source copy) is that repository at that commit; re-download it from
`https://codeload.github.com/Effect-TS/effect/tar.gz/<tag commit>` at the next bump.

### What the upgrades needed

**To rc.117 (PR #20):**

- **`Stream.fromEventListener`** no longer infers its element type from the target (rc.113,
  #7443), so `dom/src/probe.ts` names it at both call sites.
- **Vitest 3 → 5.** `@effect/vitest` rc.113+ requires `vitest >=5 <6`: the browser provider became
  `playwright()` from `@vitest/browser-playwright`, the root pins `vite` 6.4.2 (now a required
  peer), and `.vitest/` is gitignored.
- **Core's test tsconfig declares Node's types.** The Clock/microtask guard tests use host timers
  that vitest 3's types had been leaking in.

**To 4.0.2 (#64):**

- **`effect/unstable/*` is gone.** Reactivity's 19 imports moved to `effect/reactivity`, which
  joined `optimizeDeps.include` in the three browser configs.
- **`bench:core` runs a commit with its own `bun.lock` on its own dependencies,** so
  `--base <the commit before the bump>` measures across the upgrade instead of running the
  working tree's Effect on both sides.

### Constraints to keep

- **Pins.** The peers take a caret from the verified version (`^4.0.2`): an exact peer would fail
  a consumer's install on any later 4.x, or push them to a second copy of `effect`. The repo's own
  pins (the root, solid's dev dependency, the lab) stay exact, because Wardic's frame timing relies
  on Effect internals semver doesn't cover; CI, the guards and the bench then run on one known
  version, and each bump is a deliberate commit. `effect` and `@effect/vitest` move together, and
  `@effect/vitest`'s `vitest` peer range decides the vitest version.
- The observability convention (`wardic.*` spans, annotated debug logs) must survive unchanged.
- Wardic's frame timing relies on Effect internals (ADR-0017, ADR-0010's *Amendment (#13)*).
  Re-run their guard tests, the bench across the bump and the layout-lab check (see
  [the 4.0.2 research doc](../research/effect-4-stable-upgrade.md#re-checking-at-the-next-bump))
  on every bump.

## 2. Solid 2 build of `@wardic/solid`

### Where we are

`@wardic/solid` peers and devs `solid-js ^1.9.13`. The SolidStart example uses
`solid-js ^1.9.13`, `@solidjs/start ^1.3.2` and `@solidjs/router ^0.16.1`. Tests use
`@solidjs/testing-library ^0.8.10` and `vite-plugin-solid ^2.11.12`. The binding also depends
on `@solid-primitives/refs ^1.1.3`.

### Upstream, as of 2026-09-26

From the npm registry:

| Package | `latest` | Pre-release tag |
|---|---|---|
| `solid-js` | `1.9.15` (2026-08-17) | `next` = `2.0.0-rc.9` (2026-09-18); first RC `2.0.0-rc.0` (2026-08-12) |
| `@solidjs/testing-library` | `0.8.10` | `next` = `1.0.0-beta.3`, which peers **`solid-js >=2.0.0-0`** and **`@solidjs/web >=2.0.0-0`** |
| `vite-plugin-solid` | `2.11.14` (peers `solid-js ^1.7.2`) | `next` = `3.0.0-next.27` |
| `@solidjs/start` | `2.0.5` | |

The `@solidjs/testing-library@next` peer list suggests Solid 2 splits the web renderer
(today's `solid-js/web`) into a separate **`@solidjs/web`** package. That is an inference from
peer dependencies, not verified against Solid's docs.

### Where the upgrade will bite

The core/binding boundary (ADR-0004) keeps Solid confined to `@wardic/solid`. `@wardic/core`
and `@wardic/dom` (including the projection engine) import nothing from Solid. The binding
imports these Solid APIs across 11 files (`bridge.ts`, `directive.ts`, `layout.tsx`,
`presence.tsx`, `provider.tsx`, `reorder.tsx`, `sensors.ts`, `server.ts`, `use-wardic.tsx`,
`variants.ts`, `wardic.tsx`; the flush gate moved to `@wardic/dom` with #123):

- **Reactivity:** `createSignal`, `createMemo`, `createEffect`, `on`, `untrack`, `batch`, `from`
- **Lifecycle:** `onMount`, `onCleanup`
- **Context:** `createContext`, `useContext`
- **Components and props:** `splitProps`, `children`, `createUniqueId`, `Component`, `JSX`,
  `Accessor`, `Dynamic` (from `solid-js/web`)

Two places carry timing guarantees that must be re-proven under Solid 2, not just re-typed:

- **The flush gate's `batch`.** `@wardic/dom`'s `makeFlushGate` runs a frame's
  Starting-style switches inside the `batch` its binding hands it, before it commits
  (ADR-0031, ADR-0034), and `provider.tsx` hands it Solid's `batch()`. The switch and the
  first frame landing in one Refresh frame depends on that `batch` flushing synchronously.
  If Solid 2's doesn't, the provider passes one that does, for example
  `(apply) => { apply(); flush() }` (inferred, not researched): one argument, not the gate.
- **The keys the gate holds (ADR-0034).** Since #79 no frame goes through a signal: the
  gate commits every element. But the hook that tells an element which keys the gate holds
  sets a signal outside any `batch`, and assumes Solid has applied the element's `style`
  when the set returns, before the commit that follows. If Solid 2 defers updates, that
  assumption breaks the same way.

### Server rendering, from #41 (read at `solid-js` / `@solidjs/web` 2.0.0-rc.13, 2026-10-01)

ADR-0021's mechanisms carry over; their Solid 1.9 hooks don't:

- `onMount` is gone. `onSettled` runs after the owner and its async work settle, and does nothing on a server (`solid-js/dist/server.js:1828-1831`). The Hydration hold's switch (ADR-0021, decisions 6 and 8) moves there.
- `createEffect(compute, effect)` runs `compute` on a server; `createRenderEffect` runs both halves (`server.js:998-1061`). Runtime work belongs in the `effect` half.
- Every owner (a memo, an effect, `onSettled`, `createUniqueId`) and every element key draws from its parent owner's child counter (`allocateOwner` at `server.js:72-74`, `getNextContextId` at `:9-14`). `createComponent` is just `Comp(props)`. The lean server path (ADR-0021, decision 4) must create the same owners in the same order. Running each element's internals in one private owner keeps that to one.
- `ssrSource: "client"` marks a computation client-only (`server.js:999-1002`). Its read needs a `<Loading>` boundary.
- `isServer` comes from `@solidjs/web` (`server.js:4278`).
- Not looked up yet: Solid 2's hydration flag (Solid 1.9's is `sharedConfig.context`).
- Base values (#47, ADR-0022): the spine reads an element's Own value in its effect, at a key's first need. In Solid 2 that read belongs in the `effect` half, never `compute`, which runs on a server.

### Decisions still open

- **Packaging.** A separate package, a new major of `@wardic/solid`, or one package
  supporting both. This is not decided yet.
- **Which Solid version v0.1 ships against.**
- **Sequencing against the Effect upgrade.** Settled: Effect went first and is on 4.0.2 stable
  (§1), so the Solid 2 binding builds on a stable Effect.

### Not yet researched

- Solid 2's actual API changes: effect timing, `batch`, stores, context, the `@solidjs/web`
  split, SSR/hydration.
- Solid 2 support in `vite-plugin-solid@next`, `@solid-primitives/refs` and `@solidjs/router`.

## Sources

All registry facts were read on 2026-09-26 with `npm view <pkg> dist-tags`, `npm view <pkg> time`
and `npm view <pkg>@<tag> peerDependencies`. Codebase facts (pins, import sites) come from this
repo's `package.json` files and `packages/*/src` at the commit that adds this document.
§1 was updated on 2026-09-28 from the sources pinned in
[`docs/research/effect-4-rc-upgrade.md`](../research/effect-4-rc-upgrade.md), and on 2026-10-07
from those in [`docs/research/effect-4-stable-upgrade.md`](../research/effect-4-stable-upgrade.md).
