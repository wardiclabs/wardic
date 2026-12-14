/**
 * `bench:solid --v2`'s page (#209): `page.tsx`'s `wardic` page on the Solid 2 binding,
 * `@wardic/solid` (#566; `unstable/v2` before), the same N `wardic.div`s and the same rounds, built with Solid 2's
 * compile. The runner pairs it with `page.tsx` on the same head. `?kind=retained` (#318) and
 * `?kind=retained-reorder` (#379) are `page.tsx`'s, on this binding: wards with `whileHover` and
 * `whileTap`, and `Reorder.Item`s in one `Reorder.Group`, for the runner's heap readings.
 * `?kind=layout` (#385) is `page.tsx`'s too: #383's tree of 1,331 `layout` wards and its four scenes,
 * each scene's landing the promise this binding's `animateLayout` returns.
 *
 * `--reorder` (probe: hooks-first, the Reorder round): `?kind=reorder-group` is `page.tsx`'s Reorder group,
 * on this binding, timed head against base.
 *
 * `?kind=hooks` (#1124's PR 4, Q3), in the default run: N hooks wards (`createWard`, nothing set up), each
 * with the `wardic` page's fade, `whileHover`, `whileTap` and a `show`, timed, sampled and, as
 * `?kind=retained-hooks`, read for what they keep, head against base.
 *
 * `--features` (#460 Q3): `page.tsx`'s feature pages on this binding (`?kind=keyframes`, `auto`,
 * `transition-end`), and two of its own:
 * - `?kind=ward`: the `wardic` page's elements as wards, each spread on a `div`;
 * - `?kind=tapped` (#427): the same wards, each element reading `isPending(() => card.tapped())`,
 *   which asks for its press, so it's read against `ward`.
 */
import { DomLive } from "@wardic/dom"
import { type AnimateLayout, colors, domAnimation, Reorder, useAnimateLayout, useWardicRuntime, ward, wardic, WardicProvider } from "@wardic/solid"
// Today's presence, the `--hooks` rows pair's baseline: internal since its export was deleted (probe: behaviour-runes,
// after the scopes round), reached by its file, as the bench reaches every module of a side's sources.
import { AnimatePresence } from "@wardic/solid/presence"
// The hooks-first probe's entry (probe: hooks-first): not in the package's `exports`. The bench's resolver
// reads `@wardic/solid/<module>` as the side's `src/<module>`, and tsconfig.test.json maps this one for `tsc`.
import { createRune, createWard, elements, makeWard } from "@wardic/solid/hooks/index"
import { render } from "@solidjs/web"
import * as Bool from "effect/Boolean"
import { createContext, createSignal, flush, For, isPending, Show } from "solid-js"

const realRaf = window.requestAnimationFrame.bind(window)
const WHITE = "rgb(255, 255, 255)"
const BLUE = "rgb(0, 0, 255)"
const RED = "rgb(255, 0, 0)"

interface Target {
  readonly o: number
  readonly c: string
}

/** A feature page's values for a target (`--features`), `page.tsx`'s. */
interface Extras {
  readonly mo: number
  readonly mc: string
  readonly h: string
  readonly pe: "auto" | "none"
}
const EXTRAS: Readonly<Record<string, Extras>> = {
  [WHITE]: { mo: 0.6, mc: "rgb(255, 255, 0)", h: "auto", pe: "auto" },
  [BLUE]: { mo: 0.9, mc: "rgb(0, 255, 0)", h: "50%", pe: "none" },
  [RED]: { mo: 0.7, mc: "rgb(255, 0, 255)", h: "auto", pe: "auto" },
}
const extras = (t: Target): Extras => EXTRAS[t.c]!

const params = new URLSearchParams(location.search)
const n = Number(params.get("n") ?? "1000")
const kind = params.get("kind") ?? "wardic"
const [shown, setShown] = createSignal(false)
const [target, setTarget] = createSignal<Target>({ o: 1, c: WHITE })
const items = Array.from({ length: n }, (_, i) => i)

const style = document.createElement("style")
style.textContent =
  ".b{display:inline-block;width:8px;height:8px}" +
  // The layout page's tree: widths in percent, so doubling the root's scales every node.
  ".root{width:400px}.root.wide{width:800px}.root.padded{padding:16px}" +
  ".list{display:flex;flex-wrap:wrap;width:100%;margin:0;padding:0;list-style:none}" +
  ".item{position:relative;width:9%;height:8px;margin:1px;border-radius:2px;box-shadow:0 1px 1px rgb(0 0 0 / 0.2);background:#888}" +
  ".item.shifted{left:24px}.badge{display:block;width:50%;height:4px;border-radius:2px;background:#222}" +
  // The `auto` page: a container `50%` resolves against (12px; `auto` is 0, the elements being empty).
  ".fp{height:24px;overflow:hidden}" +
  // `--reorder`'s list (probe: hooks-first, the Reorder round), `page.tsx`'s: a `Reorder.Group` laid out by CSS grid.
  ".rl{margin:0;padding:0;list-style:none}.ri{background:#888}" +
  ".rg{display:grid;gap:4px;grid-template-columns:120px;grid-auto-rows:16px}.rg.grid{grid-template-columns:repeat(40,16px)}"
document.head.append(style)

/** `text` when `cond` holds, else nothing. */
const when = (cond: boolean, text: string): string => {
  if (cond) return text
  return ""
}

// `?kind=layout` times each frame's rAF callbacks (#385), and the own-size scene the ResizeObserver's
// deliveries with the microtasks each queues (#504), as `page.tsx` does.
let timing = false
const frameJs = new Map<number, number>()
let timingObserver = false
let currentFrame = 0
const addFrameJs = (frame: number, ms: number): void => {
  if (timing) frameJs.set(frame, (frameJs.get(frame) ?? 0) + ms)
}
if (kind === "layout") {
  window.requestAnimationFrame = (callback: FrameRequestCallback): number =>
    realRaf((time) => {
      currentFrame = time
      const t0 = performance.now()
      try {
        callback(time)
      } finally {
        addFrameJs(time, performance.now() - t0)
      }
    })
  const RealObserver = window.ResizeObserver
  window.ResizeObserver = class extends RealObserver {
    constructor(callback: ResizeObserverCallback) {
      super((entries, observer) => {
        const frame = currentFrame
        const t0 = performance.now()
        try {
          callback(entries, observer)
        } finally {
          if (timingObserver) queueMicrotask(() => addFrameJs(frame, performance.now() - t0))
        }
      })
    }
  }
}
const host = document.createElement("div")
document.body.append(host)
const Wardic = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>
        {() => (
          <wardic.div
            class="b"
            initial={{ opacity: 0, "background-color": "rgb(0, 0, 0)" }}
            animate={{ opacity: target().o, "background-color": target().c }}
          />
        )}
      </For>
    </Show>
  </WardicProvider>
)
const Keyframes = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>
        {() => (
          <wardic.div
            class="b"
            initial={{ opacity: 0, "background-color": "rgb(0, 0, 0)" }}
            animate={{ opacity: [null, extras(target()).mo, target().o], "background-color": [null, extras(target()).mc, target().c] }}
          />
        )}
      </For>
    </Show>
  </WardicProvider>
)
const Auto = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <div class="fp">
        <For each={items}>
          {() => (
            <wardic.div
              class="b"
              initial={{ opacity: 0, "background-color": "rgb(0, 0, 0)", height: 0 }}
              animate={{ opacity: target().o, "background-color": target().c, height: extras(target()).h }}
            />
          )}
        </For>
      </div>
    </Show>
  </WardicProvider>
)
const TransitionEnd = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>
        {() => (
          <wardic.div
            class="b"
            initial={{ opacity: 0, "background-color": "rgb(0, 0, 0)" }}
            animate={{ opacity: target().o, "background-color": target().c, transitionEnd: { "pointer-events": extras(target()).pe } }}
          />
        )}
      </For>
    </Show>
  </WardicProvider>
)
/** A ward of the `wardic` page's element. */
const wardOf = () =>
  ward({
    initial: { opacity: 0, "background-color": "rgb(0, 0, 0)" },
    animate: () => ({ opacity: target().o, "background-color": target().c }),
  })
const WardBox = () => {
  const card = wardOf()
  return <div class="b" {...card()} />
}
/** `WardBox`, its element reading its last tap's pending, which asks for the press. */
const TappedBox = () => {
  const card = wardOf()
  return <div class="b" {...card()} data-p={when(isPending(() => card.tapped()), "1")} />
}
const Wards = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>{() => <WardBox />}</For>
    </Show>
  </WardicProvider>
)
const Tapped = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>{() => <TappedBox />}</For>
    </Show>
  </WardicProvider>
)
const Retained = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>
        {() => <wardic.div class="b" initial={{ opacity: 0 }} animate={{ opacity: 1 }} whileHover={{ opacity: 0.9 }} whileTap={{ opacity: 0.8 }} />}
      </For>
    </Show>
  </WardicProvider>
)
const RetainedReorder = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <Reorder.Group values={items} onReorder={() => undefined}>
        <For each={items}>{(item) => <Reorder.Item value={item} class="b" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />}</For>
      </Reorder.Group>
    </Show>
  </WardicProvider>
)
// `?kind=reorder-group` (`--reorder`, probe: hooks-first, the Reorder round): `page.tsx`'s page on this
// binding, N `Reorder.Item`s in a `Reorder.Group` with its `axis` given, in a column (`?layout=column`) or a
// grid of 40 columns (`?layout=grid`), reordered by a drag: the hooks' utilities on a head of the round, the
// components they replace on a base before it.
const reorderGrid = params.get("layout") === "grid"
const REORDER_COLUMNS = 40
const REORDER_AXIS = Bool.match(reorderGrid, { onTrue: () => "xy" as const, onFalse: () => "y" as const })
const REORDER_SPRING = { type: "spring", stiffness: 400, damping: 40 } as const
const [order, setOrder] = createSignal<ReadonlyArray<number>>(items)
const reorderValues = (values: Array<number>): void => {
  setOrder(values)
}
const ReorderGroupPage = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <Reorder.Group class={`rl rg${when(reorderGrid, " grid")}`} values={order()} onReorder={reorderValues} axis={REORDER_AXIS}>
        <For each={order()}>{(value) => <Reorder.Item class="ri" value={value} transition={REORDER_SPRING} />}</For>
      </Reorder.Group>
    </Show>
  </WardicProvider>
)
// `?kind=layout` (#385): #383's tree, its scenes' four switches, and the hook its scenes call.
const LISTS = Array.from({ length: 10 }, (_, i) => i)
const ITEMS = Array.from({ length: 99 }, (_, i) => i)
const [padded, setPadded] = createSignal(false)
const [reversed, setReversed] = createSignal(false)
const [shifted, setShifted] = createSignal(false)
const [wide, setWide] = createSignal(false)
// The own-size scene's item (#504), as `page.tsx`'s.
const [grown, setGrown] = createSignal(false)
const OWN_SIZE = { type: "tween", ease: "linear", duration: 0.5 } as const
const ownWidth = (): string => {
  if (grown()) return "20%"
  return "9%"
}
let animateLayout: AnimateLayout | undefined
const orderOf = (list: number): ReadonlyArray<number> => {
  if (list === 0 && reversed()) return [...ITEMS].reverse()
  return ITEMS
}
const rootClass = (): string => `root${when(wide(), " wide")}${when(padded(), " padded")}`
const itemClass = (list: number, item: number): string => `item${when(list === 5 && item === 0 && shifted(), " shifted")}`
const LayoutTree = () => {
  animateLayout = useAnimateLayout()
  return (
    <wardic.div class={rootClass()} layout>
      <For each={LISTS}>
        {(list) => (
          <wardic.ul class="list" layout>
            <For each={orderOf(list)}>
              {(item) => (
                <Show
                  when={list === 0 && item === 0}
                  fallback={
                    <wardic.li class={itemClass(list, item)} layout>
                      <Show when={item % 3 === 0}>
                        <wardic.span class="badge" layout />
                      </Show>
                    </wardic.li>
                  }
                >
                  <wardic.li class={itemClass(list, item)} data-own-size layout animate={{ width: ownWidth() }} transition={OWN_SIZE}>
                    <wardic.span class="badge" layout />
                  </wardic.li>
                </Show>
              )}
            </For>
          </wardic.ul>
        )}
      </For>
    </wardic.div>
  )
}
const Layout = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <LayoutTree />
    </Show>
  </WardicProvider>
)
// `--hooks` (probe: hooks-first): the hooks' wards against today's, on one Wardic instance's Features.
// `makeWard` is the page's, for the pages with no provider; a provider above still wins on the rest.
const hooks = makeWard({ env: DomLive, features: [domAnimation, colors], elements })
// Today's kept ward and Slim element on the same instance: its `w.ward` and `w.create`, today's forms (its
// `w.<tag>` is the hooks' utility). `createWardic`'s instance, until it was deleted from Solid 2 (probe:
// behaviour-runes, after the scopes round), was the same `wOf` over the same Features.
const today = { ward: hooks.w.ward, Div: hooks.w.create("div") }
const boxConfig = () => ({
  initial: { opacity: 0, "background-color": "rgb(0, 0, 0)" },
  animate: () => ({ opacity: target().o, "background-color": target().c }),
})
/** `?kind=instance-ward`: today's kept ward, a Wardic instance's, under a provider: the hooks' baseline. */
const InstanceWardBox = () => {
  const card = today.ward(boxConfig())
  return <div class="b" {...card()} />
}
const InstanceWards = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>{() => <InstanceWardBox />}</For>
    </Show>
  </WardicProvider>
)
/** `?kind=w-today`: today's `w.div`, a Wardic instance's, under a provider (probe: hooks-first, the gap grill's Q27). */
const TodayElements = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>{() => <today.Div class="b" initial={{ opacity: 0, "background-color": "rgb(0, 0, 0)" }} animate={{ opacity: target().o, "background-color": target().c }} />}</For>
    </Show>
  </WardicProvider>
)
/** `?kind=w-utility`: the hooks' utility `w.div` (Q27), each element's ward its `makeWard`'s, with no provider. */
const UtilityElements = () => (
  <Show when={shown()}>
    <For each={items}>{() => <hooks.w.div class="b" initial={{ opacity: 0, "background-color": "rgb(0, 0, 0)" }} animate={{ opacity: target().o, "background-color": target().c }} />}</For>
  </Show>
)
/** `?kind=hook-ward`: the hooks' `createWard` of one plain part, with no provider. */
const HookWardBox = () => {
  const card = hooks.createWard(boxConfig())
  return <div class="b" {...card()} />
}
const HookWards = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookWardBox />}</For>
  </Show>
)
/**
 * `?kind=hook-ward-provided`: the hooks' ward under a provider, as today's is. What a hooks ward
 * costs over today's with the page set up the same way: the provider's, not `makeWard`'s own.
 */
const HookWardsProvided = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>{() => <HookWardBox />}</For>
    </Show>
  </WardicProvider>
)
// `--setup` (probe: hooks-first): what of a provider a hooks ward retargets faster under. Each with no
// provider, against the same ward under one.
const Unused = createContext<number>(0)
/** `?kind=hook-ward-ctx`: no provider, under a context of Solid's that's nothing to Wardic: a provider's place in the tree, apart from what it gives. */
const HookWardsUnderContext = () => (
  <Unused value={1}>
    <Show when={shown()}>
      <For each={items}>{() => <HookWardBox />}</For>
    </Show>
  </Unused>
)
/** `?kind=hook-ward-built`: no provider, the page's own context built by the page itself, as a provider builds its, and not by its first ward. */
const HookWardsBuilt = () => {
  useWardicRuntime()
  return (
    <Show when={shown()}>
      <For each={items}>{() => <HookWardBox />}</For>
    </Show>
  )
}
/** `?kind=hook-parts`: the same ward of two parts, joined. */
const HookPartsBox = () => {
  const card = hooks.createWard({ initial: { opacity: 0, "background-color": "rgb(0, 0, 0)" } }, { animate: () => ({ opacity: target().o, "background-color": target().c }) })
  return <div class="b" {...card()} />
}
const HookParts = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookPartsBox />}</For>
  </Show>
)
// `--runes` (probe: hooks-first): what the number of runes costs a ward. The same keys every way: a
// fade's two, which the round animates, and gestures' targets, an exit, variants and settings, which
// nothing on the page ever turns on. Today's ward has them in its one config.
const HOVERS = { whileHover: { scale: 1.05 } } as const
const PRESSES = { whileTap: { scale: 0.95 } } as const
const FOCUSES = { whileFocus: { scale: 1.02 } } as const
const KEYED = { custom: 0 } as const
const LEAVES = { exit: { opacity: 0 } } as const
const VIEWS = { viewport: { once: true } } as const
const STYLED = { style: { "outline-width": "0px" } } as const
const NAMED = { variants: { dim: { opacity: 0.5 } } } as const
const fiveKeys = () => ({ ...boxConfig(), ...HOVERS, ...PRESSES, ...FOCUSES })
const tenKeys = () => ({ ...fiveKeys(), ...KEYED, ...LEAVES, ...VIEWS, ...STYLED, ...NAMED })
/** `?kind=instance-ward-5`: today's kept ward, five keys in its one config. */
const InstanceWard5Box = () => {
  const card = today.ward(fiveKeys())
  return <div class="b" {...card()} />
}
const InstanceWards5 = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>{() => <InstanceWard5Box />}</For>
    </Show>
  </WardicProvider>
)
/** `?kind=instance-ward-10`: the same, of ten keys. */
const InstanceWard10Box = () => {
  const card = today.ward(tenKeys())
  return <div class="b" {...card()} />
}
const InstanceWards10 = () => (
  <WardicProvider env={DomLive}>
    <Show when={shown()}>
      <For each={items}>{() => <InstanceWard10Box />}</For>
    </Show>
  </WardicProvider>
)
/** `?kind=hook-ward-5`: the hooks' ward of one rune, the five keys in it. */
const HookWard5Box = () => {
  const card = hooks.createWard(fiveKeys())
  return <div class="b" {...card()} />
}
const HookWards5 = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookWard5Box />}</For>
  </Show>
)
/** `?kind=hook-parts-5`: five runes, a key each. */
const HookParts5Box = () => {
  const card = hooks.createWard(
    { initial: { opacity: 0, "background-color": "rgb(0, 0, 0)" } },
    { animate: () => ({ opacity: target().o, "background-color": target().c }) },
    HOVERS,
    PRESSES,
    FOCUSES,
  )
  return <div class="b" {...card()} />
}
const HookParts5 = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookParts5Box />}</For>
  </Show>
)
/** `?kind=hook-parts-5-shared`: five runes, two of them each giving half of `initial` and half of `animate`: keys read across runes, and merged at each read. */
const HookParts5SharedBox = () => {
  const card = hooks.createWard(
    { initial: { opacity: 0 }, animate: () => ({ opacity: target().o }) },
    { initial: { "background-color": "rgb(0, 0, 0)" }, animate: () => ({ "background-color": target().c }) },
    HOVERS,
    PRESSES,
    FOCUSES,
  )
  return <div class="b" {...card()} />
}
const HookParts5Shared = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookParts5SharedBox />}</For>
  </Show>
)
/** `?kind=hook-parts-10`: ten runes, a key each. */
const HookParts10Box = () => {
  const card = hooks.createWard(
    { initial: { opacity: 0, "background-color": "rgb(0, 0, 0)" } },
    { animate: () => ({ opacity: target().o, "background-color": target().c }) },
    HOVERS,
    PRESSES,
    FOCUSES,
    KEYED,
    LEAVES,
    VIEWS,
    STYLED,
    NAMED,
  )
  return <div class="b" {...card()} />
}
const HookParts10 = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookParts10Box />}</For>
  </Show>
)
// The same runes, made by `createRune` as constants, as runes are written to be: each fixed and worked
// out once, and a ward made of them works none of it out again.
const MADE = {
  fades: createRune({ initial: { opacity: 0, "background-color": "rgb(0, 0, 0)" } }),
  moves: createRune({ animate: () => ({ opacity: target().o, "background-color": target().c }) }),
  hovers: createRune(HOVERS),
  presses: createRune(PRESSES),
  focuses: createRune(FOCUSES),
  keyed: createRune(KEYED),
  leaves: createRune(LEAVES),
  views: createRune(VIEWS),
  styled: createRune(STYLED),
  named: createRune(NAMED),
}
/** `?kind=hook-parts-5-made`: five runes, a key each, every one made by `createRune`. */
const HookParts5MadeBox = () => {
  const card = hooks.createWard(MADE.fades, MADE.moves, MADE.hovers, MADE.presses, MADE.focuses)
  return <div class="b" {...card()} />
}
const HookParts5Made = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookParts5MadeBox />}</For>
  </Show>
)
/** `?kind=hook-parts-10-made`: ten runes, a key each, every one made by `createRune`. */
const HookParts10MadeBox = () => {
  const card = hooks.createWard(MADE.fades, MADE.moves, MADE.hovers, MADE.presses, MADE.focuses, MADE.keyed, MADE.leaves, MADE.views, MADE.styled, MADE.named)
  return <div class="b" {...card()} />
}
const HookParts10Made = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookParts10MadeBox />}</For>
  </Show>
)
// `--keys` (#1124's PR 4, the eighth speed pass): what each key costs a ward, apart from how many runes give
// it. `?kind=hook-ward` is the fade's two keys in one rune; each `?kind=hook-ward-3-<key>` is that rune with
// one key more, and `?kind=hook-ward-10` the ten keys in one rune, against `hook-parts-10`'s ten runes.
/** `?kind=hook-ward-10`: the hooks' ward of one rune, the ten keys in it. */
const HookWard10Box = () => {
  const card = hooks.createWard(tenKeys())
  return <div class="b" {...card()} />
}
const HookWards10 = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HookWard10Box />}</For>
  </Show>
)
/** The keys `--keys` adds to the fade's two, one a page. */
const ONE_MORE = { hover: HOVERS, tap: PRESSES, focus: FOCUSES, custom: KEYED, exit: LEAVES, viewport: VIEWS, style: STYLED, variants: NAMED } as const
/** `?kind=hook-ward-3-<key>`: the hooks' ward of one rune, the fade's two keys and `more`. */
const oneMore = (more: (typeof ONE_MORE)[keyof typeof ONE_MORE]) => {
  const Box = () => {
    const card = hooks.createWard({ ...boxConfig(), ...more })
    return <div class="b" {...card()} />
  }
  return () => (
    <Show when={shown()}>
      <For each={items}>{() => <Box />}</For>
    </Show>
  )
}
// The rows that enter and leave: all `n`, then none.
const [rows, setRows] = createSignal<ReadonlyArray<number>>([])
const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.2 } } as const
/** `?kind=presence`: `n` children under an `<AnimatePresence>`, each entering and exiting. */
const Presence = () => (
  <WardicProvider env={DomLive}>
    <AnimatePresence>
      <For each={rows()}>{() => <today.Div class="b" {...FADE} />}</For>
    </AnimatePresence>
  </WardicProvider>
)
/** `?kind=hook-rows`: the same rows as the hooks' `createWards`, each kept until its exit lands. */
const HookRows = () => {
  const list = hooks.createWards(rows, FADE)
  return <For each={list()}>{(row) => <div class="b" {...row()} />}</For>
}
// `?kind=hooks` (#1124's PR 4, Q3): the hooks' own-show wards, the first the switch onto core's ward moves,
// gated head against base in the default run. Each a `createWard` with nothing set up, as an app's is: the
// `wardic` page's fade, a hover and a press (their Features brought by the wards), and a `show` that stays on,
// its element under `<Show when={card.mounted()}>`. Nothing hovers or presses them: their recognizers start.
const [visible] = createSignal(true)
const GESTURES = { whileHover: { opacity: 0.9 }, whileTap: { opacity: 0.8 } } as const
const HooksBox = () => {
  const card = createWard(boxConfig(), GESTURES, { show: visible })
  return (
    <Show when={card.mounted()}>
      <div class="b" {...card()} />
    </Show>
  )
}
const Hooks = () => (
  <Show when={shown()}>
    <For each={items}>{() => <HooksBox />}</For>
  </Show>
)
/** `?kind=retained-hooks`: the same wards fading in to rest, for the retained gate's heap readings. */
const RetainedHooksBox = () => {
  const card = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 } }, GESTURES, { show: visible })
  return (
    <Show when={card.mounted()}>
      <div class="b" {...card()} />
    </Show>
  )
}
const RetainedHooks = () => (
  <Show when={shown()}>
    <For each={items}>{() => <RetainedHooksBox />}</For>
  </Show>
)
const pages = {
  "instance-ward": InstanceWards,
  "hook-ward": HookWards,
  "w-today": TodayElements,
  "w-utility": UtilityElements,
  "hook-parts": HookParts,
  "hook-ward-provided": HookWardsProvided,
  "hook-ward-ctx": HookWardsUnderContext,
  "hook-ward-built": HookWardsBuilt,
  "instance-ward-5": InstanceWards5,
  "instance-ward-10": InstanceWards10,
  "hook-ward-5": HookWards5,
  "hook-parts-5": HookParts5,
  "hook-parts-5-shared": HookParts5Shared,
  "hook-parts-10": HookParts10,
  "hook-parts-5-made": HookParts5Made,
  "hook-parts-10-made": HookParts10Made,
  "hook-ward-10": HookWards10,
  "hook-ward-3-hover": oneMore(ONE_MORE.hover),
  "hook-ward-3-tap": oneMore(ONE_MORE.tap),
  "hook-ward-3-focus": oneMore(ONE_MORE.focus),
  "hook-ward-3-custom": oneMore(ONE_MORE.custom),
  "hook-ward-3-exit": oneMore(ONE_MORE.exit),
  "hook-ward-3-viewport": oneMore(ONE_MORE.viewport),
  "hook-ward-3-style": oneMore(ONE_MORE.style),
  "hook-ward-3-variants": oneMore(ONE_MORE.variants),
  presence: Presence,
  "hook-rows": HookRows,
  hooks: Hooks,
  "retained-hooks": RetainedHooks,
  wardic: Wardic,
  keyframes: Keyframes,
  auto: Auto,
  "transition-end": TransitionEnd,
  ward: Wards,
  tapped: Tapped,
  retained: Retained,
  "retained-reorder": RetainedReorder,
  "reorder-group": ReorderGroupPage,
  layout: Layout,
} as const
render(() => {
  const Page = pages[kind as keyof typeof pages]
  return <Page />
}, host)

const frames = (k: number): Promise<void> =>
  new Promise((resolve) => {
    let i = 0
    const f = (): void => {
      if (++i >= k) resolve()
      else realRaf(f)
    }
    realRaf(f)
  })
const afterPaint = (): Promise<void> => new Promise((resolve) => realRaf(() => setTimeout(resolve, 0)))
const exposedGc = (globalThis as { gc?: () => void }).gc
if (exposedGc === undefined) throw new Error("bench:solid: the page needs Chromium's --js-flags=--expose-gc")
const gc: () => void = exposedGc
/** A task's synchronous JS, a Solid 2 update applied within it: its write, then `flush()`. */
const timed = (f: () => void): number => {
  gc()
  const t0 = performance.now()
  f()
  flush()
  return performance.now() - t0
}
const boxes = (): ReadonlyArray<HTMLElement> => [...host.querySelectorAll<HTMLElement>(".b")]
/** A feature page's own landing, beside its legs' (`--features`), `page.tsx`'s. */
const LANDED: Readonly<Record<string, (el: HTMLElement, t: Target) => boolean>> = {
  auto: (el, t) => el.style.height === extras(t).h,
  "transition-end": (el, t) => el.style.pointerEvents === extras(t).pe,
}
const landed = LANDED[kind] ?? (() => true)
const at = (t: Target): boolean => boxes().every((el) => el.style.opacity === String(t.o) && el.style.backgroundColor === t.c && landed(el, t))
const until = async (done: () => boolean, timeoutMs = 10000): Promise<void> => {
  const end = performance.now() + timeoutMs
  while (!done()) {
    if (performance.now() > end) throw new Error("bench:solid: timed out")
    await frames(1)
  }
}

/** Resolve just after the next paint, with when that frame's first rAF callback ran. */
const nextFrame = (): Promise<number> =>
  new Promise((resolve) => {
    const channel = new MessageChannel()
    let start = 0
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve(performance.now() - start)
    }
    realRaf(() => {
      start = performance.now()
      channel.port2.postMessage(undefined)
    })
  })

/**
 * One round of `?kind=reorder-group` (`--reorder`), in ms, `page.tsx`'s: the **mount** to its first paint,
 * and the drag's moves' frames, each from its first rAF callback to just after its paint: their **frame**
 * mean, a crossover's Measure pass included, and the **longest**.
 */
interface ReorderRound {
  readonly mount: number
  readonly frame: number
  readonly longest: number
}

/** The item held: the sixteenth in a column, row 10's eleventh in the grid, mid-viewport, clear of its edges. */
const HELD = Bool.match(reorderGrid, { onTrue: () => 10 * REORDER_COLUMNS + 10, onFalse: () => 15 })
/** How far the drag goes: five places, along the column or the row. */
const PLACES = 5
const DRAG_MOVES = 30
const reorderItems = (): ReadonlyArray<HTMLElement> => [...host.querySelectorAll<HTMLElement>(".ri")]
const pointerAt = (target: Element, type: string, x: number, y: number, buttons: number): void => {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      button: Bool.match(type === "pointermove", { onTrue: () => -1, onFalse: () => 0 }),
      buttons,
      clientX: x,
      clientY: y,
    }),
  )
}

/** A drag of `target` by `(dx, dy)`, one pointer event at the start of each frame, each move's frame timed, as `page.tsx`'s. */
const dragFrames = (target: Element, x: number, y: number, dx: number, dy: number): Promise<ReadonlyArray<number>> =>
  new Promise((resolve) => {
    const out: Array<number> = []
    let step = 0
    const frame = (): void => {
      const start = performance.now()
      if (step === DRAG_MOVES + 1) {
        pointerAt(target, "pointerup", x + dx, y + dy, 0)
        resolve(out)
        return
      }
      realRaf(frame)
      if (step === 0) pointerAt(target, "pointerdown", x, y, 1)
      else {
        const along = step / DRAG_MOVES
        pointerAt(target, "pointermove", x + dx * along, y + dy * along, 1)
        const channel = new MessageChannel()
        channel.port1.onmessage = () => {
          channel.port1.close()
          out.push(performance.now() - start)
        }
        channel.port2.postMessage(undefined)
      }
      step++
    }
    realRaf(frame)
  })

/** `mount`, timed to its first paint, in ms, as `page.tsx`'s: through the microtasks it queues, then its first frame. */
const mountToPaint = (mount: () => void): Promise<number> =>
  new Promise((resolve) => {
    let start = 0
    let settled = 0
    let frameStart = 0
    const next = new MessageChannel()
    next.port1.onmessage = () => {
      next.port1.close()
      if (settled === 0) settled = performance.now()
    }
    const painted = new MessageChannel()
    painted.port1.onmessage = () => {
      painted.port1.close()
      resolve(settled - start + (performance.now() - frameStart))
    }
    realRaf(() => {
      frameStart = performance.now()
      if (settled === 0) settled = frameStart
      painted.port2.postMessage(undefined)
    })
    gc()
    start = performance.now()
    next.port2.postMessage(undefined)
    mount()
  })

const reorderRound = async (): Promise<ReorderRound> => {
  setOrder(items)
  await afterPaint()
  const mount = await mountToPaint(() => setShown(true))
  if (reorderItems().length !== n) throw new Error(`bench:solid: mounted ${reorderItems().length} of ${n}`)
  await frames(30)
  const held = reorderItems()[HELD]!
  const from = held.getBoundingClientRect()
  const step = Bool.match(reorderGrid, { onTrue: () => ({ x: PLACES * 20, y: 0 }), onFalse: () => ({ x: 0, y: PLACES * 20 }) })
  const drag = await dragFrames(held, from.left + from.width / 2, from.top + from.height / 2, step.x, step.y)
  await frames(90)
  // The drag moved the item held five places, and it landed there.
  if (order()[HELD + PLACES] !== HELD) throw new Error(`bench:solid: the item held is at ${order().indexOf(HELD)}, not ${HELD + PLACES}`)
  const to = held.getBoundingClientRect()
  if (Math.hypot(to.left - from.left - step.x, to.top - from.top - step.y) > 0.5) {
    throw new Error(`bench:solid: the item held landed at ${to.left - from.left},${to.top - from.top}, not ${step.x},${step.y}`)
  }
  setShown(false)
  await frames(6)
  return { mount, frame: drag.reduce((sum, ms) => sum + ms, 0) / drag.length, longest: Math.max(...drag) }
}

const round = async () => {
  setTarget({ o: 1, c: WHITE })
  flush()
  await afterPaint()
  const first = nextFrame()
  const mount = timed(() => setShown(true))
  if (boxes().length !== n) throw new Error(`bench:solid: mounted ${boxes().length} of ${n}`)
  const firstFrame = await first
  await frames(7)
  if (!boxes().some((el) => Number(el.style.opacity) > 0 && Number(el.style.opacity) < 1)) {
    throw new Error("bench:solid: not mid-flight at the Retarget")
  }
  await afterPaint()
  const retarget = timed(() => setTarget({ o: 0.5, c: BLUE }))
  await until(() => at({ o: 0.5, c: BLUE }))
  await frames(90)
  await afterPaint()
  const restRetarget = timed(() => setTarget({ o: 0.2, c: RED }))
  await frames(5)
  await afterPaint()
  const unmount = timed(() => setShown(false))
  if (boxes().length !== 0) throw new Error("bench:solid: still mounted")
  await frames(6)
  return { mount, firstFrame, retarget, restRetarget, unmount }
}

/**
 * `?kind=presence`'s and `?kind=hook-rows`'s round (probe: hooks-first): every row enters, lands, then
 * leaves. In a round's shape, so the runner reads it as one: `retarget` is the task that starts every
 * exit, and `restRetarget` how long until the last row is gone.
 */
const rowsRound = async () => {
  await afterPaint()
  const first = nextFrame()
  const mount = timed(() => setRows(items))
  if (boxes().length !== n) throw new Error(`bench:solid: mounted ${boxes().length} of ${n}`)
  const firstFrame = await first
  await until(() => boxes().every((el) => el.style.opacity === "1" || el.style.opacity === ""))
  await frames(5)
  await afterPaint()
  const leave = timed(() => setRows([]))
  const from = performance.now()
  await until(() => boxes().length === 0)
  const gone = performance.now() - from
  await frames(6)
  return { mount, firstFrame, retarget: leave, restRetarget: gone, unmount: 0 }
}

/** The layout page's scenes (#385), in each round's order: `page.tsx`'s. */
const SCENES = ["page", "list", "item", "scaled", "own-size"] as const
type Scene = (typeof SCENES)[number]
interface LayoutScene {
  readonly measure: number
  readonly frame: number
  readonly frames: number
}
type LayoutRound = Readonly<Record<Scene, LayoutScene>>

const switches: Readonly<Record<Scene, () => void>> = {
  page: () => setPadded(!padded()),
  list: () => setReversed(!reversed()),
  item: () => setShifted(!shifted()),
  scaled: () => setWide(!wide()),
  "own-size": () => {
    setGrown(!grown())
    flush()
  },
}
const median = (xs: ReadonlyArray<number>): number => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]!
const layoutNodes = (): number => host.querySelectorAll(".root, .list, .item, .badge").length

/** Mount the tree once, landed and idle, before the rounds (and before the runner's heap sampling). */
const mountLayout = async (): Promise<void> => {
  if (shown()) return
  setShown(true)
  flush()
  if (layoutNodes() !== 1331) throw new Error(`bench:solid: the layout page has ${layoutNodes()} nodes, not 1,331`)
  await frames(10)
}
;(globalThis as unknown as { __wardicLayoutMount: () => Promise<void> }).__wardicLayoutMount = mountLayout

/** The own-size scene (#504): its width set, then its frames until it lands and the observer has delivered it. */
const ownSizeScene = async (): Promise<LayoutScene> => {
  const item = host.querySelector<HTMLElement>("[data-own-size]")
  if (item === null) throw new Error("bench:solid: the layout page has no own-size item")
  await afterPaint()
  frameJs.clear()
  timing = true
  timingObserver = true
  const measure = timed(switches["own-size"])
  const target = ownWidth()
  await until(() => item.style.width === target)
  await frames(3)
  timing = false
  timingObserver = false
  const times = [...frameJs.values()]
  if (times.length < 5) throw new Error(`bench:solid: the layout scene own-size ran ${times.length} frames`)
  return { measure, frame: median(times), frames: times.length }
}

/** One scene, from a task after a paint: its `animateLayout` call, then its frames until it lands. */
const scene = async (which: Scene): Promise<LayoutScene> => {
  if (which === "own-size") return ownSizeScene()
  const run = animateLayout
  if (run === undefined) throw new Error("bench:solid: the layout page isn't mounted")
  await afterPaint()
  frameJs.clear()
  let landing: Promise<unknown> = Promise.resolve()
  timing = true
  const measure = timed(() => {
    landing = run(switches[which])
  })
  await landing
  timing = false
  const times = [...frameJs.values()]
  if (times.length < 5) throw new Error(`bench:solid: the layout scene ${which} ran ${times.length} frames`)
  return { measure, frame: median(times), frames: times.length }
}

const layoutRound = async (): Promise<LayoutRound> => {
  const out: Partial<Record<Scene, LayoutScene>> = {}
  for (const which of SCENES) out[which] = await scene(which)
  return out as LayoutRound
}

/** `?kind=retained`'s and `?kind=retained-reorder`'s mount, settled at rest, and unmount, for the runner's heap readings (#318, #379). */
;(globalThis as unknown as { __wardicRetained: unknown }).__wardicRetained = {
  mount: async () => {
    setShown(true)
    flush()
    await until(() => boxes().length === n && boxes().every((el) => el.style.opacity === "1"))
    await frames(10)
  },
  unmount: async () => {
    setShown(false)
    flush()
    if (boxes().length !== 0) throw new Error("bench:solid: still mounted")
    await frames(10)
  },
}

;(globalThis as unknown as { __wardicBenchSolid: unknown }).__wardicBenchSolid = async (rounds: number) => {
  await frames(5)
  if (kind === "layout") {
    await mountLayout()
    const layout: Array<LayoutRound> = []
    for (let i = 0; i < rounds; i++) layout.push(await layoutRound())
    return layout
  }
  if (kind === "reorder-group") {
    const reorderOut: Array<ReorderRound> = []
    for (let i = 0; i < rounds; i++) reorderOut.push(await reorderRound())
    return reorderOut
  }
  const out: Array<Awaited<ReturnType<typeof round>>> = []
  if (kind === "presence" || kind === "hook-rows") {
    for (let i = 0; i < rounds; i++) out.push(await rowsRound())
    return out
  }
  for (let i = 0; i < rounds; i++) out.push(await round())
  return out
}
