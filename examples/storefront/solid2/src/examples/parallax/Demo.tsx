import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import { type Collection, LOOKBOOK } from "@wardic/example-storefront-shared/stories"
import { createScroll, createTransform } from "@wardic/solid"
import { createWard } from "@wardic/solid/hooks"
import { For } from "solid-js"
import { useReducedMotion } from "~/lib/preferences.tsx"

export default function Parallax() {
  let panel!: HTMLDivElement
  return (
    <div class="lookbook" ref={panel} tabindex="0" aria-label="The lookbook">
      <For each={LOOKBOOK}>{(collection) => <Banner collection={collection} panel={() => panel} />}</For>
    </div>
  )
}

/**
 * A parallax's motion, with no markup: how far `target` has come through `container`, and a `layer`
 * for each thing that moves with it. A layer travels `travel` pixels over the whole way, a negative
 * one against the scroll, so layers of different travel give depth. Under reduced motion, none moves.
 */
export function createParallax(options: { readonly container: () => HTMLElement | undefined; readonly target: () => HTMLElement | undefined }) {
  const reduced = useReducedMotion()
  // 0 as the target's top comes in at the bottom, 1 as its bottom leaves at the top.
  const { scrollYProgress } = createScroll({ container: options.container, target: options.target, offset: ["start end", "end start"] })
  const depth = (travel: number) => (progress: number) => {
    if (reduced()) return 0
    return (progress - 0.5) * travel
  }
  const layer = (travel: number) => createWard({ style: { y: createTransform(scrollYProgress, depth(travel)) } })
  return { layer, progress: scrollYProgress }
}

function Banner(props: { readonly collection: Collection; readonly panel: () => HTMLElement | undefined }) {
  let banner!: HTMLElement
  // The photo moves less than the banner, the words more: depth.
  const parallax = createParallax({ container: props.panel, target: () => banner })
  const picture = parallax.layer(90)
  const words = parallax.layer(-70)
  const photo = photoOf(props.collection.photo)
  return (
    <section class="lookbook-banner" ref={banner}>
      <img class="lookbook-photo" {...picture} src={photo.large} srcset={srcsetOf(photo)} sizes="(max-width: 640px) 100vw, 720px" alt="" />
      <div class="lookbook-words" {...words}>
        <h3>{props.collection.title}</h3>
        <p>{props.collection.blurb}</p>
      </div>
    </section>
  )
}
