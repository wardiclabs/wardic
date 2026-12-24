// Presence across shadow roots (#1172): a ward in a web component's shadow root inside a `<Presence>` child leaves
// with the child.
//
// Each ward here is drawn by a component into its own shadow root, made in that component as the rest of it is, so it
// stays in the child's Solid tree and on the page as the child leaves. A `<Portal>` into the shadow root can't hold one
// there: Solid ends a leaving child's component as its leave starts, and a Portal takes its content off the page then,
// in a shadow root or not.
//
// - SP1: a ward with an `exit` in a shadow root inside a leaving child runs its exit, and the child stays on the page
//   until it lands.
// - SP2: a leaving child whose ward staggers its followers' exits, with one follower before a host, one in the host's
//   shadow root, and one among the host's own children: they start to leave in that order, a stagger apart.
// - SP3: a ward in a shadow root inside a leaving child is told `exitStart`, and its `hold()` keeps the child on the page
//   until it's released.
// - SP4: under `<Presence wait>`, a ward in a shadow root inside the entering child starts its entrance once the
//   leaving child has gone and the entering one is on the page, not while it's held off it.
import type { JSX } from "@solidjs/web"
import { domMax } from "@wardic/solid"
import { createSignal, flush, Show } from "solid-js"
import { describe, expect, it } from "vitest"
import { createRune, makeWard, Presence } from "../src/hooks/index.ts"
import { opacityOf, raf, until } from "./browser-helpers.ts"
import { mount } from "./mount.tsx"

// Every Feature at once, so a load doesn't delay the first exit.
const { createWard } = makeWard({ features: domMax })

const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: { type: "tween", duration: 0.4 } } } as const

/** A host whose open shadow root draws `inside`, as a component draws part of itself into its own shadow root. */
const shadowed = (inside: JSX.Element): HTMLElement => {
  const host = document.createElement("div")
  host.attachShadow({ mode: "open" }).append(inside as Node)
  return host
}

/** A leader whose exit staggers its followers 0.2 s apart, and the fade they follow it by. */
const STAGGERS_OUT = { variants: { hidden: { opacity: 0, followers: { stagger: 0.2 } }, shown: { opacity: 1 } }, initial: "hidden", animate: "shown", exit: "hidden" } as const
const FOLLOWS = { variants: { hidden: { opacity: 0 }, shown: { opacity: 1 } }, transition: { type: "tween", duration: 0.3, ease: "linear" } } as const

/** Whether `el` is on the page partway through a fade. */
const fading = (el: HTMLElement): boolean => el.isConnected && opacityOf(el) > 0.05 && opacityOf(el) < 0.95

describe("presence across shadow roots (#1172)", () => {
  it("SP1: a ward with an exit in a shadow root inside a leaving child runs it, and the child stays until it lands", async () => {
    const [open, setOpen] = createSignal(true)
    let inner!: HTMLElement
    const Page = (): JSX.Element => {
      const page = createWard({})
      const fade = createWard(FADE)
      inner = (<p {...fade}>inside</p>) as HTMLElement
      return <article data-page {...page}>{shadowed(inner)}</article>
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence>
          <Show when={open()}>
            <Page />
          </Show>
        </Presence>
      </section>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    await until(() => opacityOf(inner) >= 0.99, 3000, "inside, in")
    setOpen(false)
    flush()
    expect(page.isConnected, "kept on the page as it leaves").toBe(true)
    let innerFaded = false
    await until(
      () => {
        if (fading(inner)) innerFaded = true
        return !page.isConnected
      },
      5000,
      "the page gone",
    )
    expect(innerFaded, "the ward in the shadow root ran its exit").toBe(true)
    unmount()
  })

  it("SP2: a staggered exit's followers before a host, in its shadow root and among its children leave in that order", async () => {
    const [open, setOpen] = createSignal(true)
    const named: Record<string, HTMLElement> = {}
    const Page = (): JSX.Element => {
      const leader = createWard(createRune(STAGGERS_OUT))
      const follower = (name: string): HTMLElement => {
        const ward = createWard({ follow: leader }, createRune(FOLLOWS))
        named[name] = (<p {...ward}>{name}</p>) as HTMLElement
        return named[name]!
      }
      const before = follower("before")
      const inShadow = follower("in its shadow root")
      const among = follower("among its children")
      const host = document.createElement("div")
      host.attachShadow({ mode: "open" }).append(inShadow, document.createElement("slot"))
      host.append(among)
      return (
        <article data-page {...leader}>
          {before}
          {host}
        </article>
      )
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence>
          <Show when={open()}>
            <Page />
          </Show>
        </Presence>
      </section>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    const names = ["before", "in its shadow root", "among its children"]
    await until(() => names.every((name) => opacityOf(named[name]!) >= 0.99), 3000, "all in")
    setOpen(false)
    flush()
    const started: Record<string, number> = {}
    while (page.isConnected) {
      const now = await raf()
      for (const name of names) if (started[name] === undefined && opacityOf(named[name]!) < 0.95) started[name] = now
    }
    expect(Object.keys(started), "each started to leave").toEqual(names)
    const [first, second, third] = names.map((name) => started[name]!)
    expect(second! - first!, "the one in the shadow root a stagger after the one before the host").toBeGreaterThan(120)
    expect(third! - second!, "the host's own child a stagger after it").toBeGreaterThan(120)
    unmount()
  })

  it("SP3: a ward in a shadow root inside a leaving child hears exitStart, and its hold keeps the child until released", async () => {
    const [open, setOpen] = createSignal(true)
    let inner!: ReturnType<typeof createWard>
    const Page = (): JSX.Element => {
      const page = createWard({})
      inner = createWard({})
      return <article data-page {...page}>{shadowed((<p {...inner}>inside</p>) as HTMLElement)}</article>
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence>
          <Show when={open()}>
            <Page />
          </Show>
        </Presence>
      </section>
    ))
    const page = host.querySelector<HTMLElement>("[data-page]")!
    await raf()
    let release: (() => void) | undefined
    inner.on("exitStart", () => {
      release = inner.hold()
    })
    setOpen(false)
    flush()
    await until(() => release !== undefined, 2000, "told exitStart")
    for (let i = 0; i < 6; i++) await raf()
    expect(page.isConnected, "held on the page").toBe(true)
    release!()
    await until(() => !page.isConnected, 2000, "gone once released")
    unmount()
  })

  it("SP4: under <Presence wait>, a ward in a shadow root inside the entering child enters once that child is on the page", async () => {
    const [which, setWhich] = createSignal<"leaving" | "entering">("leaving")
    let inner!: HTMLElement
    const Leaving = (): JSX.Element => {
      const page = createWard({ exit: { opacity: 0, transition: { type: "tween", duration: 0.5 } } })
      return <article {...page}>leaving</article>
    }
    const Entering = (): JSX.Element => {
      const page = createWard({})
      const fade = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { type: "tween", duration: 0.2, ease: "linear" } })
      inner = (<p {...fade}>inside</p>) as HTMLElement
      return <article data-entering {...page}>{shadowed(inner)}</article>
    }
    const { host, unmount } = mount(() => (
      <section>
        <Presence wait>
          <Show when={which() === "leaving"}>
            <Leaving />
          </Show>
          <Show when={which() === "entering"}>
            <Entering />
          </Show>
        </Presence>
      </section>
    ))
    await raf()
    setWhich("entering")
    flush()
    await until(() => host.querySelector("[data-entering]") !== null, 3000, "on the page once the other has gone")
    expect(opacityOf(inner), "its entrance just starting, not run while it was held off the page").toBeLessThan(0.5)
    await until(() => opacityOf(inner) >= 0.99, 2000, "in")
    unmount()
  })
})
