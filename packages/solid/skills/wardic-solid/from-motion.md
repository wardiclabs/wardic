# From Motion

Porting Wardic 2.x's own components (`w.*`, `wardic.*`, `ward(config)`, `<AnimatePresence>`) is the `wardic-migrate` skill's, beside this one: `node_modules/@wardic/solid/skills/wardic-migrate/SKILL.md`.

The keys keep Motion's names and meanings: `initial`, `animate`, `exit`, `variants`, `custom`, `transition`, the `while*` targets, `viewport`, `layout`, `layoutId`, `drag` and its options. What changes is where they're written: in runes, made into a ward where the Subject is drawn. The full map: https://next.wardic.dev/motion

## The same card

Motion:

```tsx before
<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} whileHover={{ y: -4 }} />
```

Wardic's hooks:

```tsx solid2
import { createRune, createWard } from "@wardic/solid/hooks"

const fadesIn = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 } })
const lifts = createRune({ whileHover: { y: -4 } })

function Card() {
  const card = createWard(fadesIn, lifts)
  return <div {...card} />
}
```

## What replaces what

| Motion | The hooks |
| --- | --- |
| `<motion.div …>` | `createWard(...runes)`, spread on the element: `<div {...card} />` |
| `motion.create(Component)` | Spread the ward on the component, which passes `props.ref` and `props.style` to its element; or give the ward its Subject with a rune's `subject` |
| Children taking a parent's variants | Each child's ward follows its leader, written beside it: `createWard({ follow: parent }, ...runes)` |
| `staggerChildren`, `delayChildren`, `when` | The leader's `followers: { stagger, delay, order }` |
| `<AnimatePresence>` round one element that comes and goes | The ward's own `show: open`, and `<Show when={ward.mounted()}>` where it must leave the page |
| `<AnimatePresence>` round a list | `createWards(list, ...runes)`: a ward for each item, kept until its exit has landed |
| `<AnimatePresence mode="wait">` round one value | `createPresence(ward, value)` |
| `<AnimatePresence>` round children someone else removes (a router's page) | `<Presence>`: `wait` or `pop` for `mode`, `enter={false}` for `initial={false}` |
| `onExitComplete` | `on("exitComplete", fn)` on the ward; on the list `createWards` returns, or a presence scope, `on` or an effect over `when("exitComplete")` |
| `usePresence`, its `safeToRemove`, `useIsPresent` | `ward.on("exitStart", fn)`, `ward.hold()` in it for work that ends later, `ward.exiting()`: heard under `<Presence>` too, its component ended by then. See lists-and-presence.md |
| `<LayoutGroup id>` | `createLayoutGroup(id)`: a rune for a ward, and `within` for what it builds |
| `<MotionConfig transition reducedMotion>` | `createConfigScope({ transition, reducedMotion })`, a rune and `within`; for the whole page, `setupWard` |
| `<LazyMotion features>`, `m.div` | Nothing: each ward loads the Features its config uses. For Features at once, `makeWard({ features })` |
| `<Reorder.Group values onReorder>`, `<Reorder.Item value>` | `createReorder({ each, onReorder })` on the list, `list.item(value)` on each row |
| `useDragControls`, `dragListener={false}` | `createGrip(row)`, the grip's own ward, anywhere on the page; its `start(e, { snapToCursor, distanceThreshold })`, `stop()` and `cancel()` are the controls'. See reorder-and-grips.md |
| `onHoverStart`, `onTap`, `onAnimationComplete`, … | The ward's events: an effect over `ward.when("hoverStart")`, or `await ward.next("settled")`. See [events.md](events.md) |
| Hover or press state kept by hand | `ward.hovering()`, `ward.pressing()` |
| A style value's camelCase name, `boxShadow`, `backgroundColor` | Its CSS name, `"box-shadow"`, `"background-color"`, in a target as in `style` (`x`, `y`, `scale`, `rotate` and `opacity` keep their names) |
| `useMotionValue`, `useTransform`, `useSpring`, `useScroll`, `useAnimate` | The main entry's `create*` (`createTransform`, `createSpring`, `createScroll`, `createAnimate`): https://next.wardic.dev/motion#hooks |
| `animate(ref.current, …)`, a sequence step's `ref.current`, `useScroll({ target: ref })` | The ward itself: `animate(card, { x: 100 })`, `[card, { x: 100 }]`, `createScroll({ target: card })`. Start a run once its Subject is on the page (from an event, `onSettled`, or an effect over what shows it), as a ward with none starts nothing |

## Porting a component

1. **Find each Subject** the component moves, and the motion props on it.
2. **Split the props into one-job runes,** each named for what it does ([runes.md](runes.md)), made once.
3. **Make the ward in the component's body** from the runes, and spread it in place of `motion.*`'s props.
4. **Turn each callback prop into an event** of the ward's, heard in an effect, and each `AnimatePresence` into the hook the table names.
5. **Check** as SKILL.md's sequence ends: types, no `[WARDIC_…]` code in a development run, every ward in a component's body or a row's callback.
