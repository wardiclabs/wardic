import * as ObjectWard from "@wardic/object/ObjectWard"
import * as WardicObject from "@wardic/object/WardicObject"
import * as AnimationControls from "@wardic/core/unstable/AnimationControls"
import type * as PresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as Reactivity from "@wardic/core/unstable/Reactivity"
import * as Rune from "@wardic/core/unstable/Rune"
import type * as Spine from "@wardic/core/unstable/Spine"
import * as Ward from "@wardic/core/unstable/Ward"
import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { constVoid } from "effect/Function"
import { testReactivity } from "../../core/test/ward-cases.ts"
import { saidDuring } from "./reports.ts"

/**
 * What core's ward takes from its Environment beyond 3a's (#1124's 3b; 3b's grill Q4, Q5, Q7, Q12): a
 * setup for each Subject, gestures through watchers whose code may arrive late, and a presence's record.
 * Over object's runtime, with an Environment that gives watchers the test drives.
 */

interface Box {
  x: number
  y: number
}

const LINEAR = { type: "tween", duration: 0.1, ease: "linear" } as const
const FRAME = 1000 / 60

/** A task: what the runtime's scheduler starts a run in. */
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** What this Environment's pointer events carry of its own. */
interface Extra {
  readonly from: string
}

/** The words it takes, its own fields, and no events of its own. */
interface Takes {
  readonly words: "hover" | "press" | "focus" | "inView" | "drag"
  readonly extra: Extra
  readonly events: object
}

/** `setup` handing each Subject's spine `drag`, where one is given: its release a Retarget may take `x` and `y` from. */
const draggedBy = (setup: Ward.EnvironmentShape["setup"], drag: Spine.SpineDrag | undefined): Ward.EnvironmentShape["setup"] => {
  if (drag === undefined) return setup
  return (subject, at) => {
    const made = setup(subject, at)
    return { ...made, spine: { ...made.spine, drag: () => drag } }
  }
}

/**
 * An Environment over object's runtime whose watchers the test drives, and whose code arrives as the test says: a
 * drag given, each Subject's spine is handed it.
 */
const environment = (options: { readonly loaded?: ReadonlyArray<Ward.Word>; readonly drag?: Spine.SpineDrag } = {}) => {
  const wardic = WardicObject.make()
  const { reactivity, recheck } = testReactivity()
  const base = ObjectWard.make(wardic, { reactivity })
  const loaded = new Set<Ward.Word>(options.loaded)
  const log: Array<string> = []
  const names = new WeakMap<object, string>()
  const feeds = new Map<string, Ward.Feed>()
  const nameOf = (subject: object): string => {
    const name = names.get(subject)
    if (name === undefined) return "?"
    return name
  }
  const watcherOf =
    (word: Ward.Word): Ward.Watcher =>
    (subject, feed) => {
      log.push(`${word} on ${nameOf(subject)}`)
      feeds.set(`${word} ${nameOf(subject)}`, feed)
      return () => {
        log.push(`${word} off ${nameOf(subject)}`)
      }
    }
  // One watcher a word once its code has arrived, as an Environment's Feature is one value.
  const watchers = new Map<Ward.Word, Ward.Watcher>()
  const shape: Ward.EnvironmentShape = {
    ...base,
    setup: draggedBy(base.setup, options.drag),
    gesture: (word) => () => {
      if (!loaded.has(word)) return undefined
      const known = watchers.get(word)
      if (known !== undefined) return known
      const made = watcherOf(word)
      watchers.set(word, made)
      return made
    },
  }
  const context = Context.make(Ward.Environment, shape)
  let time = 0
  const frames = async (n: number): Promise<void> => {
    recheck()
    await later()
    for (let i = 0; i < n; i++) {
      time += FRAME
      wardic.frame(time)
      recheck()
    }
    await later()
  }
  const box = (name: string): Box => {
    const made = { x: 0, y: 0 }
    names.set(made, name)
    return made
  }
  /** The watcher of `word` on the Subject named `name`: what tells its events. */
  const feed = (word: Ward.Word, name: string): Ward.Feed => {
    const found = feeds.get(`${word} ${name}`)
    if (found === undefined) throw new Error(`no ${word} watcher on ${name}`)
    return found
  }
  const make = (rune: object, makeOptions?: Ward.MakeOptions): Ward.Ward<Takes> => Ward.typed<Takes>(Ward.makeUnsafe(rune, context, makeOptions))
  return { context, frames, box, feed, log, loaded, make }
}

const pointer = (subject: object) => ({ subject, within: { x: 0.5, y: 0.5 }, from: "test" })

describe("G1: a gesture its runes use", () => {
  it("starts its watcher at the attach, and its events turn the ward's reads and its target", async () => {
    const { make, box, feed, frames, log } = environment({ loaded: ["hover"] })
    const one = box("a")
    const ward = make({ initial: { x: 0 }, whileHover: { x: 10 }, transition: LINEAR })
    const heard: Array<unknown> = []
    Ward.on(ward, "hoverStart", (event) => heard.push(event))
    Ward.attachUnsafe(ward, one)
    expect(log).toEqual(["hover on a"])
    feed("hover", "a").tell("hoverStart", pointer(one))
    expect(ward.hovering()).toBe(true)
    expect(heard).toEqual([pointer(one)])
    await frames(10)
    expect(one.x).toBeCloseTo(10)
    feed("hover", "a").tell("hoverEnd", pointer(one))
    expect(ward.hovering()).toBe(false)
    await frames(10)
    expect(one.x).toBeCloseTo(0)
  })

  it("each gesture's events turn its read", () => {
    const { make, box, feed } = environment({ loaded: ["press", "focus", "inView", "drag"] })
    const one = box("a")
    const ward = make({ whilePress: { x: 1 }, whileFocus: { x: 2 }, whileInView: { x: 3 }, whileDrag: { x: 4 } })
    Ward.attachUnsafe(ward, one)
    const drag = { ...pointer(one), offset: { x: 0, y: 0 }, delta: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } }
    feed("press", "a").tell("pressStart", { ...pointer(one), input: "pointer" })
    feed("focus", "a").tell("focusStart", { subject: one, focusedWithin: false, focused: one })
    feed("inView", "a").tell("viewportEnter", { subject: one })
    feed("drag", "a").tell("dragStart", drag)
    expect([ward.pressing(), ward.focusing(), ward.viewing(), ward.dragging()]).toEqual([true, true, true, true])
    feed("press", "a").tell("tap", { ...pointer(one), input: "pointer" })
    feed("focus", "a").tell("focusEnd", { subject: one, focusedWithin: false, focused: one })
    feed("inView", "a").tell("viewportLeave", { subject: one })
    feed("drag", "a").tell("dragEnd", { ...drag, endedBy: "release" })
    expect([ward.pressing(), ward.focusing(), ward.viewing(), ward.dragging()]).toEqual([false, false, false, false])
  })
})

describe("G2: code that arrives late", () => {
  it("the ward starts without it, its first frame drawn, and takes it once it lands", async () => {
    const { make, box, frames, log, loaded } = environment()
    const one = box("a")
    const ward = make({ initial: { x: 0, y: 0 }, animate: { y: 5 }, whileHover: { x: 10 }, transition: LINEAR })
    Ward.attachUnsafe(ward, one)
    await frames(10)
    expect(one.y).toBeCloseTo(5)
    expect(log).toEqual([])
    loaded.add("hover")
    await frames(1)
    expect(log).toEqual(["hover on a"])
  })
})

describe("G3: a listener asks for its gesture", () => {
  it("a ward whose runes use no gesture starts one as a listener asks for it, its events the Environment's", () => {
    const { make, box, feed, log } = environment({ loaded: ["press"] })
    const one = box("a")
    const ward = make({ animate: { x: 1 } })
    Ward.attachUnsafe(ward, one)
    expect(log).toEqual([])
    const taps: Array<Ward.Events<Takes>["tap"]> = []
    Ward.on(ward, "tap", (event) => taps.push(event))
    expect(log).toEqual(["press on a"])
    feed("press", "a").tell("tap", { ...pointer(one), input: "keyboard" })
    expect(taps).toEqual([{ ...pointer(one), input: "keyboard" }])
  })
})

describe("G4: a move, and a detach", () => {
  it("a move stops its watchers on the last Subject and starts them on the next; a detach stops them", () => {
    const { make, box, log } = environment({ loaded: ["hover"] })
    const ward = make({ whileHover: { x: 1 } })
    Ward.attachUnsafe(ward, box("a"))
    const detach = Ward.attachUnsafe(ward, box("b"))
    detach()
    expect(log).toEqual(["hover on a", "hover off a", "hover on b", "hover off b"])
  })
})

describe("G5: the Environment's setup of each Subject", () => {
  it("is made at the attach, told the Subject's spine once it's made, and stopped at the detach", () => {
    const log: Array<string> = []
    const { reactivity } = testReactivity()
    const own = ObjectWard.make(WardicObject.make(), { reactivity })
    const shape: Ward.EnvironmentShape = {
      ...own,
      setup: (subject, at) => {
        log.push(`setup ${String(at.config().animate !== undefined)}`)
        const made = own.setup(subject, at)
        return {
          ...made,
          started: () => log.push("started"),
          stop: () => log.push("stop"),
        }
      },
    }
    const ward = Ward.makeUnsafe({ animate: { x: 1 } }, Context.make(Ward.Environment, shape))
    const detach = Ward.attachUnsafe(ward, { x: 0, y: 0 })
    expect(log).toEqual(["setup true", "started"])
    detach()
    expect(log).toEqual(["setup true", "started", "stop"])
  })
})

describe("G6: under a presence", () => {
  it("its record is registered at the attach, its exit the ward's, and a leaver's place seeds it", async () => {
    const { make, box, frames } = environment()
    const records: Array<PresenceRecord.PresenceRecord> = []
    const made: Array<object> = []
    const presence: PresenceRecord.PresenceContextValue = {
      register: (record) => {
        records.push(record)
        return constVoid
      },
      made: (subject) => made.push(subject),
      takeOverOf: () => ({ values: { x: 40 }, velocities: {} }),
    }
    const one = box("a")
    const ward = make({ initial: { x: 0 }, animate: { x: 10 }, exit: { x: -5 }, transition: LINEAR }, { presence })
    Ward.attachUnsafe(ward, one)
    expect(records.map((record) => record.subject)).toEqual([one])
    expect(made).toEqual([one])
    expect(records[0]?.exitOf(undefined, undefined).values).toMatchObject({ x: -5 })
    await frames(1)
    expect(one.x).toBeGreaterThan(10)
  })
})

describe("G7: following", () => {
  it("a ward made to follow another takes its names, and follows them as they change", async () => {
    const { make, box, frames } = environment()
    let name = "open"
    const leader = make({ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: () => name, transition: LINEAR })
    const follower = make({ variants: { open: { y: 5 }, closed: { y: 0 } }, transition: LINEAR }, { follow: leader })
    const led = box("a")
    const following = box("b")
    Ward.attachUnsafe(leader, led)
    Ward.attachUnsafe(follower, following)
    await frames(10)
    expect([led.x, following.y]).toEqual([10, 5])
    name = "closed"
    await frames(10)
    expect([led.x, following.y]).toEqual([0, 0])
    // What each hands its own followers: the leader its name, the follower, with variants of its own, the name it takes.
    expect([Ward.provided(leader)?.variant(), Ward.provided(follower)?.variant()]).toEqual(["closed", "closed"])
  })
})

describe("G8: what a ward's tree gives it", () => {
  it("its reduced motion overrides its Environment's, and what it's given of the Environment's own reaches each setup unread", async () => {
    const { reactivity, recheck } = testReactivity()
    const wardic = WardicObject.make()
    const own = ObjectWard.make(wardic, { reactivity })
    const handed: Array<unknown> = []
    const shape: Ward.EnvironmentShape = {
      ...own,
      reducedMotion: () => false,
      setup: (subject, at) => {
        handed.push(at.given)
        return own.setup(subject, at)
      },
    }
    const context = Context.make(Ward.Environment, shape)
    const given = { layoutGroup: "cards" }
    const reduced = Ward.makeUnsafe({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, context, { reducedMotion: () => true, given })
    const moving = Ward.makeUnsafe({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, context)
    const still = { x: 0, y: 0 }
    const moved = { x: 0, y: 0 }
    Ward.attachUnsafe(reduced, still)
    Ward.attachUnsafe(moving, moved)
    expect(handed).toEqual([given, undefined])
    let time = 0
    recheck()
    await later()
    time += FRAME
    wardic.frame(time)
    recheck()
    await later()
    // Reduced motion snaps a positional key: one frame in, it's at its target, where the other has only begun.
    expect(still.x).toBe(10)
    expect(moved.x).toBeLessThan(10)
  })
})

describe("G9: a presence that waits", () => {
  it("holds an entering Subject's first Retarget until the presence lets it start, and lets go at the detach", async () => {
    const { make, box, frames } = environment()
    const starts: Array<() => void> = []
    const released: Array<string> = []
    const presence: PresenceRecord.PresenceContextValue = {
      register: () => constVoid,
      hold: (_subject, start) => {
        starts.push(start)
        return () => released.push("released")
      },
    }
    const one = box("a")
    const ward = make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, { presence })
    const detach = Ward.attachUnsafe(ward, one)
    await frames(10)
    expect(one.x).toBe(0)
    starts[0]?.()
    await frames(10)
    expect(one.x).toBeCloseTo(10)
    detach()
    expect(released).toEqual(["released"])
  })
})

describe("G10: the context a ward inherits", () => {
  it("reaches each setup: its leader's where it follows one, and none where it inherits nothing", () => {
    const { reactivity } = testReactivity()
    const own = ObjectWard.make(WardicObject.make(), { reactivity })
    const handed: Array<unknown> = []
    const shape: Ward.EnvironmentShape = {
      ...own,
      setup: (subject, at) => {
        handed.push(at.parent)
        return own.setup(subject, at)
      },
    }
    const context = Context.make(Ward.Environment, shape)
    const leader = Ward.makeUnsafe({ variants: { open: { x: 10 } }, animate: "open", transition: LINEAR }, context)
    const follower = Ward.makeUnsafe({ variants: { open: { y: 5 } } }, context, { follow: leader })
    const alone = Ward.makeUnsafe({ animate: { x: 1 } }, context)
    Ward.attachUnsafe(follower, { x: 0, y: 0 })
    Ward.attachUnsafe(alone, { x: 0, y: 0 })
    expect(handed).toEqual([Ward.provided(leader), undefined])
    expect(Ward.provided(leader)?.transition()).toEqual(LINEAR)
  })
})

describe("G11: a setup told its leave", () => {
  it("on as its leave starts, off as it lands, and off as it turns round", async () => {
    const { reactivity, recheck } = testReactivity()
    const wardic = WardicObject.make()
    const own = ObjectWard.make(wardic, { reactivity })
    const told: Array<string> = []
    const shape: Ward.EnvironmentShape = {
      ...own,
      setup: (subject, at) => ({ ...own.setup(subject, at), exiting: (on) => told.push(`exiting ${String(on)}`) }),
    }
    let on = true
    const ward = Ward.makeUnsafe({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, Context.make(Ward.Environment, shape))
    Ward.on(ward, "exitStart", () => told.push("exitStart"))
    Ward.on(ward, "exitComplete", () => told.push("exitComplete"))
    Ward.attachUnsafe(ward, { x: 0, y: 0 })
    let time = 0
    const frames = async (n: number): Promise<void> => {
      recheck()
      await later()
      for (let i = 0; i < n; i++) {
        time += FRAME
        wardic.frame(time)
        recheck()
      }
      await later()
    }
    await frames(10)
    on = false
    await frames(10)
    expect(told).toEqual(["exitStart", "exiting true", "exiting false", "exitComplete"])
    // Shown again from off show: no leave was under way, so none is over.
    on = true
    await frames(10)
    on = false
    await frames(1)
    on = true
    await frames(1)
    expect(told.slice(4)).toEqual(["exitStart", "exiting true", "exiting false"])
  })
})

describe("G12: a lift its setup holds", () => {
  it("has its `whileDrag` on while its setup's `lifted` says so, with no drag, and hands its followers the drag", async () => {
    const { reactivity, recheck } = testReactivity()
    const wardic = WardicObject.make()
    const own = ObjectWard.make(wardic, { reactivity })
    // The Subject a lift holds: the leader's alone, whose followers are handed it.
    let held: object | undefined
    const shape: Ward.EnvironmentShape = {
      ...own,
      setup: (subject, at) => ({ ...own.setup(subject, at), lifted: () => held === subject }),
    }
    const context = Context.make(Ward.Environment, shape)
    const leader = Ward.typed<Takes>(
      Ward.makeUnsafe({ variants: { rest: { x: 0 }, held: { x: 20 } }, initial: "rest", animate: "rest", whileDrag: "held", transition: LINEAR }, context),
    )
    const follower = Ward.makeUnsafe({ variants: { rest: { y: 0 }, held: { y: 5 } }, transition: LINEAR }, context, { follow: leader })
    const led = { x: 0, y: 0 }
    const following = { x: 0, y: 0 }
    Ward.attachUnsafe(leader, led)
    Ward.attachUnsafe(follower, following)
    let time = 0
    const frames = async (n: number): Promise<void> => {
      recheck()
      await later()
      for (let i = 0; i < n; i++) {
        time += FRAME
        wardic.frame(time)
        recheck()
      }
      await later()
    }
    await frames(2)
    held = led
    await frames(10)
    // Its `whileDrag` is on, its translate keys its own: a lift is no drag.
    expect([led.x, following.y]).toEqual([20, 5])
    expect(leader.dragging()).toBe(false)
    held = undefined
    await frames(10)
    expect([led.x, following.y]).toEqual([0, 0])
  })
})

describe("G13: a landing", () => {
  it("tells what landed: the name it changed to, else its values, the values, and the gestures on as it started", async () => {
    const { make, box, frames, feed } = environment({ loaded: ["hover"] })
    let name = "closed"
    const ward = make({ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: () => name, whileHover: { y: 4 }, transition: LINEAR })
    const told: Array<Ward.Events<Takes>["settled"]> = []
    Ward.on(ward, "settled", (event) => told.push(event))
    const subject = box("a")
    Ward.attachUnsafe(ward, subject)
    await frames(2)
    name = "open"
    await frames(10)
    expect(told.at(-1)).toEqual({ subject, definition: "open", target: { x: 10 }, gestures: { hover: false, press: false, focus: false, inView: false, drag: false } })
    feed("hover", "a").tell("hoverStart", pointer(subject))
    await frames(10)
    expect(told.at(-1)).toEqual({ subject, definition: { x: 10, y: 4 }, target: { x: 10, y: 4 }, gestures: { hover: true, press: false, focus: false, inView: false, drag: false } })
  })
})

describe("G14: Animation controls", () => {
  it("a ward given controls as its `animate` follows each change they make, its followers with it, and a `start` resolves as it lands", async () => {
    const { make, box, frames } = environment()
    const controls = AnimationControls.createAnimationControls()
    const leader = make({ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: controls, transition: LINEAR })
    const follower = make({ variants: { open: { y: 5 }, closed: { y: 0 } }, transition: LINEAR }, { follow: leader })
    const led = box("a")
    const following = box("b")
    Ward.attachUnsafe(leader, led)
    Ward.attachUnsafe(follower, following)
    await frames(2)
    expect([led.x, following.y]).toEqual([0, 0])
    let landed = false
    void controls.start("open").then(() => {
      landed = true
    })
    await frames(12)
    expect([led.x, following.y]).toEqual([10, 5])
    expect(landed).toBe(true)
    // A change's transition beats its followers' own: they snap with it.
    void controls.start("closed", { type: "tween", duration: 0 })
    await frames(2)
    expect([led.x, following.y]).toEqual([0, 0])
    controls.set("open")
    await frames(2)
    expect(led.x, "set: at once").toBe(10)
  })
})

/** A ward's own Environment over object's runtime, its setup laid over by `setup`, its frames pumped, and its events logged. */
const leaving = (setup: (at: Ward.SetupAt) => Partial<Ward.SubjectSetup> = () => ({})) => {
  const { reactivity, recheck } = testReactivity()
  const wardic = WardicObject.make()
  const own = ObjectWard.make(wardic, { reactivity })
  const shape: Ward.EnvironmentShape = { ...own, setup: (subject, at) => ({ ...own.setup(subject, at), ...setup(at) }) }
  const context = Context.make(Ward.Environment, shape)
  const told: Array<string> = []
  let time = 0
  const frames = async (n: number): Promise<void> => {
    recheck()
    await later()
    for (let i = 0; i < n; i++) {
      time += FRAME
      wardic.frame(time)
      recheck()
    }
    await later()
  }
  const make = (rune: object, options?: Ward.MakeOptions): Ward.Ward => {
    const ward = Ward.makeUnsafe(rune, context, options)
    Ward.attachUnsafe(ward, { x: 0, y: 0 })
    return ward
  }
  const logged = (ward: Ward.Ward, name: string): Ward.Ward => {
    Ward.on(ward, "exitStart", () => told.push(`${name} exitStart`))
    Ward.on(ward, "exitComplete", () => told.push(`${name} exitComplete`))
    return ward
  }
  return { frames, make, logged, told }
}

describe("G15: a leave's holds", () => {
  it("a hold keeps the leave on past its exit's landing, until it's released; twice is once, and a hold off a leave holds nothing", async () => {
    const { frames, make, logged, told } = leaving()
    let on = true
    const ward = logged(make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }), "a")
    await frames(10)
    expect(Ward.hold(ward)(), "taken while it's shown: nothing").toBeUndefined()
    on = false
    await frames(1)
    const release = Ward.hold(ward)
    await frames(10)
    expect(told).toEqual(["a exitStart"])
    expect(ward.exiting()).toBe(true)
    release()
    release()
    await frames(1)
    expect(told).toEqual(["a exitStart", "a exitComplete"])
  })

  it("a turn round lets every hold go: a release from the leave before does nothing to the next", async () => {
    const { frames, make, logged, told } = leaving()
    let on = true
    const ward = logged(make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }), "a")
    await frames(10)
    on = false
    await frames(1)
    const before = Ward.hold(ward)
    on = true
    await frames(2)
    on = false
    await frames(12)
    expect(told).toEqual(["a exitStart", "a exitStart", "a exitComplete"])
    before()
  })

  it("its Environment holds it through its setup: the leave is over once that's let go", async () => {
    let release: () => void = constVoid
    const { frames, make, logged, told } = leaving((at) => ({
      exiting: (now) => {
        if (now) release = at.hold()
      },
    }))
    let on = true
    logged(make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }), "a")
    await frames(10)
    on = false
    await frames(12)
    expect(told).toEqual(["a exitStart"])
    release()
    await frames(1)
    expect(told).toEqual(["a exitStart", "a exitComplete"])
  })
})

describe("G16: a leader's leave", () => {
  it("lands only once its followers' leaves have landed", async () => {
    const { frames, make, logged, told } = leaving()
    let on = true
    const leader = logged(make({ show: () => on, variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: "open", exit: "closed", transition: LINEAR }), "leader")
    make({ variants: { open: { y: 10 }, closed: { y: 0 } }, transition: { type: "tween", duration: 0.4, ease: "linear" } }, { follow: leader })
    await frames(30)
    on = false
    await frames(12)
    expect(told, "its own exit landed, its follower still leaving").toEqual(["leader exitStart"])
    await frames(20)
    expect(told).toEqual(["leader exitStart", "leader exitComplete"])
  })
})

describe("G17: a leave past turning", () => {
  it("runs on to its end where its setup says it can't turn round, and comes back on show then", async () => {
    const { frames, make, logged, told } = leaving(() => ({ turnable: () => false }))
    let on = true
    const ward = logged(make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }), "a")
    await frames(10)
    on = false
    await frames(2)
    on = true
    await frames(1)
    expect(ward.exiting(), "still leaving").toBe(true)
    await frames(12)
    expect(told).toEqual(["a exitStart", "a exitComplete"])
    expect([ward.shown(), ward.exiting(), ward.mounted()]).toEqual([true, false, true])
  })
})

describe("G18: focus", () => {
  it("its focus moves, as its Environment tells them, are what `focusing` reads: on it, inside it, and shown", () => {
    const { make, box, feed } = environment({ loaded: ["focus"] })
    const one = box("a")
    const ward = make({})
    Ward.attachUnsafe(ward, one)
    const read = () => [ward.focusing(), ward.focusing({ within: true }), ward.focusing({ visible: true }), ward.focusing({ within: true, visible: true })]
    // Its first read asks for its focus: the watcher's on.
    expect(read()).toEqual([false, false, false, false])
    const focus = feed("focus", "a")
    const move = (type: "focus" | "blur", fromTarget: boolean, visible: boolean, staysWithin: boolean) => focus.tell("focusMove", { subject: one, type, fromTarget, visible, staysWithin })
    // A click's focus on it: on it, not shown.
    move("focus", true, false, false)
    expect(read()).toEqual([true, true, false, false])
    // On to something inside it, by a key: inside it, shown.
    move("blur", true, false, true)
    move("focus", false, true, false)
    expect(read()).toEqual([false, true, false, true])
    move("blur", false, true, false)
    expect(read()).toEqual([false, false, false, false])
  })
})

describe("G19: each target told", () => {
  it("its Environment is told each target its ward runs, as resolved, with what the ward's binding gave it", async () => {
    const { reactivity, recheck } = testReactivity()
    const wardic = WardicObject.make()
    const told: Array<unknown> = []
    const shape: Ward.EnvironmentShape = { ...ObjectWard.make(wardic, { reactivity }), targeted: (values, given) => told.push([values, given]) }
    let to = 10
    const ward = Ward.makeUnsafe({ initial: { x: 0 }, animate: () => ({ x: to }), transition: LINEAR }, Context.make(Ward.Environment, shape), { given: "its own" })
    Ward.attachUnsafe(ward, { x: 0, y: 0 })
    to = 20
    recheck()
    expect(told).toEqual([
      [{ x: 10 }, "its own"],
      [{ x: 20 }, "its own"],
    ])
  })
})

describe("G20: a read asks for its gesture", () => {
  it("a ward whose runes use no gesture starts one at the first read of it: its hover, its press and its view, not its drag", () => {
    const { make, box, log } = environment({ loaded: ["hover", "press", "inView", "drag"] })
    const ward = make({ animate: { x: 1 } })
    Ward.attachUnsafe(ward, box("a"))
    expect(log).toEqual([])
    expect([ward.hovering(), ward.pressing(), ward.viewing()]).toEqual([false, false, false])
    expect(log).toEqual(["hover on a", "press on a", "inView on a"])
    // A ward drags by its own `drag`, which asks for it: a read of it brings nothing.
    expect(ward.dragging()).toBe(false)
    expect(log).toEqual(["hover on a", "press on a", "inView on a"])
  })

  it("a read before the attach asks too, its watcher started with the Subject", () => {
    const { make, box, log } = environment({ loaded: ["hover"] })
    const ward = make({ animate: { x: 1 } })
    expect(ward.hovering()).toBe(false)
    expect(log).toEqual([])
    Ward.attachUnsafe(ward, box("a"))
    expect(log).toEqual(["hover on a"])
  })
})

describe("G21: a drag takes a press over", () => {
  it("its press, held through the drag, is over as its Environment tells the takeover at the release: no tap, no cancel, its `whileTap` off", async () => {
    const { make, box, feed, frames } = environment({ loaded: ["press", "drag"] })
    const one = Object.assign(box("a"), { opacity: 1, scale: 1 })
    const ward = make({ initial: { opacity: 1, scale: 1 }, whileTap: { opacity: 0.5 }, whileDrag: { scale: 2 }, transition: LINEAR })
    const heard: Array<string> = []
    Ward.on(ward, "tap", () => heard.push("tap"))
    Ward.on(ward, "tapCancel", () => heard.push("tapCancel"))
    Ward.attachUnsafe(ward, one)
    const moved = { ...pointer(one), offset: { x: 0, y: 0 }, delta: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } }
    feed("press", "a").tell("pressStart", { ...pointer(one), input: "pointer" })
    feed("drag", "a").tell("dragStart", moved)
    await frames(10)
    expect([ward.pressing(), ward.dragging()]).toEqual([true, true])
    expect([one.opacity, one.scale]).toEqual([expect.closeTo(0.5), expect.closeTo(2)])
    // Let go: the drag ends, and the press's recognizer says a drag took it over.
    feed("drag", "a").tell("dragEnd", { ...moved, endedBy: "release" })
    feed("press", "a").tell(Ward.PRESS_TAKEN_OVER, { ...pointer(one), input: "pointer" })
    expect([ward.pressing(), ward.dragging()]).toEqual([false, false])
    expect(heard).toEqual([])
    await frames(10)
    expect([one.opacity, one.scale]).toEqual([expect.closeTo(1), expect.closeTo(1)])
  })
})

describe("G22: under a presence that holds its first render at `animate`", () => {
  it("a ward made then starts where its `animate` is, with nothing to animate; one made after starts from its `initial`", async () => {
    const { make, box, frames } = environment()
    let blocks = true
    const presence: PresenceRecord.PresenceContextValue = { register: () => constVoid, blocksInitial: () => blocks }
    const rune = { initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }
    const first = box("a")
    Ward.attachUnsafe(make(rune, { presence }), first)
    blocks = false
    const later = box("b")
    Ward.attachUnsafe(make(rune, { presence }), later)
    await frames(1)
    expect(first.x).toBe(10)
    expect(later.x).toBeLessThan(10)
  })

  it("a fresh attach starts from its `initial`, as an element after the first render's does", async () => {
    const { make, box, frames } = environment()
    const presence: PresenceRecord.PresenceContextValue = { register: () => constVoid, blocksInitial: () => true }
    const ward = make({ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, { presence })
    Ward.attachUnsafe(ward, box("a"))
    const next = box("b")
    Ward.attachUnsafe(ward, next, { fresh: true })
    await frames(1)
    expect(next.x).toBeLessThan(10)
  })
})

describe("G30: a ward with no entrance", () => {
  it("made with `enter: false`, its first Subject starts where its `animate` is, with nothing to animate; one made without starts from its `initial`, and so does a fresh attach", async () => {
    const { make, box, frames } = environment()
    const rune = { initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }
    const ward = make(rune, { enter: false })
    const first = box("a")
    Ward.attachUnsafe(ward, first)
    const entering = box("b")
    Ward.attachUnsafe(make(rune), entering)
    await frames(1)
    expect(first.x).toBe(10)
    expect(entering.x).toBeLessThan(10)
    const next = box("c")
    Ward.attachUnsafe(ward, next, { fresh: true })
    await frames(1)
    expect(next.x).toBeLessThan(10)
  })

  it("its `initial` is still where it leaves to, and where it enters from as it's shown again", async () => {
    const { make, box, frames } = environment()
    let on = true
    const subject = box("a")
    Ward.attachUnsafe(make({ show: () => on, initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, { enter: false }), subject)
    await frames(1)
    expect(subject.x).toBe(10)
    on = false
    await frames(10)
    expect(subject.x).toBe(0)
    on = true
    await frames(1)
    expect(subject.x).toBeGreaterThan(0)
    expect(subject.x).toBeLessThan(10)
  })
})

describe("G35: an entrance its maker gives at its first need", () => {
  it("`enter` is read as its start is worked out: one given false after the make, from what filled its slots, starts at its `animate`", async () => {
    const { make, box, frames } = environment()
    const slot = Object.freeze({ [Symbol.for("binding.rune")]: true })
    const rune = Rune.joinAll([{ initial: { x: 0 }, animate: { x: 10 }, transition: LINEAR }, slot])
    let enter: boolean | undefined
    const ward = make(rune, {
      get enter() {
        return enter
      },
    })
    Ward.fill(ward, slot, { enter: false })
    enter = false
    const first = box("a")
    Ward.attachUnsafe(ward, first)
    await frames(1)
    expect(first.x).toBe(10)
  })
})

describe("G31: a presence told a ward's `key`", () => {
  it("its attach tells its presence the `key` its runes give, read as it's attached, and whether it's a twin", () => {
    const { make, box } = environment()
    const told: Array<readonly [unknown, boolean]> = []
    const presence: PresenceRecord.PresenceContextValue = {
      register: () => constVoid,
      made: (_subject, key, twin) => told.push([key, twin]),
    }
    Ward.attachUnsafe(make({ key: "a", animate: { x: 10 } }, { presence }), box("a"))
    Ward.attachUnsafe(make({ animate: { x: 10 } }, { presence }), box("b"))
    Ward.attachUnsafe(make({ key: 2, layoutId: "twin" }, { presence }), box("c"))
    expect(told).toEqual([
      ["a", false],
      [undefined, false],
      [2, true],
    ])
  })
})

describe("G23: a callback that throws", () => {
  it("one whose read throws is reported as a callback's throw, and the callbacks after it are still called", async () => {
    const { reactivity } = testReactivity()
    const wardic = WardicObject.make()
    const base = ObjectWard.make(wardic, { reactivity })
    const feeds: Array<Ward.Feed> = []
    const told: Array<unknown> = []
    const shape: Ward.EnvironmentShape = {
      ...base,
      words: Rune.declare({ onFirst: Rune.given, onSecond: Rune.given }, Rune.later),
      setup: (subject, at) => {
        feeds.push(at.feed)
        return base.setup(subject, at)
      },
      callbacks: [
        { key: "onFirst", event: "landed", args: () => [] },
        { key: "onSecond", event: "landed", args: (event: { readonly at: number }) => [event.at] },
      ],
    }
    const rune = {
      get onFirst(): unknown {
        throw new Error("an app's getter")
      },
      onSecond: (at: number) => told.push(at),
    }
    const subject = { x: 0, y: 0 }
    Ward.attachUnsafe(Ward.makeUnsafe(rune, Context.make(Ward.Environment, shape)), subject)
    const said = await saidDuring(() => feeds[0]?.tell("landed", { subject, at: 1 }))
    expect(told).toEqual([1])
    expect(said.filter((line) => line.includes("WARDIC_CALLBACK_THREW")).length).toBe(1)
  })
})

describe("G24: what a behaviour gives at once", () => {
  it("variants and the names it gives as it's made lead the ward's followers, as a rune's would", async () => {
    const { make, box, frames } = environment()
    const names = Rune.behaviour(() => Effect.succeed(Rune.make({ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: "open" })))
    const leader = make(Rune.joinAll([{ transition: LINEAR }, names]))
    const follower = make({ variants: { open: { y: 5 }, closed: { y: 0 } }, transition: LINEAR }, { follow: leader })
    const led = box("a")
    const following = box("b")
    Ward.attachUnsafe(leader, led)
    Ward.attachUnsafe(follower, following)
    await frames(10)
    expect([led.x, following.y]).toEqual([10, 5])
    expect(Ward.provided(leader)?.variant()).toBe("open")
  })

  it("Animation controls it gives as its `animate` drive the ward", async () => {
    const { make, box, frames } = environment()
    const controls = AnimationControls.createAnimationControls()
    const driven = Rune.behaviour(() => Effect.succeed(Rune.make({ animate: controls })))
    const ward = make(Rune.joinAll([{ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", transition: LINEAR }, driven]))
    const one = box("a")
    Ward.attachUnsafe(ward, one)
    await frames(2)
    expect(one.x).toBe(0)
    void controls.start("open")
    await frames(12)
    expect(one.x).toBe(10)
  })
})

describe("G25: a ward's settings, told to its setup", () => {
  it("its reduced motion and its skipped animations, its tree's over its Environment's, each read where it's used", () => {
    const { reactivity } = testReactivity()
    const wardic = WardicObject.make()
    const base = ObjectWard.make(wardic, { reactivity })
    const seen: Array<ReadonlyArray<boolean>> = []
    const shape: Ward.EnvironmentShape = {
      ...base,
      setup: (subject, at) => {
        seen.push([at.reducedMotion(), at.skipAnimations()])
        return base.setup(subject, at)
      },
    }
    const context = Context.make(Ward.Environment, shape)
    Ward.attachUnsafe(Ward.makeUnsafe({ animate: { x: 1 } }, context), { x: 0, y: 0 })
    Ward.attachUnsafe(Ward.makeUnsafe({ animate: { x: 1 } }, context, { reducedMotion: () => true, skipAnimations: () => true }), { x: 0, y: 0 })
    expect(seen).toEqual([
      [false, false],
      [true, true],
    ])
  })
})

describe("G26: a leader's `followers`", () => {
  it("its stagger and where it starts from time its followers: the last first, the next a stagger on", async () => {
    const { make, box, frames } = environment()
    const leader = make({ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: "open", followers: { stagger: 0.1, from: "last" }, transition: LINEAR })
    const follows = { variants: { open: { y: 5 }, closed: { y: 0 } }, transition: LINEAR }
    const first = make(follows, { follow: leader })
    const second = make(follows, { follow: leader })
    const [led, one, two] = [box("a"), box("b"), box("c")]
    Ward.attachUnsafe(leader, led)
    Ward.attachUnsafe(first, one)
    Ward.attachUnsafe(second, two)
    await frames(4)
    expect(one.y).toBe(0)
    expect(two.y).toBeGreaterThan(0)
    await frames(20)
    expect([one.y, two.y]).toEqual([5, 5])
  })

  it("a variant's own `followers` time its followers as it's named: the leader first", async () => {
    const { make, box, frames } = environment()
    const leader = make({ variants: { open: { x: 10, followers: { order: "leader-first" } }, closed: { x: 0 } }, initial: "closed", animate: "open", transition: LINEAR })
    const follower = make({ variants: { open: { y: 5 }, closed: { y: 0 } }, transition: LINEAR }, { follow: leader })
    const [led, following] = [box("a"), box("b")]
    Ward.attachUnsafe(leader, led)
    Ward.attachUnsafe(follower, following)
    await frames(3)
    expect(led.x).toBeGreaterThan(0)
    expect(following.y).toBe(0)
    await frames(20)
    expect([led.x, following.y]).toEqual([10, 5])
  })
})

describe("G27: a ward's own reactivity", () => {
  it("its watches are its own reactivity's: its `show` heard as that rechecks, not as its Environment's does, and its setup is handed it", async () => {
    const { reactivity, recheck } = testReactivity()
    const wardic = WardicObject.make()
    const base = ObjectWard.make(wardic, { reactivity })
    const handed: Array<unknown> = []
    const shape: Ward.EnvironmentShape = {
      ...base,
      setup: (subject, at) => {
        handed.push(at.reactivity)
        return base.setup(subject, at)
      },
    }
    const context = Context.make(Ward.Environment, shape)
    const own = testReactivity()
    let on = true
    const rune = { show: () => on, initial: { x: 0 }, animate: { x: 10 }, exit: { x: -5 }, transition: LINEAR }
    const ward = Ward.makeUnsafe(rune, context, { reactivity: own.reactivity })
    const plain = Ward.makeUnsafe({ animate: { x: 1 } }, context)
    Ward.attachUnsafe(ward, { x: 0, y: 0 })
    Ward.attachUnsafe(plain, { x: 0, y: 0 })
    expect(handed).toEqual([own.reactivity, reactivity])
    on = false
    recheck()
    expect(ward.exiting(), "its Environment's recheck").toBe(false)
    own.recheck()
    expect(ward.exiting(), "its own").toBe(true)
  })

  it("its variant node's memos are its own reactivity's", () => {
    const context = Context.make(Ward.Environment, ObjectWard.make(WardicObject.make(), { reactivity: testReactivity().reactivity }))
    const own = testReactivity()
    let memos = 0
    const counting: Reactivity.Reactivity = {
      ...own.reactivity,
      memo: (compute, options) => {
        memos += 1
        return Reactivity.memoOf(own.reactivity)(compute, options)
      },
    }
    const leader = Ward.makeUnsafe({ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: "open" }, context, { reactivity: counting })
    Ward.attachUnsafe(leader, { x: 0, y: 0 })
    expect(memos).toBeGreaterThan(0)
  })
})

describe("G28: a read at rest", () => {
  it("before anything is drawn, a key with no `initial` reads what its Environment gives at rest, else its identity", () => {
    const base = ObjectWard.make(WardicObject.make(), { reactivity: testReactivity().reactivity })
    const shape: Ward.EnvironmentShape = {
      ...base,
      restOf: (key, config) => (config as { readonly rest?: Readonly<Record<string, number>> }).rest?.[key],
    }
    const context = Context.make(Ward.Environment, shape)
    const ward = Ward.makeUnsafe({ initial: { x: 4 }, rest: { x: 9, y: 7 } }, context)
    expect([ward.read("x"), ward.read("y"), ward.read("scale"), ward.read("opacity")]).toEqual([4, 7, 1, undefined])
  })
})

describe("G29: what fills a ward's slots before its first need", () => {
  const slotOf = () => Object.freeze({ [Symbol.for("binding.rune")]: true })

  it("a slot filled after the make and before the attach, naming variants, leads the ward's followers", async () => {
    const { make, box, frames } = environment()
    const slot = slotOf()
    const leader = make(Rune.joinAll([{ transition: LINEAR }, slot]))
    Ward.fill(leader, slot, { variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: "open" })
    const follower = make({ variants: { open: { y: 5 }, closed: { y: 0 } }, transition: LINEAR }, { follow: leader })
    const [led, following] = [box("a"), box("b")]
    Ward.attachUnsafe(leader, led)
    Ward.attachUnsafe(follower, following)
    await frames(10)
    expect([led.x, following.y]).toEqual([10, 5])
    expect(Ward.provided(leader)?.variant()).toBe("open")
  })

  it("Animation controls a slot is filled with before the attach drive the ward", async () => {
    const { make, box, frames } = environment()
    const slot = slotOf()
    const controls = AnimationControls.createAnimationControls()
    const ward = make(Rune.joinAll([{ variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", transition: LINEAR }, slot]))
    Ward.fill(ward, slot, { animate: controls })
    const one = box("a")
    Ward.attachUnsafe(ward, one)
    await frames(2)
    expect(one.x).toBe(0)
    void controls.start("open")
    await frames(12)
    expect(one.x).toBe(10)
  })

  it("an `initial` a slot is filled with before the attach is where it starts", async () => {
    const { make, box, frames } = environment()
    const slot = slotOf()
    const ward = make(Rune.joinAll([{ animate: { x: 20 }, transition: LINEAR }, slot]))
    Ward.fill(ward, slot, { initial: { x: 20 } })
    const one = box("a")
    Ward.attachUnsafe(ward, one)
    await frames(1)
    expect(one.x).toBe(20)
  })

  it("past its first need, a read among them, a slot filled names no start: the limit stays", async () => {
    const { make, box, frames } = environment()
    const slot = slotOf()
    const ward = make(Rune.joinAll([{ animate: { x: 20 }, transition: LINEAR }, slot]))
    expect(ward.read("x")).toBe(0)
    Ward.fill(ward, slot, { initial: { x: 20 } })
    const one = box("a")
    Ward.attachUnsafe(ward, one)
    await frames(1)
    expect(one.x).toBeLessThan(20)
  })
})

describe("types", () => {
  it("a ward has the reads and events its Environment takes, and none it doesn't", () => {
    const { make, context } = environment()
    const typed = make({ animate: { x: 1 } })
    const plain = Ward.makeUnsafe({ animate: { x: 1 } }, context)
    expectTypeOf(typed.hovering()).toEqualTypeOf<boolean>()
    // @ts-expect-error: an Environment that takes no hover gives no hovering
    plain.hovering()
    // @ts-expect-error: nor its events
    Ward.on(plain, "hoverStart", () => undefined)
    Ward.on(typed, "hoverStart", (event) => {
      expectTypeOf(event.within).toEqualTypeOf<Ward.Within>()
      expectTypeOf(event.from).toEqualTypeOf<string>()
    })
    Ward.on(typed, "focusStart", (event) => {
      expectTypeOf(event.focusedWithin).toEqualTypeOf<boolean>()
    })
    // @ts-expect-error: pan isn't among its words
    Ward.on(typed, "panStart", () => undefined)
  })

  it("a behaviour is handed a ward typed by what its Environment takes, and reads what it gives", () => {
    Rune.behaviour<Takes>((ward) => {
      expectTypeOf(ward.hovering()).toEqualTypeOf<boolean>()
      return Effect.succeed(Rune.empty)
    })
    Rune.behaviour((ward: Ward.Ward<Takes>) => {
      expectTypeOf(ward.pressing()).toEqualTypeOf<boolean>()
      return Effect.succeed(Rune.empty)
    })
    Rune.behaviour((ward) => {
      // @ts-expect-error: a behaviour that names no Environment reads no gesture
      ward.hovering()
      return Effect.succeed(Rune.empty)
    })
  })
})

describe("G32: its own focus beside a focus within", () => {
  it("turns its `whileFocus` entry as its Environment tells it, and no listener hears it", async () => {
    const { make, box, feed, frames } = environment({ loaded: ["focus"] })
    const one = box("a")
    const ward = make({ initial: { x: 0 }, whileFocusWithin: { x: 5 }, whileFocus: { x: 10 }, transition: LINEAR })
    const heard: Array<string> = []
    Ward.on(ward, "focusStart", () => heard.push("start"))
    Ward.on(ward, "focusEnd", () => heard.push("end"))
    Ward.attachUnsafe(ward, one)
    const focus = feed("focus", "a")
    // Its own focus, then its look's start within: `whileFocus` wins.
    focus.tell(Ward.OWN_FOCUS, { subject: one, on: true })
    focus.tell("focusStart", { subject: one, focusedWithin: true, focused: one })
    await frames(10)
    expect(one.x).toBeCloseTo(10)
    // The focus moves inside it: its own goes, its look stays on, and nothing is told.
    focus.tell(Ward.OWN_FOCUS, { subject: one, on: false })
    await frames(10)
    expect(one.x).toBeCloseTo(5)
    expect(heard).toEqual(["start"])
  })
})

describe("G33: what an attach reads", () => {
  it("what's its own is read untracked, and its `ref`s run as its binding's reactivity finds them, theirs to say", () => {
    const base = testReactivity().reactivity
    let depth = 0
    const counting: Reactivity.Reactivity = {
      ...base,
      untrack: (fn) => {
        depth += 1
        try {
          return fn()
        } finally {
          depth -= 1
        }
      },
    }
    const context = Context.make(Ward.Environment, ObjectWard.make(WardicObject.make(), { reactivity: counting }))
    const reads: Array<string> = []
    const ward = Ward.makeUnsafe(
      {
        animate: () => {
          reads.push(`animate ${depth > 0}`)
          return { x: 10 }
        },
        ref: () => {
          reads.push(`ref ${depth > 0}`)
        },
      },
      context,
    )
    Ward.attachUnsafe(ward, { x: 0, y: 0 })
    const animates = reads.filter((read) => read.startsWith("animate"))
    expect(animates.length, "its `animate` read as it's attached").toBeGreaterThan(0)
    expect(animates.every((read) => read === "animate true"), "its own, untracked").toBe(true)
    expect(
      reads.filter((read) => read.startsWith("ref")),
      "its ref's, as found",
    ).toEqual(["ref false"])
  })
})

describe("G34: a leader with no entrance", () => {
  it("hands its followers none: they start where its `animate` names, where one that enters hands its `initial`", async () => {
    const { make, box, frames } = environment()
    const leads = { variants: { open: { x: 10 }, closed: { x: 0 } }, initial: "closed", animate: "open", transition: LINEAR }
    const follows = { variants: { open: { y: 5 }, closed: { y: 0 } }, transition: LINEAR }
    const still = make(leads, { enter: false })
    const entering = make(leads)
    const stillFollower = make(follows, { follow: still })
    const enteringFollower = make(follows, { follow: entering })
    const [a, b, c, d] = [box("a"), box("b"), box("c"), box("d")]
    Ward.attachUnsafe(still, a)
    Ward.attachUnsafe(stillFollower, b)
    Ward.attachUnsafe(entering, c)
    Ward.attachUnsafe(enteringFollower, d)
    await frames(1)
    expect(b.y, "at its leader's `animate` from the first frame").toBe(5)
    expect(d.y, "its leader's `initial`, then on its way").toBeLessThan(5)
  })
})

describe("G36: a drag's hold through its release", () => {
  /** A drag whose release a Retarget takes: each takeover kept. */
  const releasing = () => {
    const taken: Array<{ readonly x: boolean; readonly y: boolean }> = []
    const drag: Spine.SpineDrag = {
      takeRelease: (retargeted) => {
        taken.push(retargeted)
        return true
      },
    }
    return { taken, drag }
  }
  const moved = (subject: object) => ({ ...pointer(subject), offset: { x: 50, y: 0 }, delta: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } })

  it("its translate keys are its drag's from its start until its Environment hands them back, past its end: a new target for one then takes them from its release", async () => {
    const { taken, drag } = releasing()
    const { make, box, feed, frames } = environment({ loaded: ["drag"], drag })
    const one = Object.assign(box("a"), { opacity: 1 })
    let to = 0
    const ward = make({ initial: { opacity: 1 }, animate: () => ({ x: to }), whileDrag: { opacity: 0.5 }, transition: LINEAR })
    Ward.attachUnsafe(ward, one)
    await frames(2)
    feed("drag", "a").tell(Ward.DRAG_HELD, { subject: one, on: true })
    feed("drag", "a").tell("dragStart", moved(one))
    await frames(10)
    expect([ward.dragging(), one.opacity]).toEqual([true, expect.closeTo(0.5)])
    // Let go: its drag is over, its `whileDrag` with it, and its release holds `x` on.
    feed("drag", "a").tell("dragEnd", { ...moved(one), endedBy: "release" })
    expect(ward.dragging(), "its read is its pointer's drag").toBe(false)
    await frames(10)
    expect(one.opacity).toBeCloseTo(1)
    expect(taken, "its `whileDrag` going off gave `x` no new target").toEqual([])
    // A new target for `x` while its release holds it takes `x` from the release, on its axis alone.
    to = 100
    await frames(10)
    expect(taken).toEqual([{ x: true, y: false }])
    expect(one.x).toBeCloseTo(100)
    // Handed back: a new target is the ward's own, with no release to take it from.
    feed("drag", "a").tell(Ward.DRAG_HELD, { subject: one, on: false })
    to = 200
    await frames(10)
    expect(taken).toEqual([{ x: true, y: false }])
    expect(one.x).toBeCloseTo(200)
  })

  it("where its Environment tells no hold, its translate keys are the ward's again at its end", async () => {
    const { taken, drag } = releasing()
    const { make, box, feed, frames } = environment({ loaded: ["drag"], drag })
    const one = Object.assign(box("a"), { opacity: 1 })
    let to = 0
    const ward = make({ initial: { opacity: 1 }, animate: () => ({ x: to }), whileDrag: { opacity: 0.5 }, transition: LINEAR })
    Ward.attachUnsafe(ward, one)
    await frames(2)
    feed("drag", "a").tell("dragStart", moved(one))
    await frames(2)
    feed("drag", "a").tell("dragEnd", { ...moved(one), endedBy: "release" })
    to = 100
    await frames(10)
    expect(taken).toEqual([])
    expect(one.x).toBeCloseTo(100)
  })
})

// #1124's PR 4, Q45: a drag its controls cancel is over with no end told, as Motion's `cancel` tells no `onDragEnd`
// and turns `whileDrag` off. Core's ward turned `whileDrag` and `dragging()` off only at a `dragEnd`.
describe("G37: a drag its controls cancel", () => {
  const releasing = () => {
    const taken: Array<{ readonly x: boolean; readonly y: boolean }> = []
    const drag: Spine.SpineDrag = {
      takeRelease: (retargeted) => {
        taken.push(retargeted)
        return true
      },
    }
    return { taken, drag }
  }
  const moved = (subject: object) => ({ ...pointer(subject), offset: { x: 50, y: 0 }, delta: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } })
  /** A ward with `whileDrag`, dragged: what its drag's listeners hear. */
  const dragged = async (options: { readonly held: boolean }) => {
    const { taken, drag } = releasing()
    const { make, box, feed, frames } = environment({ loaded: ["drag"], drag })
    const one = Object.assign(box("a"), { opacity: 1 })
    const to = { x: 0 }
    const ward = make({ initial: { opacity: 1 }, animate: () => ({ x: to.x }), whileDrag: { opacity: 0.5 }, transition: LINEAR })
    const heard: Array<string> = []
    Ward.on(ward, "dragEnd", () => heard.push("dragEnd"))
    Ward.attachUnsafe(ward, one)
    await frames(2)
    if (options.held) feed("drag", "a").tell(Ward.DRAG_HELD, { subject: one, on: true })
    feed("drag", "a").tell("dragStart", moved(one))
    await frames(10)
    expect([ward.dragging(), one.opacity]).toEqual([true, expect.closeTo(0.5)])
    return { taken, ward, one, to, heard, tell: feed("drag", "a").tell, frames }
  }

  it("told its cancel, its `whileDrag` goes off and `dragging()` is false, no listener told, its translate keys left to the hold its Environment tells", async () => {
    const { taken, ward, one, to, heard, tell, frames } = await dragged({ held: true })
    tell(Ward.DRAG_CANCELLED, { subject: one })
    expect(ward.dragging(), "its drag over").toBe(false)
    await frames(10)
    expect(one.opacity, "its `whileDrag` off").toBeCloseTo(1)
    expect(heard, "no end told").toEqual([])
    // Still held: a new target for `x` takes it from its drag, as a release's would be.
    to.x = 100
    await frames(10)
    expect(taken).toEqual([{ x: true, y: false }])
    // Handed back: a new target is the ward's own.
    tell(Ward.DRAG_HELD, { subject: one, on: false })
    to.x = 200
    await frames(10)
    expect(taken).toEqual([{ x: true, y: false }])
    expect(one.x).toBeCloseTo(200)
  })

  it("where its Environment tells no hold, its translate keys are the ward's again at its cancel", async () => {
    const { taken, ward, one, to, heard, tell, frames } = await dragged({ held: false })
    tell(Ward.DRAG_CANCELLED, { subject: one })
    expect(ward.dragging(), "its drag over").toBe(false)
    to.x = 100
    await frames(10)
    expect(one.opacity, "its `whileDrag` off").toBeCloseTo(1)
    expect(heard, "no end told").toEqual([])
    expect(taken, "nothing taken from its drag").toEqual([])
    expect(one.x).toBeCloseTo(100)
  })
})

describe("G38: a drag's events ask for nothing", () => {
  /** Each of a drag's events. */
  const DRAG_EVENTS = ["dragStart", "drag", "dragEnd", "directionLock", "dragTransitionEnd"] as const

  it("a listener of each starts no drag watcher on a ward whose keys don't drag: a ward drags by its own keys", () => {
    const { make, box, log } = environment({ loaded: ["press", "drag"] })
    const ward = make({ animate: { x: 1 } })
    Ward.attachUnsafe(ward, box("a"))
    DRAG_EVENTS.forEach((name) => Ward.on(ward, name, constVoid))
    expect(log, "no watcher").toEqual([])
    // A press's listeners, and a drag's start to hear a drag take the press over, as `createPress(ward)` listens.
    Ward.on(ward, "pressStart", constVoid)
    Ward.on(ward, "dragStart", constVoid)
    expect(log, "its press's alone").toEqual(["press on a"])
  })

  it("listened before an attach, they start none with the Subject either", () => {
    const { make, box, log } = environment({ loaded: ["drag"] })
    const ward = make({ animate: { x: 1 } })
    DRAG_EVENTS.forEach((name) => Ward.on(ward, name, constVoid))
    Ward.attachUnsafe(ward, box("a"))
    expect(log).toEqual([])
  })

  it("a ward whose keys drag hears its drag's start and end", async () => {
    const { make, box, feed, frames, log } = environment({ loaded: ["drag"] })
    const one = box("a")
    const ward = make({ animate: { x: 1 }, whileDrag: { x: 2 }, transition: LINEAR })
    const heard: Array<string> = []
    Ward.on(ward, "dragStart", () => heard.push("dragStart"))
    Ward.on(ward, "dragEnd", () => heard.push("dragEnd"))
    Ward.attachUnsafe(ward, one)
    expect(log, "its `whileDrag` asks").toEqual(["drag on a"])
    const moved = { ...pointer(one), offset: { x: 0, y: 0 }, delta: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } }
    feed("drag", "a").tell("dragStart", moved)
    await frames(2)
    expect(ward.dragging()).toBe(true)
    feed("drag", "a").tell("dragEnd", { ...moved, endedBy: "release" })
    expect(heard).toEqual(["dragStart", "dragEnd"])
    expect(ward.dragging()).toBe(false)
  })
})
