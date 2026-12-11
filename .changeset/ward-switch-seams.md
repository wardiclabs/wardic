---
"@wardic/core": patch
"@wardic/dom": patch
---

What Solid's hooks need of core's ward before they move onto it (#1124's PR 4, ADR-0078).

- **`@wardic/core`:**
  - A Subject's setup is told the gestures its ward asks for (`SetupAt.asked`), its runes', its reads' and its listeners'.
  - A ward's maker may say it has no entrance (`MakeOptions.enter: false`): its first Subject starts where its `animate` is, as under a presence that holds its first render, and a `fresh` attach starts from its `initial`.
  - A ward under a presence tells it its `key` as it's attached, as an element's ref does, so a child back under that key takes over from its leaver.
  - A ward's maker may give it a reactivity of its own (`MakeOptions.reactivity`), which its triggers, memos, signals and watches are made with, its setups' too (`SetupAt.reactivity`).
  - A read before anything is drawn gives, past its `initial`, what its Environment gives at rest (`restOf(key, config)`), else the key's identity.
  - A ward's start, its variant node and its Animation controls are worked out at their first need, its first read, its first attach or the first ward to follow it, so a slot filled before then is part of them. A follower takes its place with its leader as it's made (`VariantNode.join`).
  - What an attach reads of its ward is read untracked, and its `ref`s run as the binding's reactivity finds them, so a read in one is its author's to say.
  - An Environment may tell a Subject's own focus beside a focus within it (`Ward.OWN_FOCUS`): it turns `whileFocus`'s entry and reaches no listener.
  - A ward with no entrance hands its followers none: they start where its `animate` names.
  - A ward asks for a gesture by the keys its runes give, its value unread as it's made, a key given with no value among them; `DomWard`'s `drag` too, its drag answered only where it drags. A follower with no `variants` reads none of its names to take its place. A binding may read what a ward's first need decides on where it tracks it, in the computation that attaches it (`Ward.readsAtAttach`: its `while` keys, and a Variant child's place with its leader, taken there where its maker says so, `MakeOptions.readsTracked`), so a value still loading holds that computation, never the render it's made in. A ward's first need reads its node's values before it makes anything, and works it out at its next need where one is still loading; a follower's leader's context is read where it's needed.
- **`@wardic/dom`:** a page ward tells `ready` once every Feature it asks for is on the page: the gestures it asks for, its layout's, and the Features its binding gave it. A ward that asks for none is ready as it's attached. A binding that renders `style` hands a ward the Live style it feeds (`given.live`), which its element follows, its setup making none of its own. Each element's setup watches with its ward's reactivity, and loads with the page's. A page ward's read at rest is its `style`'s. `DomWard.layer(page, { callbacks: false })` builds a layer whose wards call no rune's callbacks, their events still told. A ward with `whileFocus` and `whileFocusWithin` draws the first while the focus is on it and the second while it's inside, its `focusStart` and `focusEnd` told once a change and naming what had the focus. A ward whose own Features are still on their way waits for them, bringing none of its own meanwhile. A ward given `affectsLayout` false (`given.affectsLayout`) tells the page's layout nothing as it pops and goes.
