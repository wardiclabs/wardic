---
"@wardic/solid": patch
---

A reorder of a `createWards` list no longer re-runs every row (#1186). Its rows hear the list only when an item comes, goes or is made again, keyed or not.
