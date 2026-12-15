// What core's wards run on under a Wardic scope (#1124's 3b, 5a): the context a runtime's wards are made
// with, resolved once a runtime from its provider, before the hooks' switch onto it.
//
// - WC1: resolved once a runtime: two components under one provider get the same, another provider its
//   own; its Environment's reactivity is the provider's, Solid's with its memo and signal; a ward made
//   with it draws its element on the provider's page.
// - WC2: its checks in development alone: a second ward attached to one element is warned on Solid's
//   channel, and nothing throws.
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as Ward from "@wardic/core/unstable/Ward"
import { DomLive } from "@wardic/dom"
import * as DomWard from "@wardic/dom/unstable/DomWard"
import { WardicProvider } from "@wardic/solid"
import * as Context from "effect/Context"
import * as Predicate from "effect/Predicate"
import * as UndefinedOr from "effect/UndefinedOr"
import { DEV } from "solid-js"
import { describe, expect, it } from "vitest"
import { useWardContext, type WardContext } from "../src/ward-context.ts"
import { opacityOf, until } from "./browser-helpers.ts"
import { allowDiagnostic, seenDiagnostics } from "./diagnostics.ts"
import { mount } from "./mount.tsx"

/** A component that keeps the ward context it reads. */
const probeInto = (seen: Array<WardContext>) => () => {
  seen.push(useWardContext())
  return null
}

/** An element on the page. */
const element = (): HTMLElement => {
  const made = document.createElement("div")
  document.body.append(made)
  return made
}

describe("a runtime's ward context", () => {
  it("WC1: is resolved once a runtime, with the provider's reactivity, and a ward made with it draws its element", async () => {
    const seen: Array<WardContext> = []
    const Probe = probeInto(seen)
    mount(() => (
      <>
        <WardicProvider env={DomLive}>
          <Probe />
          <Probe />
        </WardicProvider>
        <WardicProvider env={DomLive}>
          <Probe />
        </WardicProvider>
      </>
    ))
    const [first, again, other] = seen
    const resolved = UndefinedOr.getOrThrow(first)
    expect(again, "the same provider's, once").toBe(resolved)
    expect(other, "another provider's own").not.toBe(resolved)
    const reactivity = Context.get(resolved.context, Reactivity.Reactivity)
    expect(Context.get(resolved.context, Ward.Environment).reactivity).toBe(reactivity)
    expect(Context.get(UndefinedOr.getOrThrow(other).context, Reactivity.Reactivity)).not.toBe(reactivity)
    expect(Predicate.isFunction(reactivity.memo)).toBe(true)
    expect(Predicate.isFunction(reactivity.signal)).toBe(true)
    const faded = element()
    const ward = DomWard.makeUnsafe({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.1 } }, resolved.context)
    Ward.attachUnsafe(ward, faded)
    await until(() => opacityOf(faded) > 0.99, 3000, "faded in on the provider's page")
    Ward.endUnsafe(ward)
  })

  it("WC2: has its checks in development alone: a second ward on one element is warned on Solid's channel, and nothing throws", async () => {
    allowDiagnostic("WARDIC_SUBJECT_HAS_A_WARD", "two wards attached to one element, on purpose")
    const seen: Array<WardContext> = []
    const Probe = probeInto(seen)
    mount(() => (
      <WardicProvider env={DomLive}>
        <Probe />
      </WardicProvider>
    ))
    const resolved = UndefinedOr.getOrThrow(seen[0])
    const environment = Context.get(resolved.context, Ward.Environment)
    // Solid's `DEV`: its development build's record, none in a production build.
    expect(Predicate.isNotUndefined(environment.diagnostics)).toBe(Predicate.isNotUndefined(DEV))
    const shared = element()
    const one = DomWard.makeUnsafe({ animate: { opacity: 1 } }, resolved.context)
    const two = DomWard.makeUnsafe({ animate: { opacity: 0.5 } }, resolved.context)
    Ward.attachUnsafe(one, shared)
    expect(() => Ward.attachUnsafe(two, shared)).not.toThrow()
    await until(() => seenDiagnostics().some((seenOne) => seenOne.code === "WARDIC_SUBJECT_HAS_A_WARD"), 3000, "warned")
    Ward.endUnsafe(one)
    Ward.endUnsafe(two)
  })
})
