import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as Rune from "@wardic/core/unstable/Rune"
import * as Ward from "@wardic/core/unstable/Ward"
import * as WardDiagnostics from "@wardic/core/unstable/WardDiagnostics"
import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"

/**
 * Core's ward, case by case, over any Environment (#1124, ADR-0078; 3b's grill Q2): W1 to W13, which
 * `@wardic/object` runs in Node and `@wardic/dom` in a browser, each giving its own runtime, Subjects and
 * reads. Every case runs through both forms, the binding's unsafe ones and the Effect ones in a Scope (P13),
 * on an Environment built by its layer from the binding's pieces (L1), with a Reactivity that re-reads what
 * it watches as the test asks.
 */

/** What an Environment gives the cases. */
export interface Under<S extends object> {
  /** A fresh runtime: its Environment's layer, a step of one frame, and whether a Subject is off show. */
  readonly runtime: () => {
    readonly layer: Layer.Layer<Ward.Environment, never, Reactivity.Reactivity>
    readonly step: () => void | Promise<void>
    readonly offShow: (subject: S) => boolean
  }
  /** A Subject at `x` and `y`, its `opacity` 1. */
  readonly subject: (x?: number, y?: number) => S
  /** A Subject's `x`, `y` or `opacity` as drawn. */
  // `opacity` (#1128): a key the page draws apart from its transform.
  readonly valueOf: (subject: S, key: "x" | "y" | "opacity") => number
  /** A Subject's `opacity` set as an app sets it, outside Wardic. */
  // #1153, Q10: a value the app changes after an animation lands is the Subject's.
  readonly setOpacity: (subject: S, opacity: number) => void
}

const LINEAR = { type: "tween", duration: 0.1, ease: "linear" } as const
const SLOW = { type: "tween", duration: 1, ease: "linear" } as const

/** A task: what the runtime's scheduler starts a run in. */
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * A trigger whose members are its methods, each reading the trigger it's called on, as a binding's may be:
 * one handed on alone and called throws.
 */
// #1124's PR 4, the third speed pass (Q29): Solid's `notify` is a method.
class CountedTrigger implements Reactivity.Trigger {
  private readonly counted: { notices: number; tracks: number }
  constructor(counted: { notices: number; tracks: number }) {
    this.counted = counted
  }
  track(): void {
    this.counted.tracks += 1
  }
  notify(): void {
    this.counted.notices += 1
  }
}

/** A Reactivity with no graph: a watch re-reads its accessor at each `recheck`, and a trigger counts its notices. */
export const testReactivity = () => {
  const watches = new Set<{ readonly accessor: () => unknown; readonly onChange: (value: unknown) => void; last: unknown }>()
  const counted = { notices: 0, tracks: 0 }
  const recheck = (): void => {
    for (const watch of [...watches]) {
      const now = watch.accessor()
      if (Equal.equals(watch.last, now)) continue
      watch.last = now
      watch.onChange(now)
    }
  }
  const reactivity: Reactivity.Reactivity = {
    untrack: (fn) => fn(),
    trigger: () => new CountedTrigger(counted),
    watch: (accessor, onChange) => {
      const watch = { accessor, onChange: onChange as (value: unknown) => void, last: accessor() as unknown }
      watches.add(watch)
      return () => {
        watches.delete(watch)
      }
    },
  }
  return { reactivity, recheck, notices: () => counted.notices }
}

/** What a binding gives once, for every Environment it runs: its Reactivity, and in development its checks. */
export const bindingOf = (reactivity: Reactivity.Reactivity, checks?: WardDiagnostics.Options) => {
  const given = Layer.succeed(Reactivity.Reactivity, reactivity)
  if (Predicate.isUndefined(checks)) return given
  return Layer.merge(given, WardDiagnostics.layer(checks))
}

/** How a case makes and attaches its wards. */
interface Forms {
  readonly make: (rune: object, options?: Ward.MakeOptions) => Ward.Ward
  readonly attach: (ward: Ward.Ward, subject: object, options?: Ward.AttachOptions) => () => void
}

/** The two forms: the binding's, at once; and the Effect ones, each in a Scope of its own, its detach that Scope's close. */
const FORMS = {
  unsafe: (context: Context.Context<Ward.Environment>): Forms => ({
    make: (rune, options) => Ward.makeUnsafe(rune, context, options),
    attach: (ward, subject, options) => Ward.attachUnsafe(ward, subject, options),
  }),
  effect: (context: Context.Context<Ward.Environment>): Forms => ({
    make: (rune, options) => Effect.runSync(Ward.make(rune, options).pipe(Effect.provideContext(context), Scope.provide(Scope.makeUnsafe()))),
    attach: (ward, subject, options) => {
      const scope = Scope.makeUnsafe()
      Effect.runSync(Ward.attach(ward, subject, options).pipe(Scope.provide(scope)))
      return () => Effect.runSync(Scope.close(scope, Exit.void))
    },
  }),
}

type Form = keyof typeof FORMS

/** W1 to W13 over `under`'s Environment. */
export const wardCases = <S extends object>(under: Under<S>): void => {
  const { subject, valueOf, setOpacity } = under

  /** A runtime, the ward's Environment on it from its layer, frames the test pumps, and `form`'s make and attach. */
  const harness = (form: Form, checks?: WardDiagnostics.Options, given: (reactivity: Reactivity.Reactivity) => Reactivity.Reactivity = (reactivity) => reactivity) => {
    const runtime = under.runtime()
    const { reactivity, recheck, notices } = testReactivity()
    const context = Effect.runSync(Layer.build(runtime.layer.pipe(Layer.provide(bindingOf(given(reactivity), checks)))).pipe(Scope.provide(Scope.makeUnsafe())))
    const frames = async (n: number): Promise<void> => {
      recheck()
      await later()
      for (let i = 0; i < n; i++) {
        await runtime.step()
        recheck()
      }
      await later()
    }
    return { context, frames, recheck, notices, reactivity, offShow: runtime.offShow, ...FORMS[form](context) }
  }

  describe.each(["unsafe", "effect"] as const)("through the %s forms", (form) => {
    describe("W1: before the attach", () => {
      it("a read gives the rune's initial, else the key's identity, else nothing", () => {
        const { make } = harness(form)
        const ward = make({ initial: { x: 4 }, animate: { x: 10 } })
        expect(ward.read("x")).toBe(4)
        expect(ward.read("scale")).toBe(1)
        expect(ward.read("opacity")).toBeUndefined()
      })

      it("its atom is made at once, the same one once it's attached", () => {
        const { make, attach } = harness(form)
        const ward = make({ initial: { x: 4 } })
        const atom = ward.atom("x")
        attach(ward, subject())
        expect(ward.atom("x")).toBe(atom)
      })

      it("nothing moves, and animate succeeds at once with nothing to move", async () => {
        const { make, frames } = harness(form)
        const ward = make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
        await Effect.runPromise(Ward.animate(ward, { x: 30 }))
        await frames(3)
        expect(ward.read("x")).toBe(0)
      })

      it("a listener hears only what comes after it", async () => {
        const { make, attach, frames } = harness(form)
        const ward = make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
        const heard: Array<string> = []
        Ward.on(ward, "settled", () => heard.push("settled"))
        await frames(2)
        expect(heard).toEqual([])
        attach(ward, subject())
        await frames(10)
        expect(heard).toEqual(["settled"])
      })
    })

    describe("W2: attach, move and detach", () => {
      it("its Subject moves from the attach", async () => {
        const { make, attach, frames } = harness(form)
        const one = subject()
        attach(make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }), one)
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(10)
      })

      it("a second attach moves the ward: the first's ref undone once the second's has run", async () => {
        const { make, attach, frames } = harness(form)
        const log: Array<string> = []
        const first = subject()
        const second = subject()
        const ward = make({
          initial: { x: 0 },
          animate: { x: 10 },
          transition: LINEAR,
          ref: (given: S) => {
            let name = "second"
            if (given === first) name = "first"
            log.push(`ref ${name}`)
            return () => log.push(`undo ${name}`)
          },
        })
        attach(ward, first)
        await frames(2)
        attach(ward, second)
        const stoppedAt = valueOf(first, "x")
        await frames(10)
        expect(valueOf(first, "x")).toBe(stoppedAt)
        expect(valueOf(second, "x")).toBeCloseTo(10)
        expect(log).toEqual(["ref first", "ref second", "undo first"])
      })

      it("the Snapshot carries over to the next Subject, or starts afresh with `fresh`", async () => {
        const { make, attach, frames } = harness(form)
        const carried = make({ initial: { x: 0 }, animate: { x: 60 }, transition: SLOW })
        const fresh = make({ initial: { x: 0 }, animate: { x: 60 }, transition: SLOW })
        attach(carried, subject())
        attach(fresh, subject())
        await frames(20)
        const next = subject()
        const afresh = subject()
        attach(carried, next)
        attach(fresh, afresh, { fresh: true })
        await frames(1)
        expect(valueOf(next, "x")).toBeGreaterThan(10)
        expect(valueOf(afresh, "x")).toBeLessThan(5)
      })

      it("a detached ward is kept, reads where it was last drawn, and attaches again", async () => {
        const { make, attach, frames } = harness(form)
        const ward = make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
        const detach = attach(ward, subject())
        await frames(10)
        detach()
        expect(ward.read("x")).toBeCloseTo(10)
        const again = subject()
        attach(ward, again, { fresh: true })
        await frames(10)
        expect(valueOf(again, "x")).toBeCloseTo(10)
      })

      it("on a binding whose watch first reads what it watches after it's made, the attach works its first target out itself", async () => {
        // Each watch's first read held back to the first recheck: a binding that reads late.
        const late = (reactivity: Reactivity.Reactivity): Reactivity.Reactivity => ({
          ...reactivity,
          watch: <A>(accessor: Reactivity.Accessor<A>, onChange: (value: A) => void) => {
            let read = false
            return reactivity.watch(() => {
              if (read) return accessor()
              read = true
              return undefined as A
            }, onChange)
          },
        })
        const { make, attach, frames } = harness(form, undefined, late)
        const one = subject()
        attach(make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }), one)
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(10)
      })
    })

    describe("W3: one ward a Subject", () => {
      it("a second ward on a Subject is reported where diagnostics are given", () => {
        const reported: Array<string> = []
        const { make, attach } = harness(form, { report: (code) => reported.push(code) })
        const one = subject()
        attach(make({ animate: { x: 1 } }), one)
        attach(make({ animate: { y: 1 } }), one)
        expect(reported).toEqual(["WARDIC_SUBJECT_HAS_A_WARD"])
      })

      it("nothing is checked without them", () => {
        const { make, attach } = harness(form)
        const one = subject()
        attach(make({ animate: { x: 1 } }), one)
        expect(() => attach(make({ animate: { y: 1 } }), one)).not.toThrow()
      })
    })

    describe("W4: the join, and tracked reads", () => {
      it("its runes join by the Environment's words, an accessor read where it's read", async () => {
        const { make, attach, frames } = harness(form)
        let target = 10
        const one = subject()
        const rune = Rune.joinAll([{ initial: { x: 0, y: 0 }, transition: LINEAR }, { animate: () => ({ x: target }) }, { animate: { y: 5 } }])
        attach(make(rune), one)
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(10)
        expect(valueOf(one, "y")).toBeCloseTo(5)
        target = 20
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(20)
      })

      // #1124's PR 4, Q20 (the speed pass, F4): a ward reads its keys by those its parts gave as it was made.
      it("a part's keys are its own as it's made: one a plain part gains after isn't read, and a getter's value is read as it is now", () => {
        const { make } = harness(form)
        const written: Record<string, unknown> = { animate: { x: 10 } }
        const ward = make(written)
        written["initial"] = { x: 7 }
        expect(ward.read("x"), "the key its part gained after the make").not.toBe(7)
        let start = 4
        const live = make({
          animate: { x: 10 },
          get initial() {
            return { x: start }
          },
        })
        start = 6
        expect(live.read("x"), "its getter's value as it is at the read").toBe(6)
      })

      it("a read is noticed as its value changes, and not once it's still", async () => {
        const { make, attach, frames, notices } = harness(form)
        const ward = make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
        ward.read("x")
        attach(ward, subject())
        await frames(10)
        const moving = notices()
        expect(moving).toBeGreaterThan(0)
        await frames(5)
        expect(notices()).toBe(moving)
      })

      // #1124's PR 4, the third speed pass (Q29): Solid's trigger keeps its `notify` on its prototype.
      it("each trigger is called on itself, a binding's members its methods: its reads, its motion, a fill and its show", async () => {
        // Each trigger made, with its own count: a notice handed on alone throws, and that trigger counts none.
        const made: Array<{ notices: number; tracks: number }> = []
        const counting = (reactivity: Reactivity.Reactivity): Reactivity.Reactivity => ({
          ...reactivity,
          trigger: () => {
            const counted = { notices: 0, tracks: 0 }
            made.push(counted)
            return new CountedTrigger(counted)
          },
        })
        const { make, attach, frames, recheck } = harness(form, undefined, counting)
        const slot = Object.freeze({ [Symbol.for("binding.rune")]: true })
        let on = true
        const ward = make(Rune.joinAll([{ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, slot]))
        expect([ward.read("x"), ward.animating(), ward.shown()]).toEqual([0, false, true])
        attach(ward, subject())
        await frames(3)
        expect(ward.animating()).toBe(true)
        Ward.fill(ward, slot, { animate: { x: 20 } })
        await frames(20)
        on = false
        recheck()
        await frames(20)
        expect([ward.animating(), ward.shown()]).toEqual([false, false])
        // Its changes, its show, its motion and its read of `x`: each noticed, and each tracked.
        expect(made.map((counted) => [counted.notices > 0, counted.tracks > 0])).toEqual([
          [true, true],
          [true, true],
          [true, true],
          [true, true],
        ])
      })
    })

    describe("W5: slots, Ward.fill and behaviours", () => {
      it("a filled slot joins in its place: a later rune still wins a key", async () => {
        const { make, attach, frames } = harness(form)
        const slot = Object.freeze({ [Symbol.for("binding.rune")]: true })
        const one = subject()
        const ward = make(Rune.joinAll([{ initial: { x: 0, y: 0 }, transition: LINEAR }, slot, { animate: { x: 10 } }]))
        Ward.fill(ward, slot, { animate: { x: 50, y: 7 } })
        attach(ward, one)
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(10)
        expect(valueOf(one, "y")).toBeCloseTo(7)
      })

      it("filled after the attach, the ward Retargets", async () => {
        const { make, attach, frames } = harness(form)
        const slot = Object.freeze({ [Symbol.for("binding.rune")]: true })
        const one = subject()
        const ward = make(Rune.joinAll([{ initial: { y: 0 }, transition: LINEAR }, slot]))
        attach(ward, one)
        await frames(3)
        Ward.fill(ward, slot, { animate: { y: 9 } })
        await frames(10)
        expect(valueOf(one, "y")).toBeCloseTo(9)
      })

      it("a behaviour that returns at once is in the first frame, and is handed its ward", async () => {
        const { make, attach, frames } = harness(form)
        let handed: unknown
        const one = subject()
        const ward = make(
          Rune.joinAll([
            { initial: { x: 0 }, transition: LINEAR },
            Rune.behaviour((given) => {
              handed = given
              return Effect.succeed(Rune.make({ animate: { x: 10 } }))
            }),
          ]),
        )
        expect(handed).toBe(ward)
        attach(ward, one)
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(10)
      })

      it("one that waits fills its place later, and its keys start from initial meanwhile", async () => {
        const { make, attach, frames } = harness(form)
        const gate = Effect.runSync(Deferred.make<void>())
        const one = subject()
        const ward = make(Rune.joinAll([{ initial: { x: 3 }, transition: LINEAR }, Rune.behaviour(() => Deferred.await(gate).pipe(Effect.as(Rune.make({ animate: { x: 12 } }))))]))
        attach(ward, one)
        await frames(5)
        expect(valueOf(one, "x")).toBe(3)
        Effect.runSync(Deferred.succeed(gate, undefined))
        await frames(12)
        expect(valueOf(one, "x")).toBeCloseTo(12)
      })

      it("a behaviour's place is no slot: Ward.fill leaves it as it is", async () => {
        const { make, attach, frames } = harness(form)
        const waits = Rune.behaviour(() => Effect.never)
        const one = subject()
        const ward = make(Rune.joinAll([{ initial: { x: 3 }, transition: LINEAR }, waits]))
        Ward.fill(ward, waits, { animate: { x: 7 } })
        attach(ward, one)
        await frames(10)
        expect(valueOf(one, "x")).toBe(3)
      })

      it("a behaviour that fails is its ward's error, told with what it failed with", async () => {
        const { make, attach, frames } = harness(form)
        const gate = Effect.runSync(Deferred.make<void>())
        const boom = new Error("boom")
        const one = subject()
        const ward = make(Rune.joinAll([{ initial: { x: 3 } }, Rune.behaviour(() => Deferred.await(gate).pipe(Effect.andThen(Effect.die(boom))))]))
        const heard: Array<Ward.Events["error"]> = []
        Ward.on(ward, "error", (error) => heard.push(error))
        attach(ward, one)
        Effect.runSync(Deferred.succeed(gate, undefined))
        await frames(2)
        expect(heard).toEqual([{ subject: one, failure: boom }])
        expect(valueOf(one, "x")).toBe(3)
      })
    })

    describe("W6: show", () => {
      it("leaves by its exit, laid over what it was shown at, its ref undone once it lands", async () => {
        const { make, attach, frames, offShow } = harness(form)
        let on = true
        const log: Array<string> = []
        const one = subject()
        const ward = make({
          show: () => on,
          initial: { x: 0, y: 0 },
          animate: { x: 10, y: 5 },
          exit: { x: 0 },
          transition: LINEAR,
          ref: () => {
            log.push("ref")
            return () => log.push("undo")
          },
        })
        Ward.on(ward, "exitStart", () => log.push("exitStart"))
        Ward.on(ward, "exitComplete", () => log.push("exitComplete"))
        attach(ward, one)
        await frames(10)
        expect([ward.shown(), ward.mounted(), ward.exiting()]).toEqual([true, true, false])
        on = false
        await frames(1)
        expect([ward.shown(), ward.mounted(), ward.exiting()]).toEqual([false, true, true])
        expect(offShow(one)).toBe(false)
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(0)
        expect(valueOf(one, "y")).toBeCloseTo(5)
        expect([ward.shown(), ward.mounted(), ward.exiting()]).toEqual([false, false, false])
        expect(log).toEqual(["ref", "exitStart", "exitComplete", "undo"])
        expect(offShow(one)).toBe(true)
      })

      it("with no exit it leaves by its initial, and comes back on show", async () => {
        const { make, attach, frames, offShow } = harness(form)
        let on = true
        const one = subject()
        const ward = make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
        attach(ward, one)
        await frames(10)
        on = false
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(0)
        on = true
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(10)
        expect(ward.mounted()).toBe(true)
        expect(offShow(one)).toBe(false)
      })

      it("a leave with nowhere to go lands at once: its exit where it's shown, or no target at all", async () => {
        const { make, attach, frames, offShow } = harness(form)
        let on = true
        const still = subject()
        const bare = subject()
        const exits: Array<object> = []
        const stays = make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, exit: { x: 10 }, transition: LINEAR })
        const shows = make({ show: () => on })
        Ward.on(stays, "exitComplete", ({ subject: left }) => exits.push(left))
        Ward.on(shows, "exitComplete", ({ subject: left }) => exits.push(left))
        attach(stays, still)
        attach(shows, bare)
        await frames(10)
        on = false
        await frames(1)
        expect(exits).toEqual([still, bare])
        expect([offShow(still), offShow(bare)]).toEqual([true, true])
        expect([stays.mounted(), shows.mounted()]).toEqual([false, false])
      })

      it("its own reactivity giving no scoped watch, its show is watched through `watch`, stopped as it ends", async () => {
        const { make, attach, frames, recheck, reactivity } = harness(form)
        let on = true
        const log: Array<string> = []
        const ward = make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, { reactivity })
        Ward.on(ward, "exitStart", () => log.push("exitStart"))
        attach(ward, subject())
        await frames(2)
        on = false
        await frames(1)
        expect(log).toEqual(["exitStart"])
        Ward.endUnsafe(ward)
        on = true
        recheck()
        expect(ward.shown()).toBe(false)
      })
    })

    describe("W7: events, in three forms", () => {
      it("a listener added as an event is told is told it too, beside the one told or in its place", async () => {
        const { make, attach, frames } = harness(form)
        let on = true
        const log: Array<string> = []
        const ward = make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
        const later = (): number => log.push("later")
        const instead = (): number => log.push("instead")
        // Told `exitStart`, the first adds one beside it; told `exitComplete`, the first goes, one in its place.
        Ward.on(ward, "exitStart", () => {
          log.push("first")
          Ward.on(ward, "exitStart", later)
        })
        const stop = Ward.on(ward, "exitComplete", () => {
          log.push("alone")
          stop()
          Ward.on(ward, "exitComplete", instead)
        })
        attach(ward, subject())
        await frames(2)
        on = false
        await frames(10)
        expect(log).toEqual(["first", "later", "alone", "instead"])
      })

      it.effect("on returns a stop; listen ends with its Scope; events is a Stream", () =>
        Effect.gen(function* () {
          const { make, attach, frames } = harness(form)
          const ward = make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
          const heard: Array<string> = []
          const stop = Ward.on(ward, "settled", () => heard.push("on"))
          stop()
          const scope = yield* Scope.make()
          yield* Ward.listen(ward, "settled", () => heard.push("listen")).pipe(Scope.provide(scope))
          const first = yield* Effect.forkChild(Stream.runHead(Ward.events(ward, "settled")), { startImmediately: true })
          attach(ward, subject())
          yield* Effect.promise(() => frames(10))
          expect(heard).toEqual(["listen"])
          expect(Option.isSome(yield* Fiber.join(first))).toBe(true)
          yield* Scope.close(scope, Exit.void)
        }),
      )
    })

    describe("W8: animate", () => {
      it.effect("succeeds once it lands, and an interrupted one stops where it is", () =>
        Effect.gen(function* () {
          const { make, attach, frames } = harness(form)
          const one = subject()
          const ward = make({ initial: { x: 0 } })
          attach(ward, one)
          const landed = yield* Effect.forkChild(Ward.animate(ward, { x: 30 }, LINEAR), { startImmediately: true })
          yield* Effect.promise(() => frames(10))
          yield* Fiber.join(landed)
          expect(valueOf(one, "x")).toBeCloseTo(30)
          const running = yield* Effect.forkChild(Ward.animate(ward, { x: 90 }, SLOW), { startImmediately: true })
          yield* Effect.promise(() => frames(10))
          yield* Fiber.interrupt(running)
          const stoppedAt = valueOf(one, "x")
          yield* Effect.promise(() => frames(10))
          expect(valueOf(one, "x")).toBe(stoppedAt)
          expect(stoppedAt).toBeGreaterThan(30)
          expect(stoppedAt).toBeLessThan(90)
        }),
      )
    })

    // #1128 (ADR-0061, *Amendment (#1128)*): begun before the attach, it ran on a spine of its own, which a later
    // animation through the ward's never took a key from.
    describe("W11: an animation from code begun before the attach", () => {
      it("runs on under the ward, and a later one takes its key, which holds", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const early = animate(one, { x: 100 }, SLOW)
        await frames(3)
        attach(make({}), one)
        const attachedAt = valueOf(one, "x")
        await frames(5)
        expect(valueOf(one, "x"), "it runs on").toBeGreaterThan(attachedAt)
        animate(one, { x: -50 }, LINEAR)
        await frames(70)
        expect(valueOf(one, "x")).toBeCloseTo(-50)
        expect(early.state).toBe("idle")
        expect(await early.ended).toEqual({ landed: false })
      })

      it("its controls reach it under the ward: a pause holds it, and a cancel puts its key back where it began", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const early = animate(one, { x: 100 }, SLOW)
        await frames(3)
        attach(make({}), one)
        await frames(5)
        early.pause()
        const held = valueOf(one, "x")
        await frames(5)
        expect(valueOf(one, "x"), "paused").toBe(held)
        early.play()
        await frames(5)
        expect(valueOf(one, "x"), "played on").toBeGreaterThan(held)
        early.cancel()
        await frames(2)
        expect(valueOf(one, "x")).toBe(0)
        expect(await early.ended).toEqual({ landed: false })
      })

      it("its controls reach it under the ward: a seek runs it from there, and complete() lands it, its promise resolving", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const early = animate(one, { x: 100 }, SLOW)
        await frames(3)
        attach(make({}), one)
        await frames(2)
        early.time = 0.5
        await frames(1)
        expect(valueOf(one, "x"), "sought to its middle").toBeGreaterThan(45)
        expect(valueOf(one, "x"), "sought to its middle").toBeLessThan(60)
        early.complete()
        await frames(2)
        await early.finished
        expect(valueOf(one, "x")).toBe(100)
        expect(early.state).toBe("finished")
      })

      it("a key a later call took before the attach stays that call's, and the one taken over ends without landing", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const early = animate(one, { x: 100, opacity: 0 }, SLOW)
        await frames(3)
        animate(one, { x: -50 }, LINEAR)
        await frames(10)
        attach(make({}), one)
        await frames(70)
        expect(valueOf(one, "x"), "the later call's").toBeCloseTo(-50)
        expect(valueOf(one, "opacity"), "the rest ran on").toBeCloseTo(0)
        expect(await early.ended).toEqual({ landed: false })
      })

      it("one that had landed, played again after the attach, runs through the ward: it takes its key from a call made since", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const early = animate(one, { x: 100 }, LINEAR)
        await frames(10)
        attach(make({}), one)
        await frames(2)
        const later = animate(one, { x: 0 }, SLOW)
        await frames(5)
        early.play()
        await frames(70)
        expect(valueOf(one, "x")).toBeCloseTo(100)
        expect(await later.ended).toEqual({ landed: false })
      })

      it("a key the ward's own target names stays its until that target changes", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        let target = 10
        animate(one, { x: 100 }, SLOW)
        await frames(3)
        attach(make({ animate: () => ({ x: target }), transition: LINEAR }), one)
        await frames(10)
        const ran = valueOf(one, "x")
        expect(ran, "the animation's, not the ward's target").toBeGreaterThan(10)
        await frames(5)
        expect(valueOf(one, "x"), "it runs on").toBeGreaterThan(ran)
        target = 80
        await frames(70)
        expect(valueOf(one, "x")).toBeCloseTo(80)
      })
    })

    // #1152 (ADR-0061, *Amendment (#1152)*): a plain call after the ward left started each key where the Subject's
    // plain spine had last drawn it, before the ward, or on the page from 0; a plain call on another key drew the
    // old values back too.
    describe("W12: once the ward is off its Subject", () => {
      /** Detached mid-run, a run of `one`'s `x` to 100 goes on from where it is, and lands: `ended`, its end. */
      const runsOnThroughTheDetach = async (one: S, detach: () => void, frames: (n: number) => Promise<void>, ended: () => Promise<unknown>): Promise<void> => {
        const before = valueOf(one, "x")
        detach()
        await frames(1)
        const after = valueOf(one, "x")
        expect(after, "no jump at the detach").toBeGreaterThan(before - 0.001)
        expect(after, "no jump at the detach").toBeLessThan(before + 5)
        await frames(5)
        expect(valueOf(one, "x"), "it runs on").toBeGreaterThan(after)
        await frames(70)
        expect(valueOf(one, "x")).toBeCloseTo(100)
        expect(await ended()).toEqual({ landed: true })
      }

      it("a plain call after the ward moves on starts each key where the ward left it", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: 100 }, LINEAR)
        await frames(10)
        const ward = make({ animate: { x: 0 }, transition: LINEAR })
        attach(ward, one)
        await frames(10)
        attach(ward, subject())
        await frames(2)
        animate(one, { x: 50 }, SLOW)
        await frames(1)
        expect(valueOf(one, "x"), "a frame on from 0").toBeGreaterThan(0)
        expect(valueOf(one, "x"), "a frame on from 0").toBeLessThan(5)
      })

      it("taken over at the attach, then a call through the ward: once it detaches, a plain call starts from the ward's", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: 100 }, SLOW)
        await frames(3)
        const detach = attach(make({}), one)
        await frames(3)
        animate(one, { x: -50 }, LINEAR)
        await frames(10)
        detach()
        await frames(2)
        animate(one, { x: 50 }, SLOW)
        await frames(1)
        expect(valueOf(one, "x"), "a frame on from -50").toBeGreaterThan(-50)
        expect(valueOf(one, "x"), "a frame on from -50").toBeLessThan(-45)
      })

      it("with no plain call before the ward, a plain call after it detaches starts where the ward left it", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const detach = attach(make({ animate: { x: 30 }, transition: LINEAR }), one)
        await frames(10)
        detach()
        await frames(2)
        animate(one, { x: 50 }, SLOW)
        await frames(1)
        expect(valueOf(one, "x"), "a frame on from 30").toBeGreaterThan(30)
        expect(valueOf(one, "x"), "a frame on from 30").toBeLessThan(35)
      })

      it("a plain call on another key leaves each key the ward drew where it left it", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: 100, opacity: 0.5 }, LINEAR)
        await frames(10)
        const detach = attach(make({ animate: { x: 0 }, transition: LINEAR }), one)
        await frames(10)
        detach()
        await frames(2)
        animate(one, { y: 20 }, LINEAR)
        await frames(10)
        expect(valueOf(one, "x"), "the ward's").toBeCloseTo(0)
        expect(valueOf(one, "y")).toBeCloseTo(20)
        expect(valueOf(one, "opacity"), "the first call's, which the ward left").toBeCloseTo(0.5)
      })

      it("two wards in turn, the second drawing another key: a plain call then leaves each key where the last ward to draw it left it", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: 100 }, LINEAR)
        await frames(10)
        const first = attach(make({ animate: { x: 0 }, transition: LINEAR }), one)
        await frames(10)
        first()
        await frames(2)
        const second = attach(make({ animate: { opacity: 0.5 }, transition: LINEAR }), one)
        await frames(10)
        second()
        await frames(2)
        animate(one, { y: 20 }, LINEAR)
        await frames(10)
        expect(valueOf(one, "x"), "the first ward's").toBeCloseTo(0)
        expect(valueOf(one, "opacity"), "the second's").toBeCloseTo(0.5)
        expect(valueOf(one, "y")).toBeCloseTo(20)
      })

      it("a call through the ward that landed, played again after the ward detaches, runs from its start and lands", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const detach = attach(make({}), one)
        await frames(2)
        const through = animate(one, { x: 100 }, LINEAR)
        await frames(10)
        expect(valueOf(one, "x"), "landed").toBeCloseTo(100)
        detach()
        await frames(2)
        through.play()
        await frames(3)
        expect(valueOf(one, "x"), "played again from its start").toBeLessThan(90)
        await frames(10)
        expect(valueOf(one, "x")).toBeCloseTo(100)
        expect(await through.ended).toEqual({ landed: true })
      })

      it("taken over at the attach, it runs on as the ward detaches mid-run, from where it is, and lands", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const early = animate(one, { x: 100 }, SLOW)
        await frames(3)
        const detach = attach(make({}), one)
        await frames(3)
        await runsOnThroughTheDetach(one, detach, frames, () => early.ended)
      })

      it("taken over at the attach and run on past the detach, a later plain call takes its key, which holds", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const early = animate(one, { x: 100 }, SLOW)
        await frames(3)
        const detach = attach(make({}), one)
        await frames(3)
        detach()
        await frames(3)
        animate(one, { x: -50 }, LINEAR)
        await frames(70)
        expect(valueOf(one, "x")).toBeCloseTo(-50)
        expect(early.state).toBe("idle")
        expect(await early.ended).toEqual({ landed: false })
      })

      it("a call through the ward runs on as it detaches mid-run, from where it is, and lands", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const detach = attach(make({}), one)
        await frames(2)
        const through = animate(one, { x: 100 }, SLOW)
        await frames(3)
        await runsOnThroughTheDetach(one, detach, frames, () => through.ended)
      })

      it("run on past the detach, its controls reach it: a pause holds it, and a cancel puts its key back where it began", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        const detach = attach(make({}), one)
        await frames(2)
        const through = animate(one, { x: 100 }, SLOW)
        await frames(3)
        detach()
        await frames(3)
        through.pause()
        const held = valueOf(one, "x")
        await frames(5)
        expect(valueOf(one, "x"), "paused").toBe(held)
        through.play()
        await frames(5)
        expect(valueOf(one, "x"), "played on").toBeGreaterThan(held)
        through.cancel()
        await frames(2)
        expect(valueOf(one, "x")).toBe(0)
        expect(await through.ended).toEqual({ landed: false })
      })
    })

    // #1153 (ADR-0061, *Amendment (#1153)*): a ward attached on a Subject a plain call, or a ward before it, had
    // animated knew nothing of what they left: where several keys are drawn as one value (the page's transform), its
    // write dropped theirs, and it started one from its identity. Q10: it takes only what can't be read back.
    describe("W13: on a Subject a plain call or a ward has animated", () => {
      it("a call through the ward keeps a key the plain call landed", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: -50 }, LINEAR)
        await frames(10)
        attach(make({}), one)
        await frames(3)
        animate(one, { y: 30 }, LINEAR)
        await frames(10)
        expect(valueOf(one, "x"), "the plain call's").toBeCloseTo(-50)
        expect(valueOf(one, "y")).toBeCloseTo(30)
      })

      it("a ward animating a key the plain call landed starts it from there", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: -50 }, LINEAR)
        await frames(10)
        attach(make({ animate: { x: 20 }, transition: SLOW }), one)
        await frames(1)
        expect(valueOf(one, "x"), "a frame on from -50").toBeLessThan(-45)
        expect(valueOf(one, "x"), "a frame on from -50").toBeGreaterThan(-50)
      })

      it("a ward's initial keeps a key the plain call landed, its own written over the rest", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: -50, y: 40 }, LINEAR)
        await frames(10)
        attach(make({ initial: { y: 5 } }), one)
        await frames(3)
        expect(valueOf(one, "x"), "the plain call's").toBeCloseTo(-50)
        expect(valueOf(one, "y"), "the ward's initial").toBeCloseTo(5)
      })

      it("a plain call, a ward, then another ward: the second keeps what the first left, not the plain call's", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { x: 100 }, LINEAR)
        await frames(10)
        const first = attach(make({ animate: { x: 30 }, transition: LINEAR }), one)
        await frames(10)
        first()
        await frames(2)
        attach(make({ initial: { y: 5 } }), one)
        await frames(3)
        expect(valueOf(one, "x"), "the first ward's").toBeCloseTo(30)
        expect(valueOf(one, "y")).toBeCloseTo(5)
      })

      it("a ward, then another with no plain call between: the second keeps what the first left", async () => {
        const { make, attach, frames } = harness(form)
        const one = subject()
        const first = attach(make({ animate: { x: 30 }, transition: LINEAR }), one)
        await frames(10)
        first()
        await frames(2)
        attach(make({ initial: { y: 5 } }), one)
        await frames(3)
        expect(valueOf(one, "x"), "the first ward's").toBeCloseTo(30)
        expect(valueOf(one, "y")).toBeCloseTo(5)
      })

      it("a value the app changed on the Subject since the plain call landed stays the app's", async () => {
        const { context, make, attach, frames } = harness(form)
        const { animate } = Context.get(context, Ward.Environment)
        const one = subject()
        animate(one, { opacity: 0.5 }, LINEAR)
        await frames(10)
        setOpacity(one, 1)
        attach(make({ initial: { y: 5 } }), one)
        await frames(3)
        expect(valueOf(one, "opacity"), "the app's").toBe(1)
      })
    })
  })

  describe("W9: the Effect forms hold for their Scope", () => {
    it.effect("closing it ends the attach, and the ward: its Subject stops where it is", () =>
      Effect.gen(function* () {
        const { context, frames } = harness("unsafe")
        const one = subject()
        const scope = yield* Scope.make()
        yield* Effect.gen(function* () {
          const ward = yield* Ward.make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR })
          yield* Ward.attach(ward, one)
        }).pipe(Effect.provideContext(context), Scope.provide(scope))
        yield* Effect.promise(() => frames(4))
        const midway = valueOf(one, "x")
        expect(midway).toBeGreaterThan(0)
        yield* Scope.close(scope, Exit.void)
        yield* Effect.promise(() => frames(4))
        expect(valueOf(one, "x")).toBe(midway)
      }),
    )

    it.effect("a behaviour's R comes from the context, and it ends with its ward", () =>
      Effect.gen(function* () {
        class Speed extends Context.Service<Speed, { readonly x: number }>()("test/Speed") {}
        const { context: environment } = harness("unsafe")
        const context = environment.pipe(Context.add(Speed, { x: 42 }))
        const log: Array<string> = []
        const behaviour = Rune.behaviour(
          Effect.fnUntraced(function* (_ward: Ward.Ward) {
            const speed = yield* Speed
            yield* Effect.addFinalizer(() => Effect.sync(() => log.push("ended")))
            return Rune.make({ initial: { x: speed.x } })
          }),
        )
        const scope = yield* Scope.make()
        const ward = yield* Ward.make(behaviour).pipe(Effect.provideContext(context), Scope.provide(scope))
        expect(ward.read("x")).toBe(42)
        yield* Scope.close(scope, Exit.void)
        expect(log).toEqual(["ended"])
        // The unsafe form ends where its binding says.
        Ward.endUnsafe(Ward.makeUnsafe(behaviour, context))
        expect(log).toEqual(["ended", "ended"])
      }),
    )
  })

  describe("W10: the binding's pieces, given once for every Environment", () => {
    it.effect("two Environments' layers read one Reactivity and one set of checks", () =>
      Effect.gen(function* () {
        const reported: Array<string> = []
        const { reactivity } = testReactivity()
        const binding = bindingOf(reactivity, { report: (code) => reported.push(code) })
        const first = yield* Layer.build(under.runtime().layer.pipe(Layer.provide(binding)))
        const second = yield* Layer.build(under.runtime().layer.pipe(Layer.provide(binding)))
        expect(Context.get(first, Ward.Environment).reactivity).toBe(reactivity)
        expect(Context.get(second, Ward.Environment).reactivity).toBe(reactivity)
        // One set of checks: a Subject taken by a ward of each is told once.
        const one = subject()
        Ward.attachUnsafe(Ward.makeUnsafe({ animate: { x: 1 } }, first), one)
        Ward.attachUnsafe(Ward.makeUnsafe({ animate: { y: 1 } }, second), one)
        expect(reported).toEqual(["WARDIC_SUBJECT_HAS_A_WARD"])
      }),
    )

    it.effect("a ward's watches for its life are its own reactivity's scoped ones: its Environment's, which outlives it, are stopped at its end", () =>
      Effect.gen(function* () {
        const { reactivity, recheck } = testReactivity()
        const scopedWatches: Array<string> = []
        const scoped: Reactivity.Reactivity = {
          ...reactivity,
          watchScoped: (accessor, onChange) => {
            scopedWatches.push("made")
            reactivity.watch(accessor, onChange)
          },
        }
        const context = yield* Layer.build(under.runtime().layer.pipe(Layer.provide(bindingOf(scoped))))
        let on = true
        const ownWard = Ward.makeUnsafe({ show: () => on }, context, { reactivity: scoped })
        expect(scopedWatches).toEqual(["made"])
        const environments = Ward.makeUnsafe({ show: () => on }, context)
        expect(scopedWatches).toEqual(["made"])
        Ward.endUnsafe(environments)
        on = false
        recheck()
        expect([ownWard.shown(), environments.shown()]).toEqual([false, true])
      }),
    )

    it.effect("a gesture whose code its Environment says is settled is read once, with no watch of it; one not settled is followed as its code arrives", () =>
      Effect.gen(function* () {
        const { reactivity, recheck } = testReactivity()
        const built = yield* Layer.build(under.runtime().layer.pipe(Layer.provide(bindingOf(reactivity))))
        const environment = Context.get(built, Ward.Environment)
        const started: Array<string> = []
        const watcherOf =
          (name: string): Ward.Watcher =>
          () => {
            started.push(`${name} started`)
            return () => void started.push(`${name} stopped`)
          }
        const code: { now: Ward.Watcher | undefined } = { now: watcherOf("first") }
        const settled = { now: true }
        const context = Context.add(built, Ward.Environment, { ...environment, gesture: () => () => code.now, gestureSettled: () => settled.now })
        Ward.attachUnsafe(Ward.makeUnsafe({ whileHover: { x: 1 } }, context), subject())
        expect(started).toEqual(["first started"])
        // A change it said can't come: nothing follows it.
        code.now = watcherOf("second")
        recheck()
        expect(started, "settled: read once").toEqual(["first started"])
        settled.now = false
        code.now = undefined
        Ward.attachUnsafe(Ward.makeUnsafe({ whileHover: { x: 1 } }, context), subject())
        code.now = watcherOf("third")
        recheck()
        expect(started, "not settled: followed as it arrives").toEqual(["first started", "third started"])
      }),
    )

    it.effect("with no checks given, an Environment has none: a production build's", () =>
      Effect.gen(function* () {
        const { reactivity } = testReactivity()
        const environment = yield* Layer.build(under.runtime().layer.pipe(Layer.provide(bindingOf(reactivity))))
        expect(Context.get(environment, Ward.Environment).diagnostics).toBeUndefined()
      }),
    )
  })

  describe("types", () => {
    it("each dual's two forms give one type, and a rune's R is make's", () => {
      const { make } = harness("unsafe")
      const ward = make({ animate: { x: 1 } })
      const slot = {}
      const heard = (): void => undefined
      expectTypeOf(Ward.attachUnsafe(ward, subject())).toEqualTypeOf<() => void>()
      expectTypeOf(Ward.attach(ward, subject())).toEqualTypeOf(ward.pipe(Ward.attach(subject())))
      expectTypeOf(Ward.attach(ward, subject())).toEqualTypeOf<Effect.Effect<void, never, Scope.Scope>>()
      expectTypeOf(Ward.fill(ward, slot, { animate: { x: 2 } })).toEqualTypeOf(ward.pipe(Ward.fill(slot, { animate: { x: 2 } })))
      expectTypeOf(Ward.on(ward, "settled", heard)).toEqualTypeOf(ward.pipe(Ward.on("settled", heard)))
      expectTypeOf(Ward.listen(ward, "settled", heard)).toEqualTypeOf(ward.pipe(Ward.listen("settled", heard)))
      expectTypeOf(Ward.listen(ward, "settled", heard)).toEqualTypeOf<Effect.Effect<void, never, Scope.Scope>>()
      expectTypeOf(Ward.events(ward, "exitStart")).toEqualTypeOf(ward.pipe(Ward.events("exitStart")))
      expectTypeOf(Ward.events(ward, "error")).toEqualTypeOf<Stream.Stream<{ readonly subject: object | undefined; readonly failure: unknown }>>()
      expectTypeOf(Ward.animate(ward, { x: 1 })).toEqualTypeOf(ward.pipe(Ward.animate({ x: 1 })))
      expectTypeOf(Ward.animate(ward, { x: 1 }, LINEAR)).toEqualTypeOf<Effect.Effect<void>>()
      expectTypeOf(Ward.isWard(ward)).toEqualTypeOf<boolean>()
      const needs = {} as Rune.Rune<{ animate: { x: number } }, "A">
      expectTypeOf(Ward.make(needs)).toEqualTypeOf<Effect.Effect<Ward.Ward, never, Scope.Scope | Ward.Environment | "A">>()
    })
  })
}
