---
"@wardic/dom": patch
---

A `layout` element whose ward was made outside a Solid 2 `<Loading>` no longer grows from the top left of the page as the boundary reveals it (#1024). The ward's projection node took its first measure while the boundary still held the element off the page, at 0×0 on the viewport's origin, and the next layout pass animated from that empty box. A node never measured is now left unmeasured while its element isn't on the page: its first box is the one read once it's there, which doesn't animate.

```tsx
const button = ward({ layout: true })
return (
  <Loading fallback={<p>Loading…</p>}>
    <button {...button}>{product().name}</button>
  </Loading>
)
```
