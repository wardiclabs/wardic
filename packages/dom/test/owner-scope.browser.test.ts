// The Scopes a binding opens on its provider's runtime (#618: decision 5, L1; `src/owner-scope.ts`).
//
// - OS1: one its owner never closed ends with the runtime: a child of the runtime's Scope.
// - OS2: closed with a finalizer that fails, it throws nothing, its other finalizers still run, and the
//   failure is logged and reported through the runtime's ErrorReporters.
// - OS3: closed after the runtime has gone, it does nothing: the runtime closed it already.
// - OS4: closed first, it leaves its parent: the runtime's Scope keeps no finalizer for it.
// - OS5 (#1124's PR 4, the fourth speed pass): one whose finalizer is done as it returns, a watch's finish,
//   closes with no run on the runtime; one whose finalizer hands back an Effect runs it there, uninterruptible,
//   as `Scope.close` runs it; a finalizer that throws is reported.
// - OS6 (#1124's PR 4, Q46): with many finalizers, it calls them as `Scope.close` does: last added first, each with
//   the close's Exit; one that throws or fails leaves the rest called, and every failure is reported; one handing
//   back an Effect has it run, uninterruptible, and those added before it called in that run, once it's done; a
//   finalizer added as it closes, or after, is called at once; closed again, nothing; it leaves its parent; a
//   parallel Scope's Effects all start at once, as there.
// - OS7 (#1124's PR 4, Q46): many finalizers each done as they return close with no run on the runtime.
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Exit from "effect/Exit"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Scope from "effect/Scope"
import { describe, expect, it } from "vitest"
import * as OwnerScope from "../src/unstable/OwnerScope.ts"

/** A runtime whose ErrorReporter appends each reported error's message to `reports`. */
const runtimeOf = (reports: Array<string>) =>
  ManagedRuntime.make(ErrorReporter.layer([ErrorReporter.make(({ error }) => void reports.push(error.message))]))

/** A runtime whose `runSyncExit` counts its runs in `runs`. */
const countedOf = (runtime: ManagedRuntime.ManagedRuntime<never, never>, runs: { count: number }) => ({
  ...runtime,
  runSyncExit: <A, E>(effect: Effect.Effect<A, E>): Exit.Exit<A, E> => {
    runs.count++
    return runtime.runSyncExit(effect)
  },
})

/** `finalizer`, done as it returns, added to `scope`, run on `runtime`. */
const finalizeNow = (runtime: ManagedRuntime.ManagedRuntime<never, never>, scope: Scope.Scope, finalizer: (exit: Exit.Exit<unknown, unknown>) => Exit.Exit<unknown>): void =>
  runtime.runSync(Scope.addFinalizerExit(scope, finalizer))

/** A finalizer done as it returns that pushes `name` to `ran`, and the Exit it's called with to `seen`. */
const named =
  (ran: Array<string>, name: string, seen: Array<Exit.Exit<unknown, unknown>> = []) =>
  (exit: Exit.Exit<unknown, unknown>): Exit.Exit<void> => {
    ran.push(name)
    seen.push(exit)
    return Exit.void
  }

/** Whether `parent` keeps a finalizer for `child`. */
const keeps = (parent: Scope.Scope, child: Scope.Scope): boolean =>
  parent.state._tag === "Open" && (parent.state.finalizerKey === child || (parent.state.finalizers !== undefined && parent.state.finalizers.has(child)))

/** `finalizer` added to `scope`, run on `runtime`. */
const finalize = (runtime: ManagedRuntime.ManagedRuntime<never, never>, scope: Scope.Closeable, finalizer: Effect.Effect<void>): void =>
  runtime.runSync(Scope.addFinalizer(scope, finalizer))

describe("a binding's Scopes on its provider's runtime (#618)", () => {
  it("OS1: one its owner never closed ends with the runtime", async () => {
    const runtime = runtimeOf([])
    const scope = OwnerScope.open(runtime)
    const ran: Array<string> = []
    finalize(runtime, scope, Effect.sync(() => void ran.push("closed")))
    await runtime.dispose()
    expect(ran).toEqual(["closed"])
    expect(scope.state._tag).toBe("Closed")
  })

  it("OS2: a failing finalizer throws nothing, the others run, and the failure is reported", async () => {
    const reports: Array<string> = []
    const runtime = runtimeOf(reports)
    const scope = OwnerScope.open(runtime)
    const ran: Array<string> = []
    finalize(runtime, scope, Effect.sync(() => void ran.push("first added")))
    finalize(runtime, scope, Effect.die(new Error("finalizer broke")))
    finalize(runtime, scope, Effect.sync(() => void ran.push("last added")))
    expect(() => OwnerScope.close(runtime, scope, "test: a finalizer failed")).not.toThrow()
    expect(ran, "every finalizer ran, in reverse").toEqual(["last added", "first added"])
    await Effect.runPromise(Effect.yieldNow)
    expect(reports).toEqual(["finalizer broke"])
    await runtime.dispose()
  })

  it("OS3: closed after the runtime has gone, it does nothing", async () => {
    const reports: Array<string> = []
    const runtime = runtimeOf(reports)
    const scope = OwnerScope.open(runtime)
    const ran: Array<string> = []
    finalize(runtime, scope, Effect.sync(() => void ran.push("closed")))
    await runtime.dispose()
    expect(() => OwnerScope.close(runtime, scope, "test: a finalizer failed")).not.toThrow()
    expect(ran, "closed once, by the runtime").toEqual(["closed"])
    expect(reports).toEqual([])
  })

  it("OS4: closed first, it leaves its parent", async () => {
    const runtime = runtimeOf([])
    const scope = OwnerScope.open(runtime)
    const ran: Array<string> = []
    finalize(runtime, scope, Effect.sync(() => void ran.push("closed")))
    OwnerScope.close(runtime, scope, "test: a finalizer failed")
    const exit = await Effect.runPromiseExit(runtime.disposeEffect)
    expect(Exit.isSuccess(exit)).toBe(true)
    expect(ran, "not run again by the runtime").toEqual(["closed"])
  })

  it("OS5: one whose finalizer is done as it returns closes with no run; one handing back an Effect runs it, uninterruptible; a throw is reported", async () => {
    const reports: Array<string> = []
    const runtime = runtimeOf(reports)
    const runs = { count: 0 }
    const counted = {
      ...runtime,
      runSyncExit: <A, E>(effect: Effect.Effect<A, E>): Exit.Exit<A, E> => {
        runs.count++
        return runtime.runSyncExit(effect)
      },
    }
    const ran: Array<string> = []
    const done = OwnerScope.open(runtime)
    runtime.runSync(
      Scope.addFinalizerExit(done, () => {
        ran.push("done")
        return Exit.void
      }),
    )
    OwnerScope.close(counted, done, "test: a finalizer failed")
    expect(ran).toEqual(["done"])
    expect(runs.count, "closed with no run").toBe(0)
    const effectful = OwnerScope.open(runtime)
    finalize(runtime, effectful, Effect.withFiber((fiber) => Effect.sync(() => void ran.push(`interruptible ${(fiber as unknown as { readonly interruptible: boolean }).interruptible}`))))
    OwnerScope.close(counted, effectful, "test: a finalizer failed")
    expect(ran, "its Effect run, uninterruptible").toEqual(["done", "interruptible false"])
    expect(runs.count).toBe(1)
    const thrown = OwnerScope.open(runtime)
    runtime.runSync(
      Scope.addFinalizerExit(thrown, () => {
        throw new Error("finish broke")
      }),
    )
    expect(() => OwnerScope.close(counted, thrown, "test: a finalizer failed")).not.toThrow()
    await Effect.runPromise(Effect.yieldNow)
    expect(reports).toEqual(["finish broke"])
    await runtime.dispose()
  })

  it("OS6: many finalizers are called last first, each with the close's Exit; added as it closes or after, at once; closed again, nothing; it leaves its parent", async () => {
    const reports: Array<string> = []
    const runtime = runtimeOf(reports)
    const ran: Array<string> = []
    const seen: Array<Exit.Exit<unknown, unknown>> = []
    const scope = OwnerScope.open(runtime)
    finalizeNow(runtime, scope, named(ran, "first added", seen))
    finalizeNow(runtime, scope, (exit) => {
      ran.push("second added")
      seen.push(exit)
      finalizeNow(runtime, scope, named(ran, "added as it closes", seen))
      return Exit.void
    })
    finalizeNow(runtime, scope, named(ran, "third added", seen))
    expect(keeps(runtime.scope, scope), "a child of the runtime's").toBe(true)
    OwnerScope.close(runtime, scope, "test: a finalizer failed")
    expect(ran, "last added first; one added as it closes called at once").toEqual(["third added", "second added", "added as it closes", "first added"])
    expect(seen.every((exit) => exit === Exit.void), "each with the close's Exit").toBe(true)
    expect(seen).toHaveLength(4)
    expect(scope.state, "closed with it").toEqual({ _tag: "Closed", exit: Exit.void })
    expect(keeps(runtime.scope, scope), "its parent keeps none for it").toBe(false)
    finalizeNow(runtime, scope, named(ran, "added after", seen))
    expect(ran.at(-1), "one added after it closed called at once").toBe("added after")
    expect(seen.at(-1)).toBe(Exit.void)
    OwnerScope.close(runtime, scope, "test: a finalizer failed")
    expect(ran, "closed again, none called").toHaveLength(5)
    const exit = await Effect.runPromiseExit(runtime.disposeEffect)
    expect(Exit.isSuccess(exit)).toBe(true)
    expect(ran, "none called again by the runtime").toHaveLength(5)
    expect(reports).toEqual([])
  })

  it("OS6: one that throws and one that fails leave the rest called, and both are reported", async () => {
    const reports: Array<string> = []
    const runtime = runtimeOf(reports)
    const ran: Array<string> = []
    const scope = OwnerScope.open(runtime)
    finalizeNow(runtime, scope, named(ran, "first added"))
    finalizeNow(runtime, scope, () => {
      ran.push("throws")
      throw new Error("finish broke")
    })
    finalizeNow(runtime, scope, named(ran, "third added"))
    finalizeNow(runtime, scope, () => {
      ran.push("fails")
      return Exit.die(new Error("finish failed"))
    })
    finalizeNow(runtime, scope, named(ran, "fifth added"))
    expect(() => OwnerScope.close(runtime, scope, "test: a finalizer failed")).not.toThrow()
    expect(ran, "every one called, last first").toEqual(["fifth added", "fails", "third added", "throws", "first added"])
    await Effect.runPromise(Effect.yieldNow)
    expect(reports, "both, in the order they were called").toEqual(["finish failed", "finish broke"])
    await runtime.dispose()
  })

  it("OS6: an Effect handed back that fails is reported, with a failure called after it", async () => {
    const reports: Array<string> = []
    const runtime = runtimeOf(reports)
    const ran: Array<string> = []
    const scope = OwnerScope.open(runtime)
    finalizeNow(runtime, scope, () => {
      ran.push("throws")
      throw new Error("finish broke")
    })
    finalize(
      runtime,
      scope,
      Effect.suspend(() => {
        ran.push("its Effect fails")
        return Effect.die(new Error("its Effect failed"))
      }),
    )
    finalizeNow(runtime, scope, named(ran, "third added"))
    expect(() => OwnerScope.close(runtime, scope, "test: a finalizer failed")).not.toThrow()
    expect(ran, "every one called, last first").toEqual(["third added", "its Effect fails", "throws"])
    await Effect.runPromise(Effect.yieldNow)
    expect(reports, "both, in the order they were called").toEqual(["its Effect failed", "finish broke"])
    await runtime.dispose()
  })

  it("OS6: one handing back an Effect has it run, uninterruptible, and those added before it called in its run once it's done", async () => {
    const reports: Array<string> = []
    const runtime = runtimeOf(reports)
    const runs = { count: 0 }
    const counted = countedOf(runtime, runs)
    const ran: Array<string> = []
    let resume: (() => void) | undefined
    const scope = OwnerScope.open(runtime)
    finalizeNow(runtime, scope, named(ran, "first added"))
    finalizeNow(runtime, scope, named(ran, "second added"))
    finalize(
      runtime,
      scope,
      Effect.withFiber((fiber) => {
        ran.push(`waits, interruptible ${(fiber as unknown as { readonly interruptible: boolean }).interruptible}`)
        return Effect.callback<void>((done) => {
          resume = () => done(Effect.sync(() => void ran.push("done waiting")))
        })
      }),
    )
    finalizeNow(runtime, scope, named(ran, "fourth added"))
    OwnerScope.close(counted, scope, "test: a finalizer failed")
    expect(ran, "those before it wait for it").toEqual(["fourth added", "waits, interruptible false"])
    expect(runs.count, "one run").toBe(1)
    expect(resume).toBeDefined()
    resume!()
    await Effect.runPromise(Effect.yieldNow)
    expect(ran, "then called in its run, in turn").toEqual(["fourth added", "waits, interruptible false", "done waiting", "second added", "first added"])
    expect(runs.count).toBe(1)
    await runtime.dispose()
  })

  it("OS6: a parallel Scope's Effects all start at once, as `Scope.close` starts them", async () => {
    const runtime = runtimeOf([])
    const ran: Array<string> = []
    const scope = Scope.forkUnsafe(runtime.scope, "parallel")
    const waits = (name: string): Effect.Effect<void> => Effect.callback<void>(() => void ran.push(name))
    finalize(runtime, scope, waits("first added"))
    finalize(runtime, scope, waits("second added"))
    OwnerScope.close(runtime, scope, "test: a finalizer failed")
    expect(ran, "both started").toEqual(["second added", "first added"])
    void runtime.dispose()
  })

  it("OS7: many finalizers each done as they return close with no run", async () => {
    const runtime = runtimeOf([])
    const runs = { count: 0 }
    const ran: Array<string> = []
    const scope = OwnerScope.open(runtime)
    finalizeNow(runtime, scope, named(ran, "first added"))
    finalizeNow(runtime, scope, named(ran, "second added"))
    finalizeNow(runtime, scope, named(ran, "third added"))
    OwnerScope.close(countedOf(runtime, runs), scope, "test: a finalizer failed")
    expect(ran).toEqual(["third added", "second added", "first added"])
    expect(runs.count, "closed with no run").toBe(0)
    await runtime.dispose()
  })
})
