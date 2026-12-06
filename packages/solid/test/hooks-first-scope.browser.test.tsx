// A presence scope (probe: hooks-first, the gap grill's Q9), in a real browser: `createPresenceScope()`,
// a value an app holds, with `within(fn)` the boundary round what its author doesn't take away. The
// wards made inside a child that leaves run their own exits, after Solid has ended that child, and the
// scope says it: `exiting()` while one leaves, `exitComplete` once the last has gone.
//
// - HW2: the scope used by hand, round a router-like switch: `exiting()` from the old page's leave
//   until it has gone, its ward's exit run meanwhile; `next` and `when` of `"exitComplete"` once it has.
// - HW3: a scope made under no owner, as a module makes one, given to a `<Presence>` as its own: no
//   diagnostic (the file's after-each check, `diagnostics-setup.ts`, fails any test that logs one), and
//   its exits heard there.
// - HW5: a Batch's members as a `<Presence>`'s own children run their exits before they go (the gap
//   grill's Q19), as under the `<AnimatePresence>` it wraps. Members inside a child that leaves don't: a Batch
//   registers each member with the presence by its key, for its own leave, and that's left to the
//   `createBatch` rework the owner wants to discuss.
// - PW1: a page's ward under `<Presence>` hears its own leave once its page has ended (the code review
//   of the gap grill's work): `exiting()` and not `shown()` from its exit's start, read where code still
//   runs, after an `await`; `next("exitComplete")` once it has gone.
// - PW2: its `hold()`, taken after its exit has begun, keeps its page on screen past its exit until released.
// - PW3: one that never leaves is shown, and not leaving.
// - PW4: an effect over its `when("exitStart")`, made in its page, never runs: Solid ends the page, and
//   the effect with it, before the boundary tells the leave. A `next("exitStart")` made beside it resolves.
// - PW5–PW8 (#1098): a function rune's ward hears the page's leave as the page's ward does. Its `next`
//   from its `ref`, `exitStart` and then `exitComplete`, its `hold()` there keeping the page on screen
//   (PW5); its `each` (PW6); its `next`, `each` and `hold` taken in its body, before the page's ward is
//   made (PW7), and an exit begun in the task that ward is made in (PW9, the code review's); and its `when`
//   of an exit, read in its body, said in development (PW8). A ward `createPresence` takes inside the boundary
//   hears its exits from that presence, and so does its function rune (PW10, the code review's), every
//   one of its values' leaves, each exit once, where each value is the boundary's own child (PW11, the probe's).
// - SW1: a scope's `within` round a second boundary while the first is on the page warns once in
//   development; a scope used once warns nothing.
// - SL1: a `layout` element below a scope's leaving page slides into its space; with `affectsLayout:
//   false` it moves at once (the gap grill's Q14, for the scope).
import { DomLive } from "@wardic/dom"
import { createBatch, domAnimation, layout } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createEffect, createSignal, flush, For, Show, untrack } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createPresence, createPresenceScope, createRune, type HookWard, makeWard, Presence, type PresenceScope, type Rune } from "../src/hooks/index.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

const { createWard } = makeWard({ env: DomLive, features: [domAnimation, layout] })

const fade = createRune({
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { type: "tween", duration: 0.2, ease: "linear" },
})

/** A page 40px tall, by the class its scope's test gives it, that fades out. */
const SizedPage = (props: { readonly name: string }): JSX.Element => {
  const name = untrack(() => props.name)
  const page = createWard(fade)
  return <p data-page={name} class="hw-sized" {...page} />
}

/** A page, its motion its own: a ward on its own root. */
const Page = (props: { readonly name: string }): JSX.Element => {
  const name = untrack(() => props.name)
  const page = createWard(fade)
  return (
    <p data-page={name} {...page}>
      {name}
    </p>
  )
}

describe("createPresenceScope (probe: hooks-first)", () => {
  it("HW2: used by hand: exiting() while the old page leaves, its ward's exit run, and exitComplete once it has gone", async () => {
    const [tab, setTab] = createSignal("a")
    let scope!: PresenceScope
    let completes = 0
    const Layout = (): JSX.Element => {
      scope = createPresenceScope()
      createEffect(scope.when("exitComplete"), () => {
        completes += 1
      })
      return (
        <section>
          {scope.within(() => (
            <Show when={tab()} keyed>
              {(name) => <Page name={name} />}
            </Show>
          ))}
        </section>
      )
    }
    const { host, unmount } = mount(() => <Layout />)
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    expect(scope.exiting(), "nothing leaving").toBe(false)
    const completed = scope.next("exitComplete")
    setTab("b")
    flush()
    await until(() => scope.exiting(), 1000, "the scope says a page is leaving")
    expect(a.isConnected, "the old page kept on the page as it leaves").toBe(true)
    let faded = false
    await until(
      () => {
        if (a.isConnected && opacityOf(a) > 0.05 && opacityOf(a) < 0.95) faded = true
        return !a.isConnected
      },
      3000,
      "a off the page",
    )
    expect(faded, "its ward ran its exit, its owner ended").toBe(true)
    await completed
    expect(scope.exiting(), "nothing leaving now").toBe(false)
    await until(() => completes === 1, 1000, "an effect over when('exitComplete') ran")
    expect(node("b"), "the new page there").not.toBe(null)
    unmount()
  })

  it("HW3: a scope made with no owner, as a module makes one, is a <Presence>'s own, with no diagnostic", async () => {
    // Made here, in the test's own body, under no owner: as `src/lib/pages.ts` would make it.
    const pages = createPresenceScope()
    const [tab, setTab] = createSignal("a")
    const { host, unmount } = mount(() => (
      <section>
        <Presence scope={pages}>
          <Show when={tab()} keyed>
            {(name) => <Page name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    const completed = pages.next("exitComplete")
    setTab("b")
    flush()
    await until(() => pages.exiting(), 1000, "the module's scope says a page is leaving")
    expect(a.isConnected, "kept on the page as it leaves").toBe(true)
    await completed
    await until(() => !a.isConnected, 1000, "a off the page")
    expect(pages.exiting(), "nothing leaving now").toBe(false)
    unmount()
  })

  it("HW5: a Batch's members, a <Presence>'s own children, run their exits before they go", async () => {
    const [items, setItems] = createSignal<ReadonlyArray<string>>(["x", "y"])
    const Shelf = (): JSX.Element => {
      const shelf = createBatch({
        each: items,
        key: (id: string) => id,
        initial: { opacity: 0 },
        animate: () => ({ opacity: 1 }),
        exit: { opacity: 0 },
        transition: { type: "tween", duration: 0.3, ease: "linear" },
      })
      return (
        <section>
          <Presence>
            <For each={items()}>{(id) => <div data-member={id} style={{ width: "20px", height: "20px" }} {...shelf.member(id)} />}</For>
          </Presence>
        </section>
      )
    }
    const { host, unmount } = mount(() => <Shelf />)
    const member = (id: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-member="${id}"]`)
    await until(() => member("y") !== null && Number(getComputedStyle(member("y")!).opacity) >= 0.99, 2000, "the members landed")
    const y = member("y")!
    setItems(["x"])
    flush()
    expect(y.isConnected, "the member kept on the page as it leaves").toBe(true)
    let faded = false
    await until(
      () => {
        const opacity = Number(getComputedStyle(y).opacity)
        if (y.isConnected && opacity > 0.05 && opacity < 0.95) faded = true
        return !y.isConnected
      },
      3000,
      "y off the page",
    )
    expect(faded, "it ran its exit first").toBe(true)
    expect(member("x"), "the member that stayed").not.toBe(null)
    unmount()
  })

  /** A router-like switch under `<Presence>`, each page's ward, of `fade` and `runes`, handed out as the page makes it. */
  const mountPages = (...runes: ReadonlyArray<Rune>) => {
    const [tab, setTab] = createSignal("a")
    const wards = new Map<string, HookWard>()
    const HandedPage = (props: { readonly name: string }): JSX.Element => {
      const name = untrack(() => props.name)
      const page = createWard(fade, ...runes)
      wards.set(name, page)
      return (
        <p data-page={name} {...page}>
          {name}
        </p>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence>
          <Show when={tab()} keyed>
            {(name) => <HandedPage name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    const set = (value: string): void => {
      setTab(value)
      flush()
    }
    return { wards, node, set, unmount }
  }

  it("PW1: a page's ward under <Presence> hears its own leave once its page has ended: leaving from its exit's start, its exit complete once it has gone", async () => {
    const pages = mountPages()
    await until(() => pages.node("a") !== null && opacityOf(pages.node("a")!) >= 0.99, 2000, "a landed")
    const a = pages.wards.get("a")!
    const el = pages.node("a")!
    const started = a.next("exitStart")
    const completed = a.next("exitComplete")
    pages.set("b")
    await started
    expect([a.exiting(), a.shown()], "leaving and not shown, read after its page has ended").toEqual([true, false])
    expect(el.isConnected, "on the page as it leaves").toBe(true)
    await completed
    expect(el.isConnected, "gone as its exit completes").toBe(false)
    expect(a.exiting(), "and leaving no more").toBe(false)
    pages.unmount()
  })

  it("PW2: its hold, taken after its exit has begun, keeps its page on screen past its exit until it's released", async () => {
    const pages = mountPages()
    await until(() => pages.node("a") !== null && opacityOf(pages.node("a")!) >= 0.99, 2000, "a landed")
    const a = pages.wards.get("a")!
    const el = pages.node("a")!
    let release: () => void = () => {}
    const held = a.next("exitStart").then(() => {
      release = a.hold()
    })
    pages.set("b")
    await held
    // Its exit is a fifth of a second: landed well before this.
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(opacityOf(el), "its exit landed").toBeLessThan(0.05)
    expect(el.isConnected, "held on the page past it").toBe(true)
    release()
    await until(() => !el.isConnected, 1000, "gone once released")
    pages.unmount()
  })

  it("PW4: an effect over its when(\"exitStart\"), made in its page, never runs as the page leaves; a next(\"exitStart\") made beside it resolves", async () => {
    allowDiagnostic("WARDIC_EXIT_WHEN_UNDER_PRESENCE", "PW4 asks when on purpose, to pin why it's reported")
    const [tab, setTab] = createSignal("a")
    const heard: Array<string> = []
    const nexted: Array<string> = []
    const ListeningPage = (props: { readonly name: string }): JSX.Element => {
      const name = untrack(() => props.name)
      const page = createWard(fade)
      createEffect(page.when("exitStart"), () => {
        heard.push(name)
      })
      // A page that never leaves, unmounted with the boundary, rejects it: handled, as an app would.
      page.next("exitStart").then(
        () => {
          nexted.push(name)
        },
        () => {},
      )
      return (
        <p data-page={name} {...page}>
          {name}
        </p>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence>
          <Show when={tab()} keyed>
            {(name) => <ListeningPage name={name} />}
          </Show>
        </Presence>
      </section>
    ))
    const node = (name: string): HTMLElement | null => host.querySelector<HTMLElement>(`[data-page="${name}"]`)
    await until(() => node("a") !== null && opacityOf(node("a")!) >= 0.99, 2000, "a landed")
    const a = node("a")!
    setTab("b")
    flush()
    await until(() => nexted.includes("a"), 2000, "a's next resolved")
    await until(() => !a.isConnected, 2000, "a gone")
    expect(heard, "no page's effect over when ran").toEqual([])
    expect(nexted, "a's next, alone").toEqual(["a"])
    unmount()
  })

  it("SW1: a scope's within called a second time warns once in development; one used once warns nothing", () => {
    allowDiagnostic("WARDIC_PRESENCE_SCOPE_REUSED", "SW1 makes it on purpose")
    const warn = vi.spyOn(console, "warn")
    const twice = (): ReadonlyArray<string> => warn.mock.calls.map((call) => String(call[0])).filter((message) => /one boundary/.test(message))
    try {
      const Once = (): JSX.Element => {
        const scope = createPresenceScope()
        return <section>{scope.within(() => <p>a</p>)}</section>
      }
      const once = mount(() => <Once />)
      expect(twice(), "nothing for a scope used once").toEqual([])
      once.unmount()
      const Twice = (): JSX.Element => {
        const scope = createPresenceScope()
        return (
          <section>
            {scope.within(() => <p>a</p>)}
            {scope.within(() => <p>b</p>)}
            {scope.within(() => <p>c</p>)}
          </section>
        )
      }
      const thrice = mount(() => <Twice />)
      expect(twice().length, "one warning, however many more boundaries").toBe(1)
      thrice.unmount()
    } finally {
      warn.mockRestore()
    }
  })

  /** A page 40px tall in a scope given `affectsLayout`, over a `layout` element below it whose layout takes 0.4s. */
  const mountScopeAbove = (affectsLayout: boolean | undefined) => {
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Layout = (): JSX.Element => {
      const scope = createPresenceScope({ affectsLayout })
      const below = createWard({ layout: true, transition: { layout: { type: "tween", duration: 0.4, ease: "linear" } } })
      return (
        <section>
          <style>{".hw-sized{display:block;height:40px;margin:0}"}</style>
          {scope.within(() => (
            <Show when={tab()} keyed>
              {(name) => <SizedPage name={name} />}
            </Show>
          ))}
          <p data-below class="hw-sized" {...below} />
        </section>
      )
    }
    const { host, unmount } = mount(() => <Layout />)
    const below = host.querySelector<HTMLElement>("[data-below]")!
    const leave = (): void => {
      setTab(undefined)
      flush()
    }
    return { below, leave, unmount }
  }

  /** Whether `el`, on its way `by` pixels up from where it is, was seen between the two before it got there. */
  const slidUp = async (el: HTMLElement, by: number): Promise<boolean> => {
    const from = el.getBoundingClientRect().top
    const to = from - by
    let between = false
    await until(
      () => {
        const top = el.getBoundingClientRect().top
        if (top > to + 3 && top < from - 3) between = true
        return Math.abs(top - to) < 0.5
      },
      3000,
      "it reached the place the page left",
    )
    return between
  }

  it("SL1: a layout element below a scope's leaving page slides into its space, and moves at once with affectsLayout false", async () => {
    const sliding = mountScopeAbove(undefined)
    const slid = slidUp(sliding.below, 40)
    sliding.leave()
    expect(await slid, "by default, it slid").toBe(true)
    sliding.unmount()
    const still = mountScopeAbove(false)
    const moved = slidUp(still.below, 40)
    still.leave()
    expect(await moved, "with affectsLayout false, at once").toBe(false)
    still.unmount()
  })

  it("PW3: a ward under <Presence> that never leaves is shown, and not leaving", async () => {
    const pages = mountPages()
    await until(() => pages.node("a") !== null && opacityOf(pages.node("a")!) >= 0.99, 2000, "a landed")
    const a = pages.wards.get("a")!
    expect([a.shown(), a.exiting()], "shown, not leaving").toEqual([true, false])
    pages.unmount()
  })

  it("PW5: a function rune's next, from its ref, hears its page's exits once the page has ended, and its hold keeps the page on screen until released (#1098)", async () => {
    const heard: Array<string> = []
    let release: () => void = () => {}
    const listens = createRune((ward) => ({
      ref: (subject) => {
        const name = subject.dataset.page
        // A page that never leaves, unmounted with the boundary, rejects them: handled, as an app would.
        ward.next("exitStart").then(
          () => {
            heard.push(`${name}: exitStart`)
            release = ward.hold()
          },
          () => {},
        )
        ward.next("exitComplete").then(
          () => void heard.push(`${name}: exitComplete`),
          () => {},
        )
      },
    }))
    const pages = mountPages(listens)
    await until(() => pages.node("a") !== null && opacityOf(pages.node("a")!) >= 0.99, 2000, "a landed")
    const el = pages.node("a")!
    pages.set("b")
    await until(() => heard.includes("a: exitStart"), 2000, "the rune heard a's exit start")
    // Its exit is a fifth of a second: landed well before this.
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(opacityOf(el), "its exit landed").toBeLessThan(0.05)
    expect(el.isConnected, "held on the page past it").toBe(true)
    expect(heard, "its exit started, and not complete while it's held").toEqual(["a: exitStart"])
    release()
    await until(() => heard.includes("a: exitComplete"), 2000, "the rune heard a's exit complete")
    expect(el.isConnected, "gone as its exit completes").toBe(false)
    pages.unmount()
  })

  it("PW6: a function rune's each, from its ref, hears its page's exit start once the page has ended (#1098)", async () => {
    const heard: Array<string> = []
    const listens = createRune((ward) => ({
      ref: (subject) => {
        const name = subject.dataset.page
        void (async () => {
          for await (const _ of ward.each("exitStart")) {
            heard.push(`${name}: exitStart`)
          }
          heard.push(`${name}: ended`)
        })()
      },
    }))
    const pages = mountPages(listens)
    await until(() => pages.node("a") !== null && opacityOf(pages.node("a")!) >= 0.99, 2000, "a landed")
    pages.set("b")
    await until(() => heard.includes("a: ended"), 2000, "a's loop ended as it went")
    expect(heard, "a's exit start heard, then its loop ended once it had gone").toEqual(["a: exitStart", "a: ended"])
    pages.unmount()
  })

  it("PW7: a function rune's next, each and hold, taken in its body before its ward is made, hear its page's exit and hold it (#1098)", async () => {
    const heard: Array<string> = []
    let release: () => void = () => {}
    const names = ["a", "b"]
    // Its members taken as the rune runs, before the ward it's part of is made, and used from there.
    const listens = createRune(({ next, each, hold }) => {
      const name = names.shift()
      next("exitStart").then(
        () => {
          heard.push(`${name}: next`)
          release = hold()
        },
        () => {},
      )
      void (async () => {
        for await (const _ of each("exitStart")) {
          heard.push(`${name}: each`)
        }
      })()
      return {}
    })
    const pages = mountPages(listens)
    await until(() => pages.node("a") !== null && opacityOf(pages.node("a")!) >= 0.99, 2000, "a landed")
    const el = pages.node("a")!
    pages.set("b")
    await until(() => heard.length === 2, 2000, "the rune heard a's exit start twice")
    expect([...heard].sort(), "by its next and its each").toEqual(["a: each", "a: next"])
    // Its exit is a fifth of a second: landed well before this.
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(opacityOf(el), "its exit landed").toBeLessThan(0.05)
    expect(el.isConnected, "held on the page past it").toBe(true)
    release()
    await until(() => !el.isConnected, 1000, "gone once released")
    pages.unmount()
  })

  it("PW8: a function rune's when of an exit, read in its body, is said in development, as the page's own ward's is (#1098)", async () => {
    allowDiagnostic("WARDIC_EXIT_WHEN_UNDER_PRESENCE", "PW8 asks when on purpose, to pin that a rune's is said")
    const listens = createRune((ward) => {
      createEffect(ward.when("exitStart"), () => {})
      return {}
    })
    const pages = mountPages(listens)
    await until(() => pages.node("a") !== null, 2000, "a on the page")
    const said = seenDiagnostics().filter((seen) => seen.code === "WARDIC_EXIT_WHEN_UNDER_PRESENCE")
    expect(said.length, "said once, for a's ward").toBe(1)
    pages.unmount()
  })

  it("PW9: a function rune's next and each, taken in its body, hear an exit begun in the task its ward is made in (#1098)", async () => {
    const heard: Array<string> = []
    const names = ["a", "b"]
    const listens = createRune(({ next, each }) => {
      const name = names.shift()
      next("exitStart").then(
        () => void heard.push(`${name}: next`),
        () => {},
      )
      void (async () => {
        for await (const _ of each("exitStart")) {
          heard.push(`${name}: each`)
        }
      })()
      return {}
    })
    const pages = mountPages(listens)
    // Left in the task it was made in, before any microtask has run.
    pages.set("b")
    await until(() => heard.length === 2, 2000, "the rune heard a's exit start twice")
    expect([...heard].sort(), "by its next and its each").toEqual(["a: each", "a: next"])
    pages.unmount()
  })

  it("PW10: a ward a presence of the hooks' takes under <Presence> hears its exits, and so does its function rune (#1098)", async () => {
    const heard: Array<string> = []
    const [tab, setTab] = createSignal<string | undefined>("a")
    const told = (who: string) => [() => void heard.push(who), () => void heard.push(`${who}, rejected`)] as const
    const listens = createRune((ward) => ({
      ref: () => {
        ward.next("exitStart").then(...told("rune: exitStart"))
        ward.next("exitComplete").then(...told("rune: exitComplete"))
      },
    }))
    // A page under the boundary, its panel taken by a presence of its own, which says when the panel leaves.
    const Page = (): JSX.Element => {
      const panel = createWard(fade, listens)
      const shown = createPresence(panel, tab)
      panel.next("exitStart").then(...told("panel: exitStart"))
      panel.next("exitComplete").then(...told("panel: exitComplete"))
      return (
        <section>
          <Show when={shown()} keyed>
            {(name) => (
              <p data-tab={name} {...panel}>
                {name}
              </p>
            )}
          </Show>
        </section>
      )
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Page />
      </Presence>
    ))
    const node = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-tab]")
    await until(() => node() !== null && opacityOf(node()!) >= 0.99, 2000, "a landed")
    const el = node()!
    setTab(undefined)
    flush()
    await until(() => !el.isConnected, 2000, "a gone, its exit run")
    await until(() => heard.length === 4, 1000, "both heard both exits")
    expect([...heard].sort(), "the panel and its rune, each exit once").toEqual(["panel: exitComplete", "panel: exitStart", "rune: exitComplete", "rune: exitStart"])
    unmount()
  })

  it("PW11: a ward a presence of the hooks' takes under <Presence> hears every one of its values' leaves, each exit once, and so does its function rune (#1098)", async () => {
    const heard: Array<string> = []
    const [tab, setTab] = createSignal<string | undefined>("a")
    // Which leave a wait is for: the one after the value on the page as it's asked.
    let leave = 0
    const told = (who: string) => [() => void heard.push(`${who}`), () => void heard.push(`${who}, rejected`)] as const
    const listens = createRune((ward) => ({
      ref: () => {
        const n = leave
        ward.next("exitStart").then(...told(`rune ${n}: exitStart`))
        ward.next("exitComplete").then(...told(`rune ${n}: exitComplete`))
      },
    }))
    let panel!: HookWard
    const Page = (): JSX.Element => {
      panel = createWard(fade, listens)
      const shown = createPresence(panel, tab)
      void (async () => {
        for await (const _ of panel.each("exitComplete")) heard.push("each: exitComplete")
      })()
      // Its values the boundary's own children: what the boundary sees leave is each value's element.
      return (
        <Show when={shown()} keyed>
          {(name) => (
            <p data-tab={name} {...panel}>
              {name}
            </p>
          )}
        </Show>
      )
    }
    const { host, unmount } = mount(() => (
      <Presence>
        <Page />
      </Presence>
    ))
    const node = (): HTMLElement | null => host.querySelector<HTMLElement>("[data-tab]")
    for (const next of ["b", "c"]) {
      await until(() => node() !== null && opacityOf(node()!) >= 0.99, 2000, `the value before ${next} landed`)
      const el = node()!
      const n = leave
      panel.next("exitStart").then(...told(`panel ${n}: exitStart`))
      panel.next("exitComplete").then(...told(`panel ${n}: exitComplete`))
      setTab(undefined)
      flush()
      await until(() => !el.isConnected, 2000, `the value before ${next} gone`)
      await new Promise((resolve) => setTimeout(resolve, 50))
      leave += 1
      setTab(next)
      flush()
    }
    const all = [...heard].sort()
    unmount()
    expect(all, "both leaves, by the panel, its rune and an each, each exit once").toEqual([
      "each: exitComplete",
      "each: exitComplete",
      "panel 0: exitComplete",
      "panel 0: exitStart",
      "panel 1: exitComplete",
      "panel 1: exitStart",
      "rune 0: exitComplete",
      "rune 0: exitStart",
      "rune 1: exitComplete",
      "rune 1: exitStart",
    ])
  })
})
