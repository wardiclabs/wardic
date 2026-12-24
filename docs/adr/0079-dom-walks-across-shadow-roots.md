# The DOM's walks and listeners across shadow roots: two trees, and the roots a feed listens in

#1167 made the projection walk the **Composed tree**, the tree as it's drawn (ADR-0009, *Amendment (#1167)*). The rest of `@wardic/dom` read the light DOM, through `parentElement`, `contains` and `getElementsByTagName`. Each stops at a shadow root's top, skips a slot, or doesn't look inside a shadow root. #1172 reported a tap on a ward in a shadow root being told `tapCancel`, and listed the other walks from reading the code.

The grill (2026-12-23, Q1–Q17) found one more gap with a probe in Chromium: a `window` listener hears no `focusin`/`focusout` and no `pointerover`/`pointerout` for a move between two elements in one shadow root. The DOM ends such an event's path at the root, because its `relatedTarget` turns into the host there, as its target does. Moves into or out of a root, and between two slotted elements, are heard. Wardic hears focus on the window (#460), and a Batch's hover and press there too (#665), so a ward tabbed to from a button beside it in its web component wasn't told its focus, and its keys never pressed it.

## Decisions

1. **Two trees, each used where it answers the question** (Q4).
   - **The Composed tree** (#1167's, slots stepped into) is what's drawn and what an event's path follows. The input checks and the scroll walks take it: `landedOn`, `staysWithin`, `focusWithin`, a Batch's members from a `relatedTarget` (`membersUp`), `scrollersOf`, `findScroller` and `insetOf`.
   - **The Shadow-including tree** (the DOM standard's term: a shadow root's top steps to its host, and slots are never stepped into) is what leaves the page with an element. Presence takes it: `registeredWithin`, `indexUp`, `providerOf` and `isHeld`. Content slotted into a shadow root inside a leaving child belongs to a host outside the child, so it isn't removed with the child; it stops being drawn. Treating it as the child's would run an exit for content that then stays on the page.
   - "Owner tree" isn't used: in this codebase, an owner is Solid's, the one that ends a ward (Q10).
2. **One module holds both trees' steps** (Q5): `packages/dom/src/internal/composed.ts`. `measure.ts` keeps the projection's `crossedShadowRoot` and its noting, built on those steps, so the projection's DOM reads still go through `measure.ts`. No other walk sets the projection's flag: a page whose shadow roots hold only gesture wards doesn't start paying for the projection's composed step.
3. **No page-wide flag outside the projection** (Q6). The other walks take their step on every page, the cheap check first where the path is hot:
   - once per gesture or exit, a walk always steps: one `shadowRoot` read per composed step, one `parentNode` read at the top of a shadow-including walk;
   - `insetOf`, on every scroll event, keeps `contains` and walks only where it says no across two roots;
   - `registeredWithin` keeps `getElementsByTagName("*")` and goes into each open shadow root it meets;
   - `landedOn`, on every held pointer event, keeps `contains` and reads the event's composed path only where it says no (Q2): nothing more while the pointer is on its target, an array an event while it's off it.
4. **A feed listens in the shadow roots its targets are in** (Q9). An event between two elements in one shadow root is heard at the root, and the root's listener hands on only an event whose path ends there, one the window didn't hear, so none is handed on twice.
   - **A target's own focus feed** reads its target's root as it subscribes, which it read already for a focus within it, and listens in that shadow root and those its host is in, while a target there is listened for.
   - **A Batch's feeds** have no one target. They listen in each shadow root an event they heard on the window passed through, as focus or the pointer coming into a web component does, and in the roots of an element already focused as they subscribe (Q17). A root whose host has left the page is let go as the next root is found, and the rest as the feed ends, so a long-lived Batch doesn't keep the shadow roots of components gone since.
   - **A key's element** is what a listener at the ward reads: where its target on the window is a host with an open shadow root, its composed path's first (`originOf`, #460), retargeted out of each shadow root that isn't the ward's own or one it's inside. A ward in a shadow root takes a key from itself as its own; a ward on a host, a custom element's, still takes a key from inside its own shadow root as its own, as it did before.
   - **A drag's scroll feed** listens on each scroller around it that's in a shadow root: a `scroll` isn't composed, so the window never hears one there. A scroller in the page is heard on the window, as before.
   - Rejected: a listener at each target, which undoes #460's one listener a window; `getRootNode()` read for each Batch member as it registers, a walk per member on every Batch, for a gap that closes at the pointer's first leave.
5. **A leaving child's wards in shadow-including tree order** (Q7): a host, then its shadow root's contents, then the host's own children. Variant exits stagger in it (`staggerChildren`). Rejected: the shadow roots' wards after every light-DOM element, simpler and odd to watch.
6. **A closed shadow root is a limit in every group** (Q8), documented:
   - **Input:** the composed path at the window leaves out a closed root's inside, so a press released there is a `tapCancel`, and a key there is its host's.
   - **Scroll:** a closed root's slots can't be read, so slotted content steps to the host.
   - **Presence:** a host's `shadowRoot` reads null, so a ward in a closed root inside a leaving child runs no exit.

   The shadow-including step still works from inside a closed root: an element can read its own root's host.
7. **Each walk is changed only where a test fails first** (Q1); a walk whose test passes before the fix is left and noted on #1172.

## Consequences

- A web component's wards press, focus, hover, drag, scroll and leave as the page's do.
- **What's left:**
  - a closed shadow root's inside (decision 6);
  - a Batch that mounts while the pointer is already inside its web component hears hover moves there once the pointer has left the component and come back;
  - content a `<slot>` inside a leaving child draws, which belongs to the slot's host, stops being drawn with no exit;
  - a ward a `<Portal>` puts in a shadow root inside a leaving child runs no exit, as a Portal's content anywhere: Solid takes it off the page as the child's component ends.
- **Out of scope:** a grip in a shadow root its app takes off the page stays ADR-0060's known gap (decision 11); Presence's leave scans' cost, #1173.

**Tests,** each seen to fail without the fix:
- SI1–SI10 (`packages/solid/test/hooks-shadow-input.browser.test.tsx`), in an open shadow root:
  - SI1, SI2: a `whileTap` ward pressed and released on it, and on content slotted into it, is told `tap`;
  - SI3: a Tab between buttons slotted into a `whileFocusWithin` ward tells no `focusEnd`;
  - SI4: a ward whose focus is first read while a button slotted into it has the focus reads `focusing({ within: true })`;
  - SI5: a Batch member stays hovered as the pointer moves from its own content onto content slotted into it;
  - SI6–SI8: a ward tabbed to from a button beside it in its root is told its focus; Enter taps a `whileTap` one; a Reorder list's second row, tabbed to from the first, moves by the keys;
  - SI9, SI10: a Batch's hover moves from one member to the next in a root, and Enter taps a member tabbed to from the one before;
  - SI11 (the review): a `whileTap` ward on a host whose shadow root holds the focused button is told `tap` at Enter. It passes on origin/solid-next; it guards the key's retargeting, which the key's element first missed.
- MC3 (the review, `packages/dom/test/composed-tree.browser.test.ts`): `shadowIncludingContains` steps out of open and closed shadow roots, never into a slot, and answers no for an element off the page under an `<a>`, whose `host` is its URL's, where it first threw.
- SS1–SS5 (`packages/solid/test/hooks-shadow-scroll.browser.test.tsx`):
  - SS1: a `drag` ward in a shadow root inside a scroller outside the component stays under the pointer as the scroller scrolls mid-drag;
  - SS2: one slotted into a scroller in its host's shadow root does too;
  - SS3: a Reorder row in a shadow root, moved by the keys past a scroller's edge outside the component, is scrolled into view in it;
  - SS4: one dragged to that scroller's edge scrolls it;
  - SS5: `createScroll`'s `target` in a shadow root inside its container reads the progress its light-DOM twin reads.
- SP1–SP4 (`packages/solid/test/hooks-shadow-presence.browser.test.tsx`), each ward drawn by a component into its own shadow root inside a `<Presence>` child:
  - SP1: a ward with an `exit` runs it as the child leaves, and the child waits for it;
  - SP2: a leader's staggered exit takes its followers before a host, in its shadow root and among its children, in that order;
  - SP3: a ward hears `exitStart`, and its `hold()` keeps the child on the page until released;
  - SP4: under `<Presence wait>`, a ward in the entering child starts its entrance once the child is on the page.

  The grill's Q13 put each ward in its shadow root with a `<Portal>`. That can't hold one there: Solid 2 ends a leaving child's component as its leave starts, and its Portal takes its content off the page then, in a shadow root or not. So these wards are drawn the one way a ward stays in a shadow root inside a leaving child, in the child's Solid tree: made in the component and put in its shadow root.

**On `main`** (Q3): main has the same walks. The same dom change as `solid-next`'s (#1178), but for two of its lines whose code main doesn't have: `staysWithin` is #1110's, a blur that says where focus stays, and `focusNow`'s watch of a focus already there is the hooks', so `focusWithin` reads its root itself, as before. Main has no hooks, so its tests are Solid 2's components'. Input's and scroll's are put in a shadow root, or a host's light DOM, by a `<Portal>` under the page's one `WardicProvider`, as #1167's are. Presence's are drawn by a component into its own shadow root, made in the leaving child's Solid tree, as on `solid-next`: a probe on main took a Portal'd `wardic.p` off the page at its child's leave too. Red first on main (43fbfacd):
- SI1–SI11 (`packages/solid/test/shadow-input.browser.test.tsx`):
  - SI1, SI2 told `tapCancel`;
  - SI4: main has no `focusing({ within })`, so a ward whose press watch begins, at its first `next("tap")`, while focus is on a `whileTap` button slotted into it, isn't pressed by the button's Enter, its keys never heard;
  - SI5 an end and a start between; SI6 no `whileFocus` look; SI7 and SI10 no tap; SI8 no move; SI9 stuck on the first member;
  - SI11 passes, a guard, as on `solid-next`;
  - SI3 has no case: main has neither `whileFocusWithin` nor #1110's blur.
- SS1–SS5 (`shadow-scroll.browser.test.tsx`) as `solid-next`'s: 100 px off the pointer, unscrolled, no auto-scroll, 1 for 0.5. SS2 also fails with the scroll walks fixed and the scroller in the shadow root unheard.
- SP1–SP4 (`shadow-presence.browser.test.tsx`) under `<AnimatePresence>`, with a `usePresence()` for SP3 and `mode="wait"` for SP4: the child gone at once; the Variant child in the shadow root never leaving, also with `registeredWithin` alone fixed; its leave never told; its entrance run while it was held off the page.

MC3 is as on `solid-next`.
