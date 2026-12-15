// The Effect-first rules (#63, ADR-0025, docs/agents/effect-first.md), held on @wardic/core's
// source, and on @wardic/dom's, @wardic/solid's and @wardic/test's (#69, ADR-0025, *Amendment (#69)*).
// Every package's tests and benches are tooling: they take no ternaries (decision 3), and the rest
// where it reads well. Lint can't judge whether a Predicate is *named*, or whether Match or Scope
// "fits": those stay with review.
//
// And the pipeable API's shape (#95, ADR-0028 decision 10, docs/agents/pipeable.md): the root
// re-exports namespaces only, and code in the repo imports core's subpaths.
//
// And the Refresh frames (#52, ADR-0031 decision 6): dom and the bindings request frames from the
// Environment's `RefreshFrameSource`, never from the browser's own functions.
//
// And core's doc comments (#1053, ADR-0036 *Amendment (#1053)*): they name no DOM, CSS or browser concept.
import { defineConfig } from "eslint/config"
import solidV2Strict from "eslint-plugin-solid/configs/v2-strict"
import tseslint from "typescript-eslint"

const PAGE = "docs/agents/effect-first.md"

/**
 * The browser's frame functions, which only `ClockDomLive` reads: it provides them as the
 * Environment's `RefreshFrameSource`, the one the Clock ticks on and the flush gate requests its
 * flushes from (ADR-0031).
 */
const FRAME_FUNCTIONS = ["requestAnimationFrame", "cancelAnimationFrame"]
const FRAME_MESSAGE = "Request Refresh frames from the Environment's RefreshFrameSource, not the browser (ADR-0031)."

/**
 * The words core's doc comments don't use (#609, #1053; ADR-0036 *Amendment (#1053)*): the DOM's, CSS's and
 * the browsers', "paint", a browser's step, where core says "draw", and "element", the DOM's kind of Subject
 * (#1056). The names are matched as they're written, so `@wardic/dom` and a blink animation pass; the words in
 * any case.
 */
const PLATFORM_NAMES =
  /\b(DOM\w*|HTML|CSS|requestAnimationFrame|cancelAnimationFrame|rAF|Chromium|Chrome|Blink|Firefox|Gecko|Safari|WebKit)\b/g
const PLATFORM_WORDS = /\b(browsers?|pages?|document|selectors?|paint(?:s|ed|ing)?|cubic-bezier|motion-dom|elements?)\b/gi

/**
 * A doc comment in core names no platform: one that points at the DOM names `@wardic/dom` and says what it does
 * in core's words. `//` notes are the maintainer's, and may state a platform's facts.
 */
const coreDocWords = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      platform:
        "Core's doc comments name no platform: \"{{word}}\". Name `@wardic/dom` and say what it does in core's words (\"draw\", not \"paint\"; \"Subject\", not \"element\"); a platform's fact goes in a // note (ADR-0036, Amendments (#1053) and (#1056)).",
    },
  },
  create: (context) => ({
    Program: () => {
      const source = context.sourceCode
      for (const comment of source.getAllComments()) {
        if (comment.type !== "Block" || !comment.value.startsWith("*")) continue
        for (const pattern of [PLATFORM_NAMES, PLATFORM_WORDS]) {
          for (const match of comment.value.matchAll(pattern)) {
            const start = comment.range[0] + 2 + match.index
            context.report({
              loc: { start: source.getLocFromIndex(start), end: source.getLocFromIndex(start + match[0].length) },
              messageId: "platform",
              data: { word: match[0] },
            })
          }
        }
      }
    },
  }),
}

/**
 * The page's own words, which the layer under every binding never names as a key (#1124; ADR-0075 decision 4,
 * ADR-0036 *Amendment (#1124)*): a core word's meaning names no Environment's thing, so its runes' keys are
 * core's, and these are in the DOM's declaration (`@wardic/dom/unstable/DomWords`).
 */
const PAGE_WORDS = new Set(["style", "props", "layout", "layoutId", "pop", "viewport", "tag"])

/** The layer's modules in core: their keys and the strings they hold are core's words. */
const LAYER_FILES = [
  "packages/core/src/unstable/Rune.ts",
  "packages/core/src/unstable/Ward.ts",
  "packages/core/src/unstable/WardDiagnostics.ts",
  // Ward.ts's own parts (#1124's 3b review, Q42).
  "packages/core/src/internal/wardState.ts",
  "packages/core/src/internal/wardGestures.ts",
  "packages/core/src/internal/wardLeave.ts",
]

/** A key or a string in the layer's modules that's one of the page's own words. */
const layerWords = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      page: "The layer's modules name no Environment's own word: \"{{word}}\" is the page's, in the DOM's declaration (@wardic/dom/unstable/DomWords), not core's (ADR-0075 decision 4, ADR-0036 Amendment (#1124)).",
    },
  },
  create: (context) => {
    const report = (node, word) => context.report({ node, messageId: "page", data: { word } })
    const keyOf = (node) => {
      if (node.type === "Identifier" && PAGE_WORDS.has(node.name)) report(node, node.name)
    }
    return {
      Literal: (node) => {
        if (typeof node.value === "string" && PAGE_WORDS.has(node.value)) report(node, node.value)
      },
      Property: (node) => keyOf(node.key),
      TSPropertySignature: (node) => keyOf(node.key),
    }
  },
}

/** Wardic's own rules, one plugin for every block that uses them. */
const wardicPlugin = { rules: { "core-doc-words": coreDocWords, "layer-words": layerWords } }

/** A `no-restricted-syntax` entry whose message points at the rules page. */
const restrict = (selector, message) => ({ selector, message: `${message} (${PAGE}).` })

/** The same, pointing at the pipeable API's rules. */
const restrictShape = (selector, message) => ({ selector, message: `${message} (docs/agents/pipeable.md).` })

/** Rule 1: the root, `src/index.ts`, re-exports each module as a namespace, and nothing else. */
const ROOT = [
  restrictShape(
    "ExportAllDeclaration[exported=null]",
    'The root re-exports each module as a namespace: export * as X from "./X.ts", not export *',
  ),
  restrictShape("ExportNamedDeclaration", "The root re-exports namespaces only: an export lives in its module"),
]

/**
 * Rule 5: code in the repo imports core's subpaths, and dom's (#132, ADR-0041): dom's root keeps
 * `DomLive`, `CheckFrames` (#586), `FrameLoopMetrics` (#518), `WardicSpans` (#746) and `VERSION` for an
 * app, and its namespaces are for users.
 */
const SUBPATHS = [
  restrictShape(
    "ImportDeclaration[source.value='@wardic/core']",
    'Import the module\'s subpath: import * as X from "@wardic/core/X"; the root\'s namespaces are for users',
  ),
  restrictShape(
    "ImportDeclaration[source.value='@wardic/dom'] > ImportSpecifier[imported.name!=/^(DomLive|CheckFrames|FrameLoopMetrics|WardicSpans|VERSION)$/]",
    'Import dom\'s module by its subpath: import * as X from "@wardic/dom/X"; its root keeps DomLive, CheckFrames, FrameLoopMetrics, WardicSpans and VERSION (ADR-0041)',
  ),
  restrictShape(
    "ImportDeclaration[source.value='@wardic/dom'] > ImportNamespaceSpecifier",
    'Import dom\'s module by its subpath: import * as X from "@wardic/dom/X" (ADR-0041)',
  ),
  restrictShape(
    "ImportDeclaration[source.value=/^@wardic\\/dom\\/internal\\//]",
    "dom's internal/ is its own: import a public module (ADR-0041)",
  ),
]

/** Rule 2 and the `if` / `switch` split (ADR-0025, decisions 1 and 2). */
const BRANCHES = [
  restrict("SwitchStatement", "Use Match, not switch"),
  restrict(
    "IfStatement[alternate]",
    "A branch that picks a value is a match (Bool.match, Option.match, Match); an if with no else stays only as a guard or a per-frame early return",
  ),
  // #518: `Bool.match(isServer, …)` kept the server render's code in every Solid 2 client bundle.
  restrict(
    // The flag as an argument, as `!flag`, or as the end of a member (`import.meta.env.DEV`); Foldkit's binding names its `IS_SERVER` (#840).
    [
      "CallExpression[callee.object.name='Bool'] > Identifier[name=/^(isServer|IS_SERVER|DEV)$/]",
      "CallExpression[callee.object.name='Bool'] > UnaryExpression > Identifier[name=/^(isServer|IS_SERVER|DEV)$/]",
      "CallExpression[callee.object.name='Bool'] > MemberExpression > Identifier.property[name=/^(isServer|IS_SERVER|DEV)$/]",
      "CallExpression[callee.object.name='Bool'] > UnaryExpression > MemberExpression > Identifier.property[name=/^(isServer|IS_SERVER|DEV)$/]",
    ].join(", "),
    "Test a build-time flag (isServer, IS_SERVER, DEV) in a plain if or &&: a bundler drops only the side a literal test rules out, and a Bool call keeps both in every build",
  ),
]

/**
 * Q8 (#460): `Bool.and` and `Bool.or` take values in hand. They read both arguments, so a second
 * argument that calls anything but a pure check (a named `is…`, `has…`, `same…`, `ends…`,
 * `starts…` or `turns…` check; `Bool`'s, `Predicate`'s, `Str`'s and `Num`'s; `has`, `includes`,
 * `test`, `Object.hasOwn`) runs even when the first decides:
 * a costly or effectful call, or one meaningful only once the first holds. It goes in
 * `Predicate.and(a, b)(x)` or a statement `if` with an early return; on the hot path, a statement.
 * `Bool.every` and `Bool.some` read every element of their array the same way (#618, H1).
 */
const BOOL_OPERANDS = [
  restrict(
    "CallExpression[callee.object.name='Bool'][callee.property.name=/^(and|or)$/] > CallExpression:nth-child(2)" +
      ":not([callee.object.name=/^(Bool|Predicate|Str|Num)$/]):not([callee.callee.object.name=/^(Predicate|Str|Num)$/])" +
      ":not([callee.name=/^(is|has|same|ends|starts|turns)[A-Z]/])" +
      ":not([callee.property.name=/^((is|has|same|ends|starts)[A-Z].*|has|includes|test|hasOwn)$/])",
    "Bool.and / Bool.or read both arguments: a second that calls more than a pure check goes in Predicate.and or a statement if",
  ),
  // #618 (H1): `Bool.every` and `Bool.some` read every element too; `startsKeyPress` read the press
  // claims on every key event through one.
  restrict(
    "CallExpression[callee.object.name='Bool'][callee.property.name=/^(every|some)$/] > ArrayExpression > CallExpression:not(:first-child)" +
      ":not([callee.object.name=/^(Bool|Predicate|Str|Num)$/]):not([callee.callee.object.name=/^(Predicate|Str|Num)$/])" +
      ":not([callee.name=/^(is|has|same|ends|starts|turns)[A-Z]/])" +
      ":not([callee.property.name=/^((is|has|same|ends|starts)[A-Z].*|has|includes|test|hasOwn)$/])",
    "Bool.every / Bool.some read every element: one after the first that calls more than a pure check goes in a statement if",
  ),
]

/** A `no-restricted-syntax` entry whose message points at the span rule's record. */
const restrictSpan = (selector, message) => ({ selector, message: `${message} (ADR-0040, decision 2).` })

/**
 * No Wardic span captures a call-site stack (#87, ADR-0040, decision 2). Every `withSpan` passes
 * `captureStackTrace: false` where Effect reads it: data-first in its options,
 * `Effect.withSpan(effect, name, { captureStackTrace: false })`; pipeable as its third argument,
 * `Effect.withSpan(name, options, { captureStackTrace: false })`; `Stream.withSpan(name, { … })` in
 * its options. TypeScript rejects it anywhere else. `Effect.fn` always captures one, at its
 * definition and at every call, with no option to stop it.
 */
const STACKS = [
  restrictSpan(
    "CallExpression[callee.object.name='Effect'][callee.property.name='fn']",
    "Effect.fn captures a call-site stack at its definition and at every call: use Effect.fnUntraced with Effect.withSpan as its pipeable (#460)",
  ),
  restrictSpan(
    "CallExpression[callee.object.name=/^(Effect|Stream)$/][callee.property.name=/^(withSpan|withSpanScoped)$/]:not(:has(Property[key.name='captureStackTrace']))",
    "A Wardic span captures no call-site stack: pass captureStackTrace: false (pipeable Effect.withSpan: its third argument; Effect.withSpanScoped: its options)",
  ),
]

/**
 * And every Wardic span is the app's to give (#746, ADR-0067 *Amendment (#746)*, decision 8): one opened
 * with Effect's own `withSpan` opens under any tracer, and brings Effect's `Tracer` into every app that
 * imports it. Through `Spans.withSpan`, or core's `traced`, `tracedScoped` and `tracedStream`; only
 * `internal/tracing.ts`, which `Spans.layer` gives, opens them itself.
 */
const SPANS = [
  ...STACKS,
  {
    selector: "CallExpression[callee.object.name=/^(Effect|Stream)$/][callee.property.name=/^(withSpan|withSpanScoped|useSpan)$/]",
    message:
      "Open a Wardic span through Spans.withSpan (or core's traced), so an app without WardicSpans opens none and ships no span code (ADR-0067, Amendment (#746)).",
  },
]

/**
 * Core names no Environment's event fields (#189, ADR-0036 *Amendment (#189)*): an Environment maps
 * its platform's events onto core's own words, a pointer's `kind`, `pressed`, `button` and
 * `primary`, a key's `handled` and `handle()`. The DOM's names for them, as an identifier or a
 * string, don't belong in core's source.
 */
const DOM_EVENT_NAMES = "pointerType|buttons|isPrimary|deltaX|deltaY|deltaZ|deltaMode|preventDefault|defaultPrevented"
const EVENT_NAMES = [`Identifier[name=/^(${DOM_EVENT_NAMES})$/]`, `Literal[value=/^(${DOM_EVENT_NAMES})$/]`].map((selector) => ({
  selector,
  message:
    "Core names no Environment's event fields: use core's own (a pointer's kind, pressed, button and primary; a key's handled and handle()) (ADR-0036, Amendment (#189)).",
}))

/** Rule 1: missing values and boolean checks. */
const CHECKS = [
  restrict("LogicalExpression[operator='??']", "A missing value is an Option, not ??"),
  restrict("AssignmentExpression[operator='??=']", "A missing value is an Option, not ??="),
  restrict("ChainExpression", "A missing value is an Option, not ?."),
  restrict(
    "BinaryExpression[operator=/^[!=]==?$/] > Identifier[name='undefined']",
    "A missing value is an Option; check with Option or Predicate.isUndefined, not === undefined",
  ),
  restrict("BinaryExpression > UnaryExpression[operator='typeof']", "Check with a named Predicate (Predicate.isString, …), not typeof"),
]

/** Rule 1: loops. */
const LOOPS = ["ForStatement", "ForInStatement", "ForOfStatement", "WhileStatement", "DoWhileStatement"].map((loop) =>
  restrict(loop, "Loop with Arr / Rec / Iter or Effect.forEach / Effect.all; only the per-frame and mount-path files in eslint.config.js keep a for"),
)

/** The modules that hide a global take a fixed alias (ADR-0025, decision 5). */
const ALIASES = [
  restrict(
    "ImportNamespaceSpecifier[local.name=/^(Array|Record|Number|String|Boolean|Iterable)$/]",
    "This import hides a global: alias effect/Array, Record, Number, String, Boolean and Iterable as Arr, Rec, Num, Str, Bool and Iter",
  ),
  restrict("ImportNamespaceSpecifier[local.name='Function']", "This import hides a global: import effect/Function's members by name"),
]

/**
 * The per-frame files whose per-frame code keeps a counted loop or a loop over a stream's keys
 * (ADR-0025, decision 3): `Spring.step`'s substeps, `Machine`'s `blendAt` and `springValues`'
 * step, a keyframes run's Segment search and keys (#429), `Interpolator`'s `complex` blend (number
 * by number), `Scalar.snapTo`, `Projection.applyTreeDeltas`, the Frame loop's tick (ADR-0027), a
 * Batch's step and change over its typed arrays (#665), and a frame's Frame effects (#882).
 */
const PER_FRAME_LOOPS = [
  "packages/core/src/Batch.ts",
  "packages/core/src/Spring.ts",
  "packages/core/src/internal/frameLoop.ts",
  "packages/core/src/internal/stepper.ts",
  "packages/core/src/Machine.ts",
  "packages/core/src/Interpolator.ts",
  "packages/core/src/Scalar.ts",
  "packages/core/src/Projection.ts",
  "packages/core/src/unstable/FlushGate.ts",
  "packages/core/src/unstable/FrameEffects.ts",
]

/**
 * The per-frame files whose reads by index are plain, `xs[i]`, never `Arr.getUnsafe`: a `dual`
 * call with a bounds check, which V8 doesn't reduce to an index (ADR-0030, decision 10). The
 * loop files, and `Easing.ts`' sampled spring. Input-event code (`Reorder.ts`,
 * `Velocity.trailing`) keeps `getUnsafe`.
 */
const PER_FRAME_READS = [...PER_FRAME_LOOPS, "packages/core/src/Easing.ts"]

/**
 * dom's per-frame files (ADR-0025, *Amendment (#69)*, decision 2), by core's file-level rule: the
 * projection pass and the Measure pass's reads per node, the gate's `write` and flush, the
 * Renderer's `project`, the SVG split in a flush, the scale correctors and the Key rules'
 * `KeyBlend`s, the Measure pass's scroller walk (`scrollers.ts`, #548), and a Timeline value's `sync`
 * at each flush (`timeline.ts`, #240). Their cold code follows the full rules by review, as
 * `Machine.ts`'s does.
 */
const DOM_PER_FRAME = [
  "packages/dom/src/internal/batch-writer.ts",
  "packages/dom/src/internal/projection.ts",
  "packages/dom/src/internal/renderer.ts",
  "packages/dom/src/internal/svg.ts",
  "packages/dom/src/internal/scale-correction.ts",
  "packages/dom/src/internal/key-rules.ts",
  "packages/dom/src/internal/measure.ts",
  "packages/dom/src/internal/scrollers.ts",
  "packages/dom/src/internal/timeline.ts",
]

/**
 * `@wardic/object`'s per-frame files (#882), by dom's rule: the host's frame, which runs its callbacks,
 * and the property writer's commit, once a frame over a patch's keys.
 */
const OBJECT_PER_FRAME = ["packages/object/src/PumpedFrames.ts", "packages/object/src/ObjectRenderer.ts", "packages/object/src/ObjectBatch.ts"]

/**
 * `@wardic/three`'s per-frame files (#883), by dom's rule: the scene writer's commit and Batch write,
 * and the lookup they write through, once a frame over a patch's keys; an `InstancedMesh`'s writer, its
 * bounds over the instances' matrices, and their start read once (#883's PR 4); the scene's input, its raycast
 * once a frame and its pointer events over the targets they reach (#883's PR 5a).
 */
const THREE_PER_FRAME = ["packages/three/src/ThreeRenderer.ts", "packages/three/src/internal/lookup.ts", "packages/three/src/ThreeInstances.ts", "packages/three/src/ThreeInput.ts"]

/**
 * The mount-path files whose per-Subject mount code keeps a loop (#540, ADR-0025, *Amendment (#540)*):
 * a site a profile showed with a measurable helper cost, marked `// Per Subject at mount (#540)`. The
 * Starting style's filter, its layering and its held keys, and the Solid 1 config build. The rest of
 * each file follows the full rules by review.
 */
// A Batch's binding (#665): its per-member loops at creation and at each change, as core's change (ADR-0025, *Amendment (#665)*).
// #1124's PR 4 (the seventh speed pass, Q46): an owner's Scope's finalizers, called in turn at its close.
const MOUNT_PATH_LOOPS = [
  "packages/dom/src/internal/starting-style.ts",
  "packages/solid/src/motion-props.ts",
  "packages/dom/src/unstable/BatchMembers.ts",
  "packages/dom/src/unstable/OwnerScope.ts",
]

/** Core's mount-path files (#540's rule as {@link MOUNT_PATH_LOOPS}), under core's rules otherwise. */
// #672: the Starting style's filter moved to core with `unstable/Stops`. #1124's PR 4 (the speed pass, F4): a
// key read across a ward's runes, and the keys they give.
const CORE_MOUNT_PATH_LOOPS = ["packages/core/src/unstable/Stops.ts", "packages/core/src/unstable/Rune.ts"]

/** Core's rules without its loop rule: the per-frame files' and core's mount-path files'. */
const CORE_KEEPS_LOOPS = [...BRANCHES, ...CHECKS, ...ALIASES, ...SPANS, ...BOOL_OPERANDS, ...EVENT_NAMES]

export default defineConfig([
  { ignores: ["**/dist/**"] },
  {
    files: ["packages/core/src/**/*.ts"],
    languageOptions: { parser: tseslint.parser },
    plugins: { "@typescript-eslint": tseslint.plugin, wardic: wardicPlugin },
    rules: {
      "no-ternary": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "no-restricted-syntax": ["error", ...BRANCHES, ...CHECKS, ...LOOPS, ...ALIASES, ...SPANS, ...BOOL_OPERANDS, ...EVENT_NAMES],
      "wardic/core-doc-words": "error",
    },
  },
  {
    files: PER_FRAME_LOOPS,
    rules: {
      "no-restricted-syntax": ["error", ...CORE_KEEPS_LOOPS],
    },
  },
  {
    files: LAYER_FILES,
    rules: { "wardic/layer-words": "error" },
  },
  {
    files: PER_FRAME_READS,
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Arr",
          property: "getUnsafe",
          message: `An index in range on the per-frame path is a plain read, xs[i], not Arr.getUnsafe (${PAGE}).`,
        },
      ],
    },
  },
  {
    files: ["packages/core/src/index.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...BRANCHES, ...CHECKS, ...LOOPS, ...ALIASES, ...ROOT, ...SPANS, ...BOOL_OPERANDS, ...EVENT_NAMES],
    },
  },
  {
    // #656: Effect's reactivity modules by their own paths. A dev server's pre-bundle ignores
    // `sideEffects` (Vite's optimizer runs esbuild with `ignoreAnnotations`), so the `effect/reactivity`
    // barrel carried its `AtomHttpApi` and `AtomRpc`, and Effect's HTTP and RPC code, into every app's
    // development build.
    files: ["packages/*/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "effect/reactivity",
              message: `Import the module by its own path, "effect/reactivity/Atom" or "effect/reactivity/AtomRegistry": a dev server's pre-bundle keeps everything a barrel re-exports (${PAGE}).`,
            },
          ],
        },
      ],
    },
  },
  {
    // The pipeable API's subpaths, for every package's code but core's source (which has its own block).
    files: ["packages/{dom,solid,test,foldkit,object,three}/{src,test}/**/*.{ts,tsx}", "packages/core/test/**/*.ts", "packages/{core,solid,foldkit,three}/bench/**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser },
    // solid's code carries eslint-plugin-solid's `solid/reactivity` directives. The plugin is
    // registered for every package's code, as the same object its `v2-strict` config registers (so the
    // two blocks agree), with its rules on for the Solid 2 binding only (below); elsewhere its
    // directives aren't reported as unused.
    plugins: { solid: solidV2Strict.plugins.solid },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      "no-restricted-syntax": ["error", ...SUBPATHS],
    },
  },
  {
    // dom's, solid's, foldkit's, object's and three's source take the span rule too (ADR-0040, decision 2), over the block above.
    files: ["packages/{dom,solid,foldkit,object,three}/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", ...SUBPATHS, ...SPANS],
    },
  },
  {
    // dom's, solid's, test's and foldkit's source take the Effect-first rules (ADR-0025, *Amendment (#69)*;
    // foldkit's since #791). solid, test and foldkit have no per-frame file: solid's run sinks are one-line
    // closures (decision 2).
    files: ["packages/dom/src/**/*.ts", "packages/solid/src/**/*.{ts,tsx}", "packages/test/src/**/*.ts", "packages/foldkit/src/**/*.ts", "packages/object/src/**/*.ts", "packages/three/src/**/*.ts"],
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "no-ternary": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "no-restricted-syntax": ["error", ...SUBPATHS, ...SPANS, ...BRANCHES, ...CHECKS, ...LOOPS, ...ALIASES],
    },
  },
  {
    // Its per-frame files keep a `for` and plain index reads (ADR-0025, *Amendment (#69)*, decision 2); object's (#882) and three's (#883) too.
    files: [...DOM_PER_FRAME, ...OBJECT_PER_FRAME, ...THREE_PER_FRAME],
    rules: {
      "no-restricted-syntax": ["error", ...SUBPATHS, ...SPANS, ...BRANCHES, ...CHECKS, ...ALIASES],
      "no-restricted-properties": [
        "error",
        {
          object: "Arr",
          property: "getUnsafe",
          message: `An index in range on the per-frame path is a plain read, xs[i], not Arr.getUnsafe (${PAGE}).`,
        },
      ],
    },
  },
  {
    // Core's mount-path files keep a loop at their marked sites (#540), and core's other rules.
    files: CORE_MOUNT_PATH_LOOPS,
    rules: {
      "no-restricted-syntax": ["error", ...CORE_KEEPS_LOOPS],
    },
  },
  {
    // The mount-path files keep a loop at their marked sites (#540).
    files: MOUNT_PATH_LOOPS,
    rules: {
      "no-restricted-syntax": ["error", ...SUBPATHS, ...SPANS, ...BRANCHES, ...CHECKS, ...ALIASES],
    },
  },
  {
    // Every package's tests and benches: no ternaries (ADR-0025, *Amendment (#69)*, decision 3).
    files: ["packages/*/{test,bench}/**/*.{ts,tsx}"],
    rules: { "no-ternary": "error" },
  },
  {
    files: ["packages/{dom,solid,foldkit,object,three}/src/**/*.{ts,tsx}"],
    ignores: ["packages/dom/src/internal/clock.ts"],
    rules: {
      "no-restricted-globals": ["error", ...FRAME_FUNCTIONS.map((name) => ({ name, message: FRAME_MESSAGE }))],
      "no-restricted-properties": [
        "error",
        ...["window", "globalThis", "self"].flatMap((object) =>
          FRAME_FUNCTIONS.map((property) => ({ object, property, message: FRAME_MESSAGE }))
        ),
      ],
    },
  },
  {
    // The Solid 2 binding and its tests take eslint-plugin-solid's `v2-strict` rules (#257's audit):
    // Solid 2's own reactivity rules, which found `LayoutGroup` reading its children once. The Solid 1
    // binding, in its `v1/` folders since 2.0 (#566), keeps the rules above.
    files: ["packages/solid/src/**/*.{ts,tsx}", "packages/solid/test/**/*.{ts,tsx}"],
    ignores: ["packages/solid/src/v1/**", "packages/solid/test/v1/**"],
    ...solidV2Strict,
    languageOptions: { ...solidV2Strict.languageOptions, parser: tseslint.parser },
  },
  {
    // The one module that opens Wardic's spans itself: what `Spans.layer` gives (#746).
    files: ["packages/core/src/internal/tracing.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...BRANCHES, ...CHECKS, ...LOOPS, ...ALIASES, ...STACKS, ...BOOL_OPERANDS, ...EVENT_NAMES],
    },
  },
])
