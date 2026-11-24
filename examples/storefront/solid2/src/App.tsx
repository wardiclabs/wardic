/**
 * The storefront showcase on Solid 2 (#296): the router over the file routes, every page inside the
 * shop's frame. No `<WardicProvider>` (probe: hooks-first): `setupWardic` gives the page its
 * Environment, and one `<WardicConfig>` follows the header's reduced-motion switch.
 */
import "@wardic/example-storefront-shared/styles.css"
import { DomLive } from "@wardic/dom"
import { WardicConfig } from "@wardic/solid"
import { setupWardic } from "@wardic/solid/hooks"
import type { JSX } from "@solidjs/web"
import { Loading } from "solid-js"
import { Seo } from "~/components/Seo.tsx"
import { Shell } from "~/components/Shell.tsx"
import { PreferencesProvider, usePreferences } from "~/lib/preferences.tsx"
import { Router } from "~/router.ts"

const REDUCED: Record<string, "always" | "user"> = { true: "always", false: "user" }

/**
 * Wardic for the page (probe: hooks-first), in the provider's place: its Environment, and `strict`, which
 * makes a Complete element an error in development. It gives no Features (#526, #516): every ward and
 * element is a Wardic instance's (`lib/wardic.ts`, `domAnimation`), or a page's own
 * (`lib/wardic-layout.ts`, …), so a page that doesn't lay out or drag ships neither (#548).
 */
setupWardic({ env: DomLive, strict: true })

/**
 * The header's "Reduce motion" switch, for every page: a visitor's own setting, read at each request,
 * which a module's setup can't hold on a server. The one Wardic component at the root, and an optional one.
 */
function Motion(props: { readonly children: JSX.Element }) {
  const preferences = usePreferences()
  return <WardicConfig reducedMotion={REDUCED[String(preferences.reduceMotion())]}>{props.children}</WardicConfig>
}

export default function App() {
  return (
    <PreferencesProvider>
      <Motion>
        <Router>
          {(props) => (
            <Shell>
              <Seo />
              <Loading fallback={<main class="page hero muted">Loading…</main>}>{props.children}</Loading>
            </Shell>
          )}
        </Router>
      </Motion>
    </PreferencesProvider>
  )
}
