// Feeds watched together (#1124's PR 4, the fourth speed pass; `internal/feedWatch.ts`): a press's pointer and
// focus, their finishes one finalizer of their Scope.
//
// - FW1: each is started in order and finished last first as the Scope closes, its one finalizer done as it
//   returns: the close hands back an Exit, with nothing left to run.
// - FW2: a finish that throws leaves the others finished, and the close fails with its defect.
// - FW3: started in a Scope closed already, each is finished as it starts.
// - FW4: a start that throws leaves those before it to the Scope, which finishes them as it closes.
// - FW5: interrupted from inside a start, every feed started is finished as the Scope closes.
// - FW6 (the fifth speed pass, Q33): a finalizer added with no fiber run (`addNow`) closes with its Scope as one
//   `Scope.addFinalizerExit` added does: one alone, two, beside Effect's own and after a child Scope, last
//   first, a throw from one leaving the rest called and failing the close.
// - FW7: one added to a Scope closed already is called at once, a failure it hands back thrown.
import * as InputFeed from "@wardic/core/InputFeed"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as Fiber from "effect/Fiber"
import { constTrue } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as Scope from "effect/Scope"
import { describe, expect, it } from "vitest"
import { addNow, feedStart, watchingTogether } from "../src/internal/feedWatch.ts"

/** A feed named `name` that says what it does in `said`: its start, and its stop. */
const feedOf =
  (said: Array<string>, name: string, stop: () => void = () => void said.push(`${name} stopped`)): InputFeed.InputFeed<number> =>
  () => {
    said.push(`${name} started`)
    return stop
  }

/** `feed`, each event let through, to watch with others. */
const startOf = (feed: InputFeed.InputFeed<number>) => feedStart(feed, () => constTrue)

/** A watch's handlers, none of them heard. */
const HANDLERS = { onDefect: () => undefined }

describe("feeds watched together (#1124)", () => {
  it("FW1: each starts in order and finishes last first as the Scope closes, its one finalizer done as it returns", () => {
    const said: Array<string> = []
    const scope = Effect.runSync(Scope.make())
    Effect.runSync(watchingTogether([startOf(feedOf(said, "a")), startOf(feedOf(said, "b"))], HANDLERS, undefined).pipe(Scope.provide(scope)))
    expect(said).toEqual(["a started", "b started"])
    const closing = Scope.closeUnsafe(scope, Exit.void)
    expect(said).toEqual(["a started", "b started", "b stopped", "a stopped"])
    expect(Exit.isExit(closing), "nothing left to run").toBe(true)
  })

  it("FW2: a finish that throws leaves the others finished, and the close fails with its defect", () => {
    const said: Array<string> = []
    const scope = Effect.runSync(Scope.make())
    const broken = feedOf(said, "b", () => {
      throw new Error("b broke")
    })
    Effect.runSync(watchingTogether([startOf(feedOf(said, "a")), startOf(broken)], HANDLERS, undefined).pipe(Scope.provide(scope)))
    const exit = Effect.runSyncExit(Scope.close(scope, Exit.void))
    expect(said).toEqual(["a started", "b started", "a stopped"])
    expect(Exit.isFailure(exit)).toBe(true)
    if (Exit.isFailure(exit)) expect((Cause.squash(exit.cause) as Error).message).toBe("b broke")
  })

  it("FW3: started in a Scope closed already, each is finished as it starts", () => {
    const said: Array<string> = []
    const scope = Effect.runSync(Scope.make())
    Effect.runSync(Scope.close(scope, Exit.void))
    Effect.runSync(watchingTogether([startOf(feedOf(said, "a")), startOf(feedOf(said, "b"))], HANDLERS, undefined).pipe(Scope.provide(scope)))
    expect(said).toEqual(["a started", "a stopped", "b started", "b stopped"])
  })

  it("FW4: a start that throws leaves those before it to the Scope, which finishes them as it closes", () => {
    const said: Array<string> = []
    const scope = Effect.runSync(Scope.make())
    const failing: InputFeed.InputFeed<number> = () => {
      throw new Error("b failed to start")
    }
    const exit = Effect.runSyncExit(watchingTogether([startOf(feedOf(said, "a")), startOf(failing), startOf(feedOf(said, "c"))], HANDLERS, undefined).pipe(Scope.provide(scope)))
    expect(Exit.isFailure(exit), "its start's throw a defect").toBe(true)
    expect(said).toEqual(["a started"])
    Effect.runSync(Scope.close(scope, Exit.void))
    expect(said).toEqual(["a started", "a stopped"])
  })

  it("FW5: interrupted from inside a start, every feed started is finished as the Scope closes", () => {
    const said: Array<string> = []
    const running = MutableRef.make<Fiber.Fiber<unknown, unknown> | undefined>(undefined)
    const interrupting: InputFeed.InputFeed<number> = () => {
      MutableRef.get(running)!.interruptUnsafe()
      said.push("a started")
      return () => void said.push("a stopped")
    }
    const exit = Effect.runSyncExit(
      Effect.scoped(
        Effect.withFiber((fiber) => {
          MutableRef.set(running, fiber)
          return watchingTogether([startOf(interrupting), startOf(feedOf(said, "b"))], HANDLERS, undefined)
        }),
      ),
    )
    expect(Exit.isFailure(exit), "interrupted").toBe(true)
    expect(said).toEqual(["a started", "b started", "b stopped", "a stopped"])
  })
})

describe("a finalizer added with no fiber run (#1124, Q33)", () => {
  /** A finalizer that says `name` as it runs, done as it returns. */
  const saying =
    (said: Array<string>, name: string) =>
    (): Exit.Exit<void> => {
      said.push(name)
      return Exit.void
    }

  it("FW6: it closes with its Scope as one Effect adds does: alone, two, beside Effect's own and a child, last first, a throw leaving the rest called", () => {
    const said: Array<string> = []
    const alone = Scope.makeUnsafe()
    addNow(alone, saying(said, "alone"))
    const closing = Scope.closeUnsafe(alone, Exit.void)
    expect(said).toEqual(["alone"])
    expect(Exit.isExit(closing), "done as it returns").toBe(true)
    said.length = 0
    const many = Scope.makeUnsafe()
    addNow(many, saying(said, "first"))
    Effect.runSync(Scope.addFinalizer(many, Effect.sync(() => void said.push("Effect's"))))
    const child = Scope.forkUnsafe(many)
    Effect.runSync(Scope.addFinalizer(child, Effect.sync(() => void said.push("child's"))))
    addNow(many, () => {
      said.push("throws")
      throw new Error("its finalizer threw")
    })
    addNow(many, saying(said, "last"))
    const exit = Effect.runSyncExit(Scope.close(many, Exit.void))
    expect(said).toEqual(["last", "throws", "child's", "Effect's", "first"])
    expect(Exit.isFailure(exit), "the close fails with its throw").toBe(true)
    if (Exit.isFailure(exit)) expect((Cause.squash(exit.cause) as Error).message).toBe("its finalizer threw")
  })

  it("FW7: added to a Scope closed already, it's called at once, a failure it hands back thrown", () => {
    const said: Array<string> = []
    const scope = Scope.makeUnsafe()
    Effect.runSync(Scope.close(scope, Exit.void))
    addNow(scope, saying(said, "at once"))
    expect(said).toEqual(["at once"])
    expect(() => addNow(scope, () => Exit.die(new Error("it failed")))).toThrow("it failed")
  })
})
