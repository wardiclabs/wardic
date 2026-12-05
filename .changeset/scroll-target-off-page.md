---
"@wardic/dom": patch
"@wardic/solid": patch
---

`createScroll`'s values hold where they were while its `target` is off the page (#1081). A target taken off by a `<Show>`, say, sent the progress to 1, where it stayed however the container scrolled: the DOM's `ScrollSource` went on measuring the detached element. It no longer measures a target that isn't on the page, so the values hold until it's back, and a `target` given as an accessor follows the next one, as before.
