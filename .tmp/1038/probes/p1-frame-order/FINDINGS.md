# P1, frame order: findings

PROTOTYPE, throwaway (#1038 slice 0). `@effect/ui` at `Effect-TS/ui@9a74c82`, `effect@4.1.6`, Playwright's Chromium (headless, 800×600, about 60 Hz).

**Rerun:** from the probes directory, `node run.mjs p1-frame-order`. It prints the log and writes `result.json`. Types: `/home/bench/dev/wardic/node_modules/.bin/tsc -p p1-frame-order/tsconfig.json`, which passes. Four runs gave the same order.

**Setup** (`page.ts`):
- **The ward:** a headless `Ward` whose `subject` part carries a mount. At start the mount writes `opacity: 0.25`. It logs each `changes` value with the node's `textContent` and `data-label`, both read inside the handler.
- **Two ways of reading `changes`:** `Track` reads it in a forked fiber (`Effect.forkScoped`), and `TrackDirect` reads it in the mount body itself.
- **Three rAF loggers:**
  - A stand-in loop ("mine", for Wardic's Clock) takes the native `requestAnimationFrame` and registers *before* the app starts.
  - `window.requestAnimationFrame` is wrapped, so each of Effect UI's rAF callbacks logs `eui-raf-start`, `eui-raf-end` and a microtask after it.
  - A "late" loop registers just after Effect UI's first rAF request.
- **Every entry** carries `frame`, the number of stand-in callbacks so far, and `inside`, which is `mine`, `eui`, `late` or `-`.
- **`drive.mjs`** triggers one cause at a time.

## a. Is the DOM already patched when the mount's `changes` fires? Yes

For a click, a Command's result and a Subscription's message, the whole path runs in the causing task and its microtask checkpoint, before the next rAF. When `changes` delivers the new args, the element's text and attributes are already patched.

```
266.9 click  frame 13
267.2 update ClickedNext
267.9 changes label b  domText "b"  domAttr "b"  connected true
268.0 mutation text b
278.9 raf frame 14  seen "b"
```

A Command's result (`Command.make("Delay", …)` sleeps 30 ms, then returns a message):
```
448.1 click / 448.2 update ClickedCmd   frame 24
449.0 cmd-start                         frame 24 (same task, right after update)
479.4 cmd-end                           frame 25
479.8 update CompletedDelay
480.1 changes label c  domText "c"  domAttr "c"
480.2 raf frame 26  seen "c"
```

A Subscription (`Stream.tick("40 millis")`):
```
736.4 sub-emit / 736.5 update Ticked 1 / 737.0 changes t1 domText "t1" / 746.0 raf frame 42 seen "t1"
777.2 sub-emit / 777.3 update Ticked 2 / 777.7 changes t2 / 779.3 raf frame 44 seen "t2"
817.9 sub-emit / 818.0 update Ticked 3 / 818.5 changes t3 / 829.3 raf frame 47 seen "t3"
```

**Why** (paths under `packages/ui/src/`):
- `update` marks the instance dirty and wakes the tree (`internal/kernel.ts:741-744`, `800-804`).
- The flush is queued with `Promise.resolve().then` (`internal/executor.ts:20-25`, through `internal/runtime.ts:729-740`).
- The DOM is patched inline as the tree renders (`kernel.ts:1026-1049`). `host.commit` (`kernel.ts:906`) is the host's last step, not the DOM writes.
- A patched element attaches its mount after its attributes, children and props (`kernel.ts:1653-1724`, attached at `1714-1723`).
- A running mount's `update` publishes the new args inline (`internal/mountRun.ts:121-129`), and `publish` wakes a waiting reader at once (`internal/mountArgs.ts:41-61`).
- A Command starts when the outermost entry returns, right after `update`, and runs inline until its first wait (`internal/commandRun.ts:296-327`, `kernel.ts:649-686`, `internal/fork.ts:39-52`).

**Caveats:**
- "Patched" means the element's own attributes and children. In a keyed list, rows move only after every row is patched (see P3).
- Every consumer render re-renders every ward placed with a `view` closure (`kernel.ts:1544-1548`).
- Issuing or ending a Command re-renders the instance that issued it (`commandRun.ts:521-524`, `redraw` → `markDirty`).

## b. A Model change from `HtmlSubscription.onAnimationFrame`: partly in the same frame

- `update` runs inside Effect UI's rAF callback.
- The render, the DOM patch and the mount's `changes` run just after that callback returns, in the microtask checkpoint between rAF callbacks. That's still the same frame.
- A loop registered **before** Effect UI's runs first in every frame, so it sees the change **one frame later**. A loop registered after Effect UI's sees it in the same frame.

```
1028.9 raf             inside mine  time 1028.7  seen "t3"
1028.9 eui-raf-start   inside eui   time 1028.7
1029.0 update Framed 1 inside eui
1029.0 eui-raf-end
1029.2 changes f1 domText "f1" domAttr "f1"   inside -
1029.3 eui-raf-microtasks-after
1029.3 raf-late        inside late  time 1028.7  seen "f1"
1046.1 raf             inside mine  time 1045.4  seen "f1"   (next frame)
1046.1 eui-raf-start / 1046.1 update Framed 2 / 1046.4 changes f2 / 1046.4 raf-late seen "f2"
1062.7 raf             inside mine  seen "f2"
```

The order mine → eui → late held in every frame.

**Why:**
- The listener emits synchronously (`html/HtmlSubscription.ts:770-782`, `internal/subscriptionRun.ts:219-228`).
- The flush is still a microtask (`kernel.ts:800-804`).
- `AnimationFrames.listen` requests the next frame before calling its listener (`html/internal/documentServices.ts:96-108`), so the callbacks keep their registration order.

## c. Does a mount's body start before the first paint? Yes

```
57.1 script-start
65.2 parts a
66.1 mount-start subject  connected true         (Track)
66.4 mount-start subject3 connected true direct  (TrackDirect)
66.6 changes third                               (TrackDirect: inside the start)
66.8 script-end
67.0 raf frame 1 time 62.1  subject "a|0.25", subject3 "third|0.25"
69.0 changes a                                   (Track's forked reader: after frame 1)
79.2 paint first-paint startTime 72, first-contentful-paint startTime 72
```

A mount added later, by a click on "add":
```
1248.2 click/update ClickedAdd             frame 72
1248.5 mount-start subject2 (Track)
1248.6 mount-start subject4 (TrackDirect), changes fourth
1262.2 raf frame 73  subject2 "second|0.25"  subject4 "fourth|0.25"
1262.6 changes second                      (Track's forked reader, after frame 73)
```

**Why:**
- A new mount starts in the flush's `committed` callbacks, and runs inline until its first wait (`internal/mountRun.ts:83-92`, `145-163`; `internal/refs.ts:7-10`; `kernel.ts:907-911`).
- The page's first render ran synchronously inside `Layer.launch(BrowserHost.mount(…)).pipe(Effect.runFork)`.

**Caveats:**
- Frame 1's `time` (62.1) is the frame's start time. Its callback ran at 67.0, after the script task.
- **A `changes` reader in a forked fiber gets its first value after the first frame.** Read in the mount body itself, it gets it inside the mount's start.
- Chromium only.
