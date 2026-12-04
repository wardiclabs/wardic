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
// - SW1: a scope's `within` round a second boundary while the first is on the page warns once in
//   development; a scope used once warns nothing.
// - SL1: a `layout` element below a scope's leaving page slides into its space; with `affectsLayout:
//   false` it moves at once (the gap grill's Q14, for the scope).
import { DomLive } from "@wardic/dom"
import { createBatch, domAnimation, layout } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createEffect, createSignal, flush, For, Show, untrack } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import { createPresenceScope, createRune, type HookWard, makeWard, Presence, type PresenceScope } from "../src/hooks/index.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic } from "./diagnostics.ts"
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

  /** A router-like switch under `<Presence>`, each page's ward handed out as the page makes it. */
  const mountPages = () => {
    const [tab, setTab] = createSignal("a")
    const wards = new Map<string, HookWard>()
    const HandedPage = (props: { readonly name: string }): JSX.Element => {
      const name = untrack(() => props.name)
      const page = createWard(fade)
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
})
