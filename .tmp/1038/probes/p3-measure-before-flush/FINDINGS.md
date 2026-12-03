# P3, measuring before the flush: findings

PROTOTYPE, throwaway (#1038 slice 0). `@effect/ui` at `Effect-TS/ui@9a74c82`, `effect@4.1.6`, Chromium.

**Rerun:** `node run.mjs p3-measure-before-flush`. Types: `tsc -p p3-measure-before-flush/tsconfig.json`, which passes. Three runs gave the same order, one of them with the `slowPhases` and `MessageLog` observers off (`HOOKS = false`).

**Setup:**
- **The list:** a keyed `h.ul` of 5 `Card` wards (headless), with props `{ id, index }`.
- **Two mounts per row,** each reading `changes` in its body:
  - the `subject` part (the `li`) carries `Track`, a normal mount;
  - the `inner` part (a `span`) carries `Early`, with `beforeCommit: true`.
- **Node lookup:** the mounts store their node in a module-level Map, so `parts` can read its own row's box.
- **A Subscription per Card:** `Subscription.make("pos", [id, index], …)`.
- **Four consumer actions:**
  - rotate (click: `a b c d e` → `e a b c d`);
  - reverse (keydown "r");
  - remove "c" (click);
  - insert "z" at the front (click).

  Each `update` also issues a `Measure` Command.
- **Observers:** `Renderer.slowPhases` (every budget 0) and a `MessageLog` are provided at the mount. The List's `update` and `view` spin for 0.3 ms, so the coarse clock reports them.
- **Reading the logs:** `dom` is the list in DOM order, as `id@top`, with rows 40 px tall.

**Rotate.** Every entry's `dom` up to `slow-flush` is the old `a@0 b@40 c@80 d@120 e@160`:
```
284.0 cap-pointerdown / 284.4 cap-click / 284.5 update / 284.9 slow-update, log-Update
285.5 cmd-start  286.1 slow-view List
286.6 subs-fn e 0  286.7 parts e own=160  287.0 early-changes e, track-changes e own=160
… a, b, c, d the same …
287.6 slow-flush            e@0 a@40 b@80 c@120 d@160
296.4 raf                   (new)
296.6 cmd-after-yield       (new)
297.0 sub-final e (old key)  297.8 sub-build e (new key)   (new)
```

**Remove c** (`d c b a e` → `d b a e`):
```
633.5 parts d own=0          d@0 c@40 b@80 a@120 e@160
633.8 log-MountEnded Card[c]
633.9 track-end c own=40 connected=true   d@0 c@40 b@80 a@120 e@160
633.9 early-end c                         d@0 c@40 b@80 a@120 e@160
634.1 subs-fn b / parts b own=40          d@0 b@40 a@80 e@120   ← already new (b was at 80)
634.2 track-changes b own=40              d@0 b@40 a@80 e@120
… a, e the same (new) …
```

**Insert z** (`d b a e` → `z d b a e`):
```
817.2 parts z own=none       d@0 b@40 a@80 e@120
817.3–817.6 parts/changes d, b, a, e   d@0 b@40 a@80 e@120   (old)
817.7 early-start z connected=true     z@0 d@40 b@80 a@120 e@160  (new)
817.8 track-start z                    z@0 d@40 …                 (new)
817.8 slow-flush
```

**Why: the order of the list diff** (`kernel.ts:1748-1855`):
1. Patch the prefix (`1757`).
2. Create or patch the middle (`1814-1817`).
3. **Remove** (`1819-1826`).
4. Patch the **suffix** (`1827-1832`).
5. Place and move nodes (`1833-1853`).

Patching a child that has a `view` renders it at once (`kernel.ts:1544-1548`).

## The candidates

1. **The ward's `parts`: partly.**
   - It sees the old DOM for a reorder and for an insert, but the new DOM for rows after a removed row. A new row has no node yet.
   - `parts` gets no node, so the probe used a Map that the ward's mount fills.
   - `parts` runs on every consumer render.
2. **A Subscription keyed on props: no.**
   - The `subscriptions` function runs synchronously in `applyProps` when props change, at the same point as `parts` (`kernel.ts:1500-1506` → `Component.ts:2548-2552` → `internal/subscriptionRun.ts:39-155`).
   - But the old key's finalizer and the new key's builder run in forked fibers after a yield (`fork.ts:39-52`; `subscriptionRun.ts:33-36`, `245-256`). Both landed after the flush and after the next rAF.
   - With no change of props there's no call at all: b kept index 2 through the reverse.
3. **`beforeCommit`: no.**
   - It applies only when a mount starts (`mountRun.ts:151-163`). Later renders go through `update`, which publishes inline (`mountRun.ts:121-129`), so `early-changes` fires with `track-changes`.
   - Its start goes into `tree.committing`, which runs after every render and patch, and before `host.commit` and the `committed` callbacks (`kernel.ts:888-896`, `906-911`). On the first mount all five `early-start` entries (74.0–74.4) came before every `track-start` (74.5 on), all with the new DOM.
   - Its body must need nothing (`Mount.ts:124-125`): `Effect.addFinalizer` with `beforeCommit: true` fails with TS2322.
4. **A Command from the consumer's `update`: yes, but only the consumer can issue it.**
   - `cmd-start` saw the old DOM in all four actions, since it runs right after `update` (`kernel.ts:687-698`, `649-686`).
   - After `Effect.yieldNow` it resumed after the next rAF.
   - The ward can't issue one: a consumer's Model change reaches it only as props, during the consumer's render. It gets no message, so it runs no `update` and no Command.
5. **A capture listener: yes,** for pointerdown, click and keydown, all with the old DOM. A ward can add one from its mount, but it covers only changes caused by input.
6. **The removed row's mount finalizer: yes.**
   - `track-end c connected=true own=40`, with the whole list old (`kernel.ts:1145-1149`; `mountRun.ts:130-139`).
   - That holds only until the finalizer's first wait.
   - The box already includes any attribute or text patches made earlier in the same flush. Moves and inserts come later.
7. **Other hooks:**
   - **`Renderer.slowPhases`** (an app-level Layer).
     - `onSlow` for `update` and `view` runs before the patch: the List's `slow-view` saw the old DOM. `onSlow` for the flush runs at its end, with the new DOM.
     - It reports only a phase over its budget, on `performance.now`'s clock (`effect/dist/internal/effect.js:2986-2987`), and Card views were reported only now and then (`kernel.ts:712-727`, `944-948`, `866/912`; `Renderer.ts:672-728`).
     - `Clock.monotonicTimeNanosUnsafe` is read at the start of every timed `update`, view and flush (`kernel.ts:713, 866, 945`). Not probed.
   - **`MessageLog`** (a public Reference, documented as a dev and test hook in `MessageLog.ts:1-11, 53-89`). `record` is synchronous:
     - `Update`: old DOM.
     - `PropsChanged` (`kernel.ts:1504`) and `SubscriptionStopped`: during the patch.
     - `MountEnded`: old DOM.
     - `MountStarted`: new DOM.
   - **`committed` and `committing`:** both run after the patch, and both are internal (`refs.ts:7-10`).
   - **The flush's scheduling:** the flush runs on the internal `CurrentExecutor` (`executor.ts:20-33`), not on the Effect Scheduler. A Scheduler the app provides only affects fibers (`BrowserHost.ts:620-627`).
   - **`forward`** (`View.ts:1877`): runs while the view is built, as `parts` does. It has no callback of its own.
   - **`$.viewTransition`:** holds the flush (`kernel.ts:881-885`) until `document.startViewTransition` calls back (`html/internal/dom.ts:787-809`). The browser captures the old DOM, but only the consumer can ask for it.
   - **A custom public `Host`** (`Renderer.ts:134-291`): it would see each DOM operation, but `BrowserHost.mount` always uses the internal DOM host. Not probed.

**Caveats:**
- Forked work landed after the next rAF in every action. That depends on HtmlScheduler's task timing (`postTask` at user-visible priority).
- `snap()` forces layout in every handler.
- Chromium only.
