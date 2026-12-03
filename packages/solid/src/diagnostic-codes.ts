/**
 * The Solid binding's coded diagnostics (solid-next, the skill grill's Q12, Q18): each code it reports
 * (`report` and `misuse`, `./diagnostics.ts`), with what the docs and the `wardic-diagnostics` skill
 * say of it, both generated from here by `scripts/diagnostics.ts`. Imported by nothing an app runs.
 *
 * @module
 */
import type * as Diagnostic from "@wardic/core/unstable/Diagnostic"

export const CODES: ReadonlyArray<Diagnostic.Entry> = [
  {
    code: "WARDIC_GRIP_ROW_DOESNT_DRAG",
    group: "Grips and reorder",
    summary: "A grip was made for a ward that doesn't drag.",
    why: "A grip starts its row's drag: a press on it is one the row's drag hears. A row with no `drag` has no drag to start, so the grip does nothing, and the row can't be moved by it.",
    repair: "Give the row `drag` (`createRune({ drag: \"y\" })`), or a behaviour rune whose ward drags, such as a `createReorder` list's `list.item(value)`. If the row isn't meant to move, give it no grip.",
    example: {
      before: 'import { createGrip, createWard } from "@wardic/solid/hooks"\n\nconst row = createWard(fadesIn)\nconst grip = createWard(createGrip(row as never))',
      after: 'import { createGrip, createWard } from "@wardic/solid/hooks"\n\nconst row = createWard(fadesIn, list.item(value))\nconst grip = createWard(createGrip(row))',
    },
    notes: ["The behaviour-runes grill's Q14, Q20"],
  },
  {
    code: "WARDIC_WARD_ON_TWO_SUBJECTS",
    group: "Refs and spread",
    summary: "One ward was spread on, or given to, a second element while the first is still on the page.",
    why: "A ward drives one Subject at a time: its values, its gestures and its exits are that Subject's. Two elements on one ward would fight over them, so Wardic refuses the second.",
    repair: "Make one ward for each element, where each is drawn: in the `<For>` callback, or in a component of its own. A ward that moves from one element to the next, the first gone before the second arrives, is fine.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst card = createWard(fadesIn)\n<div {...card} />\n<div {...card} />',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nfunction Card() {\n  const card = createWard(fadesIn)\n  return <div {...card} />\n}',
    },
    notes: ["#349's Q5"],
  },
  {
    code: "WARDIC_REF_NOT_CALLED",
    group: "Refs and spread",
    summary: "A ward was spread on a component that never called its `ref`, so no element is its Subject.",
    why: "A ward finds its Subject through the `ref` in its spread. A component that takes the spread but doesn't pass `ref` on to the element it renders leaves the ward with nothing to move: nothing it says moves anything.",
    repair: "In the component, pass `props.ref` to the element it renders (`<div ref={props.ref}>`), or spread its props on that element whole. Or spread the ward on an element of your own.",
    example: {
      before: "function Card(props) {\n  return <div class=\"card\">{props.children}</div>\n}\n<Card {...card} />",
      after: "function Card(props: { ref?: (el: HTMLElement) => void; children?: unknown }) {\n  return <div class=\"card\" ref={props.ref}>{props.children as never}</div>\n}",
    },
  },
  {
    code: "WARDIC_SUBJECT_NOT_ONE_ELEMENT",
    group: "Refs and spread",
    summary: "A rune's `subject` didn't resolve to one element.",
    why: "A ward moves one Subject. A `subject` that resolves to nothing, to text, or to several elements leaves it nothing it can drive.",
    repair: "Give `subject` the one element the ward should move, or an accessor of it, or leave `subject` out and spread the ward on that element.",
  },
  {
    code: "WARDIC_PRESENCE_WARD_HAS_SHOW",
    group: "Presence",
    summary: "`createPresence(ward, value)` was given a ward that has a `show` of its own, or is a list's row.",
    why: "A presence decides when its ward is on the page and when it leaves. A ward with its own `show`, or a row that its list shows, already has something deciding that, and the two would fight.",
    repair: "Make a ward for the presence alone, with no `show`, and let the presence show it. A list's rows leave by their list: use `createWards` for a list.",
  },
  {
    code: "WARDIC_PRESENCE_WARD_TAKEN",
    group: "Presence",
    summary: "A ward given to `createPresence` already has a presence.",
    why: "A presence drives its ward's coming and going. Two presences on one ward would each try to show and remove it.",
    repair: "Make a ward for each presence.",
    example: {
      before: 'import { createPresence, createWard } from "@wardic/solid/hooks"\n\nconst panel = createWard(fadesIn)\nconst a = createPresence(panel, open)\nconst b = createPresence(panel, other)',
      after: 'import { createPresence, createWard } from "@wardic/solid/hooks"\n\nconst a = createPresence(createWard(fadesIn), open)\nconst b = createPresence(createWard(fadesIn), other)',
    },
  },
  {
    code: "WARDIC_PRESENCE_SCOPE_REUSED",
    group: "Presence",
    summary: "A presence scope's `within` was used round a second boundary while the first is still on the page.",
    why: "A presence scope is one boundary: its `exiting()`, `next` and `when` tell of what leaves inside it. Used round two at once, it tells of both as one, so a wait on one ends when the other's exit does.",
    repair: "Make a scope for each boundary, with `createPresenceScope` where each is drawn.",
  },
  {
    code: "WARDIC_FOLLOW_LEADER_UNNAMED",
    group: "Follow, variants and config",
    summary: "A ward follows a leader that names no states.",
    why: "A follower takes its leader's variant names for the values it doesn't set. A leader whose `animate` and `initial` are values, not names, has no names to give, so the follower's own `variants` never play.",
    repair: "Give the leader `variants` and name its states in `animate` (`animate: \"open\"`), or give the follower values of its own instead of following.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst panel = createWard({ animate: { opacity: 1 } })\nconst chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nconst panel = createWard({ variants: { open: { opacity: 1 } }, animate: "open" })\nconst chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })',
    },
    notes: ["The follow grill's Q2, Q6"],
  },
  {
    code: "WARDIC_GRIP_OUTSIDE_ROW",
    group: "Grips and reorder",
    summary: "A grip was rendered outside its row's element.",
    why: "A press on a grip reaches its row's drag through the row's element. A grip outside it can't start the drag, and while it's on the page the row drags from its grips alone, so the row can't be dragged at all.",
    repair: "Render the grip inside its row's element, as one of its children.",
  },
  {
    code: "WARDIC_DRAG_NOT_GIVEN",
    group: "Grips and reorder",
    summary: "A rune listens to `ward.drag`, but nothing gives the ward a `drag`.",
    why: "`ward.drag`'s samples, keys and measured box are a dragging ward's. With no `drag` key, the ward never drags, so the behaviour listening to it never hears a sample.",
    repair: "Give the ward `drag` (`createRune({ drag: \"x\" })`), or have the behaviour return `drag` in the rune it makes.",
    notes: ["The behaviour-runes grill's Q19"],
  },
]
