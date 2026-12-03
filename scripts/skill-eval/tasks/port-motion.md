Port this React component, written with Motion, to this Solid 2 app, keeping how it behaves and moves:

```tsx
import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"

const list = { hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }
const item = {
  hidden: { opacity: 0, x: 40 },
  visible: { opacity: 1, x: 0 },
  exit: { opacity: 0, scale: 0.9 },
}

export function Notifications() {
  const [notes, setNotes] = useState([
    { id: 1, text: "Your order has shipped" },
    { id: 2, text: "A new message from Ada" },
    { id: 3, text: "Your password was changed" },
  ])
  const dismiss = (id: number) => setNotes((all) => all.filter((note) => note.id !== id))
  return (
    <motion.ul variants={list} initial="hidden" animate="visible">
      <AnimatePresence>
        {notes.map((note) => (
          <motion.li key={note.id} layout variants={item} exit="exit" onAnimationComplete={(name) => name === "visible" && console.log("shown", note.id)}>
            {note.text}
            <button onClick={() => dismiss(note.id)}>Dismiss</button>
          </motion.li>
        ))}
      </AnimatePresence>
    </motion.ul>
  )
}
```

Done when:
- The three notifications slide in from the right and fade in, one after another.
- Dismiss takes a notification away: it fades and shrinks out before it leaves the page.
- The notifications after a dismissed one move up smoothly into its place.
- "shown" is logged with each notification's id once its entrance lands.
