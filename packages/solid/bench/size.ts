/// <reference types="node" />
/**
 * `bun run size [--base <ref>] [--head <ref>]` (#511, decision Q10): what an app ships for Wardic.
 *
 * - **The apps:** each Solid binding's plain app, one Complete element (`wardic.div` under a
 *   `WardicProvider`), and the same inside `<AnimatePresence>`; one Slim element (`w.div`) alone, the
 *   Slim element's base, and with each Feature (#511); a Wardic instance's of `domAnimation` (#516); one whose values follow a scroll (#240). And a multi-route app (#548): a shell giving
 *   `domAnimation`, a plain page, a page that drags and one that lays out, each an entry as
 *   SolidStart's routes are, measured as what the plain page loads, so a Feature that reaches a page
 *   that never uses it fails the gate. An app the base can't build, its API new, is reported as new and not gated.
 *   And the Foldkit binding's (#795, ADR-0071 decision 38): `f-plain`, Foldkit alone with one `h.div`
 *   and an opacity style, and `f-slim`, one `w.div` fading in under `w.Provider()` on a Handle with no
 *   Features, the binding's Slim app, with a budget of its own. And a three.js scene's, on
 *   `@wardic/solid/three` (#885, ADR-0073 *Amendment (#885)* Q12; the Stage API rethink's Q35), each with a
 *   budget of its own: `t2-three`, three.js alone with a mesh drawn; `t2-attach`, a `createStage` scene and
 *   one `createWard` attached to its mesh; `t2-features` (PR 5), a Stage given `stageDrag` and
 *   `stageBatches`, a ward dragging and a Batch of meshes; and `t2-attach-features`, a Stage given
 *   `stageDrag`, a ward dragging by its grip, a list's rows joining the scene, and a presence.
 * - **Each side is built as an app ships it** (`sides.ts`): a Vite app build, production mode,
 *   minified, tree-shaken, for the browsers an app ships to by default (`APP_TARGET`, #525); Solid 1
 *   through vite-plugin-solid, Solid 2 through the repo's `solid2({ dev: false })`, Foldkit as plain
 *   TypeScript, its bare imports (`foldkit`, `effect`) the binding's own. Not Vite's lib
 *   mode, as `bench:solid`'s pages are: for an ES library Vite keeps the whitespace, for bundlers
 *   downstream, and the Slim element's app read 122.5 KB gzipped where an app ships 103.9 (#518).
 * - **Reported:** each app's minified, gzip (level 9) and brotli bytes, head against base, and the
 *   head's minified bytes split by package through its source map.
 * - **Gate:** an app fails when its gzip grows more than 1% over the base's, and the Slim element's
 *   base apps when they pass their budgets (`BUDGETS`). The apps on the main entry's `w.<tag>`, the hooks'
 *   utility, are held by budgets of their own alone (`W_TAG_BUDGETS`, probe: behaviour-runes), and so are the apps
 *   that make both engines' wards (`BOTH_ENGINES_BUDGETS`, #1124's PR 4, Q15 and Q54). An app that names source files it must not ship
 *   (`notBundled`, #972) fails when the head's holds a byte of one. Sizes are deterministic, so no reps and no
 *   quiet host: it runs in seconds. Exits 1 when an app fails.
 *
 * Run it for any change to a package's `src` (`docs/agents/effect-first.md`'s *Checks*). CI runs it
 * too (#654, `ci.yml`'s `size` job): a PR against its base branch, a push to `main` against the push before.
 */
import { execSync } from "node:child_process"
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { brotliCompressSync, gzipSync } from "node:zlib"
import { build } from "vite"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import { constUndefined } from "effect/Function"
import * as Iter from "effect/Iterable"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { APP_TARGET, type Binding, BINDINGS, commitOf, depsOf, PACKAGES, REPO, sideResolver, sourcesInto } from "./sides.ts"

/** An app fails when its gzip passes this ratio of the base's. */
const GATE = 1.01

/**
 * The Slim element's base apps' budgets (#511, decision 10), in gzipped KB: an app fails past its own,
 * whatever its base, so changes each under the gate can't add up. Each is the app's size as it ships,
 * with 0.5 KB of room, and each #518 PR lowers them to its own result (#518, Q8): 103.9 and 132.3 when
 * the apps were first built as they ship, where lib mode had read 122.5 and 158.6. Solid 2's 123.9 once its
 * client builds dropped the server render's code (#518), and 102.8 and 122.9 with the Frame loop's
 * metrics an app's to give, 99.0 and 119.1 with Wardic's own fan-out, 97.4 and 117.3 with the `scroll` Feature.
 * Solid 2's raised 0.1 KB for #663 (a spring leg's velocities read when asked for: a third fewer bytes a
 * frame), whose second loop, chosen per run, is what keeps every engine's default path as it was.
 * #746 found `main` past both, at 100.0 and 121.5, with nothing in CI running this (#654), Solid 2's 1.4 KB
 * of it its rc.21 compiler's (ADR-0067, *Amendment (#746)*). Each of its PRs sets them to its own result
 * with the same room: 100.2 and 121.6 once its pure marks dropped the dead code, 99.1 and 120.5 with
 * development's diagnostics and errors left out of a production build, 98.0 and 119.3 with a layout node's
 * code the `layout` Feature's, 96.1 and 117.5 with Wardic's spans an app's to give, 95.4 and 116.7 with
 * the Frame loop's burst and dom's runner holding their fibers themselves, 94.6 and 116.0 with the Imperative
 * track `imperative.ts`'s, 94.5 and 115.9 with a Batch member's hold all `member-hold.ts`'s. #672's
 * PR 2 raised them by what it measured (Q23): 95.2 and 116.5, the Environment's three ports' plumbing and
 * the helpers out of the spine (ADR-0067, *Note (#672)*). #566 raised Solid 2's to 118.0 for Solid 2.0.1, whose own
 * code grew 1.5 KB in every app that makes a ward (ADR-0067, *Note (#566)*). The Foldkit binding's Slim app,
 * `f-slim`, holds 196.3 from its first number, 195.8, with the same room (#795, ADR-0071 decision 38): a budget
 * on the first number, no target, which is a follow-up's with what the Handle ships that a Slim element doesn't.
 * #882 raised it to 196.5 by what it measured, as #672's Q23 did: the Imperative track's two ports into core
 * (ADR-0073, *Amendment (#882)*), which Foldkit's Slim app ships and Solid's don't. #896 raised it to 196.8 by
 * what it measured, 0.3: a target's own transition and its Transition end on that track (ADR-0061,
 * *Amendment (#896)*), core's 0.7 KB of it minified. `t2-stage` and `t2-features` carry the same 0.7 within
 * their room. #951 raised it, `t2-stage`'s and `t2-features`' to 197.0, 243.9 and 251.5 by what it
 * measured, 0.2, 0.3 and 0.3: a call a later one takes a key from mid-flight ending without landing, a run
 * taking its keys back, and a Batch's `onTaken` (ADR-0061, *Amendment (#951)*), core's 0.4–0.7 KB of it
 * minified; Solid's slim apps, whose spine it doesn't touch, as they were. #968 raised `t2-stage`'s and
 * `t2-features`' to 244.2 and 251.9 by what it measured, 0.3 and 0.4: a key Wardic can't write refused as its
 * leg starts, `@wardic/three`'s 0.7 KB of it minified and `@wardic/object`'s 0.5; the Slim apps, which
 * don't reach either, as they were. #970 raised `f-slim`'s, `t2-stage`'s and `t2-features`' to 197.1, 244.3
 * and 252.0 by what it measured, 0.1 each (88, 125 and 65 B): a Transition end's keys read at the call, and
 * one that can't be set by the landing reported (ADR-0061, *Amendment (#970)*), core's 0.2 KB of it minified;
 * Solid's slim apps, which ship no Imperative track, as they were. #973 raised them to 197.3, 244.5 and 252.2
 * by what it measured, 0.2 each (211, 216 and 196 B): every Subject's keys read before a call takes any, so
 * a call refused at the call takes nothing (ADR-0061, *Amendment (#973)*), core's 0.5 KB of it minified;
 * Solid's slim apps as they were. #969 raised all five, `s1-slim`'s, `s2-slim`'s, `f-slim`'s, `t2-stage`'s
 * and `t2-features`', to 95.5, 118.3, 197.6, 244.7 and 252.4 by what it measured, 0.3, 0.3, 0.3, 0.2 and
 * 0.2 (236, 247, 249, 218 and 248 B): one element's failure in the Flush gate its own, and tried again at
 * its next flush (ADR-0033, *Amendment (#969)*), core's 0.7 KB of it minified in every app, since every
 * app has the gate. #979's group A raised `t2-stage`'s and `t2-features`' to 244.8 and 252.6 by what it
 * measured, 0.1 and 0.2 (137 and 186 B): a raycast, a render or an exit's landing that throws on a Stage
 * reported, the frame's writes run on (ADR-0073, *Amendment (#979, group A)*), `@wardic/three`'s 0.3 KB of it
 * minified; the other apps as they were. #977 raised them to 245.3 and 253.0 by what it measured, 0.5 and 0.4
 * (485 and 426 B): one Batch member's failure its own, its run reporting it and going on, and a call finished
 * before its `onComplete` runs (ADR-0069 and ADR-0061, *Amendment (#977)*), core's 1.2 KB of it minified. The
 * page's Batch apps grew alike (457–541 B), within the 1% gate; `f-slim`, which has no Batch, by 58 B, inside its
 * budget. #979's group C raised `f-slim`'s, `t2-stage`'s and `t2-features`' to 197.7, 245.4 and 253.1 by what it
 * measured, 0.1 each (79, 161 and 176 B): a function Segment's callback, and its cancel, that throws reported,
 * and each Subject's `delay` worked out, a mixed call's Batch parts run, before any plain Subject takes a key
 * (ADR-0061, *Amendment (#979, group C)*); the apps with no Imperative track not at all. #979's group F
 * raised `s1-slim`'s, `s2-slim`'s, `f-slim`'s, `t2-stage`'s and `t2-features`' to 96.1, 118.9, 198.3, 246.1
 * and 253.6 by what it measured, 0.5–0.7 each (628, 637, 587, 619 and 472 B; `t2-stage`'s 0.7, as 619 B took
 * it 2 B past 246.0): a dynamic variant that throws
 * its element's alone, its last target kept, reported once by name, and an exit left without (ADR-0007,
 * *Amendment (#979, group F)*), core's 1.4–1.6 KB of it minified in every app with a ward, the bindings'
 * 0.1–0.2 and Effect's 0.1; every other such app grew alike (552–753 B), within the 1% gate, and the Batch
 * apps not at all.
 * #979's group D raised all five, to 96.2, 119.0, 198.6, 246.2 and 253.8, by what it measured, 0.1–0.3 each
 * (170, 117, 343, 141 and 213 B): a Live value's failure its own, its run going on past an Atom over it or under it that throws,
 * a Frame loop hook's and a gate output's each caught (ADR-0043, *Amendment (#979, group D)*), core's 0.4–0.9
 * KB of it minified in every app, since every app has the loop and the gate.
 * #979's group E raised `s1-slim`'s, `s2-slim`'s, `f-slim`'s and `t2-features`' to 96.3, 119.1, 198.7 and 253.9
 * by what it measured, 0.1 each (94, 95, 142 and 64 B): an app's code on the projection's step its node's own, and
 * one Measured pairs request's failure its own (ADR-0027, *Amendment (#979, group E)*). The layout apps grew the
 * most (379–479 B), within the 1% gate, and `t2-stage` 49 B, within its budget.
 * #979's group G raised `f-slim`'s, `t2-stage`'s and `t2-features`' to 198.8, 246.4 and 254.1 by what it
 * measured, 0.1, 0.2 and 0.2 (119, 163 and 214 B): a watch's handler with no `onDefect` reported on its own
 * context, a scroll reader's and a pointer value's dependents their own, and a scene Batch's gestures read
 * as they start and reported (ADR-0055, *Amendment (#979, group G)*). Solid's slim apps as they were, and
 * every app within the 1% gate.
 * #979's group H raised all five, to 96.5, 119.3, 199.0, 246.5 and 254.3, by what it measured (172, 178, 175,
 * 110 and 199 B): a `delayChildren` function's throw its child's, Animation controls refusing a call before
 * any element changes, and a Timeline value's make that throws reported (ADR-0074, *Amendment (#979, group
 * H)*), core's 0.3–0.4 KB of it minified in every app with a ward; every other such app grew alike (112–182
 * B), Solid 1's Batch app 41, within the 1% gate, and Solid 2's Batch and the reorder Batch apps not at all.
 * #979's group I raised `f-slim`'s to 199.1 by what it measured, 62 B: a callback that throws at each call
 * reported once a run, a watch's `onDefect` and an element's gesture callbacks among them (ADR-0074,
 * *Amendment (#979, group I)*); the other four within their budgets (35, 0, 29 and 24 B), every app within
 * the 1% gate.
 * #887 raised `s1-slim`'s, `s2-slim`'s and `f-slim`'s to 96.7, 119.5 and 199.3 by what it measured, 187, 180
 * and 267 B (451, 451 and 574 B minified): the DOM's own transform key, an element's own depth, its table, its
 * read ahead of the renderer's walk and its Default transition's, and a number on a length in `style` routed
 * (ADR-0073, *Amendment (#887)*), in every app with a Wardic element; `t2-stage` and `t2-features` as they were
 * (1 and −1 B), every app within the 1% gate.
 * #975 raised `f-slim`'s to 199.4 by what it measured, 16 B gzip, though 7 B fewer minified: a function Segment's
 * second part read as its value when it's one (ADR-0061, *Amendment (#975)*), core's; the other apps as they were
 * (0, 0, 0 and −22 B).
 * #997 raised `f-slim`'s to 199.6 by what it measured, 203 B gzip (396 B minified): a Foldkit element's start
 * that throws released, settled and reported wherever it runs, and its Mount's one finalizer counting it out
 * (ADR-0074, *Amendment (#997)*), Foldkit's; the other apps as they were, to the byte.
 * #1004 raised `f-slim`'s to 199.7 by what it measured, 110 B gzip (249 B minified): a server's Appear rule holding
 * a transform key already at its target in every stop (ADR-0044, *Amendment (#1004)*), dom's, which Foldkit's client
 * ships with its walk (#850); the other apps 8 B minified, between −11 and +13 B gzip.
 * #1018 raised `f-slim`'s and `t2-stage`'s to 199.8 and 246.6 by what they measured, 16 and 6 B gzip (85 and 1 B
 * minified): a server's Appear rule kicking a key at its target that its transition gives a velocity, with the
 * spine's check of one moved into `RetargetLegs` for both to read (ADR-0044, *Amendment (#1018)*), each just over;
 * the other apps 1 B minified, between −20 and +19 B gzip as the code moved.
 * #1026 raised all five, to 97.1, 119.8, 200.2, 247.0 and 254.7, by what it measured, 0.3–0.4 each (375, 335,
 * 395, 404 and 397 B; `t2-stage`'s 0.4, as 404 B took it 21 B past 246.9): a run made in a long task taking
 * none of the task's time from before it was on the page, the Frame loop told a late frame where its
 * Environment says (`Clock.LateFrames`, ADR-0027's loop), core's 0.6–0.7 KB of it minified in every app,
 * since every app has the loop; every other app grew alike, within the 1% gate.
 * #895 raised all five, to 97.2, 120.0, 200.4, 247.2 and 254.9, by what it measured over #1026, 0.1–0.2 each
 * (149, 134, 195, 190 and 185 B; `s2-slim`'s and `t2-stage`'s 0.2, as their 134 and 190 B took them 14 and 7 B
 * past 119.9 and 247.1): a moving animation's per-frame records gone, its tween's and its blends' Frames
 * rewritten in place, a Blend leg's last two frames kept in two records of its own, and the Flush gate's lists
 * kept (ADR-0030, *Amendment (#895)*), core's 0.3–0.4 KB of it minified in every app, since every app has the
 * loop and the gate; every other app grew alike, within the 1% gate.
 * #1030 raised four, to 97.7, 120.4, 200.8 and 255.0, by what they measured, 0.1–0.5 each (426, 431, 360 and
 * 115 B): a moving DOM element's frames make no patch, each element projected by a projector of its own that
 * the DOM's Renderer carries, and each transform function's text is made once (ADR-0034, *Amendment
 * (#1030)*), dom's 0.6 KB of it minified and core's 0.2 in the page's apps; `t2-stage`'s 71 B, core's alone
 * (a Stage's gate has no projector), stayed within 247.2. Every other app grew alike, within the 1% gate.
 * #1031 raised all five, to 97.8, 120.5, 200.9, 247.4 and 255.2, by what they measured, 112–162 B each (124, 112,
 * 139, 120 and 162 B; 236–268 B minified): the tween's Frame a class of its own, a blend's record made with its
 * keys, the keyframes step's record, Frame and time kept as its run's, and Playback handing a run the frame's own
 * dt at speed 1 (ADR-0030, *Amendment (#1031)*), core's 0.2 KB of it minified in every app.
 * #1036 raised all five, to 98.2, 120.9, 201.3, 247.7 and 255.6, by what they measured, 381–453 B each (446, 453,
 * 410, 381 and 394 B): a blend machine's pairs of numbers that core's number blend takes, computed in its own loop,
 * and the registry's check that says which those are (ADR-0030, *Amendment (#1036)*), core's 1.0 KB of it minified
 * in every app.
 * #955 raised three, to 201.5, 247.9 and 255.7, by what they measured, 106–137 B each (137, 137 and 106 B): the
 * Playback controls' `ended`, a promise of any end with whether it landed (ADR-0061, *Amendment (#955)*), in the
 * apps that bundle the imperative `animate`. `s1-slim` and `s2-slim` don't, and were 0 B.
 * #972 lowered `t2-stage`'s and `t2-features`' to 247.5 and 255.3, by what they measured, 409 and 380 B gzip less:
 * `@wardic/object`'s `makeWith` builds on no default Environment, so plain objects' (`OBJECTS`: its renderer and
 * gate, `ObjectRenderer.ts`, and its own-value read), which `layer`'s default had kept, is gone from three's apps,
 * `@wardic/object`'s 1.3 and 1.4 KB of them minified. Their `notBundled` keeps `ObjectRenderer.ts` out.
 * #1042 raised three, `s1-slim`'s, `s2-slim`'s and `t2-features`', to 98.3, 121.0 and 255.5, by what they measured,
 * 109, 73 and 149 B gzip (248, 170 and 378 B minified): a drag's end saying how it ended (`endedBy`), a cancel's with
 * no velocity, a release its mapping can't place kept a release, and the end info the bindings tell (ADR-0019,
 * *Amendment (#1042)*), core's and dom's. `f-slim` and `t2-stage` grew 88 and 57 B, within theirs.
 * #1028's PR 2 raised all five, to 98.5, 121.1, 201.7, 248.3 and 256.3, by what they measured over #1042's, 98.41,
 * 121.07, 201.62, 248.26 and 256.22: a Batch's members and its Playheads keep the late-frame rule each, an owing
 * pass beside its start pass, and the Frame loop's reader of its ticks (ADR-0027, *Amendment (#1028)*), core's
 * 0.2–0.4 KB of it minified in every app and 2.0–2.2 KB in the apps with a Batch, three's two among them. Every
 * app within the 1% gate, `s1-batch` at it (84.3 → 85.1).
 * #1048 raised all five, to 98.6, 121.2, 201.8, 248.4 and 256.4, by what they measured, 98.53, 121.19, 201.71,
 * 248.33 and 256.31: the line a run waits past for its first frame allows for the frames' interval, which the
 * Frame loop times once a tick (ADR-0027, *Amendment (#1048)*), core's 0.1–0.4 KB of it minified in every app.
 * Every app within the 1% gate, at +0.0% to +0.1%.
 * #1050 raised `s1-slim`'s and `s2-slim`'s, to 98.7 and 121.3, by what they measured, 98.63 and 121.26: a frame a
 * long task held is told by its gap, the median of the last five (ADR-0027, *Amendment (#1050)*), core's 0.2–0.4 KB of
 * it minified in the apps with no Batch; in those with one, `madeAt`'s removal from a Batch's members makes up for it.
 * The other three hold, and every app is within the 1% gate, at −0.1% to +0.1%.
 * #1046 raised `f-slim`'s, to 201.9, by what it measured, 201.80: a velocity reads a change over the time it took
 * through a late frame (ADR-0027, *Amendment (#1046)*), core's 0.2 KB of it minified in the apps that reach
 * `velocity` (`s1-scroll`, `s2-scroll` and `f-slim`). The other four hold, and every app is within the 1% gate, at
 * +0.0% to +0.1%.
 * #1002 raised `s2-slim`'s, to 121.4, by what it measured, 121.32 (59 B gzip over `main`'s 121.26): the six transform
 * keys only the DOM draws moved from core's table to dom's (ADR-0073, *Amendment (#1002)*), 0.1 KB of core's
 * minified code out and 0.2 KB of dom's in, its table's six and the twins they run as, in every app with a Wardic
 * element. One twin for all of them saved 6 B and kept the same budget over. The other four hold, `s1-slim` by 4 B,
 * and every app is within the 1% gate, at +0.0% to +0.1%.
 * #1085 raised `s1-slim`'s, `s2-slim`'s and `f-slim`'s, to 99.5, 122.2 and 202.7, by what they measured, 99.50,
 * 122.14 and 202.67 (823, 837 and 845 B gzip over `main`'s): two filter lists blend function by function, as CSS
 * blends them (ADR-0035, *Amendment (#1085)*), dom's 2.0–2.1 KB of it minified in every app with the DOM's Key
 * rules, which all three were at the budget of. `t2-stage` and `t2-features`, which carry none, hold, and every app
 * is within the 1% gate, at +0.0% to +0.9%.
 * #1086 raised all five, to 99.9, 122.5, 203.1, 248.6 and 256.7, by what they measured, 99.82, 122.46, 203.04,
 * 248.60 and 256.60 (218–364 B gzip over #1085's): a string value's numbers blend in their own units, and the DOM
 * reads a colour's name inside one (ADR-0026, *Amendment (#1086)*), core's 0.4 KB of it minified in every app with
 * a Wardic element and dom's 0.2 in those with the DOM's. culori's bytes don't change: the names were in already.
 * Every app is within the 1% gate, at +0.1% to +0.3%.
 * #1086's second commit raised all five, to 100.1, 122.7, 203.2, 248.8 and 256.8, by what they measured, 100.02,
 * 122.63, 203.19, 248.72 and 256.72 (351–637 B gzip over #1085's): a zero written with no unit takes the start's
 * unit where the Environment names it (ADR-0026, *Amendment (#1086)*, decision 4), core's 0.3 KB more of it
 * minified in every app with a Wardic element and dom's 0.2 in those with the DOM's. Every app is within the 1%
 * gate, at +0.1% to +0.6%.
 * Its third raised `s1-slim`'s, `s2-slim`'s and `f-slim`'s, to 100.2, 122.8 and 203.4, by what they measured,
 * 100.13, 122.72 and 203.30 (351–732 B gzip over #1085's): a target short of a shadow's lengths takes 0px for them
 * (ADR-0026, *Amendment (#1086)*), dom's 0.25 KB more of it minified in every app with the DOM's Key rules.
 * `t2-stage` and `t2-features`, which carry none, hold. Every app is within the 1% gate, at +0.1% to +0.7%.
 * #1086's `calc()`, a PR of its own so each stays within the gate, raised `s1-slim`'s, `s2-slim`'s, `f-slim`'s and
 * `t2-features`', to 100.4, 123.0, 203.6 and 256.9, by what they measured, 100.33, 123.00, 203.60 and 256.85
 * (80–303 B gzip over #1086's first PR): two CSS units of one type blend as a `calc()` (ADR-0026, *Amendment
 * (#1086)*, decision 5), core's 0.27 KB of it minified in every app with a Wardic element and dom's 0.29 in those
 * with the DOM's. `t2-stage` holds, at 248.80.
 * #1092 raised `s1-slim`'s, `s2-slim`'s and `f-slim`'s, to 100.6, 123.3 and 203.8, by what they measured, 100.51,
 * 123.23 and 203.78 (0.18, 0.23 and 0.18 KB gzip over `main`'s 100.33, 123.00 and 203.60): registering the colour
 * spaces has every registry on the page forget, and a `var()` that resolves to a wide-gamut colour tells its leg's
 * `UnreadColor` (ADR-0067, *Amendment (#1092)*), dom's 0.4 KB of it minified in every app with a Wardic element and
 * solid's 0.1, development's word's stub. culori's bytes don't change: no colour space reaches the base.
 * `t2-stage` and `t2-features`, whose 0.8 KB of dom doesn't reach it, hold, and every app is within the 1% gate, at
 * +0.0% to +0.2%.
 * #1101 raised `t2-features`' to 257.0, by what it measured, 256.91 (62 B gzip over `main`'s 256.85): a Batch member
 * turned while it moves owes its first steps, unless the change lands every key it turns at once (ADR-0027,
 * *Amendment (#1101)*), core's 72–111 B of it minified in every app with a Batch. The others hold, and every app is
 * within the 1% gate, at +0.0% to +0.1%.
 * #1126 raised `f-slim`'s to 203.93, by what it measured to two places (156 B gzip over `main`'s 208,667 B, to
 * 208,823; the owner's 0.2 KB an app, its grill's Q11): a focus a key makes visible told again, its keys heard while
 * a focus that doesn't show is on the element, dom's 0.35 KB of it minified in every app with a Wardic element. The
 * others hold, and every app is within the 1% gate, at +0.0% to +0.2%.
 * #1128 (the owner's word at its size check, past the grill's 0.2 KB an app, Q5) raised `f-slim`'s, `t2-stage`'s and
 * `t2-features`' to 204.33, 249.12 and 257.29, by what they measured to two places (404, 325 and 378 B gzip over
 * `main`'s 208,823, 254,769 and 263,080 B, to 209,227, 255,094 and 263,458): a ward mounting on a Subject takes over
 * the animations from code under way on it, with the keys each still draws, and one played again after the mount
 * runs through it (ADR-0061, *Amendment (#1128)*), core's 1.0–1.1 KB of it minified in the apps with an
 * Imperative animation. The others grow at most 73 B and hold, and every app is within the 1% gate, at +0.0% to +0.2%.
 * #1152 (the owner's word at its size check, past the grill's 0.2 KB an app, Q4) raised `s1-slim`'s, `s2-slim`'s,
 * `f-slim`'s, `t2-stage`'s and `t2-features`' to 100.66, 123.33, 204.55, 249.37 and 257.46, by what they measured to
 * two places (87, 52, 222, 255 and 178 B gzip over `main`'s, to 103,070, 126,284, 209,449, 255,349 and 263,636 B): a
 * Ward off its Subject handing its values back by key, and the animations under way through it, which end where they
 * are at an exit (ADR-0061, *Amendment (#1152)*). The others grow at most 126 B and hold, within the 1% gate.
 * `@wardic/three/solid`'s
 * base app, `t2-stage`, holds 298.8 from its first number, 298.3, with the same room (#885, ADR-0073
 * *Amendment (#885)* Q12): 163.5 over three.js alone (`t2-three`), 98.6 KB of its minified bytes `@wardic/dom`'s, the DOM's ward that `ward` reaches (#927).
 * #885's PR 2 raised it to 298.9 by what it measured: a Scene object's code is a side only `createSceneObject`
 * brings, and what's left on every Stage ward's path (its branches for a side, and taking back a Subject
 * given again mid-exit) took the app 0.1 past its first number's room. #885's PR 3 raised it to 300.2 by
 * what it measured, 1.3: variants passing down a scene's graph, which every Stage ward follows, `@wardic/solid`'s
 * 3.7 KB of it minified and `@wardic/three`'s 0.5. The page's apps carry none of it. #885's PR 4 raised it
 * to 301.9 by what it measured, 1.7: drag in 3D, which every Stage brings, `@wardic/three`'s `ThreeDrag` 3.6 KB
 * of it minified and the Stage ward's 0.7; core's drag recognizer was in already, through the DOM ward (#927).
 * #885's PR 5 made drag and a scene's Batches a Stage's features, opt-in (`stageDrag`, `stageBatches`): a Stage
 * that gives neither carries neither, so `t2-stage` came back down to 300.4, its budget lowered to 300.5. Their
 * cost is `t2-features`', a Stage giving both and using them, with a budget of its own: its first number,
 * 316.1, with the same room. 22.7 KB of its minified bytes more are `@wardic/dom`'s, the page's Batch, which
 * `createBatch` reaches as `ward` reaches the DOM's ward (#927).
 * #927 gave a scene its own hooks: `@wardic/three/solid`'s `ward`, `createBatch` and sensors are `@wardic/solid`'s
 * Stage halves alone, which both apps now import. `t2-stage` fell to 243.1 and `t2-features` to 250.8, with
 * `@wardic/dom` 0.7 KB of either's minified bytes and culori none; their budgets were lowered to those, with the
 * same room. `@wardic/solid`'s own `ward` on a mesh still carries the page's ward, as a page with both pays anyway.
 */
// The probe's branch (behaviour-runes, 2026-12-02, the owner's word): `s1-slim`, `f-slim`, `t2-stage` and `t2-features`
// raised to their sizes then with the same room, 0.2 to 0.3 KB over the budgets above them: what the branch's changes to
// dom and core, which every binding ships, cost them, measured against the merge base before the scopes round. Main
// merged in after (2026-12-02): each also carries main's own raise for its core and dom (#1028, #1048, #1050, #1046,
// #1002), 0.4 KB on `s1-slim`, `s2-slim` and `f-slim`, 0.9 on `t2-stage` and `t2-features`. `s2-slim` raised again
// with the `w.<tag>` apps for the coded diagnostics (solid-next, 2026-12-03, the owner's word): see W_TAG_BUDGETS.
// Main merged in again (2026-12-05), a PR at a time so each push to the branch stays within the 1% gate, each raising
// these by what they grew, to the nearest 0.1 KB, so each keeps its room: #1085's filter lists `s1-slim`, `s2-slim`
// and `f-slim` by 0.8, 0.9 and 0.9 (main's own raise 0.8), their warning a coded diagnostic 47 B gzip more than
// main's plain one on `s1-batch`, at +0.98% the nearest app to the gate. #1086's three commits (#1088), a string
// value's numbers in their own units, a bare zero and a shadow's missing lengths, all five by 0.6, 0.6, 0.6, 0.3 and
// 0.4, `t2-features`' rounded up past what it measured, which its 2 B of room left it under (main's own 0.7, 0.6,
// 0.7, 0.4 and 0.4), `s1-batch` the nearest app to the gate at +0.70%. #1086's `calc()` (#1089) all five by 0.3,
// 0.2, 0.3, 0.1 and 0.1, `f-slim`'s rounded up past what it measured (main's own 0.2, 0.2, 0.2, none and 0.1),
// `s1-colors` the nearest app to the gate at +0.33%. Main merged in again (2026-12-06) with #1092's fix (#1093), every
// registry forgetting as the colour spaces register and a `var()`'s wide-gamut colour told: `s1-slim`, `s2-slim` and
// `f-slim` by 0.2 each, what they grew to two places, 0.19, 0.18 and 0.20 (main's own 0.2, 0.3 and 0.2); `t2-stage`
// and `t2-features` hold. `s2-routes` the nearest app to the gate at +0.3%.
// The Stage round (solid-next, 2026-12-05, the owner's word at its check-in): `t2-stage` and `t2-features` raised by
// what they grew over the round's base (20fcad9a), 8.7 and 7.1 KB, so each keeps its room: the members every Stage
// carries now (Q19), `stage.createWard` and its hooks' ward and runes 4.7 of it, the rest `createFrameEffect`,
// `animate` and `member`, which a scene that uses none still carries. The members' own apps, `t2-members` and
// `t2-members-features` (Q18), at their sizes with `t2-stage`'s room, rounded up: 257.9 and 262.3 as they ship.
// `s2-slim` by what it grew over `origin/solid-next` with #1092 in (576315c2), 0.3 to the nearest 0.1, 0.26: the
// shared reads hearing a Stage's ward by its lifecycle, as the `w.<tag>` apps' (W_TAG_BUDGETS).
// #1098 (solid-next, 2026-12-06, the owner's word in its grill): `s2-slim` and the four Stage apps by what each grew
// over `origin/solid-next` (2456b7dc), to the nearest 0.1 KB, 0.18 and 0.12 to 0.17 to two places: a function rune's
// ward's `next`, `each` and `hold`, taken in its rune's body, hearing the ward it's part of, which every hooks ward
// carries. `h2-ward` the nearest app to the gate at +0.2%. #1099 (the owner's word in its grill), each by what it grew
// over #1098's fix, to the nearest 0.1 KB: `s2-slim` by 0.1, 0.13 to two places, a ward taken late telling its own
// exits; the four Stage apps hold, at 0.01 each. `ward.on` (the callback-form grill, the owner's word, Q26), each by what
// it grew over #1099's fix, to the nearest 0.1 KB: `s2-slim` by 0.6, the four Stage apps by 0.6 to 0.7, 0.58 and 0.62 to
// 0.74 to two places: `on` on every ward, a Stage's and a Scene object's, a list's and a presence's, each call under an
// owner Wardic keeps, never ended while it runs, its failures reported; and a ward's `when` refusing its exits, a
// server's too, the misuse's line in every build. #1106 (the owner's word in its grill), each by what it grew over
// `origin/solid-next` (80c62d63), to the nearest 0.1 KB: `s1-slim`, `s2-slim` and `f-slim` by 0.2, 0.3 and 0.2, 0.21,
// 0.29 and 0.19 to two places; the four Stage apps by 0.1, 0.03 to 0.08, `t2-stage`'s 0.03 rounded up past the 0.02 it
// had left: a hook ward's ask starting its load, and a colour the page can't read yet told from any end, read off the
// page too, and held while `colors` loads. #1107 (the owner's word in its grill, Q14), each by what it grew over
// `origin/solid-next` (2d6ac645), to the nearest 0.1 KB: `s1-slim` and `f-slim` by 0.2 and 0.3, 0.24 and 0.25 to two
// places; the four Stage apps by 0.2 to 0.3, 0.18 to 0.26: a key's Discrete pair told to the binding's teller in
// development, core marking the pair and passing a teller on when one is given; `s2-slim` holds. #1108 (the owner's
// word in its grill, Q10), each by what it grew over `origin/solid-next` (f55998dc), to the nearest 0.1 KB: `s1-slim`,
// `s2-slim` and `f-slim` by 0.3, 0.5 and 0.4, 0.32, 0.47 and 0.38 to two places; the four Stage apps by 0.4 to 0.5,
// 0.41 to 0.48: a leave's Positional keys held under reduced motion, the spine holding a leave's snaps as it holds a
// Transition end, a hook ward's and its followers' word that they're leaving, and a presence's exit landing them last.
// #1110 (the owner's word in its grill, Q17), each by what it grew over `origin/solid-next` (cf75f4f9), to the nearest
// 0.1 KB: `s1-slim`, `s2-slim` and `f-slim` by 0.2, 0.6 and 0.2, 0.15, 0.61 and 0.23 to two places; the four Stage apps
// by 0.2 to 0.3, 0.23 to 0.29: a sixth gesture layer, focus within, in core's resolution, the page's ward watching it,
// and Solid 2's `focusing` options and focus events. #1111 (the owner's word in its grill, Q14), each by what it grew
// over `origin/solid-next` (2d90047e), to the nearest 0.1 KB: `s1-slim`, `s2-slim` and `f-slim` by 0.2, 0.2 and 0.3,
// 0.24, 0.22 and 0.34 to two places; the four Stage apps hold, 0.11 to 0.16 smaller: a page's `noscript`, which a
// hydrating ward reads to render its Starting style behind the page's switch (dom's `forNoscript`), and Foldkit's
// view in every render. Wards first on a Stage (the Stage API rethink, the owner's word at its size check), each by
// what it grew over `origin/solid-next` (49c25f9d), to the nearest 0.1 KB: the four Stage apps by 0.1, 0.2, 0.1 and
// 0.1, 0.15, 0.19, 0.13 and 0.15 to two places, `t2-stage`'s and `t2-members-features`' 0.15 taken as the tenth below,
// which held each: a Stage's ward taking a lifecycle made before it, and core's Frame effects placed by when they were
// made. No other app grew. Merged with #1107 to #1111 (291ebe97), each of the four is #1111's budget and that growth.
// A scene wards first (the rethink's step 8, Q35): `t2-attach` and `t2-attach-features` take the members' apps' place,
// `t2-members` and `t2-members-features` gone with their budgets (260.0 and 264.5), each at its size as it ships on
// `@wardic/three`'s runtime alone, 260.3 and 265.4, with `t2-stage`'s room, 0.1. `@wardic/three/solid` gone (the
// rethink's step 7): `t2-stage`, its ward under a `<WardicStage>`, goes with it and its budget (260.2), `t2-attach`
// the base app in its place; `t2-features` is the same scene on `@wardic/solid/three`, its ward attached. Each at its
// size as it ships with the same room: `t2-attach` and `t2-attach-features` lowered to 260.0 and 265.0, 0.4 and 0.5
// smaller (259.9 and 264.9) with the Scene object's side out of every Stage ward's path and the members out of the
// hooks' Stage module; `t2-features` 266.5 (266.4), where it was 266.8. Core's runes (#1124's PR 2, the owner's word
// at its size check), each by what it grew over `origin/solid-next` (cacad0cb), to the nearest 0.1 KB, rounded up
// where it had no room left: `s2-slim` by 0.9, `t2-attach`, `t2-features` and `t2-attach-features` by 0.5, 0.5 and
// 0.5 (0.4, 0.5 and 0.4 to one place): core's `Rune`, whose rules the hooks'
// join reads, with the DOM's words beside them, and `Rune.withApi`, whose refusals hold in every build, which a config
// scope's rune carries (the scene apps reach no config scope). #1124's 3b (the owner's word at its size check, Q39),
// each by what it grew over 3a (ecb0d17a), to the nearest 0.1 KB: `s2-slim` by 0.2, the scene apps by 0.1: the DOM's
// words' gesture and layout callbacks, joined as given, and Solid 2's reactivity's `memo` and `signal`, which core's
// variant node takes. 3b's review fixes (the owner's word, Q43), each to the next 0.1 KB above its size: `s2-slim` by
// 0.3, the scene apps by 0.5, 0.4 and 0.4: Solid 2's variant node run on core's, and a leader's `followers` read by
// core, Solid's copies gone (core +4.6, solid -3.8 KB minified). #1126 (the owner's word at its size check, past the
// grill's 0.2 KB, Q9), raised to its size to two places, `f-slim` to 206.28 (211,229 B), 209 B gzip over
// `origin/solid-next` (fd37f2c8): a focus a key makes visible told again, its keys heard while a focus that doesn't
// show is on the element. #1128 (the owner's word at its size check, past the grill's 0.2 KB, Q5), raised to its size
// to two places, `f-slim` to 206.61 (211,566 B), 337 B gzip over `origin/solid-next` (381d5419): a Ward mounting on a
// Subject takes over the animations from code under way on it, with the keys each still draws, and one played again
// after the mount runs through it. #1152 (its grill's 0.2 KB an app, Q4), raised to their sizes to two places,
// `s1-slim` to 102.43 (104,885 B), `f-slim` to 206.79 (211,751 B) and `t2-attach-features` to 266.05 (272,434 B),
// 81, 185 and 167 B gzip over `origin/solid-next` (d2e35ca2): a Ward off its Subject handing its values back by key,
// and the animations under way through it, which end where they are at an exit (Q14). #1153 (the owner's word at its
// size check, past the grill's 0.2 KB an app, Q4), raised to their sizes to two places, `s1-slim` to 102.62 (105,081 B),
// `f-slim` to 207.1 (212,065 B), `t2-features` to 267.57 (273,986 B) and `t2-attach-features` to 266.27 (272,655 B),
// 196, 314, 194 and 221 B gzip over `origin/solid-next` (40674104): a Ward mounting takes the keys its Environment
// can't read back from what earlier animations and Wards left, in every app with a Ward (Q9, Q10). #1163 (the owner's
// word, its Q7), raised to their sizes to two places, `s2-slim` to 145.48 (148,970 B), `t2-attach` to 261.57
// (267,842 B), `t2-features` to 268.07 (274,503 B) and `t2-attach-features` to 266.74 (273,141 B): Solid 2.0.6's own
// code, 437, 328, 353 and 325 B gzip over 2.0.1's, and the binding's fix for it, 115, 158, 164 and 161 B. #1129 (the
// owner's word at its size check, past the grill's 0.2 KB an app, Q12), raised to their sizes to two places, rounded up,
// `t2-attach` to 261.63 (267,903 B), `t2-features` to 268.14 (274,572 B) and `t2-attach-features` to 266.84 (273,237 B):
// `origin/solid-next` (81b14749) was 55, 51 and 37 B over #1163's budgets already, its review commit (24ee30ff) after
// them, and #1129 adds 0, 17 and 58 B gzip, core's drag ends made when asked for and `Ward.rewatch`; #1166 adds none.
// #1172 (the owner's word at its size check), raised to its size to two places, rounded up, `f-slim` to 207.8
// (212,779 B), 714 B gzip over `origin/solid-next` (cdb3c6d5): dom's input across shadow roots, every gesture's.
const BUDGETS: Readonly<Record<string, number>> = {
  "s1-slim": 102.62,
  "s2-slim": 145.48,
  "f-slim": 207.8,
  "t2-attach": 261.63,
  "t2-features": 268.14,
  "t2-attach-features": 266.84,
}

/**
 * The apps on the main entry's `w.<tag>` (probe: behaviour-runes, the size grill's Q11 and Q15): it's the hooks'
 * utility (the gap grill's Q27), so each ships the hooks' ward, by design, and grew 10 to 19% over `main`'s. Each
 * is held to its size as it ships after the grill's trims (Q10 and Q13), with 0.5 KB of room, in place of the 1%
 * gate against its base, which `main`'s would fail. `s2-slim`'s, in {@link BUDGETS}, was raised from 121.0 the
 * same way: 136.3 as it ships. The 1% gate stays for every app that uses neither `w.<tag>` nor the hooks, which
 * Q10's `HOOKS_SOURCES` guards. The scopes round raised each, `s2-slim`'s too, once at its end (2026-12-02, the
 * owner's word), to its size then with the same room: 1.2 to 1.6 KB over the sizes they were set at. About 1.0
 * is the config scope's (half on every hooks ward, half `w.<tag>`'s read of its `isValidProp`), 0.1 to 0.2 the
 * layout group's, 0.2 to 0.3 `<WardicProvider>` as a utility over `createWardicScope`, and the rest the colour
 * fix's and the page settings'. Main merged in after (2026-12-02): each also carries main's raise of `s2-slim`
 * for its core and dom, 0.4 KB, as {@link BUDGETS} do; main's growth took 0.3 to 0.5 KB of every app's room.
 * The coded diagnostics (solid-next, steps 1 and 2 of the skill grill's order) raised each, `s2-slim`'s too, once
 * after step 2 (2026-12-03, the owner's word), to its size then with the same room: 0.5 to 0.9 KB gzip over
 * `origin/solid-next`, 1.8 to 2.8 KB minified. About 0.8 KB minified is the reporting every code needs (core's
 * `Diagnostic` and `Report`, Solid's `diagnostics.ts`), the rest the codes at their sites and the fixes core's and
 * dom's messages carry, which have no `DEV` to drop them. The provider's page fix was moved under Solid's `DEV`
 * first, as `messages.ts`'s are: 0.16 KB minified.
 * Main merged in again (2026-12-05), a PR at a time, each raising these by what they grew, to the nearest 0.1 KB,
 * as {@link BUDGETS} do: #1085's filter lists 0.8 to 1.0 KB, #1086's three commits (#1088) 0.6 to 0.7, its
 * `calc()` (#1089) 0.2 to 0.3. #1092's fix (#1093, 2026-12-06), every registry forgetting as the colour spaces
 * register and a `var()`'s wide-gamut colour told, 0.1 to 0.4, what each grew to two places, 0.13 to 0.42.
 * The Stage round (solid-next, 2026-12-05, the owner's word at its check-in), each by what it grew over
 * `origin/solid-next` with #1092 in (576315c2), to the nearest 0.1 KB, so each keeps its room: 0.2 to 0.3,
 * 0.24 to 0.31 to two places. It's the shared reads hearing a Stage's ward by the lifecycle it keeps
 * (`LIFECYCLE`, `lifecycleOf`), which every hooks ward's reads carry. #1098 (solid-next, 2026-12-06, the owner's
 * word in its grill), each by what it grew over `origin/solid-next` (2456b7dc), to the nearest 0.1 KB: 0.1 to 0.2,
 * 0.11 to 0.23 to two places, `s2-colors`' and `s2-scroll`'s 0.15 rounded up, a function rune's ward's members
 * taken in its rune's body hearing its finished ward. #1099 (the owner's word in its grill), each by what it grew
 * over #1098's fix, to the nearest 0.1 KB: 0.1 for all nine, 0.08 to 0.14 to two places, a ward taken late
 * telling its own exits. `ward.on` (the callback-form grill, the owner's word), each by what it grew over #1099's
 * fix, to the nearest 0.1 KB: 0.6 to 0.7, 0.58 to 0.68 to two places. #1106 (the owner's word in its grill),
 * each by what it grew over `origin/solid-next` (80c62d63), to the nearest 0.1 KB: 0.2 to 0.3, 0.16 to 0.29 to
 * two places, a colour the page can't read yet told from any end and held while `colors` loads. #1107 (the owner's
 * word in its grill, Q14), each by what it grew over `origin/solid-next` (2d6ac645), to the nearest 0.1 KB: 0.2 to
 * 0.3 for all nine, 0.21 to 0.29 to two places. A key's Discrete pair told to the
 * binding's teller in development, core marking the pair and passing a teller on when one is given. #1108 (the
 * owner's word in its grill, Q10), each by what it grew over `origin/solid-next` (f55998dc), to the nearest 0.1 KB:
 * 0.3 to 0.5 for all nine, 0.33 to 0.50 to two places: a leave's Positional keys held under reduced motion. #1110
 * (the owner's word in its grill, Q17), each by what it grew over `origin/solid-next` (cf75f4f9), to the nearest
 * 0.1 KB: 0.5 to 0.7 for all nine, 0.53 to 0.72 to two places: focus within's layer, watch, reads and events. #1109
 * (the owner's word in its grill, Q13), by what each grew over `origin/solid-next` (59a52207), to the nearest 0.1
 * KB, rounded up where it had no room left: `s2-colors` and `s2-routes` by 0.1, 0.10 and 0.03 to two places: a
 * presence's `inert`, a leaving row's or value's element made inert and given back. #1111 (the owner's word in its
 * grill, Q14), each by what it grew over `origin/solid-next` (2d90047e), to the nearest 0.1 KB: 0.2 to 0.3 for all
 * nine, 0.18 to 0.31 to two places: a page's `noscript`, which a hydrating ward reads to render its Starting style
 * behind the page's switch. #1124's PR 2 (the owner's word at its size check), each by what it grew over
 * `origin/solid-next` (cacad0cb), to the nearest 0.1 KB, rounded up where it had no room left: 0.8 to 1.0 for all
 * nine, `s2-scroll` by 0.9: core's runes, whose rules the hooks' join reads, the DOM's words, and `Rune.withApi`,
 * whose refusals hold in every build, which a config scope's rune carries. #1124's 3b (the owner's word at its size
 * check, Q39), each by what it grew over 3a (ecb0d17a), to the nearest 0.1 KB, rounded up where it had no room left:
 * 0.1 for eight of the nine, `s2-drag` having room: the DOM's words' gesture and layout callbacks, joined as given, and Solid 2's reactivity's `memo`
 * and `signal`, which core's variant node takes. 3b's review fixes (the owner's word, Q43), each to the next 0.1 KB
 * above its size: 0.3 to 0.4 for all nine: Solid 2's variant node run on core's, and a leader's `followers` read by
 * core, Solid's copies gone (core +4.6, solid -3.8 KB minified).
 * #1124's PR 4 (the owner's word at its size study, Q54), after its size work (Q50: each engine's half of the hooks'
 * glue with the makers of its wards, `WARD_VIEW` pure, a drag site's work with a function rune or a grip, and
 * `OwnerScope`'s close trimmed), each still over to the next 0.1 KB above its size as it ships: `s2-drag`,
 * `s2-dom-animation`, `s2-dom-max`, `s2-reorder` and `s2-routes` by 0.3, 0.2, 0.7, 1.4 and 0.2 (157.16, 152.19,
 * 187.05, 194.93 and 158.39 to two places): what PR 4 adds to every `w.<tag>` app over 3b's (`OwnerScope`'s close of
 * many, Q46; a drag's quiet start and its feeds' watches, passes 5 and 6; the hooks' glue core's ward and `DomWard`
 * need), less what Q50 took off. The other four hold, Q50 bringing them back under (`s2-colors` 149.19, `s2-layout`
 * 167.87, `s2-hover` 150.11, `s2-scroll` 153.30), with `s2-slim` in {@link BUDGETS} (144.64).
 */
// #1124's PR 4, the tenth speed pass (Q81): a variant node working its name and its orchestration out at a Retarget with
// its `animate` read once and nothing made, 19 B gzip on `s2-routes` (162,206 B), raised to its size to two places,
// inside the owner's allowance for the passes (Q79: 158.5).
// #1126: a focus a key makes visible told again, its keys heard while a focus that doesn't show is on an element or
// inside it, 157 to 199 B gzip on `s2-drag`, `s2-dom-animation`, `s2-dom-max`, `s2-reorder` and `s2-routes`: each raised
// to its size to two places, inside the owner's allowance of 0.2 KB an app (its grill, Q9).
// #1128: a key taken before a spine's first Retarget noted at it, 31 to 85 B gzip on `s2-drag`, `s2-dom-animation`,
// `s2-dom-max`, `s2-reorder` and `s2-routes`: each raised to its size to two places, inside the owner's allowance of
// 0.2 KB an app (its grill, Q5).
// #1152: a Ward off its Subject handing its values back by key, and the animations under way through it, which end
// where they are at an exit (Q14), 38 to 102 B gzip on `s2-drag`, `s2-dom-animation`, `s2-dom-max` and `s2-routes`:
// each raised to its size to two places, inside the owner's allowance of 0.2 KB an app (its grill, Q4).
// #1153: a Ward mounting takes the keys its Environment can't read back from what earlier animations and Wards left, 153
// to 240 B gzip on `s2-hover`, `s2-drag`, `s2-dom-animation`, `s2-dom-max`, `s2-reorder` and `s2-routes`: each raised to
// its size to two places by the owner's word, past the grill's 0.2 KB an app (Q4).
// #1163: Solid 2.0.6's own code, 415 to 596 B gzip over 2.0.1's, and the binding's fix for it, 91 to 138 B, on every
// one: each raised to its size to two places by the owner's word (its Q7).
// #1129: the hooks' drag controls, a grip carrying its row's, 61 B gzip on `s2-dom-max` (192,732 B) and 1,052 B on
// `s2-reorder` (201,875 B), whose `<Reorder.Grip>` ships them, over `origin/solid-next` (81b14749), itself 57 and 37 B
// over #1163's budgets: each raised to its size to two places, rounded up, by the owner's word, past the grill's 0.2 KB
// an app (Q12). #1166 adds none to either.
// #1167: the projection's walks through the composed tree, each walk keeping its own `parentElement` read so a page
// with no shadow root pays nothing (its Q12), 323, 283 and 270 B gzip on `s2-layout` (173,006 B), `s2-dom-max`
// (193,015 B) and `s2-reorder` (202,145 B), the budgeted apps with the `layout` Feature: each raised to its size to two
// places, rounded up, by the owner's word.
// #1172: dom's walks and feeds across shadow roots (a feed listening in its targets' shadow roots, a key's element read
// as the ward reads it, the composed tree's steps for input and scroll, the shadow-including tree's for Presence), 612
// to 787 B gzip on the apps with gestures, 152 B on `s2-scroll` and 56 B on `s2-layout`, over `origin/solid-next`
// (cdb3c6d5): each raised to its size to two places, rounded up, by the owner's word.
const W_TAG_BUDGETS: Readonly<Record<string, number>> = {
  "s2-colors": 150.1,
  "s2-layout": 169.01,
  "s2-hover": 151.85,
  "s2-drag": 158.82,
  "s2-dom-animation": 153.93,
  "s2-dom-max": 189.22,
  "s2-scroll": 154.25,
  "s2-reorder": 198.07,
  "s2-routes": 160.18,
}

/**
 * The apps that make both engines' wards by design (#1124's PR 4, Q15): a `makeWard` given `elements`
 * (`h2-ward-elements`), its `w.<tag>` elements' wards `wardWith`'s and its `createWard`'s core's, and a Wardic
 * instance's (`s2-instance`, `s2-instance-ward`), the same. Each carries both engines, 12.8% over its size on
 * `origin/solid-next` (cacad0cb), which ran one, and the owner accepted that (Q54): each is held to its size as it
 * ships after PR 4's size work (Q50), to the next 0.1 KB above it (172.58, 172.79 and 172.88 to two places), in place
 * of the 1% gate against its base, as the `w.<tag>` apps are (Q15).
 */
// #1124's PR 4, Q59, Q60 and Q63: a ward asking by the keys its runes give, and reading what its first need decides on
// where its attach is tracked, 164 to 213 B gzip; raised by the owner's word (172.79, 172.99 and 173.06 to two places,
// the budgets set for Q59's first cut, 157 to 207 B, kept).
// #1124's PR 4, Q65 (b), Q67, Q69 and Q70: a ward's `exit` worked out as it leaves, one given as a function leading its
// followers from its first need, and a presence's leave reading it where a watch tracks it, 62 to 101 B gzip once
// trimmed (Q68's wait for a presence's leave, which Q70 dropped, and a variant node's own orchestration made for every
// node that leads, 230 B minified off each app with one): each set to its size to two places, under the owner's
// ceilings of 173.0, 173.2 and 173.3 (Q69).
// #1124's PR 4, Q61 and Q69: a hooks ward's `viewport` read where its attach is tracked, 15 to 17 B gzip: each set to
// its size again, under the same ceilings.
// The review of #1124's PR 4, Q75 and Q76: a ward's press tab stop following its look, given and taken off where its
// watch tracks it, 200 to 220 B gzip: raised by the owner's word to their sizes (Q76).
// #1124's PR 4, the ninth speed pass (Q78, Q79): a ward's first need taking the start its binding drew, 39 and 41 B
// gzip on `s2-instance` and `s2-instance-ward` (177,389 and 177,494 B), raised to their sizes to two places, inside the
// owner's allowance of 0.1 KB over each budget for the pass (Q79: 173.13, 173.3, 173.4 and `s2-routes`' 158.5).
// The storefront's /layout/browse (owner, 2026-12-14): a ward a leaving row or presence value takes inside it left drawn,
// 73, 56 and 41 B gzip: raised by the owner's word (Q85) to above their sizes, inside the same allowance.
// The storefront's /transitions/waiting (owner, 2026-12-15): createWards' row read in flight only as it's made, so a
// held update takes it out as it lands, 44, 15 and 27 B gzip: raised by the owner's word (Q88) to above their sizes,
// inside the same allowance, `s2-instance` at its ceiling.
// #1145: a leave that starts before the layout lands ends its `layoutId` twins all the same, the same minified bytes
// in another order, 2 B gzip on `s2-instance` (177,460 B): raised by the owner's word past its ceiling to 173.31.
// #1126: a focus a key makes visible told again, 156, 154 and 193 B gzip: each raised to its size to two places, inside
// the owner's allowance of 0.2 KB an app (its grill, Q9).
// #1128: a key taken before a spine's first Retarget noted at it, 64, 63 and 56 B gzip: each raised to its size to two
// places, inside the owner's allowance of 0.2 KB an app (its grill, Q5).
// #1152: a Ward off its Subject handing its values back by key, and the animations under way through it, which end
// where they are at an exit (Q14), 39, 52 and 67 B gzip: each raised to its size to two places, inside the owner's
// allowance of 0.2 KB an app (its grill, Q4).
// #1153: a Ward mounting takes the keys its Environment can't read back from what earlier animations and Wards left, 252,
// 225 and 150 B gzip: each raised to its size to two places by the owner's word, past the grill's 0.2 KB an app (Q4).
// #1163: Solid 2.0.6's own code, 418, 369 and 441 B gzip over 2.0.1's, and the binding's fix for it, 113, 125 and
// 116 B: each raised to its size to two places by the owner's word (its Q7).
// #1172: dom's walks and feeds across shadow roots, 612, 649 and 669 B gzip over `origin/solid-next` (cdb3c6d5): each
// raised to its size to two places, rounded up, by the owner's word (178,567, 178,713 and 178,864 B).
const BOTH_ENGINES_BUDGETS: Readonly<Record<string, number>> = {
  "h2-ward-elements": 174.39,
  "s2-instance": 174.53,
  "s2-instance-ward": 174.68,
}

/** Every app's budget: the Slim element's base apps', the `w.<tag>` apps' and those of both engines. */
const EVERY_BUDGET: Readonly<Record<string, number>> = { ...BUDGETS, ...W_TAG_BUDGETS, ...BOTH_ENGINES_BUDGETS }

/** The apps held by their budget alone, not by the 1% gate against their base (the size grill's Q15). */
const BUDGET_GATED: ReadonlySet<string> = new Set(["s2-slim", ...Object.keys(W_TAG_BUDGETS), ...Object.keys(BOTH_ENGINES_BUDGETS)])

const OUT = join(REPO, ".tmp/size-gate")

const arg = (name: string, fallback: string): string => {
  const at = process.argv.indexOf(`--${name}`)
  if (at === -1 || at + 1 >= process.argv.length) return fallback
  return process.argv[at + 1]!
}

interface App {
  readonly name: string
  readonly binding: Binding
  readonly source: string
  /**
   * A multi-route app's pages (#548), each its own file and its own entry, as SolidStart's routes are,
   * which `source` loads with `import()`. Its size is what its first page loads: `source`, that page,
   * and every chunk they import statically, so a Feature only another page uses shows when it reaches
   * them.
   */
  readonly pages?: ReadonlyArray<string>
  /**
   * Source files the app must not ship, each by its path in the repo (`packages/object/src/…`): it fails when
   * what its first page loads holds any byte of one. For code the app's imports reach but never call.
   */
  readonly notBundled?: ReadonlyArray<string>
}

const plain = (render: string): string => `import { render } from "${render}"
render(() => <div style={{ opacity: 1 }}>hi</div>, document.body)
`

const complete = (render: string, entry: string, presence: boolean): string => {
  let element = `<wardic.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>hi</wardic.div>`
  let imports = "WardicProvider, wardic"
  let hooks = ""
  if (presence) {
    // Solid 2's presence is the hooks' `<Presence>`, `<AnimatePresence>`'s export deleted there (probe:
    // behaviour-runes, after the scopes round); Solid 1's is its `<AnimatePresence>` still.
    const solid2 = render === "@solidjs/web"
    const tag = Bool.match(solid2, { onTrue: () => "Presence", onFalse: () => "AnimatePresence" })
    element = `<${tag}><Show when={shown()}><wardic.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>hi</wardic.div></Show></${tag}>`
    imports = Bool.match(solid2, { onTrue: () => "WardicProvider, wardic", onFalse: () => "AnimatePresence, WardicProvider, wardic" })
    hooks = Bool.match(solid2, { onTrue: () => `import { Presence } from "${entry}/hooks/index"\n`, onFalse: () => "" })
  }
  return `import { createSignal, Show } from "solid-js"
import { render } from "${render}"
import { DomLive } from "@wardic/dom"
import { ${imports} } from "${entry}"
${hooks}
const [shown] = createSignal(true)
render(() => <WardicProvider env={DomLive}>{shown() && ${element}}</WardicProvider>, document.body)
void Show
`
}

/**
 * A Slim element's app (#511): one `w.div` that fades in under a `WardicProvider` with `features`, a
 * list of the Feature imports it names (none: the Slim element's base app).
 */
const slim = (render: string, entry: string, features: ReadonlyArray<string>): string => {
  const imports = ["WardicProvider", "w", ...features].join(", ")
  return `import { render } from "${render}"
import { DomLive } from "@wardic/dom"
import { ${imports} } from "${entry}"
render(() => <WardicProvider env={DomLive} features={[${features.join(", ")}]}><w.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>hi</w.div></WardicProvider>, document.body)
`
}

/**
 * How an app makes a Wardic instance of `features` on its binding: Solid 1's `createWardic`; Solid 2's
 * `makeWard({ features, elements })`, `createWardic` deleted there (probe: behaviour-runes, after the scopes
 * round), so its apps ship the hooks' code with it: the main entry's `w.<tag>` is their utility, and no Slim
 * element on Solid 2 comes without it.
 */
const instanceOf = (render: string, entry: string, features: ReadonlyArray<string>): string =>
  Bool.match(render === "@solidjs/web", {
    onTrue: () => `import { ${["WardicProvider", ...features].join(", ")} } from "${entry}"
import { elements, makeWard } from "${entry}/hooks/index"
const { w } = makeWard({ features: [${features.join(", ")}], elements })
`,
    onFalse: () => `import { ${["createWardic", "WardicProvider", ...features].join(", ")} } from "${entry}"
const { w } = createWardic([${features.join(", ")}])
`,
  })

/**
 * A Wardic instance's app (#516): a `w.div` from an instance ({@link instanceOf}), under a `WardicProvider`
 * given none: what an app pays for its Features chosen on an instance, beside the same Features on its
 * provider (`slim`).
 */
const instance = (render: string, entry: string, features: ReadonlyArray<string>): string => `import { render } from "${render}"
import { DomLive } from "@wardic/dom"
${instanceOf(render, entry, features)}render(() => <WardicProvider env={DomLive}><w.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>hi</w.div></WardicProvider>, document.body)
`

/**
 * A kept ward's app (probe: hooks-first): today's spread ward, `w.ward(config)` from a Wardic instance,
 * under a `WardicProvider` given no Features: the same fade as the hooks' apps, with a provider. It was their
 * baseline with no hooks; since `createWardic` was deleted from Solid 2 its instance is `makeWard`'s, and it
 * ships the hooks' code too.
 */
const instanceWard = (render: string, entry: string, features: ReadonlyArray<string>): string => {
  return `import { render } from "${render}"
import { DomLive } from "@wardic/dom"
${instanceOf(render, entry, features)}const Card = () => {
  const card = w.ward({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3 } })
  return <div {...card}>hi</div>
}
render(() => <WardicProvider env={DomLive}><Card /></WardicProvider>, document.body)
`
}

/** What each of the hooks' apps renders (probe: hooks-first): its component's body, and its markup. */
const HOOKS: Readonly<Record<string, { readonly body: string; readonly markup: string; readonly solid?: string }>> = {
  // One plain rune: the hooks' `createWard` straight onto today's ward.
  ward: {
    body: `const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3 } })`,
    markup: `<div {...card}>hi</div>`,
  },
  // A ward that hovers: with nothing set up, its `hover` Feature is a chunk it fetches, not its first page's.
  hover: {
    body: `const card = createWard({ animate: { opacity: 1 }, whileHover: { scale: 1.1 }, transition: { duration: 0.3 } })`,
    markup: `<div {...card}>hi</div>`,
  },
  // Two runes, one a `createRune(fn)`: the joined config and the ward it's handed.
  runes: {
    body: `const fade = { initial: { opacity: 0 }, animate: { opacity: 1 } }
  const card = createWard(fade, createRune((made) => ({ transition: { duration: 0.3 }, onUpdate: () => void made })))`,
    markup: `<div {...card}>hi</div>`,
  },
  // A leader and a follower, timed by `followers`.
  follow: {
    body: `const list = createWard({ initial: "hidden", animate: "shown", variants: { hidden: {}, shown: { followers: { stagger: 0.05 } } } })
  const item = createWard({ follow: list, variants: { hidden: { opacity: 0 }, shown: { opacity: 1 } } })`,
    markup: `<ul {...list}><li {...item}>hi</li></ul>`,
  },
  // A `show` ward: its exit and its hiding, with no AnimatePresence.
  show: {
    body: `const [shown] = createSignal(true)
  const card = createWard({ show: shown, initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3 } })`,
    markup: `<div {...card}>hi</div>`,
    solid: "createSignal",
  },
  // A list's wards, each kept until its exit lands.
  wards: {
    body: `const [items] = createSignal([1, 2, 3])
  const rows = createWards(items, { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3 } })`,
    markup: `<For each={rows()}>{(row) => <div {...row}>{row.item}</div>}</For>`,
    solid: "createSignal, For",
  },
}

/** The hooks app whose on-demand chunks the report lists. */
const ON_DEMAND = "h2-hover"

/**
 * Where a hooks app's hooks come from: imported by name, with nothing set up (`auto`); from a
 * `makeWard` given its Features at once (`made`); or from one given `elements` too, for its `w`.
 */
const MADE = {
  auto: { imported: "createRune, createWard, createWards", made: () => "", named: "void createRune\nvoid createWards\n" },
  // Its `env` said, as a `makeWard` had to before the DOM's was the default: the app builds on those commits too.
  made: {
    imported: "createRune, makeWard",
    made: (features: string) => `import { DomLive } from "@wardic/dom"\nconst { createWard, createWards } = makeWard({ env: DomLive, features: [${features}] })\n`,
    named: "void createRune\nvoid createWards\n",
  },
  elements: {
    imported: "createRune, elements, makeWard",
    made: (features: string) => `import { DomLive } from "@wardic/dom"\nconst { createWard, createWards, w } = makeWard({ env: DomLive, features: [${features}], elements })\n`,
    named: "void createRune\nvoid createWards\nvoid w\n",
  },
} as const

/**
 * A hooks-first app (probe: hooks-first): `createWard` or `createWards`, with no provider. What an app
 * that never renders a Wardic component pays, piece by piece: `kind` is one of {@link HOOKS}, and
 * `having` one of {@link MADE}. With nothing set up, it names no Feature: `features` is a `makeWard`'s.
 */
const hooksApp = (render: string, entry: string, features: ReadonlyArray<string>, kind: keyof typeof HOOKS, having: keyof typeof MADE = "auto"): string => {
  const app = HOOKS[kind]!
  let solid = ""
  if (app.solid !== undefined) solid = `import { ${app.solid} } from "solid-js"\n`
  const { imported, made, named } = MADE[having]
  let featureImport = ""
  if (having !== "auto") featureImport = `import { ${features.join(", ")} } from "${entry}"\n`
  return `${solid}import { render } from "${render}"
${featureImport}import { ${imported} } from "${entry}/hooks/index"
${made(features.join(", "))}${named}const Card = () => {
  ${app.body}
  return ${app.markup}
}
render(() => <Card />, document.body)
`
}

/**
 * A scroll's app (#240): a Slim element whose `scaleX` is a box's scroll progress and whose `opacity` a
 * `createTransform` of it through ranges, under a `WardicProvider` with no Features: what an app that
 * reads a scroll pays, the `scroll` Feature (which `createScroll` brings) and its Timeline values with it.
 */
const scrollApp = (render: string, entry: string): string => `import { render } from "${render}"
import { DomLive } from "@wardic/dom"
import { createScroll, createTransform, w, WardicProvider } from "${entry}"
const Page = () => {
  let box!: HTMLDivElement
  const { scrollYProgress } = createScroll({ container: () => box })
  const opacity = createTransform(scrollYProgress, [0, 1], [0.2, 1])
  return <><div ref={box} style={{ height: "100px", overflow: "auto" }}><div style={{ height: "1000px" }} /></div><w.div style={{ scaleX: scrollYProgress, opacity }}>hi</w.div></>
}
render(() => <WardicProvider env={DomLive}><Page /></WardicProvider>, document.body)
`

/**
 * A Batch's app (#665): `createBatch` over a grid of plain divs under a `WardicProvider` with no
 * Features: what an app that animates its collections as one pays, beside the Slim element's.
 */
const batch = (render: string, entry: string): string => `import { For } from "solid-js"
import { render } from "${render}"
import { DomLive } from "@wardic/dom"
import { createBatch, WardicProvider } from "${entry}"
const cells = Array.from({ length: 100 }, (_, i) => i)
const Grid = () => {
  const grid = createBatch({ count: 100, animate: (i) => ({ x: (i % 10) * 20, y: Math.floor(i / 10) * 20, opacity: 1 }), transition: { type: "spring", bounce: 0.2 } })
  return <For each={cells}>{(i) => <div {...grid.at(i)} />}</For>
}
render(() => <WardicProvider env={DomLive}><Grid /></WardicProvider>, document.body)
`

/**
 * A Reorder group's app (probe: hooks-first, the Reorder round's utilities): `Reorder.Group` over ten
 * items under a `WardicProvider` with no Features, each item lifting while held: what an app that
 * reorders a list pays, `<Reorder.*>` the hooks' utilities on one side and the components on the other.
 */
const reorderList = (render: string, entry: string): string => `import { createSignal, For } from "solid-js"
import { render } from "${render}"
import { DomLive } from "@wardic/dom"
import { Reorder, WardicProvider } from "${entry}"
const List = () => {
  const [items, setItems] = createSignal(Array.from({ length: 10 }, (_, i) => \`item \${i}\`))
  return <Reorder.Group values={items()} onReorder={setItems}><For each={items()}>{(item) => <Reorder.Item value={item} whileDrag={{ scale: 1.03 }}>{item}</Reorder.Item>}</For></Reorder.Group>
}
render(() => <WardicProvider env={DomLive}><List /></WardicProvider>, document.body)
`

/**
 * A Batch Reorder group's app (#714): `Reorder.BatchGroup` over 100 items of one size under a
 * `WardicProvider` with no Features: what an app that reorders a long list as one Batch pays, its items'
 * sizes one or each their own (the places' code is the same either way).
 */
const reorderBatch = (render: string, entry: string): string => `import { createSignal, For } from "solid-js"
import { render } from "${render}"
import { DomLive } from "@wardic/dom"
import { Reorder, WardicProvider } from "${entry}"
const List = () => {
  const [items, setItems] = createSignal(Array.from({ length: 100 }, (_, i) => \`item \${i}\`))
  return <Reorder.BatchGroup values={items()} onReorder={setItems} itemSize={{ width: 240, height: 48 }} gap={8}><For each={items()}>{(item) => <Reorder.BatchItem value={item}>{item}</Reorder.BatchItem>}</For></Reorder.BatchGroup>
}
render(() => <WardicProvider env={DomLive}><List /></WardicProvider>, document.body)
`

/**
 * The page of a routes app that brings `feature` for its element with `prop`: Solid 1's a
 * `<LazyWardic features={[feature]}>`; Solid 2's a Wardic scope given it, `<LazyWardic>` deleted there (probe:
 * behaviour-runes, after the scopes round). Either way the Feature's code is the lazily loaded page's alone.
 * Measured: a `makeWard` in each page put 0.7 KB gzip of the hooks' instance code in the chunk the plain page
 * loads (150.6), and a hook ward loading at first use its loader (154.3); a scope's code is the shell's
 * already, its `<WardicProvider>` a utility over it (149.9, as before).
 */
const routePage = (binding: Binding, entry: string, feature: string, name: string, prop: string, text: string): string =>
  Bool.match(binding === "solid2", {
    onTrue: () => `import { ${feature}, w } from "${entry}"
import { createWardicScope } from "${entry}/hooks/index"
export default function ${name}() { return createWardicScope({ features: [${feature}] }).within(() => <w.div ${prop}>${text}</w.div>) }
`,
    onFalse: () => `import { ${feature}, LazyWardic, w } from "${entry}"
export default function ${name}() { return <LazyWardic features={[${feature}]}><w.div ${prop}>${text}</w.div></LazyWardic> }
`,
  })

/**
 * A multi-route app (#548): a shell with a hover under a provider giving `domAnimation`, and three pages
 * loaded with `import()`: a plain one, one that drags and one that lays out, each bringing its Feature
 * ({@link routePage}). Measured, the plain page: what a page that never drags or lays out downloads.
 */
const routes = (render: string, entry: string, name: string): App => {
  const binding = Bool.match(render === "@solidjs/web", { onTrue: (): Binding => "solid2", onFalse: (): Binding => "solid1" })
  return {
    name,
    binding,
    source: `import { lazy, Show } from "solid-js"
import { render } from "${render}"
import { DomLive } from "@wardic/dom"
import { domAnimation, w, WardicProvider } from "${entry}"
const Plain = lazy(() => import("./${name}-plain.tsx"))
const Drags = lazy(() => import("./${name}-drags.tsx"))
const Moves = lazy(() => import("./${name}-moves.tsx"))
render(() => <WardicProvider env={DomLive} features={[domAnimation]}><w.button whileHover={{ scale: 1.1 }}>menu</w.button><Show when={location.hash === "#drag"} fallback={<Show when={location.hash === "#layout"} fallback={<Plain />}><Moves /></Show>}><Drags /></Show></WardicProvider>, document.body)
`,
    pages: [
      `import { w } from "${entry}"
export default function Plain() { return <w.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>hi</w.div> }
`,
      routePage(binding, entry, "drag", "Drags", `drag="x"`, "drag me"),
      routePage(binding, entry, "layout", "Moves", "layout", "moves"),
    ],
  }
}

/**
 * A Foldkit app (#795): an element program with an empty Model, embedded in the body, whose `view` is
 * given, after `imports` of its own.
 */
const foldkitApp = (imports: string, view: string): string => `import * as Schema from "effect/Schema"
import * as Runtime from "foldkit/runtime"
${imports}const Model = Schema.Struct({})
const container = document.createElement("div")
container.id = "app"
document.body.append(container)
Runtime.embed(Runtime.makeElement({ Model, init: () => ({ model: {} }), update: (model) => ({ model }), view: ${view}, container }))
`

/** Foldkit alone (#795): one `h.div` with an opacity style. What Foldkit's runtime and Effect cost before Wardic, the `f-slim` app's baseline. */
const foldkitPlain = (): string => foldkitApp("", `(_model, h) => h.div([h.Style({ opacity: "1" })], ["hi"])`)

/**
 * The Foldkit binding's Slim app (#795, ADR-0071 decision 38): one `w.div` fading in under
 * `w.Provider()`, on a Handle over `DomLive` with no Features. The binding's base, as `s1-slim` and
 * `s2-slim` are the Slim element's, with a budget of its own (`BUDGETS`).
 */
const foldkitSlim = (): string =>
  foldkitApp(
    `import { DomLive } from "@wardic/dom"
import * as Wardic from "@wardic/foldkit/Wardic"
const wardic = Wardic.make({ env: DomLive })
`,
    `(_model, h) => {
  const w = wardic.html(h)
  return w.div([w.Provider(), w.Initial({ opacity: 0 }), w.Animate({ opacity: 1 }), w.Transition({ duration: 0.3 })], ["hi"])
}`,
  )

/** three.js alone (#885): a mesh in a scene, drawn by a WebGL renderer into the page. The `t2-attach` app's baseline. */
const threePlain = (): string => `import { render } from "@solidjs/web"
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three"
const scene = new Scene()
scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: "#ff8a3d" })))
const camera = new PerspectiveCamera(45, 1, 0.1, 100)
const renderer = new WebGLRenderer()
renderer.setAnimationLoop(() => renderer.render(scene, camera))
render(() => <div ref={(el) => el.append(renderer.domElement)} />, document.body)
`

/**
 * A Stage's features (#885's PR 5), on `@wardic/solid/three`: `stageDrag` and `stageBatches` given, a ward
 * that drags, attached to its mesh, and a keyed Batch of meshes under its `<WardicStage>`.
 */
const threeFeatures = (): string => `import { render } from "@solidjs/web"
import { createBatch, createStage, createWard, stageBatches, stageDrag, WardicStage } from "@wardic/solid/three"
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three"
const scene = new Scene()
const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: "#ff8a3d" }))
scene.add(mesh)
const camera = new PerspectiveCamera(45, 1, 0.1, 100)
const items = [{ id: 1 }, { id: 2 }, { id: 3 }]
const Pieces = () => {
  createBatch({ each: () => items, key: "id", object: () => new Mesh(new BoxGeometry(), new MeshStandardMaterial()), initial: { scale: 0 }, animate: (_, i) => ({ x: i, scale: 1 }), exit: { scale: 0 } })
  return null
}
const App = () => {
  const stage = createStage({ renderer: () => new WebGLRenderer(), scene, camera, features: [stageDrag, stageBatches] })
  stage.attach(createWard({ drag: true }), mesh)
  return <WardicStage value={stage}><div ref={stage} /><Pieces /></WardicStage>
}
render(() => <App />, document.body)
`

/**
 * A scene, wards first (the Stage API rethink's Q35): `@wardic/solid/three`'s `createWard` and
 * `stage.attach`, one ward on its mesh, no `<WardicStage>`. `t2-stage`'s counterpart on the entry that lives on.
 */
const threeAttach = (): string => `import { render } from "@solidjs/web"
import { createStage, createWard } from "@wardic/solid/three"
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three"
const scene = new Scene()
const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: "#ff8a3d" }))
scene.add(mesh)
const camera = new PerspectiveCamera(45, 1, 0.1, 100)
const App = () => {
  const stage = createStage({ renderer: () => new WebGLRenderer(), scene, camera })
  stage.attach(createWard({ initial: { scale: 0 }, animate: { scale: 1 }, transition: { duration: 0.3 } }), mesh)
  return <div ref={stage} />
}
render(() => <App />, document.body)
`

/**
 * A scene's lists, presence, drag and grip, wards first: `t2-features`' counterpart, without its Batch, which is
 * the Batch round's. Its lists and its grip are imports, and its drag the Stage's `stageDrag`, the one feature it gives.
 */
const threeAttachFeatures = (): string => `import { render } from "@solidjs/web"
import { createGrip, createPresence, createStage, createWard, createWards, stageDrag } from "@wardic/solid/three"
import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three"
const scene = new Scene()
const piece = () => new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: "#ff8a3d" }))
const crate = piece()
const knob = piece()
crate.add(knob)
scene.add(crate)
const camera = new PerspectiveCamera(45, 1, 0.1, 100)
const items = [piece(), piece(), piece()]
const App = () => {
  const stage = createStage({ renderer: () => new WebGLRenderer(), scene, camera, features: [stageDrag] })
  const dragged = createWard({ drag: "x" })
  stage.attach(dragged, crate)
  stage.attach(createWard(createGrip(dragged)), knob)
  const rows = createWards(() => items, { initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 } })
  stage.attach(rows, (row) => row.item, { parent: scene })
  const label = piece()
  const swaps = createWard({ initial: { scale: 0 }, animate: { scale: 1 }, exit: { scale: 0 } })
  const shown = createPresence(swaps, () => 1)
  stage.attach(swaps, () => label, { parent: scene })
  return <div ref={stage}>{rows().length}{String(Boolean(shown()))}</div>
}
render(() => <App />, document.body)
`

/** The source of plain objects' own Environment's renderer and gate, which an app of three's never calls. */
// #972: three builds its runtime with `WardicObject.makeWith`, given three's Environment. Plain objects' (`OBJECTS`:
// this file's renderer and gate, and its own-value read) rode along through `layer`'s default until #972.
const PLAIN_OBJECTS_SOURCES: ReadonlyArray<string> = ["packages/object/src/ObjectRenderer.ts"]

/**
 * The page's pop measuring: where a leaving row's element is, pinned as it pops (`PresenceController`'s `popBoxOf`), and
 * the layout box and appear slot it measures by. A Stage's rows don't pop, so a scene's lists carry none of it (the
 * Stage round's check-in, Q4).
 */
const PAGE_POP_SOURCES: ReadonlyArray<string> = ["packages/dom/src/unstable/PresenceController.ts", "packages/dom/src/internal/layout-box.ts", "packages/dom/src/internal/appear-slot.ts"]

/** What a scene's wards-first apps must not ship: plain objects' renderer, and the page's pop measuring. */
const SCENE_NOT_BUNDLED: ReadonlyArray<string> = [...PLAIN_OBJECTS_SOURCES, ...PAGE_POP_SOURCES]

/**
 * The hooks' own sources, which an app that uses neither the hooks nor the main entry's `w.<tag>` (their
 * utility) never calls (probe: behaviour-runes, the size grill's Q10): unmarked, `w.tsx`'s `w` kept them in
 * an app that imported that module for `createWardic`'s `wOf` alone. The Complete element's and the Batches'
 * apps alone since `createWardic` was deleted from Solid 2: an instance is `makeWard`'s, of the hooks.
 */
const HOOKS_SOURCES: ReadonlyArray<string> = ["packages/solid/src/hooks/ward.ts", "packages/solid/src/hooks/rune.ts"]

/**
 * What a hooks app that drags nothing must not ship (#1124's PR 4, Q14): the drag's track and its
 * recognizer, which come with the `drag` Feature, a chunk a ward fetches the first time it drags, as
 * `wardWith`'s did. Core's ward reads a drag's config from a module of its own.
 */
const UNDRAGGED: ReadonlyArray<string> = ["packages/dom/src/unstable/DragTrack.ts", "packages/core/src/DragRecognizer.ts"]

/**
 * What a hooks app must not ship, beside {@link UNDRAGGED} (#1124's PR 4, Q14): the page's animation from code
 * (`createAnimate`'s, a sequence's, a Batch's), which no hooks ward is driven by: its layer is
 * `DomWard.layerUndriven`.
 */
const HOOKS_NOT_BUNDLED: ReadonlyArray<string> = [
  ...UNDRAGGED,
  "packages/dom/src/unstable/Imperative.ts",
  "packages/core/src/Sequence.ts",
  "packages/core/src/Playback.ts",
  "packages/dom/src/unstable/BatchMembers.ts",
]

/**
 * What an app of core's hooks wards alone must not ship, beside {@link HOOKS_NOT_BUNDLED} (#1124's PR 4, Q50): the
 * members a `wardWith` ward shares, its reads and its runes' `ref`s on it, which come with a maker of `w.<tag>` elements
 * or Reorder items, as what the hooks do with those wards does.
 */
const CORE_HOOKS_NOT_BUNDLED: ReadonlyArray<string> = [...HOOKS_NOT_BUNDLED, "packages/solid/src/hooks/reads.ts", "packages/solid/src/hooks/refs.ts"]

const EVERY_APP: ReadonlyArray<App> = [
  { name: "s1-plain", binding: "solid1", source: plain("solid-js/web") },
  { name: "s1-complete", binding: "solid1", source: complete("solid-js/web", "@wardic/solid/v1", false) },
  { name: "s1-presence", binding: "solid1", source: complete("solid-js/web", "@wardic/solid/v1", true) },
  { name: "s1-slim", binding: "solid1", source: slim("solid-js/web", "@wardic/solid/v1", []) },
  { name: "s1-colors", binding: "solid1", source: slim("solid-js/web", "@wardic/solid/v1", ["colors"]) },
  { name: "s1-layout", binding: "solid1", source: slim("solid-js/web", "@wardic/solid/v1", ["layout"]) },
  { name: "s1-hover", binding: "solid1", source: slim("solid-js/web", "@wardic/solid/v1", ["hover"]) },
  { name: "s1-drag", binding: "solid1", source: slim("solid-js/web", "@wardic/solid/v1", ["drag"]) },
  { name: "s1-dom-animation", binding: "solid1", source: slim("solid-js/web", "@wardic/solid/v1", ["domAnimation"]) },
  { name: "s1-dom-max", binding: "solid1", source: slim("solid-js/web", "@wardic/solid/v1", ["domMax"]) },
  { name: "s1-instance", binding: "solid1", source: instance("solid-js/web", "@wardic/solid/v1", ["domAnimation"]) },
  { name: "s1-scroll", binding: "solid1", source: scrollApp("solid-js/web", "@wardic/solid/v1") },
  { name: "s1-batch", binding: "solid1", source: batch("solid-js/web", "@wardic/solid/v1") },
  { name: "s1-reorder-batch", binding: "solid1", source: reorderBatch("solid-js/web", "@wardic/solid/v1") },
  routes("solid-js/web", "@wardic/solid/v1", "s1-routes"),
  { name: "s2-plain", binding: "solid2", source: plain("@solidjs/web") },
  { name: "s2-complete", binding: "solid2", source: complete("@solidjs/web", "@wardic/solid", false), notBundled: HOOKS_SOURCES },
  // `<Presence>` since `<AnimatePresence>`'s export was deleted from Solid 2: the hooks' code is its too.
  { name: "s2-presence", binding: "solid2", source: complete("@solidjs/web", "@wardic/solid", true) },
  { name: "s2-slim", binding: "solid2", source: slim("@solidjs/web", "@wardic/solid", []) },
  { name: "s2-colors", binding: "solid2", source: slim("@solidjs/web", "@wardic/solid", ["colors"]) },
  { name: "s2-layout", binding: "solid2", source: slim("@solidjs/web", "@wardic/solid", ["layout"]) },
  { name: "s2-hover", binding: "solid2", source: slim("@solidjs/web", "@wardic/solid", ["hover"]) },
  { name: "s2-drag", binding: "solid2", source: slim("@solidjs/web", "@wardic/solid", ["drag"]) },
  { name: "s2-dom-animation", binding: "solid2", source: slim("@solidjs/web", "@wardic/solid", ["domAnimation"]) },
  { name: "s2-dom-max", binding: "solid2", source: slim("@solidjs/web", "@wardic/solid", ["domMax"]) },
  // A `makeWard`'s instance since `createWardic` was deleted from Solid 2: the hooks' code is its too.
  { name: "s2-instance", binding: "solid2", source: instance("@solidjs/web", "@wardic/solid", ["domAnimation"]) },
  // The hooks-first probe's apps: today's kept ward, on a `makeWard`'s instance now, then each piece of the hooks.
  { name: "s2-instance-ward", binding: "solid2", source: instanceWard("@solidjs/web", "@wardic/solid", ["domAnimation"]) },
  { name: "h2-ward", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "ward"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  { name: "h2-runes", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "runes"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  { name: "h2-follow", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "follow"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  { name: "h2-show", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "show"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  { name: "h2-wards", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "wards"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  { name: "h2-hover", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "hover"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  // The same fade and the same hover from a `makeWard` given `domAnimation` at once, then with `elements`: what its `w` adds.
  { name: "h2-ward-made", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "ward", "made"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  { name: "h2-hover-made", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "hover", "made"), notBundled: CORE_HOOKS_NOT_BUNDLED },
  { name: "h2-ward-elements", binding: "solid2", source: hooksApp("@solidjs/web", "@wardic/solid", ["domAnimation"], "ward", "elements"), notBundled: HOOKS_NOT_BUNDLED },
  { name: "s2-scroll", binding: "solid2", source: scrollApp("@solidjs/web", "@wardic/solid") },
  { name: "s2-batch", binding: "solid2", source: batch("@solidjs/web", "@wardic/solid"), notBundled: HOOKS_SOURCES },
  { name: "s2-reorder", binding: "solid2", source: reorderList("@solidjs/web", "@wardic/solid") },
  { name: "s2-reorder-batch", binding: "solid2", source: reorderBatch("@solidjs/web", "@wardic/solid"), notBundled: HOOKS_SOURCES },
  routes("@solidjs/web", "@wardic/solid", "s2-routes"),
  { name: "f-plain", binding: "foldkit", source: foldkitPlain() },
  { name: "f-slim", binding: "foldkit", source: foldkitSlim() },
  { name: "t2-three", binding: "three-solid2", source: threePlain() },
  // A scene, wards first (the Stage API rethink's Q35): `t2-attach` in `t2-stage`'s place and the members' apps'.
  { name: "t2-attach", binding: "three-solid2", source: threeAttach(), notBundled: SCENE_NOT_BUNDLED },
  { name: "t2-features", binding: "three-solid2", source: threeFeatures(), notBundled: PLAIN_OBJECTS_SOURCES },
  { name: "t2-attach-features", binding: "three-solid2", source: threeAttachFeatures(), notBundled: SCENE_NOT_BUNDLED },
]

// `--only a,b` (probe: hooks-first): build those apps alone, for a question about a few of them. Not the gate.
const ONLY = arg("only", "")
const APPS: ReadonlyArray<App> = EVERY_APP.filter((app) => ONLY === "" || ONLY.split(",").includes(app.name))
// `--modules a,b` (probe: hooks-first): write what each of those apps' first page loads, module by module, on each side.
const MODULES = arg("modules", "")

/** What a source map's sources are counted under: the packages, then the frameworks (`foldkit-lib` is the Foldkit framework, `foldkit` the binding; `three-lib` three.js, `three` Wardic's). */
const GROUPS = ["core", "dom", "solid", "foldkit", "object", "three", "effect", "solid-js", "foldkit-lib", "three-lib", "culori", "other"] as const
type Group = (typeof GROUPS)[number]

const groupOf = (source: string): Group => {
  const own = /packages\/(core|dom|solid|foldkit|object|three)\/src\//.exec(source)
  if (own !== null) return own[1] as Group
  if (/node_modules\/(\.bun\/[^/]+\/node_modules\/)?effect\//.test(source)) return "effect"
  if (/node_modules\/(\.bun\/[^/]+\/node_modules\/)?(solid-js|solid-js-1|solid-js-2|@solidjs)\//.test(source)) return "solid-js"
  if (/node_modules\/(\.bun\/[^/]+\/node_modules\/)?(foldkit|@foldkit)\//.test(source)) return "foldkit-lib"
  if (/node_modules\/(\.bun\/[^/]+\/node_modules\/)?culori\//.test(source)) return "culori"
  if (/node_modules\/(\.bun\/[^/]+\/node_modules\/)?three\//.test(source)) return "three-lib"
  return "other"
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

/** `bytes` more under `file` in `tally`. */
const tallyInto = (tally: Map<string, number>, file: string, bytes: number): void => {
  tally.set(file, (tally.get(file) ?? 0) + bytes)
}

/** One source-map segment's fields, from its base64 VLQs. */
const fieldsOf = (segment: string): Array<number> => {
  const fields: Array<number> = []
  let value = 0
  let shift = 0
  for (const ch of segment) {
    const digit = B64.indexOf(ch)
    value += (digit & 31) << shift
    if ((digit & 32) !== 0) {
      shift += 5
      continue
    }
    if ((value & 1) === 1) fields.push(-(value >>> 1))
    if ((value & 1) === 0) fields.push(value >>> 1)
    value = 0
    shift = 0
  }
  return fields
}

/**
 * A bundle's bytes by source file: each generated column range counted under the source its segment maps to,
 * `""` for a range mapped to none.
 */
const bytesBySource = (js: string, map: { readonly sources: ReadonlyArray<string>; readonly mappings: string }): Map<string, number> => {
  const bytes = new Map<string, number>()
  const lines = js.split("\n")
  let source = 0
  map.mappings.split(";").forEach((line, row) => {
    const text = lines[row] ?? ""
    let column = 0
    const segments = line.split(",").filter((s) => s.length > 0).map((s) => {
      const fields = fieldsOf(s)
      column += fields[0]!
      if (fields.length > 1) source += fields[1]!
      return { column, source, mapped: fields.length > 1 }
    })
    segments.forEach((segment, i) => {
      const end = UndefinedOr.match(segments[i + 1], { onUndefined: () => text.length, onDefined: (next) => next.column })
      let file = ""
      if (segment.mapped) file = map.sources[segment.source] ?? ""
      tallyInto(bytes, file, Buffer.byteLength(text.slice(segment.column, end)))
    })
  })
  return bytes
}

interface Size {
  readonly min: number
  readonly gz: number
  readonly br: number
  readonly groups: Record<Group, number>
  /** Its minified bytes by source file, as the source maps name them. */
  readonly sources: ReadonlyMap<string, number>
  /**
   * The chunks its first page doesn't load (probe: hooks-first): each one a dynamic `import()` gives,
   * gzipped with what it imports that the first page hasn't loaded. A Feature a ward loads when it's first used.
   */
  readonly later: ReadonlyArray<{ readonly name: string; readonly gz: number }>
}

/** One output chunk as `appSizeOf` reads it. */
interface Chunk {
  readonly type: "chunk" | "asset"
  readonly fileName: string
  readonly name?: string
  readonly isEntry?: boolean
  readonly isDynamicEntry?: boolean
  readonly facadeModuleId?: string | null
  readonly imports?: ReadonlyArray<string>
  readonly modules?: Readonly<Record<string, { readonly renderedLength: number }>>
  readonly code?: string
  readonly map?: { readonly sources: ReadonlyArray<string>; readonly mappings: string } | null
}

/**
 * An app's size, built as it ships: a Vite app build of its entry, and of each page beside it as
 * SolidStart builds a client's routes (`preserveEntrySignatures: "exports-only"`, #548). Measured as
 * what its first page loads: the app's chunk, its first page's when it has pages, and every chunk
 * either imports statically, each gzipped on its own as a page fetches them. `undefined` when the
 * base can't build it.
 */
const appSizeOf = async (root: string, deps: string, app: App, entry: string, side: string): Promise<Size | undefined> => {
  const pages = (app.pages ?? []).map((source, i) => {
    const file = join(root, "apps", `${app.name}-${["plain", "drags", "moves"][i]}.tsx`)
    writeFileSync(file, source)
    return file
  })
  const built = await build({
    configFile: false,
    logLevel: "error",
    mode: "production",
    root,
    plugins: [sideResolver(root, deps, BINDINGS[app.binding].importing), BINDINGS[app.binding].plugins()],
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      outDir: join(root, "dist", app.name),
      minify: true,
      target: [...APP_TARGET],
      sourcemap: true,
      write: false,
      rollupOptions: { input: [entry, ...pages], preserveEntrySignatures: "exports-only" },
    },
  }).then(
    (output) => output,
    (error: unknown) => {
      if (side === "head") throw error
      return undefined
    },
  )
  if (Predicate.isUndefined(built)) return undefined
  const chunks = ([built].flat() as ReadonlyArray<{ readonly output: ReadonlyArray<Chunk> }>).flatMap((o) => o.output).filter((c) => c.type === "chunk")
  const byName = new Map(chunks.map((c) => [c.fileName, c]))
  const entryOf = (file: string): Chunk => chunks.find((c) => c.isEntry === true && c.facadeModuleId === file)!
  // What the first page loads: the app's and that page's chunks, and their static imports.
  const loaded = new Set<string>()
  const visit = (chunk: Chunk): void => {
    if (loaded.has(chunk.fileName)) return
    loaded.add(chunk.fileName)
    for (const imported of chunk.imports ?? []) visit(byName.get(imported)!)
  }
  visit(entryOf(entry))
  Arr.forEach(Arr.take(pages, 1), (page) => visit(entryOf(page)))
  const sources = new Map<string, number>()
  let min = 0
  let gz = 0
  let br = 0
  for (const file of loaded) {
    const chunk = byName.get(file)!
    const js = Buffer.from(chunk.code!)
    min += js.length
    gz += gzipSync(js, { level: 9 }).length
    br += brotliCompressSync(js).length
    if (chunk.map) {
      for (const [source, bytes] of bytesBySource(chunk.code!, chunk.map)) tallyInto(sources, source, bytes)
    }
  }
  // `--modules`: each module the first page loads, by the bytes it renders, for what a change moved in or out.
  if (MODULES.split(",").includes(app.name)) {
    const rendered: Record<string, number> = {}
    for (const file of loaded) {
      for (const [id, module] of Object.entries(byName.get(file)!.modules ?? {})) rendered[id.replace(`${root}/`, "").replace(/^.*\/node_modules\//, "node_modules/")] = module.renderedLength
    }
    writeFileSync(join(OUT, `modules-${side}-${app.name}.json`), JSON.stringify(rendered, null, 1))
  }
  // What a dynamic import fetches later: the chunk, and its static imports the first page hasn't loaded.
  const later = chunks
    .filter((chunk) => chunk.isDynamicEntry === true && !loaded.has(chunk.fileName))
    .map((chunk) => {
      const fetched = new Set<string>()
      const fetch = (each: Chunk): void => {
        if (loaded.has(each.fileName) || fetched.has(each.fileName)) return
        fetched.add(each.fileName)
        for (const imported of each.imports ?? []) fetch(byName.get(imported)!)
      }
      fetch(chunk)
      const bytes = [...fetched].reduce((sum, file) => sum + gzipSync(Buffer.from(byName.get(file)!.code!), { level: 9 }).length, 0)
      return { name: chunk.name ?? chunk.fileName, gz: bytes }
    })
  const groups = Object.fromEntries(GROUPS.map((g) => [g, 0])) as Record<Group, number>
  for (const [source, bytes] of sources) groups[groupOf(source)] += bytes
  return { min, gz, br, groups, sources, later }
}

/** Build every app on one side: its sources from `commit` (the working tree when undefined). */
const sizesOf = async (side: string, commit: string | undefined, deps: string): Promise<ReadonlyMap<string, Size>> => {
  const root = join(OUT, side)
  rmSync(root, { recursive: true, force: true })
  mkdirSync(join(root, "apps"), { recursive: true })
  // With each package's manifest, so its `sideEffects: false` shakes the bundle as an app's install would.
  sourcesInto(root, commit, true)
  // vite-plugin-solid's Babel reads the JSX import source from a package's own node_modules.
  if (!existsSync(join(root, "node_modules"))) symlinkSync(join(deps, "packages/solid/node_modules"), join(root, "node_modules"))
  const sizes = new Map<string, Size>()
  for (const app of APPS) {
    const entry = join(root, "apps", `${app.name}.${BINDINGS[app.binding].ext}`)
    writeFileSync(entry, app.source)
    // An app the base can't build is one the head adds (its API is new): reported, not gated.
    const size = await appSizeOf(root, deps, app, entry, side)
    if (Predicate.isNotUndefined(size)) sizes.set(app.name, size)
  }
  return sizes
}

const base = arg("base", "main")
const headRef = arg("head", "")
const baseCommit = commitOf(base)
const headCommit = Bool.match(headRef.length > 0, { onTrue: (): string | undefined => commitOf(headRef), onFalse: constUndefined })
const dirty =
  execSync(`git status --porcelain -- ${PACKAGES.map((pkg) => `packages/${pkg}/src`).join(" ")}`, { cwd: REPO }).toString().trim().length > 0
const headLabel = UndefinedOr.match(headCommit, {
  onUndefined: () => Bool.match(dirty, { onTrue: () => "the working tree (modified)", onFalse: () => "the working tree" }),
  onDefined: (commit) => `${headRef} (${commit.slice(0, 7)})`,
})
console.log(`size: base ${base} (${baseCommit.slice(0, 7)}) against ${headLabel}`)

const baseSizes = await sizesOf("base", baseCommit, depsOf(baseCommit))
const headSizes = await sizesOf("head", headCommit, UndefinedOr.match(headCommit, { onUndefined: () => REPO, onDefined: depsOf }))

const kb = (bytes: number): string => (bytes / 1024).toFixed(1)
const pad = (text: string, width: number): string => text.padStart(width)
const change = (head: number, base: number): string => {
  const percent = ((head / base - 1) * 100).toFixed(1)
  return Bool.match(head >= base, { onTrue: () => `+${percent}%`, onFalse: () => `${percent}%` })
}

let failed = false
/** A check's verdict, as each table prints it. */
const verdictOf = (fails: boolean): string => Bool.match(fails, { onTrue: () => "FAIL", onFalse: () => "ok" })
console.log("\nKB; gzip at level 9, brotli at its default; gated on gzip, head against base (+1%)")
console.log(`${"app".padEnd(14)}${pad("min", 9)}${pad("gzip", 15)}${pad("change", 9)}${pad("brotli", 15)}   gate`)
for (const app of APPS) {
  const h = headSizes.get(app.name)!
  const b = baseSizes.get(app.name)
  if (b === undefined) {
    console.log(`${app.name.padEnd(14)}${pad(kb(h.min), 9)}${pad(`new → ${kb(h.gz)}`, 15)}${pad("", 9)}${pad(`new → ${kb(h.br)}`, 15)}   new`)
    continue
  }
  const over = h.gz > b.gz * GATE
  // An app held by its budget alone (Q15) is gated below, by that.
  const byBudget = BUDGET_GATED.has(app.name)
  const fails = Bool.and(over, !byBudget)
  if (fails) failed = true
  const verdict = Bool.match(Bool.and(over, byBudget), { onTrue: () => "its budget", onFalse: () => verdictOf(fails) })
  console.log(
    `${app.name.padEnd(14)}${pad(kb(h.min), 9)}${pad(`${kb(b.gz)} → ${kb(h.gz)}`, 15)}${pad(change(h.gz, b.gz), 9)}${pad(`${kb(b.br)} → ${kb(h.br)}`, 15)}   ${verdict}`,
  )
}

// The hooks' Features, each fetched when a ward first uses it (probe: hooks-first): one app's, as every
// hooks app with nothing set up builds the same chunks.
const onDemand = headSizes.get(ON_DEMAND)?.later ?? []
if (onDemand.length > 0) {
  console.log(`\n${ON_DEMAND}: what a ward fetches when it first uses a Feature, gzip KB`)
  for (const chunk of [...onDemand].sort((a, b) => a.gz - b.gz)) console.log(`${chunk.name.padEnd(14)}${pad(kb(chunk.gz), 9)}`)
}

console.log("\nbudgets: gzip KB, the head at most")
for (const [name, budget] of Object.entries(EVERY_BUDGET)) {
  const h = headSizes.get(name)
  if (h === undefined) continue
  const over = h.gz > budget * 1024
  if (over) failed = true
  console.log(`${name.padEnd(14)}${pad(kb(h.gz), 9)} of ${budget}   ${verdictOf(over)}`)
}

console.log("\nnot bundled: source files an app must not ship, the head's minified bytes of each")
for (const app of APPS) {
  const h = headSizes.get(app.name)!
  for (const file of app.notBundled ?? []) {
    const bytes = Iter.reduce(h.sources, 0, (total, [source, n]) => total + Bool.match(source.endsWith(`/${file}`), { onTrue: () => n, onFalse: () => 0 }))
    const ships = bytes > 0
    if (ships) failed = true
    console.log(`${app.name.padEnd(14)}${pad(`${bytes} B`, 9)} of ${file}   ${verdictOf(ships)}`)
  }
}

console.log("\nthe head's minified KB by package (change from the base)")
console.log(`${"app".padEnd(14)}${GROUPS.map((g) => pad(g, 15)).join("")}`)
for (const app of APPS) {
  const h = headSizes.get(app.name)!
  const b = UndefinedOr.match(baseSizes.get(app.name), { onUndefined: () => h, onDefined: (given) => given })
  console.log(
    `${app.name.padEnd(14)}${GROUPS.map((g) => {
      const delta = h.groups[g] - b.groups[g]
      const shown = Bool.match(Math.abs(delta) < 51, { onTrue: () => "", onFalse: () => ` (${Bool.match(delta > 0, { onTrue: () => "+", onFalse: () => "" })}${kb(delta)})` })
      return pad(`${kb(h.groups[g])}${shown}`, 15)
    }).join("")}`,
  )
}
process.exit(Bool.match(failed, { onTrue: () => 1, onFalse: () => 0 }))
