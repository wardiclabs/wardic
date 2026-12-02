import { PRODUCTS } from "@wardic/example-storefront-shared/catalog"
import { formatPrice } from "@wardic/example-storefront-shared/format"
import { photoOf, srcsetOf } from "@wardic/example-storefront-shared/images"
import type { Product } from "@wardic/example-storefront-shared/server"
import { createRune, createWard, createWards } from "@wardic/solid/hooks"
import { action, createSignal, For, onSettled } from "solid-js"
import { addToCart } from "~/server/store.ts"

interface Toast {
  readonly id: number
  readonly kind: "added" | "failed"
  readonly text: string
}

// A toast rises in at the bottom of the stack and shrinks away as it goes.
const toastMotion = createRune({
  initial: { opacity: 0, y: 24, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, scale: 0.9, transition: { type: "tween", duration: 0.18 } },
  transition: { type: "spring", stiffness: 420, damping: 32 },
})

const SHELF = PRODUCTS.filter((product) => ["moon-vase", "celadon-bowl", "poppy-plate"].includes(product.id))

/** How long a toast stays, and how many show at once: a fourth pushes the oldest out. */
const STAYS_MS = 4000
const AT_MOST = 3

// A toast is a layout element, and one that goes is popped out of the stack, so the others slide into its
// place while it fades. The stack sits in its corner, so a leaving one is pinned by its bottom right: if
// the stack resizes as it goes, it stays in the corner.
const stacks = createRune({ layout: true, pop: "bottom-right" })

/**
 * A stack of toasts, as state: `toasts()` is what's on it, `show(kind, text)` adds one, which stays
 * `stays` ms unless `dismiss(id)` takes it first, and at most `atMost` show at once.
 */
export function createToasts(options: { readonly stays?: number; readonly atMost?: number } = {}) {
  const stays = options.stays ?? STAYS_MS
  const atMost = options.atMost ?? AT_MOST
  const [toasts, setToasts] = createSignal<ReadonlyArray<Toast>>([])
  let nextId = 0
  const timers = new Set<ReturnType<typeof setTimeout>>()
  onSettled(() => () => timers.forEach(clearTimeout))

  const dismiss = (id: number) => setToasts((all) => all.filter((toast) => toast.id !== id))
  const show = (kind: Toast["kind"], text: string) => {
    const id = nextId++
    setToasts((all) => [...all, { id, kind, text }].slice(-atMost))
    const timer = setTimeout(() => {
      timers.delete(timer)
      dismiss(id)
    }, stays)
    timers.add(timer)
  }
  return { toasts, show, dismiss }
}

// An "Add to cart" button rises a little under the pointer and gives under a press.
const nudge = createRune({ whileHover: { y: -1 }, whileTap: { scale: 0.96 } })

export default function Toasts() {
  const toasts = createToasts()
  const show = toasts.show
  // A ward for each toast, a leaving one kept until it has gone.
  const rows = createWards(toasts.toasts, toastMotion, stacks)

  const buy = action(function* (product: Product) {
    try {
      yield addToCart(product.id, 1)
      show("added", `${product.name} is in your cart.`)
    } catch (error) {
      show("failed", `${product.name} wasn't added: ${messageOf(error)}`)
    }
  })

  return (
    <div class="toast-demo">
      <ul class="shelf">
        <For each={SHELF}>
          {(product) => {
            const photo = photoOf(product.id)
            const add = createWard(nudge)
            return (
              <li class="shelf-item">
                <div class="photo">
                  <img src={photo.small} srcset={srcsetOf(photo)} sizes="160px" width={photo.width} height={photo.height} alt={product.name} />
                </div>
                <div class="line">
                  <span class="name">{product.name}</span>
                  <span class="price">{formatPrice(product.price)}</span>
                </div>
                <button class="button quiet" {...add} onClick={() => buy(product)}>
                  Add to cart
                </button>
              </li>
            )
          }}
        </For>
      </ul>
      <ol class="toasts" aria-live="polite" aria-label="Notifications">
        <For each={rows()}>
          {(row) => (
            <li class="toast" data-kind={row.item.kind} {...row}>
              <span>{row.item.text}</span>
              <button class="icon-button" aria-label="Dismiss" onClick={() => toasts.dismiss(row.item.id)}>
                ✕
              </button>
            </li>
          )}
        </For>
      </ol>
    </div>
  )
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
