---
"@wardic/core": patch
---

Under reduced motion, a leave can hold its positional keys where they are. A reduced-motion snap leg now says where it lands (`RetargetLegs.Snap.reducedEnd`), and `RetargetLegs.heldOnLeave` splits a leave's legs into those snaps and the legs that move the rest. The spine's new `leaving` option, read at each Retarget, holds the snaps and lands them as the leave's other keys land, so the run still ends where its target says. A variant context's new `leaving` tells a Variant child its parent is leaving (`VariantTree.leavingWith`), so a child that takes the parent's names holds its keys too. A leave of positional keys alone lands at once, as before. Motion's exits snap as any run does: this is Wardic's own.
