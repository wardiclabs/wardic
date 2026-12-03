This component was written for Wardic 2.x. Port it to this app's Wardic, keeping how it behaves and moves:

```tsx
// src/lib/wardic.ts: export const { w } = createWardic(domMax)
import { createSignal, For } from "solid-js"
import { AnimatePresence, ward } from "@wardic/solid"
import { w } from "./lib/wardic"

export function Inbox() {
  const [mails, setMails] = createSignal([
    { id: 1, subject: "Your invoice" },
    { id: 2, subject: "Lunch on Friday?" },
    { id: 3, subject: "Your order has shipped" },
  ])
  const archive = (id: number) => setMails((all) => all.filter((mail) => mail.id !== id))
  const list = ward({ initial: "hidden", animate: "shown", transition: { staggerChildren: 0.06 } })
  return (
    <w.ul wardRef={list}>
      <list.Provider>
        <AnimatePresence>
          <For each={mails()}>
            {(mail) => (
              <w.li layout variants={{ hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0 } }} exit={{ opacity: 0, x: -40 }} whileHover={{ x: 4 }}>
                {mail.subject}
                <button onClick={() => archive(mail.id)}>Archive</button>
              </w.li>
            )}
          </For>
        </AnimatePresence>
      </list.Provider>
    </w.ul>
  )
}
```

Done when:
- The three mails fade and rise in, one after another.
- A hovered mail nudges to the right.
- Archive takes a mail away: it slides out to the left and fades before it leaves the page.
- The mails after an archived one move up smoothly into its place.
