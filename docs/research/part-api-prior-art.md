# A part's `props` and `on`: prior art for bundling behaviour with motion config

> **Read at:** 2026-11-25 (UTC) · **Sources:**
> - **Already read** for `three-api-prior-art.md` ("the three note") and `canvas-environment.md` ("the canvas note"), and reused here at their pins: Motion's 3D (`framer-motion-3d`, `motion/three` at 14.10.1), `@react-three/fiber@9.8.2`, `@react-spring/three@10.1.2`, Threlte, Tres. Not re-read. `three@0.187.0` was not opened for this note.
> - **Read locally** (bun's store, `node_modules/.bun/`):
>   - `@solidjs/web@2.0.1` (`dist/web.js`, `dist/server.js`), `solid-js@2.0.1` (`CHEATSHEET.md`), `@solidjs/signals@2.0.1`;
>   - `@kobalte/core@2.0.0-alpha.4`, `@kobalte/utils@2.0.0-alpha.1`;
>   - `@solid-primitives/props@4.0.0-next.3`, `@solid-primitives/refs@3.0.0-next.2`, `@solid-primitives/utils@7.0.0-next.7`;
>   - `framer-motion@14.6.0`, `motion-dom@14.6.0`;
>   - `@radix-ui/primitive@1.2.0`, `@radix-ui/react-slot@1.5.0`, `@radix-ui/react-menu@2.2.1`.
> - **Read online,** each file fetched with `gh api` at the commit named:
>   - `solidjs/solid@82f71fddb` (npm `gitHead` of `solid-js@2.0.1`): `documentation/solid-2.0/07-dom.md`, `MIGRATION.md`, `packages/universal`;
>   - `solidjs/solid-docs@6c3aad687` (`main`, 2026-11-22): the event handlers page, whose front matter says `version: "1.0"`;
>   - `adobe/react-spectrum@740c6c5c4` (npm `gitHead` of `react-aria@3.53.1`);
>   - `chakra-ui/zag@d8adea1b7` (tag `@zag-js/core@1.49.0`);
>   - `floating-ui/floating-ui@12d947384` (tag `@floating-ui/react@0.27.20`);
>   - `downshift-js/downshift@5c9683182` (tag `v9.5.0`);
>   - `pmndrs/use-gesture@e31f1a04b` (tag `@use-gesture/core@10.3.1`);
>   - `sveltejs/svelte@fbd5b0f46` (tag `svelte@5.59.2`);
>   - `melt-ui/next-gen@dffa10960` (tag `melt@0.44.0`) and `melt-ui/melt-ui@64f845c2d` (tag `v0.86.6`);
>   - `vuejs/core@7de9e41b6` (tag `v3.5.46`), `vuejs/rfcs@2c62d12d0`, `vuejs/docs@f66b5825d`, `vuejs/v2.vuejs.org@e468cc04e` (branch heads at read time);
>   - `snabbdom/snabbdom@178b299c6` (`master`), README only;
>   - `pmndrs/react-spring@59b1e5306` (tag `v10.1.2`), `pmndrs/react-three-fiber@d74622ea8` (tag `v9.8.2`);
>   - `software-mansion/react-native-reanimated@9262dae6a` (tag `4.8.0`), docs only;
>   - `greensock/GSAP@5e6c35ff8` (tag `3.15.1`), `src/gsap-core.js` only;
>   - `motiondivision/motion@3397236ea` (tag `v14.6.0`), `CHANGELOG.md` only;
>   - `radix-ui/website@402e74961` and `reactjs/legacy.reactjs.org@075d4170f` (branch heads at read time).
> - **Specs:** the DOM Standard, https://dom.spec.whatwg.org/ (Living Standard, last updated 2026-11-25); UI Events, https://www.w3.org/TR/2026/WD-uievents-20260221/.
> - **Issues and PRs** were read with `gh` on 2026-11-25. Each is cited as `owner/repo#N`.
> - **Not reached or not read:** React Native's own docs (only Reanimated's and react-spring's native target were read); Kobalte's, Motion's, GSAP's and Zag's websites (source and in-repo docs only); Ark UI, Corvu, Bits UI and Base UI. The reading ran nothing: every claim about order or timing is read from source or docs. Four of them were run in a browser after, under *Run since*.
>
> Path prefixes. An online prefix is a file at `https://github.com/<repo>/blob/<commit>/<path>`, with the repo and commit above:
> - **Local:** `web.js:` and `server.js:` (`packages/solid/node_modules/@solidjs/web/dist/`), `cheat:` (`packages/solid/node_modules/solid-js/CHEATSHEET.md`), `kc:` (`@kobalte/core`'s `dist/`), `ku:` (`@kobalte/utils`), `spp:` (`@solid-primitives/props`), `fm:` (`framer-motion`'s `dist/`), `md:` (`motion-dom`'s `dist/`), `rx-primitive:`, `rx-slot:`, `rx-menu:` (each Radix package's `dist/index.mjs`).
> - **Online:** `rfc07:` and `mig:` (Solid's `documentation/solid-2.0/07-dom.md` and `MIGRATION.md`), `suni:` (`solidjs/solid`'s `packages/universal/`), `sdocs:` (solid-docs' `src/routes/(0)concepts/(0)components/(3)event-handlers.mdx`), `aria:` (`adobe/react-spectrum`'s `packages/`), `zag:`, `fui:`, `ds:` (Downshift), `ug:` (use-gesture), `sv:` (Svelte), `melt:` (next-gen), `melt0:` (the old Melt UI), `vue:`, `vrfc:` (`vuejs/rfcs`' `active-rfcs/`), `vdocs:` (`vuejs/docs`' `src/`), `v2docs:`, `snab:`, `rs:`, `r3f:`, `rea:` (Reanimated's `docs/docs-reanimated/docs/`), `gsap:`, `motion-log:` (Motion's `CHANGELOG.md`), `rxdocs:` (`radix-ui/website`'s `data/primitives/docs/`), `react17:` (`legacy.reactjs.org`'s `content/blog/2020-08-10-react-v17-rc.md`).
>
> Claims that are reasoned rather than read are marked *inferred*.

Research for the hooks-first part API. It changes nothing in the code. It asks whether a part that carries `props` and `on` beside its motion terms matches, improves on, or repeats what established libraries did. The proposal's five points and four set-aside alternatives are numbered as in the brief: points 1 to 5, alternatives (a) to (d).

## Verdicts

The verdict is what the prior art says about the option itself. For (a) to (d), "against" means setting it aside was right.

| # | Option | Verdict | Strongest evidence for | Strongest evidence against |
|---|---|---|---|---|
| 1 | A part's top level is motion terms only, so it is portable | mixed | react-spring's hooks carry no target words; the target's words live in each target's `animated` | Motion gave `motion.mesh` the same props and removed it; `exit` and drag never worked there |
| 2 | `props`: set on the Subject, through the spread, later wins | supported | Every headless library hands attributes with the behaviour; Svelte added attachments so both travel in one spread | Plain later-wins drops `aria-describedby` and `class`; Radix and React Aria merge those |
| 3 | `on`: listeners the ward attaches through its `ref`; `preventDefault()` to take an event | mixed | Solid 2's own RFC sends native listeners to `ref`; four libraries document the overwrite it avoids | It runs before every delegated handler, so deferring only works one way; Downshift dropped `defaultPrevented`; `focusout` cannot be cancelled |
| 4 | `props` and `on` are the Environment's terms | supported | Solid's universal renderer hands every prop to the renderer; r3f's `stopPropagation()` means occlusion | Zag and Reanimated chose one vocabulary plus adapters; target keys end up typed `any` |
| 5 | A behaviour is a function part | supported | Solid 2's directive factories, Svelte's attachments and Floating UI's interaction hooks are this shape | Floating UI warns that listing one conditionally breaks; a function part is tied to the binding, not only to the Environment |
| a | Handlers as flat props, chained by a merge utility | mixed | It is the majority pattern, and it runs the app's handler first | Name-based chaining catches non-events; a flat `onDragStart` is a DOM event; the merge cannot be enforced on an element the app renders |
| b | A constructor per kind | mixed | Reanimated splits `useAnimatedStyle` from `useAnimatedProps` | Svelte named needing one mechanism for attributes and another for behaviours as a flaw of actions |
| c | No element props in parts; a second spread | against | Zag and React Aria do merge several prop objects, by a function | A second plain spread is the documented overwrite; Motion beside React Aria needed casts |
| d | A second kind of part with `mount(el)` and `unmount()` | against | Vue's directives and Motion's internal `Feature` work this way | Svelte moved from `{ update, destroy }` to a function; Solid 2 removed `use:` for `ref` factories |

## A. Bundling behaviour with element props

Every library read hands handlers to the element as props, except where it owns a listener the framework cannot express.

| Library | Handlers reach the element as | Two handlers for one event | One deferring to another |
|---|---|---|---|
| React Aria 3.53.1 | props (`keyboardProps`, `pressProps`), joined by `mergeProps` | chained in argument order | propagation is stopped by default; `continuePropagation()` opts out |
| Radix (`primitive` 1.2.0) | props inside its own components; `Slot` merges onto a child | chained: the user's, then Radix's | `event.defaultPrevented`, checked by default, off per call |
| Kobalte 2.0.0-alpha.4 | props inside its own components | chained, the user's first | `defaultPrevented`, checked by some handlers only |
| Zag 1.49.0 | props from `getXProps()`, joined by `mergeProps` | chained, the later source first | its handlers return early on `event.defaultPrevented` |
| Floating UI 0.27.20 | props from `getReferenceProps(userProps)` | chained: the hooks', then the user's | none found |
| Downshift 9.5.0 | props from `getInputProps(userProps)` | chained until a flag is set | `event.preventDownshiftDefault = true`, added in 2018 to replace `defaultPrevented` |
| @use-gesture 10.3.1 | props from `bind()`, or listeners on `target` | a later prop overwrites `bind()`'s; handlers given to `useGesture` are chained | none found |
| Solid 2 `merge` | (any props) | later wins | none |
| `combineProps` 4.0.0-next.3 | props | chained left to right, or reversed | none |
| Svelte 5.59.2 | attributes (`onclick`), or an attachment calling `on()` | duplicate attributes are not allowed; in a spread the later wins | none |
| Melt UI 0.86.6 (old) | the `melt` action attaches them | the library's and the user's are separate listeners | a cancelable `m-click` custom event |
| Melt 0.44.0 | spread attributes | later wins unless `mergeAttrs` | none: the docstring names `preventDefault()`, the code runs every handler |
| Vue 3.5.46 | props | chained into an array by the framework | none |
| Motion 14.6.0 `Reorder.Item` | React props inside its own component | the user's, then its own | `event.defaultPrevented`, plus `event.target !== currentTarget` |

- **React Aria returns props and merges them.** `mergeProps` chains two functions under an `on[A-Z]` key, joins `className`, merges `id` and `ref`, and lets the last win otherwise (`aria:react-aria/src/utils/mergeProps.ts:34-82`; `chain` at `utils/chain.ts:13-24`). Its docs show two `onKeyDown` handlers both running (`aria:dev/s2-docs/pages/react-aria/mergeProps.mdx:22-56`).
- **Radix composes inside components it owns.** `composeEventHandlers(original, ours, { checkForDefaultPrevented = true })` runs the user's handler, then its own unless the event is default-prevented (`rx-primitive:6-13`). `Slot` chains `on[A-Z]` props, merges `style` and `className`, and concatenates `aria-describedby` (`rx-slot:78-103`). Its guide says a child "must spread props" and "must forward ref" or "it will break" (`rxdocs:guides/composition.mdx:44-66`).
- **Kobalte does the same on Solid 2, by hand at every element.** `composeEventHandlers([props.onKeyDown, own])` runs each in order, and `callHandler` returns `event.defaultPrevented` (`ku:src/events.ts:4-28`). Each component pulls the user's handler out of its props and composes it (`kc:tabs/Bi69VEkS.jsx:183`). Refs compose as Solid 2 arrays, `ref={[setRef, props.ref]}` (same line). It does not use `combineProps` or `mergeRefs`: neither name appears in its `dist`.
- **Zag's prop getters are props, and its docs name the merge.** "Zag encourages the use of spread props"; to add a handler, "import the `mergeProps` utility" (`zag:website/data/guides/composition.mdx:6-42`). `mergeProps` chains `on*` functions, calling the later source first (`zag:packages/core/src/merge-props.ts:86-90`).
- **Floating UI is the closest shape to `createWard(...parts)`.** `useInteractions([hover, focus])` takes what each interaction hook returned and merges their handlers into prop getters (`fui:packages/react/src/hooks/useInteractions.ts:15-77`, `:98-132`). Its docs say why the app's handlers must go through the getter: "your handler may be either overwritten or overwrite one of the Hooks' handlers. More event handlers may also be added in future versions" (`fui:website/pages/docs/useInteractions.mdx:178-193`).
- **Downshift says the same of prop getters:** "pass all your props to that function rather than applying them on the element yourself to avoid your props being overridden (or overriding the props returned)" (`ds:README.md:685-691`).
- **@use-gesture documents the overwrite, and has a second mode because of it.** `<animated.div {...bind()} onPointerDown={…}>` "won't work": the attribute "will overwrite the one created by expanding `{...bind()}` and therefore the drag gesture won't start" (`ug:documentation/pages/docs/gestures.mdx:180-204`). `target` makes the library attach the listeners itself. It exists for `window` and `document`, and for listeners that are not passive: "React does not yet support binding passive listeners via props. To have `useGesture` attach the listeners, you must also use the `target` option. This is only required if you plan to `preventDefault` or cancel the event" (`ug:documentation/pages/docs/options.mdx:498-530`; `faq.mdx:73-75`).
- **Solid's `merge` does not chain; `combineProps` exists because of that.** Solid 2's `merge` "replaces mergeProps" (`cheat:233`), and a spread keeps only the last source's value for every key but `children` (`web.js:792-798`). `combineProps` chains `on*` and `ref`, and combines `class` and `style` (`spp:dist/combineProps.js:38-91`). Its README warns: "Every function property with `on___` name gets chained. That could potentially include properties that are not actually event-listeners" (`spp:README.md:58-64`).
- **Svelte 5 forbids duplicates and gave behaviours their own keys.** "Duplicate attributes/properties on elements — which now includes event handlers — are not allowed", and "local event handlers must go _after_ the spread, or they risk being overwritten" (`sv:documentation/docs/07-misc/07-v5-migration-guide.md:282-310`). An attachment in a spread has a `Symbol` key, so two never share a slot (`sv:documentation/docs/03-template-syntax/09-@attach.md:94-98`; `sv:packages/svelte/src/attachments/index.js:8-32`).
- **Melt documents the overwrite too.** `<button {...popover.trigger} onclick={…}>` "will make it so the popover never shows up", so it ships `mergeAttrs` (`melt:docs/src/content/docs/guides/how-to-use.md:81-101`). The old Melt UI attached listeners from an action, `use:melt={$trigger}` (`melt0:src/docs/content/usage.md:24-26`).
- **Vue chains in the framework.** `mergeProps` joins `onXxx` listeners into an array (`vue:packages/runtime-core/src/vnode.ts:900-937`; `vdocs:api/render-function.md:110-116`). A listener that falls through to a root that already has one: "both listeners will trigger" (`vdocs:guide/components/attrs.md:57`).
- **Motion's own reorder item is the proposal's example, written as a component.** `Reorder.Item` sets `tabIndex: 0` before the user's props, and wraps `onKeyDown` and `onBlur` so the user's runs first (`fm:es/components/Reorder/Item.mjs:42`, `:58-70`). The group's key handler returns early if `event.defaultPrevented`, if `event.target !== currentTarget` or on a modifier, and calls `preventDefault()` once it has handled the key (`fm:es/components/Reorder/Group.mjs:44-93`). Keyboard reordering is new in 14.6.0 (`motion-log:11`).

### What it means for the proposal

- **The proposal answers a real, documented failure.** Four libraries write down that a later prop silently replaces theirs (use-gesture, Floating UI, Downshift, Melt). Their fix is "pass your handlers through our function". A ward spread on a plain element cannot make the app do that, so (a) and (c) cannot be enforced. Attaching through the ref is the one fix that needs nothing from the app.
- **It is also the minority shape.** Every row but one hands handlers as props; the exception is the old Melt UI's action, which its successor dropped. Two more offer attaching as a second mode (use-gesture's `target`, Svelte's `on()`). The libraries that attach listeners themselves do it for a reason the proposal does not name: listener options, or a target that is not the element (use-gesture's `target`, Motion's gestures; question B).
- **The majority shape buys an order the proposal loses.** With props, the app's handler runs first and the library's defers (Radix, Kobalte, Zag, Downshift, Motion's `Reorder`). Question B shows `on` reverses that on Solid.
- **Later-wins for `props` is weaker than the prior art.** Radix concatenates `aria-describedby`, React Aria merges `id`, and every merge utility read joins `class`. The proposal's own example sets `aria-describedby` from a part.
- **The `ref` is one slot too** (*inferred*, and wrong on Solid 2: see *Run since*). The reading was that a spread keeps the last source's `ref` like any other key (`web.js:697-698`, `:792-798`), so `<article {...card} ref={mine}>` would drop the ward's `ref`, and with it every `on` listener. Run, both refs are called. `combineProps`, React Aria and Radix compose refs because their frameworks don't.

## B. Does attaching listeners through the ref hold up?

- **Solid 2 itself points native listeners at `ref`.** Its RFC: "native `addEventListener` options move to ref callbacks where they compose with other DOM directives" (`rfc07:15`), with `const on = (type, handler, options) => el => el.addEventListener(type, handler, options)` (`rfc07:133-140`; `cheat:519-525`). The `ref` prop is "the single composition point" for element access, directive factories and arrays of both (`rfc07:66-72`).
- **A native listener runs before every delegated handler, on its own element and on its descendants.** Solid stores a delegated handler as a property (`web.js:615-624`) and runs it from one listener on the render root, in the bubble phase (`web.js:472-473`, `:1674-1731`). By then every native listener on the path has run. Solid's docs show it: a `div` with a native click listener logs "div native" before its child button's `onClick` logs "button", and "`event.stopPropagation()` does not work as expected" (`sdocs:137-165`; written for 1.x, where the root was `document`).
- **Svelte documents the same trap and ships a fix.** "handlers added manually inside the application root will run _before_ handlers added declaratively deeper in the DOM … in both capturing and bubbling phases. For these reasons it's better to use the `on` function imported from `svelte/events` rather than `addEventListener`" (`sv:documentation/docs/03-template-syntax/01-basic-markup.md:118-123`). `on()` wraps the listener so the delegated handlers below it run first (`sv:packages/svelte/src/internal/client/dom/elements/events.js:68-98`, `:121-138`). Solid 2 exports nothing like it: `addEvent` writes the one delegated slot (`web.js:615-634`).
- **So "never `stopPropagation()`" is a hard rule, not manners.** A native listener that stops the event keeps it from the root, and no delegated handler runs for it, the element's own `onKeyDown` included (`web.js:472-473`; Svelte: "the event won't reach the application root and handlers won't be invoked", same lines). Solid's RFC notes the same between nested roots (`rfc07:62`).
- **React is the same since 17.** Handlers hang off the root container, and "the native event has already bubbled up" when they run (`react17:63-80`).
- **Motion attaches its gestures imperatively, never through React props.** `hover()` and `press()` call `element.addEventListener` from a feature's `mount()` (`fm:es/gestures/hover.mjs:14-23`; `md:es/gestures/hover.mjs:65-66`; `md:es/gestures/press/index.mjs:84-87`), and drag listens for `pointerdown` the same way (`md:es/gestures/drag/VisualElementDragControls.mjs:473`). What it had to add along the way:
  - **Passive by default, removed by one `AbortController`** (`md:es/gestures/utils/setup.mjs:6-12`).
  - **End listeners on `window`, in the capture phase,** "so a descendant calling stopPropagation() in its own pointerup handler can't prevent the press gesture from ending" (`md:es/gestures/press/index.mjs:52-58`; `md:es/gestures/pan/PanSession.mjs:114-118`; motiondivision/motion#2794; fixed in 12.41.0, `motion-log:321`).
  - **A private claim on the event,** a `WeakSet` of claimed `pointerdown`s behind `propagate={{ tap: false }}` (`md:es/gestures/press/index.mjs:18`, `:45-50`; `fm:es/gestures/press.mjs:22-29`; added in 12.33.0, `motion-log:494`). A passive listener cannot call `preventDefault()`, so `defaultPrevented` was not available to it (*inferred*).
  - **An attribute set by hand:** `target.tabIndex = 0` at mount (`md:es/gestures/press/index.mjs:87-92`). That attribute is not in the server's HTML (*inferred*).
- **Listener options are the reason ref-attached listeners exist, and `on: { keydown: fn }` has no place for them.** use-gesture's `target` is there for `passive: false` (question A). Svelte makes `ontouchstart` and `ontouchmove` attributes passive and sends anyone who must cancel them to `on` "inside an action" (`sv:…/01-basic-markup.md:112-114`). The DOM Standard makes a listener passive by default only for `touchstart`, `touchmove`, `wheel` and `mousewheel` on the window, the document, its root element or its body: a listener on any other element is not passive unless it asks (DOM Standard, "default passive value").
- **Events before hydration are replayed to delegated handlers only.** The hydration script queues `click` and `input` by default (`server.js:4145-4146`), and the client replays them through the delegated dispatcher (`web.js:1533-1582`). A listener added in a ref was not there to hear them (*inferred*).
- **A ref runs before the element is in the page, and Chrome has dropped pointer listeners added then.** Solid: "A ref runs before the element is inserted into the page" (`rfc07:98`), on a node made by `cloneNode` (`web.js:426`). Svelte found that "adding pointer events to DOM elements that were cloned and not attached when the event handler is added" lost them in Chrome 125 (sveltejs/svelte#11691; fixes #11695, and #12735 for touch). Its source still defers `pointer*`, `touch*` and `wheel` listeners to a microtask, with "TODO: remove this once Chrome fixes this bug" (`sv:…/elements/events.js:100-116`).
- **A ref cannot own its cleanup in Solid 2.** Ref callbacks are "unowned", so removal is registered in the owned setup, not in the ref (`mig:634-670`).
- **Server rendering:** a ref never runs on the server, and attributes in a spread are rendered there (*inferred* from the above). Vue says the same of directives: built-in bindings "are more efficient and server-rendering friendly" (`vdocs:guide/reusability/custom-directives.md:163`).
- **Cost per element:** Solid's docs say delegation matters "when working with a large number of elements, such as in a table or list" (`sdocs:97-98`). A reorder list is that case. The DOM input source's own listeners are on the window (`packages/dom/src/internal/input.ts:428`, `:655`, `:706`), so `on` would add the library's first listeners per element. Not measured.

### What it means for the proposal

- **The mechanism is sound and has Solid's blessing.** The claim that an `on` listener and the element's `onKeyDown` do not replace each other is true in the source.
- **The order is the catch.** A part's `on.keydown` runs before the element's own `onKeyDown` and before any `onKeyDown` on a button or input inside the element. The app cannot get in first from JSX: Solid 2 has no `oncapture:` (`rfc07:236`), so its only way is another listener through `ref`.
- **Four things the proposal does not yet say:** listener options, what happens before hydration, when the listener is added (ref time or after insertion), and who removes it.

## C. The `defaultPrevented` convention

- **Who uses it:** Radix, by default (`rx-primitive:6-13`), and its docs tell users to call `event.preventDefault` to stop a behaviour (`rxdocs:components/dropdown-menu.mdx:255-302`). Zag's handlers begin `if (event.defaultPrevented) return` (`zag:packages/machines/tabs/src/tabs.connect.ts:91-92`). Kobalte checks it in some handlers (`kc:hover-card/BhR5PYO0.jsx:207-213`) and not others (`kc:dialog/QgrTFFD0.jsx:31-34`). Motion's `Reorder` checks it (question A).
- **Downshift used it and moved away.** Its author: "it's overloading the feature of preventing the default from events so we should come up with another way to signal preventing the default behavior", and later "it was kind of a last minute feature and in retrospect wasn't thought through very well" (downshift-js/downshift#353). The change: "it would also prevent events from triggering other default behaviors like form submission" (#358). Handlers now stop at `event.preventDownshiftDefault` (`ds:src/utils/callAllEventHandlers.ts:1-25`; `ds:README.md:996-1010`).
- **React Aria chose the opposite default.** `useKeyboard` stops propagation whenever there is a handler, "so that a parent component doesn't respond to an event that a child already handled", and a handler calls `continuePropagation()` to let it through (`aria:dev/s2-docs/pages/react-aria/useKeyboard.mdx:58-62`; `aria:react-aria/src/interactions/createEventHandler.ts:16-69`). `usePress` does the same (`aria:react-aria/src/interactions/usePress.ts:175-181`, `:593-595`). That is the reverse of "never `stopPropagation()`".
- **The old Melt UI used a second event.** For every event it handled it dispatched a cancelable `m-click`, and `preventDefault()` on that one stopped Melt without touching the browser's default (`melt0:src/docs/content/controlled.md:228-282`).
- **Where it breaks down:**
  - **Events that cannot be cancelled.** `preventDefault()` sets the canceled flag only "if event's cancelable attribute value is true and event's in passive listener flag is unset" (DOM Standard, "set the canceled flag"). `focusout`, `focusin`, `blur`, `focus` and `input` are not cancelable (UI Events, each event's table). The proposal's own example listens to `focusout`.
  - **Passive listeners,** by the same sentence.
  - **One flag, two meanings.** Radix turns the check off where the user's `preventDefault()` already means something else: a menu item's `onSelect` (`rx-menu:519-522`), where it "will prevent the dropdown menu from closing" (`rxdocs:components/dropdown-menu.mdx:567-569`). Melt's `composeHandlers` says it stops on `preventDefault()` and does not (`melt:packages/melt/src/lib/utils/merge-attrs.svelte.ts:19-32`).
  - **Order.** The flag only reaches handlers that run later. With `on`, the app's and the children's delegated handlers all run after the part's (question B). So a part can take an event from the app, and the app can never take one from a part.
  - **Events that come from inside.** Motion's `Reorder` also tests that the event's target is the element itself: "Keys from children … are left alone" (`fm:es/components/Reorder/Group.mjs:44-58`). Zag and React Aria test the other side, that the target is inside the element, to drop events that arrive through a portal (`zag:…/tabs.connect.ts:94`; `aria:react-aria/src/interactions/useKeyboard.ts:49-54`).
  - **Other Environments.** In react-three-fiber `stopPropagation()` is how an object blocks the ones behind it (`r3f:docs/API/events.mdx:59-64`): there the rule "never `stopPropagation()`" is wrong.

### What it means for the proposal

- **`defaultPrevented` is a real convention.** Radix, Zag, Kobalte and Motion's `Reorder` use it, and Downshift left it. It is not enough on its own for parts.
- **For a part it is one-directional and partial.** It cannot work for `focusout`, cannot be raised by a passive listener, and cannot let the app go first.
- **The libraries that outgrew it used a claim of their own:** Downshift's flag, Motion's `WeakSet`, Melt's second event.

## D. One API across render targets

- **react-spring: target-free hooks, and the target's words on the target's component.** `createHost(components, { applyAnimatedValues, createAnimatedStyle, getComponentProps })` is the whole seam (`rs:packages/animated/src/createHost.ts:7-43`). Web, native and three each call it and cast `animated` to their own `WithAnimated` type (`rs:targets/web/src/index.ts:16-23`; `rs:targets/native/src/index.ts:19-36`; `rs:targets/three/src/animated.ts:16-29`). `useSpring({ x })` names no target. The regret is the shared `Globals`: importing the three target switches the loop for web springs too (the three note, Part 13; pmndrs/react-spring#1586, open since 2021).
- **react-three-fiber: three's property names as props, DOM event names with different meaning.** Props are typed from three's classes (the three note, Part 13). Events borrow `onClick` and `onPointerOver`, and the docs spend a section on how they differ: "Propagation works a bit differently to the DOM because objects can occlude each other", and a capturing object is added to the hit test where the DOM would replace it (`r3f:docs/API/events.mdx:59-64`, `:77`).
- **Motion's 3D gave a second target the same props, then removed it.** `motion.mesh` took `animate` and `whileHover`; its gestures were r3f's events, it had no drag, its layout was the canvas's, and `exit` "isn't possible with current feature set" (the canvas note, Part 1; motiondivision/motion#1423). It was removed as "a house of cards between React, React Three Fiber and Three.js" (motiondivision/motion#3040). Motion came back with `animate(mesh, …)` and no gestures (the three note, Part 13).
- **Reanimated: one vocabulary, a table of where it works.** React Native's style names on Android, iOS and web, with a per-platform table (`rea:guides/supported-properties.mdx:7-12`) and admissions such as "Spring-based animations are yet to be introduced to the web" (`rea:layout-animations/entering-exiting-animations.mdx:18`). Non-style values go through a second hook and prop, `useAnimatedProps` and `animatedProps`, with "adapters" for props "named differently on the API surface from what they really represent on the native side" (`rea:core/useAnimatedProps.mdx:7-26`, `:56-60`).
- **Solid's universal renderer: the renderer owns every prop.** In its `spread`, only `ref` and `children` are special. Everything else, `onClick` included, goes to the renderer's `setProperty(node, name, value, prev)` (`suni:src/universal.ts:399-412`). A ward's `ref` survives there; `on*` means whatever the renderer says.
- **Zag: one canonical vocabulary, translated per framework.** "Zag prop getters use a canonical, React-like shape. Use `createNormalizer` … to convert those props to your framework's format" (`zag:website/data/guides/framework-adapters.mdx:103-106`). Solid's normaliser maps `onFocus` to `onFocusIn`, `onBlur` to `onFocusOut`, `onChange` to `onInput` (`zag:packages/frameworks/solid/src/normalize-props.ts:10-19`).
- **Typing per target works by a type parameter or a package, and stops being checked at the seam.** Zag's `connect<T extends PropTypes>(service, normalize: NormalizeProps<T>)` returns props in the framework's types (`zag:packages/machines/tabs/src/tabs.connect.ts:19`), through a normaliser that is a `Proxy` cast to `any` (`zag:packages/types/src/prop-types.ts:62-80`). react-spring re-exports core from each target with a cast. Pierced and dotted target keys are untyped everywhere (the three note, Summary 10).

### What it means for the proposal

- **"Same key names, target-defined contents" is established** at the level of a renderer (Solid's universal renderer, r3f, react-spring's targets). Point 4 matches it.
- **The other answer is one vocabulary plus adapters** (Zag, Reanimated). It keeps a behaviour portable. It only works because their targets are close: DOM frameworks for Zag, native views for Reanimated. A mesh has no `role` and no `keydown`, so point 4's choice is the one that fits.
- **Point 1's "every Environment fills them in" is the claim with a failure on record.** The one library that put the same motion props on a second target shipped hover and tap only, never exit or drag, and withdrew it. react-spring kept its promise by promising less: values and transitions, not gestures or layout.
- **The `defaultPrevented` and `stopPropagation` rules belong to the DOM Environment,** not to parts (question C, r3f).

## E. Portable motion config beside target-specific config

- **Motion mixes them flat, and the names clash.** `motion.div` takes DOM props and motion props in one object. Its types drop every DOM attribute that a motion prop shadows (`fm:index.d.ts:411-417`), and at runtime `onDragStart`, `onDrag`, `onDragEnd` and `onAnimationStart` are claimed as motion props and never reach the DOM (`fm:es/motion/utils/valid-prop.mjs:7-55`).
  - **Users lost the browser's drag events:** "non motion drag handlers are overridden on motion components (even when drag prop is undefined)" (motiondivision/motion#1248). The fix forwards `onDrag*` only when `draggable` is set (`fm:es/render/dom/utils/filter-props.mjs:26-28`; 5.3.3, `motion-log:4218`).
  - **Spreading another library's props fails to type-check:** React Aria's `buttonProps` on `motion.button` errors on `onAnimationStart`, `onDragStart`, `onDragEnd` and `onDrag`; the workarounds posted were destructuring those four out, or a cast (motiondivision/motion#1723, nine comments, closed without a fix in 2026).
  - **The CSS `transition` property is left out of the animatable keys** (`md:index.d.ts:2331`), the key being Motion's own (*inferred*).
- **GSAP is the nearest shape to a part: timing at the top, target words in a namespace when they clash.** Its vars object holds the target's properties and GSAP's own terms together, so 26 names plus the callbacks are reserved (`gsap:src/gsap-core.js:2832`). The escape is a nested object per target plugin: "someone may need to specify CSS-specific values AND non-CSS values … We allow people to distinguish by wrapping plugin-specific stuff in a css:{} object" (`:2151`). Attributes always sit in `attr: { … }` (`:3235`).
- **Reanimated splits by kind:** `style` from `useAnimatedStyle`, everything else under `animatedProps` (question D).
- **Vue 2 nested by kind and Vue 3 flattened; Vue 3 then needed a declaration to tell the kinds apart.** With one `on*` namespace, a parent's `@click` on a component reached both the root's native click and the child's own `emit('click')`: "This may lead to unwanted behavior" (`vrfc:0031-attr-fallthrough.md:58-77`).
- **No library read puts DOM listeners under a nested key beside motion terms.** The nested `on` exists only in vnode data (Snabbdom, Vue 2; question F).

### What it means for the proposal

- **The clash the proposal avoids is real and on record:** `onDragStart` meaning two things is Motion's #1248 and #1723. Keeping the library's callbacks at the top and DOM listeners under `on` is the split Motion never made.
- **A namespace for the target's words has a precedent** in GSAP's `css: {}` and `attr: {}`, and GSAP's reserved-word list shows the cost of not having one.
- **The remaining flat clash is `style` and any future top-level word.** A motion term added later can never collide with a `props` key, which is the point of the nesting.

## F. Naming

- **`on`, keyed by DOM event names, is the established name.** Snabbdom: "supplying an object at `on` with a property corresponding to the name of the event" (`snab:README.md:618-631`). Vue 2's data object: `on: { click }`, with `nativeOn` for a component's root (`v2docs:src/v2/guide/render-function.md:197-209`). Solid 1 had the `on:` namespace (`sdocs:23-29`), Solid 2's docs name their ref helper `on(type, handler, options)` (`cheat:519-525`), and Svelte's ordered listener is `on` from `svelte/events`.
- **`props` is the headless libraries' word for "what you spread":** `pressProps`, `getTriggerProps()`, `getInputProps()`, `getReferenceProps()`, `animatedProps`.
- **In vnode data `props` meant something narrower.** Snabbdom's `props` sets DOM properties and `attrs` sets attributes (`snab:README.md:437-465`). Vue 2 had `attrs` ("Normal HTML attributes"), `props` ("Component props") and `domProps` (`v2docs:…/render-function.md:185-196`). The proposal's DOM `props` hold what both called `attrs`. Solid 2 sets attributes by default (`rfc07:21`), so on Solid the word and the effect agree.
- **Others:** `attr` (GSAP), `use` (Svelte's and Solid 1's directive), `listeners` (Vue 2's `$listeners`, removed; `vrfc:0031-attr-fallthrough.md:12`).
- **Vue's stated reasons for flattening** (`vrfc:0008-render-function-api-change.md:79-102`). The nested shape came from Snabbdom, "so that the diffing logic can be modular", and "It is also more explicit what each binding will be processed as." Its drawbacks:
  - "More verbose to write";
  - "`class` and `style` special cases are somewhat inconsistent";
  - "More memory usage (more objects allocated)";
  - "Slower to diff (each nested object needs its own iteration loop)";
  - "More complex / expensive to clone / merge / spread";
  - "Needs more special rules / implicit conversions when working with JSX".
- **And what flattening cost:** "how each property is handled internally becomes a bit implicit", with prefixes `attr:`, `prop:` and `on:` floated as "equivalent to 2.x's nesting" (`:306-322`). Solid 1 had those prefixes and Solid 2 removed them (`rfc07:25`).

### What it means for the proposal

- **Both names have precedent.** `on` matches exactly. `props` matches the headless libraries, and differs from Snabbdom and Vue 2, where the same contents were `attrs`.
- **Vue's memory and diff reasons do not carry over** (*inferred*): they are about an object allocated per element per render, and a part is written once.
- **Two of Vue's reasons do carry over.** "More complex to clone / merge / spread": parts join key by key, and `props`, `on` and `style` each need their own rule. "Special cases are somewhat inconsistent": the proposal has three rules already (targets and `style` merge, `props` later wins, `on` both run).
- **Vue's reason for nesting is the proposal's reason.** "More explicit what each binding will be processed as": an `on` listener is attached differently from an `onKeyDown` prop, and the key says so.

## G. Behaviours as functions handed the element

- **Solid 2 removed `use:` and made `ref` take factories.** "treats 'directives' as a first-class **ref** pattern" (`rfc07:66-72`). The recommended form has two phases: a setup half that "runs owned at component creation — primitives and `onCleanup` live there", and an apply half that "is unowned and only captures the element" (`mig:649-665`; `rfc07:100-125`). The RFC gives no longer argument for the removal than the single composition point.
- **Svelte moved from actions to attachments, and said why.** Actions: "you can't use them on components", "it's not reactive", and "you can't spread them, so if you want to add both attributes and behaviours you have to jump through hoops", with a link to Melt UI's docs (sveltejs/svelte#15000). An action returned `{ update, destroy }`; an attachment is a function run in an effect that returns its cleanup (`sv:…/09-@attach.md:6-8`; `fromAction` converts one to the other, `sv:packages/svelte/src/attachments/index.js:96-113`). The docs now say of `use:`: "consider using attachments instead, as they are more flexible and composable" (`sv:…/13-use.md:5-6`).
- **Vue keeps directives with lifecycle hooks and steers people off them.** They are "mainly intended for reusing logic that involves low-level DOM access on plain elements", "should only be used when the desired functionality can only be achieved via direct DOM manipulation", and are "not recommended" on components (`vdocs:guide/reusability/custom-directives.md:26`, `:119`, `:272-273`). Stateful logic goes in composables (`:26`).
- **React converged on hooks that return props** (React Aria, Floating UI, Downshift). Floating UI describes its interaction hooks as doing "two things: they create Effects inside themselves that work independently, and also return event handlers intended to be passed to the elements" (`fui:website/pages/docs/useInteractions.mdx:20-23`). They are handed a `context` from `useFloating` (`:39-48`), as a function part is handed its ward.
  - **Its warning:** "Don't conditionally pass values into the interactions array … each Hook also has Effects that register independent event handlers globally", so each hook takes an `enabled` option (`:52-62`).
- **Zag went another way: a state machine and a pure `connect`.** The machine is free of any framework, and `connect` maps its state to props. It is never handed the element: "Zag depends heavily on pure DOM queries to identify elements. This means every element part needs to have a unique id" (`zag:website/data/guides/composition.mdx:46-47`).
- **Motion's features have `mount()` and `unmount()`, internally.** `HoverGesture`, `PressGesture` and `FocusGesture` extend `Feature` (`fm:es/gestures/hover.mjs:14-25`). It is not a public extension point.

### What it means for the proposal

- **A function part is the shape Solid 2, Svelte 5 and React's headless libraries converged on:** a function with effects and cleanup that returns what goes on the element. Solid's owned setup is the part's body, and its unowned apply is the ward's `ref`.
- **(d) is the shape two ecosystems left.** Svelte dropped `{ update, destroy }` for a function, and Solid dropped the directive namespace.
- **Solid's timing rule applies to the example.** "a factory's setup half runs during render before any element exists" (`mig:670`). The example calls `list.controller.item(value, ward.element, ward.place)` in the body, so `ward.element` has to be an accessor read later, never the element.
- **A function part is tied to the binding.** It calls Solid's `onCleanup`. Zag is the precedent for behaviours that cross frameworks, and it gets there by using no framework primitive and no element. Point 4 says a part using `props` or `on` is tied to its Environment; a function part is also tied to Solid.
- **Floating UI's `enabled` is a question for parts:** what turns a function part off once its effects are running.

## Where the proposal should change

1. **Do not make `defaultPrevented` the only way a part and the app defer to each other.** It cannot be raised for `focusout` (the example's own event), nor from a passive listener (DOM Standard; UI Events), and Downshift left it because it also cancels the browser's default (downshift-js/downshift#353, #358). Add a claim the library owns, as Downshift, Motion and the old Melt UI each did: for example a `WeakSet` behind `ward.claim(event)` and `ward.claimed(event)`. Keep `preventDefault()` for what it means to the browser.
2. **Say which way deferring flows, and give the app a way to go first.** On Solid a part's `on` listener runs before the element's own `onKeyDown` and before its children's (`web.js:472-473`; `sdocs:137-165`; `sv:…/01-basic-markup.md:118-123`). Every props-based library runs the app first. Two fixes with precedent:
   - let the app list its own handlers on the ward, so order is the order of parts (Floating UI's and Downshift's "pass your handlers through the getter");
   - have a part's key handlers ignore events that started in a child, as Motion's `Reorder` does (`event.target !== currentTarget`), so an input or button inside the element keeps its keys.
3. **Give `on` entries listener options.** Passive and capture are why ref-attached listeners exist at all (use-gesture's `target`; `rfc07:133-140`). Solid's `addEvent` already accepts a listener object that carries its own options (`web.js:633`), which is one form to copy. Pick the default on purpose: Motion's is passive, the DOM's for an element is not.
4. **Merge the `props` keys that every prior art merges.** `aria-describedby` and `aria-labelledby` should join (`rx-slot:98-99`), and `class` should join as `style` already does. For any other key set by two parts, warn in development: a `tabindex` or `role` lost to a later part is silent otherwise.
5. **State the "never `stopPropagation()`" rule as the DOM Environment's, with its reason.** The reason is delegation (question B). In a scene it is how occlusion is expressed (`r3f:docs/API/events.mdx:59-64`), and React Aria's default is to stop (question C), so a part author coming from either will expect the opposite.
6. **Promise portability per term, not for the whole top level.** Publish which motion terms each Environment implements, as Reanimated's table does, and make a term an Environment lacks a development error. Motion's `motion.mesh` accepted `exit` and did nothing (motiondivision/motion#1423).
7. **Say that a function part is tied to the binding** as well as to any Environment whose `props` or `on` it uses (question G).
8. **Decide and document three lifetimes** before building `on`: when the listener is added (Solid's refs run on a detached clone, where Svelte had to defer pointer, touch and wheel listeners), who removes it (refs are unowned; Motion uses one `AbortController`), and that it misses events replayed after hydration.
9. ~~**Protect the ward's `ref`, or say that it is fragile.**~~ Withdrawn: run in a browser, a `ref` written after a ward's spread runs beside the ward's, and the ward keeps its element (*Run since*, below). The inference was from the runtime's `spread` alone.

**The strongest remaining risk** is the order in point 2. Everything else is an addition. That one changes what the proposal's central rule can promise: with `on`, a part can take an event from the app, and nothing the app writes in JSX can take one from a part.

## Run since, in a real browser

Four things this note read and did not run, run on 2026-11-25 as a throwaway test in the Solid 2 binding's browser project (Chromium, `solid-js@2.0.1`), then removed. Two confirm it and two correct it.

| What was run | What happened |
|---|---|
| A `keydown` on a child button. Its parent has a listener added through its `ref` and its own `onKeyDown`; the button has an `onKeyDown` | The `ref` ran with the element not yet connected. Then, in order: the `ref`'s listener on the parent, the child's `onKeyDown`, the parent's `onKeyDown` |
| The same, the `ref`'s listener calling `stopPropagation()` | The `ref`'s listener alone. Neither `onKeyDown` ran, the child's included |
| A real pointer press on an element whose `pointerdown` listener was added in its `ref`, before it was connected | The listener heard it |
| `<div {...props} ref={mine}>`, the spread carrying a `ref` of its own; and the same with a hook's ward as the spread | Both refs ran, the spread's first. The ward still had its element: it heard a hover |

- **Confirmed: a listener from the `ref` runs before every delegated handler,** the element's own and its children's (question B, change 2). And the `stopPropagation()` rule is as hard as question B says: one call silenced every `onKeyDown` on the path.
- **Corrected: a `ref` written after a ward's spread does not drop the ward's.** Solid 2 runs both. Question A's last bullet and change 9 are wrong on Solid 2, and the ward's `ref` isn't the fragile slot they describe.
- **Not reproduced: pointer listeners lost on a detached clone.** One added in a `ref`, before insertion, heard a real press. Svelte's workaround was for Chrome 125; this run doesn't say which versions are affected.

## On this library's own side

Read in the code the same day, for what the proposal's example leans on.

- **A function part can hear every drag sample at the moment a Reorder item's private tap does.** The tap and the ward's own sample listeners, what a drag sensor given the ward reads, are called one after the other from the same function for each sample (`packages/solid/src/ward.tsx:1546-1551`, `packages/solid/src/lifecycle.ts:420-422`). A reorder written as a part wouldn't run a frame behind.
- **The split between motion terms and an Environment's own is already in the types.** Core's `SpineConfig` is "what the spine reads of an element's config", and "every binding's config extends it, with its Environment's own props beside" (`packages/core/src/unstable/Config.ts:297-304`); the DOM's `WardConfig` extends it (`packages/dom/src/unstable/WardConfig.ts:678-679`). A portable part has a type to be. A part's config is typed off the DOM binding's ward today (`packages/solid/src/hooks/part.ts`), which is the coupling to undo first.
- **In a scene `on` would have little to say yet.** A three.js Stage's input reports hover and press, by a raycast, and drag (`packages/three/src/ThreeInput.ts`), which a ward's gestures already cover.
- **What the group needs of an item is small and structural:** its layout box, its drag offset and its box's version, a call to raise it, and optionally its place on screen (`packages/dom/src/internal/reorder.ts:86-101`). A Batch's member registers the same shape.
- **Open: the keys an item takes.** A private flag keeps Enter and Space from the item's press gesture (`packages/solid/src/ward.tsx:1302`). A claim of the library's own (change 1) is what would replace it, with the press gesture checking the claim.
- **For keys, the binding already listens the way change 2 asks, and already has a convention** (read after the rest, at the owner's question of whether developers would have to learn a claim). `keyboard(target)` "listens on the target's window, in the bubble phase, for the keys at the target or inside it: there it runs after the page's own handlers (the element's, and Solid's delegated ones on the document), so `handled` (`defaultPrevented`) says whether one took the key, and a consumer can still `handle()` it (`preventDefault()`)", one listener a window walking the key's path innermost first (`packages/dom/src/internal/input.ts:11-17`, `:373-374`; ADR-0037). A keyboard press doesn't start on a key already handled (`packages/core/src/Recognizer.ts:388`).
  - **So for keys the app already goes first, and the mark is the browser's own.** A part's key listener that rode this feed, where a Reorder item's does today, would run after every `onKeyDown` in the page's markup with nothing listed and nothing new to learn. Change 1's own claim is then for what `preventDefault()` can't say, which for keys is nothing; and change 2's order problem is `addEventListener` on the element's, not this feed's.
  - **Pointer and focus differ:** a pointer's listeners are a set per element, a held pointer's on the window in the capture phase, focus's on the window in the capture phase (`input.ts:428`, `:655`, `:706`).
- **Corrected: Solid 2's config has no gesture callbacks.** The proposal as briefed, and its example, put `onDragStart`, `onDrag` and `onDragEnd` at a part's top level as "the library's own callbacks". Those are Solid 1's. Solid 2 leaves out every gesture, animation and layout-animation callback, "so on a Solid 2 element `onDrag`, `onDragStart` and `onDragEnd` are the DOM's HTML drag-and-drop events" (`packages/solid/src/motion-props.ts:167-181`); a gesture is heard through the ward's `next`, `each` and `when`.
  - **So the clash question E records is already settled on Solid 2,** the way question E says Motion never did, and there is no top-level callback for a DOM listener to be confused with.
  - **And a reorder written as a part has no public way to hear each drag sample as it comes.** An event read through `when` is an effect's, run a flush on. The lifecycle hands every sample to a drag sensor at once (above); a part would need that handed to it too.

## Not verified

- **Whether Chrome still drops pointer listeners added to a detached clone** in any version. It didn't in the run above; Svelte's workaround is still in its source at 5.59.2, and no Chromium bug was read.
- **The cost of one native listener per event per element** against delegation. Solid's docs assert the benefit; no number was found or measured.
- **Why Melt moved from an action to spread attributes.** Its repos give no reason; Svelte's PR points at Melt's docs as the "hoops".
- **Solid's reasons for removing `use:`** beyond the RFC's sentences. No discussion thread was read.
- **Why React Aria returns props objects.** Its API and source were read, not a design rationale.
- **Which Downshift release stopped honouring `defaultPrevented`.** #358 added the flag beside it in 2018; the current source checks only the flag.
- **Whether a focused element fires `focusout` when a keyed list moves it.** Motion's comment (`fm:es/components/Reorder/Item.mjs:62-67`) is about React suppressing that blur; the native behaviour, and so what a part's `on.focusout` would see, was not checked.
- **Whether react-three-fiber's events carry a usable `defaultPrevented`.** Only its docs' propagation section was read.
- **React Native's own props and event docs,** and Reanimated beyond four docs pages.
- **The tallies in questions A and C** (which libraries hand handlers as props, which use `defaultPrevented`) are over the libraries read here, not a survey.
- **Kobalte 2 is an alpha** built against `solid-js@2.0.0-rc.16`; its patterns may change.
- **The specs were first read through a summarising fetch,** then the three quoted facts were checked against the fetched HTML: the canceled-flag sentence, the default passive value, and `focusout`'s "Cancelable: No". The other event types' rows were not re-checked that way, except `keydown` and `blur`.
