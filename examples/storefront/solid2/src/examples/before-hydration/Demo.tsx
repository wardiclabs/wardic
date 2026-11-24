import { useLocation } from "@solidjs/router"
import { type Hydration, hydrationOf } from "@wardic/example-storefront-shared/hydration"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Part } from "@wardic/solid/hooks"
import { createWard } from "~/lib/wardic.ts"
import { createSignal, onSettled, Show } from "solid-js"

const zoomOut = {
  hidden: { opacity: 0, scale: 1.12 },
  shown: { opacity: 1, scale: 1, transition: { duration: 1.6, ease: "easeOut" } },
} as const

const rise = {
  hidden: { opacity: 0, y: 18 },
  shown: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 140, damping: 20 } },
} as const

/**
 * A banner's entrance, with no markup: the banner names a variant, its `photo` follows first, and each
 * `line()` after it, `stagger` seconds apart, in the order they're made. Nothing here asks for the
 * server: Wardic writes this entrance into the page's CSS, so it plays from the first paint. A line
 * takes more parts, such as a button's hover and press.
 */
export function createBanner(options: { readonly stagger?: number; readonly delay?: number } = {}) {
  const banner = createWard({
    variants: { hidden: {}, shown: { followers: { stagger: options.stagger ?? 0.12, delay: options.delay ?? 0.1 } } },
    initial: "hidden",
    animate: "shown",
  })
  const photo = createWard({ follow: banner, variants: zoomOut })
  const line = (...more: ReadonlyArray<Part>) => createWard({ follow: banner, variants: rise }, ...more)
  return { banner, photo, line }
}

const vase = photoOf("lagoon-vase")

/** When the JavaScript took over, in ms from the page's start: once, so a replay keeps it. */
let tookOver: number | undefined

/** What the server says is coming, before the JavaScript arrives. */
const waiting = (hydration: Hydration): string => {
  if (hydration.kind === "off") return "No JavaScript on this page: what moved is the server's HTML and CSS alone."
  if (hydration.kind === "late") return `Waiting for the JavaScript, held back ${hydration.ms / 1000} s…`
  return "Waiting for the JavaScript…"
}

/** What the JavaScript is doing: the server says what's coming, the browser when it arrived. */
function HydrationStatus() {
  const location = useLocation()
  const [at, setAt] = createSignal(tookOver)
  onSettled(() => {
    tookOver ??= Math.round(performance.now())
    setAt(tookOver)
  })
  return (
    <p class="hydration-status" role="status">
      <Show when={at()} fallback={waiting(hydrationOf(new URLSearchParams(location.search).get("hydrate")))}>
        {(ms) => <>The JavaScript took over at {ms()} ms; the banner had been moving since the first paint.</>}
      </Show>
    </p>
  )
}

export default function BeforeHydration() {
  // The banner leads; its photo and lines follow it, in the order they're made here.
  const season = createBanner()
  const eyebrow = season.line()
  const heading = season.line()
  const blurb = season.line()
  const more = season.line({ whileHover: { y: -2 }, whileTap: { scale: 0.97 } })
  return (
    <>
      <section class="season" {...season.banner}>
        <div class="season-photo">
          <img {...season.photo} src={vase.large} srcset={srcsetOf(vase)} sizes="(max-width: 640px) 100vw, 480px" width={vase.width} height={vase.height} alt="The Lagoon Vase" />
        </div>
        <div class="season-copy">
          <p class="eyebrow" {...eyebrow}>
            New this season
          </p>
          <h2 {...heading}>Glazes that ran in the kiln</h2>
          <p {...blurb}>Two glazes poured over each other, left to find their own way in the heat. No two came out alike.</p>
          <a class="button accent" href="/entrances/product-grid" {...more}>
            See the pieces
          </a>
        </div>
      </section>
      <div class="hydration">
        <HydrationStatus />
        {/* Full page loads, not the router's: `rel="external"`. */}
        <nav class="hydration-links" aria-label="Load this page again">
          <a class="button quiet" rel="external" href="/server/before-hydration?hydrate=2000">
            Hydrate 2 s late
          </a>
          <a class="button quiet" rel="external" href="/server/before-hydration?hydrate=off">
            Don't hydrate
          </a>
          <a class="button quiet" rel="external" href="/server/before-hydration">
            Hydrate at once
          </a>
        </nav>
      </div>
    </>
  )
}
