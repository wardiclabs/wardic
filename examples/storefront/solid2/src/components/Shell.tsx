/** The shop's frame (#296): its header, with the visitor's switches and the store's, and its footer. */
import { DOCS_ORIGIN } from "@wardic/example-storefront-shared/examples"
import type { JSX } from "@solidjs/web"
import type { Settings } from "@wardic/example-storefront-shared/server"
import { COG, ICON, turnOf } from "@wardic/example-storefront-shared/micro"
import { CartFlight } from "~/components/CartFlight.tsx"
import { createWard } from "@wardic/solid/hooks"
import { action, createMemo, createSignal, Loading, Show } from "solid-js"
import { ArrivalsProvider } from "~/lib/arrivals.tsx"
import { type Theme, usePreferences } from "~/lib/preferences.tsx"
import { cart, settings } from "~/lib/store.ts"
import { setSettings } from "~/server/store.ts"

/**
 * A header icon button's motion, with no markup: it grows under the pointer and gives under a press, by
 * name, so a `glyph(variants)` inside it follows both. Spread `button` on the button. The settings, the
 * theme and the cart buttons each make one.
 */
function createIconButton() {
  const button = createWard({ variants: ICON, initial: "rest", animate: "rest", whileHover: "hover", whileTap: "press" })
  const glyph = (variants: Readonly<Record<string, object>>) => createWard({ follow: button, variants })
  return { button, glyph }
}

const THEME_LABEL: Record<Theme, string> = { system: "Theme: system", light: "Theme: light", dark: "Theme: dark" }
const THEME_ICON: Record<Theme, string> = { system: "◐", light: "☀", dark: "☾" }

/** The store's switches: the delay on each request, and "fail the next one". */
function StoreSettings() {
  const [open, setOpen] = createSignal(false)
  const settings = createIconButton()
  // The cog follows its button: it turns as the button is hovered.
  const cog = settings.glyph(COG)
  return (
    <div class="settings">
      <button class="icon-button" {...settings.button} aria-expanded={String(open()) as "true" | "false"} aria-label="Store settings" title="Store settings" onClick={() => setOpen(!open())}>
        <span class="glyph" {...cog}>
          ⚙
        </span>
      </button>
      <Show when={open()}>
        <div class="settings-panel" role="dialog" aria-label="Store settings">
          <strong>The store</strong>
          <Loading fallback={<p class="muted">Loading…</p>}>
            <SettingsForm />
          </Loading>
        </div>
      </Show>
    </div>
  )
}

/** Save the switches: the response has the router read them again, and nothing else (`lib/keys.ts`). */
const saveSettings = action(function* (next: Settings) {
  yield setSettings(next)
})

/** The switches, read through an async memo, read again after each save. */
function SettingsForm() {
  const now = createMemo(() => settings())
  return (
    <>
      <label>
        <span>
          Delay on each request: <strong>{now().delay} ms</strong>
        </span>
        <input
          type="range"
          min="0"
          max="2000"
          step="100"
          value={now().delay}
          onChange={(event) => saveSettings({ delay: Number(event.currentTarget.value), failNext: now().failNext })}
        />
      </label>
      <label class="switch">
        <input type="checkbox" checked={now().failNext} onChange={(event) => saveSettings({ delay: now().delay, failNext: event.currentTarget.checked })} />
        <span>Fail the next request</span>
      </label>
    </>
  )
}

/** The cart's count, which pops each time it changes: a new count is a new element, growing in. */
function CartButton() {
  const current = createMemo(() => cart())
  const count = () => current().lines.reduce((sum, line) => sum + line.quantity, 0)
  const cartButton = createIconButton()
  return (
    <a class="icon-button cart-button" href="/layout/cart-drawer" {...cartButton.button} title="Cart" aria-label="Cart">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M6 7h12l-1 13H7L6 7Z M9 7a3 3 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
      </svg>
      <Loading>
        <Show when={count()} keyed>
          {(n) => {
            const pop = createWard({ initial: { scale: 1.5 }, animate: { scale: 1 }, transition: { type: "spring", stiffness: 500, damping: 18 } })
            return (
              <span class="cart-count" {...pop}>
                {n}
              </span>
            )
          }}
        </Show>
      </Loading>
      {/* The fly-in, with the `layout` of the page that moved the first piece (#526). */}
      <CartFlight />
    </a>
  )
}

export function Shell(props: { readonly children: JSX.Element }) {
  const preferences = usePreferences()
  // Each theme switch turns its icon half a turn on (#365).
  const [switches, setSwitches] = createSignal(0)
  const theme = createIconButton()
  const glyph = createWard({ animate: () => turnOf(switches()) })
  return (
    <ArrivalsProvider>
      <header class="site-header">
        <div class="page">
          <a class="brand" href="/">
            Wardic Northlight
            <span class="badges">
              <span class="badge badge-binding">Solid 2</span>
            </span>
          </a>
          <nav class="site-nav" aria-label="Main">
            <a href="/" >
              Examples
            </a>
            {/* The docs (#908): each example's page links its guide there too. */}
            <a href={DOCS_ORIGIN}>Docs</a>
          </nav>
          <div class="header-tools">
            <label class="switch">
              <input type="checkbox" checked={preferences.reduceMotion()} onChange={(event) => preferences.setReduceMotion(event.currentTarget.checked)} />
              <span>Reduce motion</span>
            </label>
            <button
              class="icon-button"
              {...theme.button}
              aria-label={THEME_LABEL[preferences.theme()]}
              title={THEME_LABEL[preferences.theme()]}
              onClick={() => {
                setSwitches((n) => n + 1)
                preferences.cycleTheme()
              }}
            >
              <span class="glyph" {...glyph}>
                {THEME_ICON[preferences.theme()]}
              </span>
            </button>
            <StoreSettings />
            <CartButton />
          </div>
        </div>
      </header>
      {props.children}
      <footer class="site-footer">
        <div class="page">
          <span>Wardic Northlight is a made-up shop: a showcase of Wardic on Solid 2.</span>
          <span>Photos: CC0, from museums' open-access collections.</span>
        </div>
      </footer>
    </ArrivalsProvider>
  )
}
