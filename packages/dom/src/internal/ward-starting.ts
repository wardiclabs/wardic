/**
 * The look an element starts with on a server, from its rune: `DomWard.starting`, re-exported there.
 */
// #1124's 3b review (Q42): out of `unstable/DomWard.ts`.
import * as PresenceRecord from "@wardic/core/unstable/PresenceRecord"
import * as Rune from "@wardic/core/unstable/Rune"
import * as Spine from "@wardic/core/unstable/Spine"
import * as VariantTree from "@wardic/core/unstable/VariantTree"
import type * as ReducedMotion from "@wardic/core/ReducedMotion"
import type * as Values from "@wardic/core/Values"
import * as Bool from "effect/Boolean"
import * as Predicate from "effect/Predicate"
import * as Style from "../Style.ts"
import * as AppearAnimations from "../unstable/AppearAnimations.ts"
import * as DomValues from "../unstable/DomValues.ts"
import * as DomWords from "../unstable/DomWords.ts"
import * as ElementSetup from "../unstable/ElementSetup.ts"
import * as LiveStyle from "../unstable/LiveStyle.ts"
import type * as WardConfig from "../unstable/WardConfig.ts"

/** A rune's config as its starting look reads it: dom's, and its `style`. */
interface StartingConfig extends WardConfig.WardConfig {
  readonly style?: object | string | undefined
}

/** What an element's starting look is read under. */
export interface StartingOptions {
  /** The context it takes names from: its leader's, from the binding's tree. */
  readonly parent?: VariantTree.WardicVariantContextValue | undefined
  /** The presence it's under, from the binding's tree: one holding its first render's elements at their `animate` starts it there. */
  readonly presence?: PresenceRecord.PresenceContextValue | undefined
  /** `false` for an element with no entrance, as a ward made with `enter: false`: it starts at its `animate`. */
  readonly enter?: boolean | undefined
  /** The page's `noscript`: its starting look behind the page's switch. */
  readonly noscript?: Style.Noscript | undefined
  /** The server render's Appear animations: its entry among them, none without. */
  readonly appear?: AppearAnimations.ServerAppear | undefined
  /** Its nearest config's reduced motion and skipped animations, for its Appear entry. */
  readonly reducedMotion?: ReducedMotion.Config | undefined
  readonly skipAnimations?: boolean | undefined
  /** Its Appear slot's name, where the binding names them by its place. */
  readonly slot?: string | undefined
}

/** An element's start on a server: its Starting style, and its entry in the render's Appear animations. */
export interface Starting {
  readonly style: Readonly<Record<string, unknown>>
  /** An SVG element's attribute keys, by its tag, which it starts with as attributes: none for any other. */
  readonly attrs: Readonly<Record<string, unknown>>
  /** The values it starts at: what a read of one of its keys gives before anything moves. */
  readonly values: Values.Values
  readonly appear: ElementSetup.ServerAppearOf
}

/** A plain read: a server has nothing to track. */
const untracked = <A>(fn: () => A): A => fn()

/**
 * The look an element of `tag` starts with, from `rune`: pure and safe on a server, before any element
 * exists, which a binding writes as it renders, with its entry in the render's Appear animations. Its user
 * `style`, its Appear slot's style and its drag's defaults are the binding's to lay over it.
 *
 * @example
 * const { style, appear } = DomWard.starting(fadesIn, "div", { noscript, appear: serverAppear })
 */
// Q9: what Solid's server ward composed (`Style.starting`, `drawnAtRest`, `serverStartingStyle`, `forNoscript`).
export const starting = (rune: object, tag: string | undefined, options: StartingOptions = {}): Starting => {
  const parts = Rune.partsOf(rune)
  const config = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (!Predicate.isString(key)) return undefined
        return Rune.acrossConfig(DomWords.words, parts, key)
      },
    },
  ) as StartingConfig
  const blocked = Bool.or(options.enter === false, PresenceRecord.presenceBlocksInitial(options.presence))
  // Its place among its leader's followers (#50): a follower that names its own states takes none of its leader's.
  const node = VariantTree.serverVariantNode(config, options.parent)
  const begun = Spine.startOf(config, node.inherited, blocked, untracked)
  const layoutNode = Spine.isLayoutNode(config)
  const seed = Style.starting(tag, ElementSetup.drawnAtRest(begun.initialValues, layoutNode, config.transformTemplate))
  const routed = LiveStyle.split(config.style, DomValues.ownValues).routed
  const style = Style.forNoscript(ElementSetup.serverStartingStyle(tag, seed.style, begun.initialValues, routed, layoutNode, untracked, config.transformTemplate), options.noscript)
  // Its Appear animation (#48, ADR-0044): its slot in the render's, and the group its followers join when it leads one.
  const quiet = VariantTree.startsQuiet(config, node.inherited, blocked, untracked)
  const appear = ElementSetup.appearEntryOf(options.appear, config, tag, begun.initialValues, node, quiet, options.reducedMotion, options.skipAnimations, options.slot)
  return { style, attrs: seed.attrs, values: begun.initialValues, appear }
}
