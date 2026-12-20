---
"@wardic/core": patch
---

An `animate` call made on a Subject before its ward has mounted now behaves as one made after the mount: a later `animate` takes the keys it draws, and they hold (#1128). The earlier call ran on a spine of its own, which a later call through the ward's never stopped, so the earlier animation came back each frame: a Stage's `animate` in a ward's component's body, or one begun from a ward's element's `ref`, which a later call couldn't stop. A ward mounting on a Subject now takes over the animations already running on it: they run on through its spine from where they are, with the keys each still draws, their controls working as before, and a key the ward's own target names stays theirs until that target changes. One played again after the mount, sought or completed, runs through the ward's spine too.
