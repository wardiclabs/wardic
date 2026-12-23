---
"@wardic/dom": patch
---

A layout element in a web component's shadow root, or slotted into one, animates with the layout around it as it's drawn (#1167). A `layout` parent outside the shadow root now corrects its scale, where it was stretched with the parent. The scroll of a container outside, or of one inside the component between a slot and its host, no longer reads as a move. A page pays for this only once it has a layout element in or under a shadow root. A closed shadow root's slots can't be read, so content slotted into one is measured at the host. So is content mounted before its custom element was defined, unless a layout element sits inside that element's shadow root.
