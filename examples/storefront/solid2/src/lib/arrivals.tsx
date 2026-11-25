/**
 * Pieces on their way to the cart (Saved for later): each moved piece's photo has a twin in the
 * header's cart button, sharing its `layoutId`, so Wardic flies it there from the row it left. Written
 * only by a click, so a server's render never has one. Each shell has its own (#618, S4): one request's
 * render can never read another's, as module-level signals could.
 */
import type { JSX } from "@solidjs/web"
import { createPart } from "@wardic/solid/hooks"
import { type Accessor, createContext, createSignal, useContext } from "solid-js"

/** A piece arriving at the cart: its photo. */
export interface Arrival {
  readonly id: string
  readonly src: string
}

/** What's on its way to the cart, and what moves it. */
export interface Arrivals {
  /** The pieces on their way to the cart's icon. */
  readonly arrivals: Accessor<ReadonlyArray<Arrival>>
  /**
   * A piece moved to the cart from a page that lays out: its twin appears in the cart button, in the
   * update after its row leaves. The twin's ward asks for `layout` itself (#526): that page's rows
   * have loaded it already, so the shell ships none, and a page that never flies a photo never loads
   * the projection engine.
   */
  readonly arrive: (piece: Arrival) => void
  /** A piece landed in the cart's icon: its twin goes. */
  readonly landed: (id: string) => void
  /**
   * A piece the store refused: its twin goes from the cart button as its row comes back, and the row's
   * photo flies back from it.
   */
  readonly recall: (id: string) => void
}

const ArrivalsContext = createContext<Arrivals>()

/** The shell's arrivals, for the cart button and the pages inside it. */
export function ArrivalsProvider(props: { readonly children: JSX.Element }) {
  const [arrivals, setArrivals] = createSignal<ReadonlyArray<Arrival>>([])
  const landed = (id: string): void => void setArrivals((now) => now.filter((one) => one.id !== id))
  const value: Arrivals = {
    arrivals,
    arrive: (piece) => void setArrivals((now) => [...now.filter((one) => one.id !== piece.id), piece]),
    landed,
    recall: landed,
  }
  return <ArrivalsContext value={value}>{props.children}</ArrivalsContext>
}

/** The shell's arrivals. Outside `<ArrivalsProvider>`, Solid throws its `ContextNotFoundError`. */
export const useArrivals = (): Arrivals => useContext(ArrivalsContext)

/** The `layoutId` a saved piece's photo shares with its twin in the cart button. */
export const arrivalId = (id: string): string => `saved-${id}`

/**
 * What makes a saved piece's photo and the photo in the cart button twins, one part for both. They
 * share a `layoutId`, so whichever of the two comes takes over from the other and flies from where
 * that one was. And one photo flies, not two crossfading (`layoutCrossfade: false`, #442): the one
 * that takes over hides the other, out to the cart and back.
 */
export const arrivalTwin = (id: Accessor<string>) => createPart({ layoutId: () => arrivalId(id()), layoutCrossfade: false })
