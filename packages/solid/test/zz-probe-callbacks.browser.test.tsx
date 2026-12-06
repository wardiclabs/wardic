// THROWAWAY PROBE (#1099's grill, Q10.5): a callback form for a ward's events, A (a plain listener) against
// B (a Solid effect under a root Wardic keeps). On probe/ward-event-callbacks only; delete before any real commit.
import { DomLive } from "@wardic/dom"
import { domAnimation, layout } from "@wardic/solid"
import type { JSX } from "@solidjs/web"
import { createEffect, createSignal, flush, For, onCleanup, Show, untrack } from "solid-js"
import { describe, it } from "vitest"
import { createPresence, createRune, type HookWard, makeWard, Presence } from "../src/hooks/index.ts"
import { probeListenA, probeListenB, probeListenC, probeTell } from "../src/hooks/ward.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

const { createWard, createWards } = makeWard({ env: DomLive, features: [domAnimation, layout] })

const fade = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration: 0.1, ease: "linear" } })
const fadeOut = (duration: number) => createRune({ initial: { opacity: 1 }, exit: { opacity: 0 }, transition: { type: "tween", duration, ease: "linear" } })

type Listen = (ward: object, name: string, fn: (value: unknown) => void) => () => void
const OPTIONS: ReadonlyArray<readonly [string, Listen]> = [
  ["A", probeListenA],
  ["B", probeListenB],
  ["C", probeListenC],
]

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Listens for both exits on `ward` with `listen`, telling `log` each with whether the component had ended by then. */
const both = (listen: Listen, ward: object, log: Array<string>, ended: { now: boolean }, who = ""): void => {
  for (const name of ["exitStart", "exitComplete"]) {
    try {
      listen(ward, name, () => void log.push(`${who}${name}${ended.now ? " (component ended)" : ""}`))
    } catch (e) {
      log.push(`${who}${name}: THREW ${(e as Error).message.split(".")[0]}`)
    }
  }
}

const report = (label: string, log: ReadonlyArray<string>): void => {
  const diags = seenDiagnostics().map((d) => d.code ?? d.line.slice(0, 60))
  console.log(`PROBE ${label}: ${JSON.stringify(log)}${diags.length > 0 ? `  diagnostics: ${JSON.stringify([...new Set(diags)])}` : ""}`)
}

const allowAll = (): void => {
  for (const code of ["WARDIC_EXIT_WHEN_UNDER_PRESENCE", "PRIMITIVE_IN_EFFECT_CALLBACK", "NO_OWNER_EFFECT", "NO_OWNER_MEMO", "STRICT_READ_UNTRACKED"]) allowDiagnostic(code, "probe")
}

describe("probe: a callback form for a ward's events", () => {
  for (const [option, listen] of OPTIONS) {
    it(`${option} <Presence> page`, async () => {
      allowAll()
      const log: Array<string> = []
      const [tab, setTab] = createSignal("a")
      const Page = (props: { readonly name: string }): JSX.Element => {
        const ended = { now: false }
        onCleanup(() => void (ended.now = true))
        const page = createWard(fade)
        if (untrack(() => props.name) === "a") both(listen, page, log, ended)
        return <p {...page}>{props.name}</p>
      }
      const { unmount } = mount(() => (
        <Presence>
          <Show when={tab()} keyed>
            {(name) => <Page name={name} />}
          </Show>
        </Presence>
      ))
      flush()
      await wait(300)
      setTab("b")
      flush()
      await wait(400)
      report(`${option} <Presence> page`, log)
      unmount()
    })

    for (const under of [false, true]) {
      it(`${option} createPresence, under <Presence>: ${under}`, async () => {
        allowAll()
        const log: Array<string> = []
        const [tab, setTab] = createSignal<string | undefined>("a")
        const Tabs = (): JSX.Element => {
          const ended = { now: false }
          onCleanup(() => void (ended.now = true))
          const panel = createWard(fade)
          const shown = createPresence(panel, tab)
          both(listen, panel, log, ended)
          return (
            <Show when={shown()} keyed>
              {(name) => <p {...panel}>{name}</p>}
            </Show>
          )
        }
        const { unmount } = mount(() => (under ? <Presence><Tabs /></Presence> : <Tabs />))
        flush()
        await wait(300)
        setTab(undefined)
        flush()
        await wait(400)
        report(`${option} createPresence under=${under}`, log)
        unmount()
      })
    }

    it(`${option} show ward`, async () => {
      allowAll()
      const log: Array<string> = []
      const [open, setOpen] = createSignal(true)
      const Panel = (): JSX.Element => {
        const ended = { now: false }
        onCleanup(() => void (ended.now = true))
        const panel = createWard({ show: open }, fade)
        both(listen, panel, log, ended)
        return (
          <Show when={panel.mounted()}>
            <p {...panel}>p</p>
          </Show>
        )
      }
      const { unmount } = mount(() => <Panel />)
      flush()
      await wait(300)
      setOpen(false)
      flush()
      await wait(400)
      report(`${option} show ward`, log)
      unmount()
    })

    for (const where of ["ref", "body"] as const) {
      it(`${option} function rune, from its ${where}, under <Presence>`, async () => {
        allowAll()
        const log: Array<string> = []
        const [tab, setTab] = createSignal("a")
        const ended = { now: false }
        const listens = createRune((ward) => {
          if (where === "body") both(listen, ward, log, ended, "rune ")
          return { ref: () => void (where === "ref" && both(listen, ward, log, ended, "rune ")) }
        })
        const Page = (props: { readonly name: string }): JSX.Element => {
          if (untrack(() => props.name) === "a") onCleanup(() => void (ended.now = true))
          const page = createWard(fade, ...(untrack(() => props.name) === "a" ? [listens] : []))
          return <p {...page}>{props.name}</p>
        }
        const { unmount } = mount(() => (
          <Presence>
            <Show when={tab()} keyed>
              {(name) => <Page name={name} />}
            </Show>
          </Presence>
        ))
        flush()
        await wait(300)
        setTab("b")
        flush()
        await wait(400)
        report(`${option} rune from ${where}`, log)
        unmount()
      })
    }

    it(`${option} inside a leaving row (fast, slow)`, async () => {
      allowAll()
      const log: Array<string> = []
      const [list, setList] = createSignal<ReadonlyArray<string>>(["b"])
      const Inner = (props: { readonly name: string; readonly duration: number }): JSX.Element => {
        const ended = { now: false }
        onCleanup(() => void (ended.now = true))
        const ward = createWard(fadeOut(untrack(() => props.duration)))
        both(listen, ward, log, ended, `${untrack(() => props.name)} `)
        return <span {...ward}>!</span>
      }
      const List = (): JSX.Element => {
        const rows = createWards(list, { exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
        return (
          <ul>
            <For each={rows()}>
              {(row) => (
                <li {...row}>
                  <Inner name="fast" duration={0.1} />
                  <Inner name="slow" duration={0.3} />
                </li>
              )}
            </For>
          </ul>
        )
      }
      const { unmount } = mount(() => <List />)
      flush()
      await wait(300)
      setList([])
      flush()
      await wait(600)
      report(`${option} row`, log)
      unmount()
    })

    it(`${option} inside a leaving value (fast, slow)`, async () => {
      allowAll()
      const log: Array<string> = []
      const [tab, setTab] = createSignal<string | undefined>("a")
      const Inner = (props: { readonly name: string; readonly duration: number }): JSX.Element => {
        const ended = { now: false }
        onCleanup(() => void (ended.now = true))
        const ward = createWard(fadeOut(untrack(() => props.duration)))
        both(listen, ward, log, ended, `${untrack(() => props.name)} `)
        return <span {...ward}>!</span>
      }
      const Tabs = (): JSX.Element => {
        const panel = createWard({ exit: { x: 10 }, transition: { type: "tween", duration: 0.05 } })
        const shown = createPresence(panel, tab)
        return (
          <Show when={shown()} keyed>
            {() => (
              <p {...panel}>
                <Inner name="fast" duration={0.1} />
                <Inner name="slow" duration={0.3} />
              </p>
            )}
          </Show>
        )
      }
      const { unmount } = mount(() => <Tabs />)
      flush()
      await wait(300)
      setTab(undefined)
      flush()
      await wait(600)
      report(`${option} value`, log)
      unmount()
    })

    it(`${option} cleanup: an effect and an onCleanup made in fn, under <Presence>; and a stop before the event`, async () => {
      allowAll()
      const log: Array<string> = []
      const [tab, setTab] = createSignal("a")
      const [tick, setTick] = createSignal(0)
      let stopped: (() => void) | undefined
      const Page = (props: { readonly name: string }): JSX.Element => {
        const page = createWard(fade)
        if (untrack(() => props.name) === "a") {
          try {
            listen(page, "exitStart", () => {
              log.push("fn ran")
              try {
                createEffect(tick, (t) => void log.push(`inner effect saw ${t}`))
                onCleanup(() => void log.push("inner cleaned up"))
              } catch (e) {
                log.push(`fn: making an effect THREW ${(e as Error).message.split(".")[0]}`)
              }
            })
            stopped = listen(page, "exitStart", () => void log.push("stopped listener ran"))
          } catch (e) {
            log.push(`listen THREW ${(e as Error).message.split(".")[0]}`)
          }
        }
        return <p {...page}>{props.name}</p>
      }
      const { unmount } = mount(() => (
        <Presence>
          <Show when={tab()} keyed>
            {(name) => <Page name={name} />}
          </Show>
        </Presence>
      ))
      flush()
      await wait(300)
      stopped?.()
      setTab("b")
      flush()
      await wait(100)
      setTick(1)
      flush()
      await wait(400)
      log.push("(the ward has gone)")
      setTick(2)
      flush()
      await wait(50)
      report(`${option} cleanup`, log)
      unmount()
    })

    it(`${option} cleanup across two leaves of a show ward`, async () => {
      allowAll()
      const log: Array<string> = []
      const [open, setOpen] = createSignal(true)
      let calls = 0
      const Panel = (): JSX.Element => {
        const panel = createWard({ show: open }, fade)
        try {
          listen(panel, "exitStart", () => {
            calls += 1
            const n = calls
            try {
              onCleanup(() => void log.push(`call ${n} cleaned up`))
            } catch (e) {
              log.push(`call ${n}: onCleanup THREW ${(e as Error).message.split(".")[0]}`)
            }
            log.push(`call ${n}`)
          })
        } catch (e) {
          log.push(`listen THREW ${(e as Error).message.split(".")[0]}`)
        }
        return (
          <Show when={panel.mounted()}>
            <p {...panel}>p</p>
          </Show>
        )
      }
      const { unmount } = mount(() => <Panel />)
      flush()
      await wait(300)
      setOpen(false)
      flush()
      await wait(300)
      setOpen(true)
      flush()
      await wait(300)
      setOpen(false)
      flush()
      await wait(300)
      log.push("(unmounting)")
      unmount()
      await wait(50)
      report(`${option} cleanup across leaves`, log)
    })

    it(`${option} batching: exitStart told twice in one task on a show ward`, async () => {
      allowAll()
      const log: Array<string> = []
      let ward!: HookWard
      const Panel = (): JSX.Element => {
        ward = createWard({ show: () => true }, fade)
        listen(ward, "exitStart", () => void log.push("fn"))
        return <p {...ward}>p</p>
      }
      const { unmount } = mount(() => <Panel />)
      flush()
      await wait(100)
      probeTell(ward, "exitStart")
      probeTell(ward, "exitStart")
      log.push("(told twice)")
      flush()
      await wait(50)
      report(`${option} batching`, log)
      unmount()
    })
  }
})

describe("probe: a duplicate exitComplete, by each, no probe helper", () => {
  it("each(exitComplete) of a ward createPresence takes inside a <Presence>", async () => {
    const log: Array<string> = []
    const [tab, setTab] = createSignal<string | undefined>("a")
    const Tabs = (): JSX.Element => {
      const panel = createWard(fade)
      const shown = createPresence(panel, tab)
      void (async () => {
        for await (const _ of panel.each("exitComplete")) log.push("each: exitComplete")
        log.push("each: ended")
      })()
      return (
        <Show when={shown()} keyed>
          {(name) => <p {...panel}>{name}</p>}
        </Show>
      )
    }
    const { unmount } = mount(() => (
      <Presence>
        <Tabs />
      </Presence>
    ))
    flush()
    await wait(300)
    setTab(undefined)
    flush()
    await wait(400)
    setTab("c")
    flush()
    await wait(300)
    setTab(undefined)
    flush()
    await wait(400)
    report("each, createPresence under <Presence>, two leaves", log)
    unmount()
  })

  it("next per leave, component ward and rune (ref), createPresence inside a <Presence>, three leaves", async () => {
    const log: Array<string> = []
    const [tab, setTab] = createSignal<string | undefined>("a")
    let leave = 0
    const listens = createRune((ward) => ({
      ref: () => {
        const n = leave
        ward.next("exitStart").then(() => void log.push(`rune ${n}: exitStart`), (e: Error) => void log.push(`rune ${n}: exitStart ${e.name}`))
        ward.next("exitComplete").then(() => void log.push(`rune ${n}: exitComplete`), (e: Error) => void log.push(`rune ${n}: exitComplete ${e.name}`))
      },
    }))
    let panel!: HookWard
    const Tabs = (): JSX.Element => {
      panel = createWard(fade, listens)
      const shown = createPresence(panel, tab)
      return (
        <Show when={shown()} keyed>
          {(name) => <p {...panel}>{name}</p>}
        </Show>
      )
    }
    const { unmount } = mount(() => (
      <Presence>
        <Tabs />
      </Presence>
    ))
    flush()
    for (const next of ["b", "c"]) {
      await wait(300)
      const n = leave
      panel.next("exitStart").then(() => void log.push(`panel ${n}: exitStart`), (e: Error) => void log.push(`panel ${n}: exitStart ${e.name}`))
      panel.next("exitComplete").then(() => void log.push(`panel ${n}: exitComplete`), (e: Error) => void log.push(`panel ${n}: exitComplete ${e.name}`))
      setTab(undefined)
      flush()
      await wait(400)
      leave += 1
      setTab(next)
      flush()
    }
    await wait(300)
    report("next per leave, two leaves", log)
    unmount()
  })
})
