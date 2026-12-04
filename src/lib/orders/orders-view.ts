import { OPEN_NEW } from "@/lib/open-from-address";
import { ABANDONED_PARAM, withOrdersPanel } from "@/lib/orders/orders-panel";

/**
 * The Orders page in two views, chosen in its header and kept in this browser (owner, 2026-12-04): **Classic**,
 * the order list as it was before the split view -- the table, the eye button's preview, an order opened and
 * edited on its own page, Add order on its own page -- and **Split** (cards left, the order right). A cookie, so
 * the server picks the view before anything is drawn.
 */
export const ORDERS_VIEW_COOKIE = "orders_view";
export const ORDERS_VIEW_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export type OrdersView = "classic" | "split";

/** Split unless the cookie says Classic. */
export function ordersViewFrom(value: string | null | undefined): OrdersView {
  return value === "classic" ? "classic" : "split";
}

/**
 * Where Classic shows what Split keeps in `?order=`: an order on its own page, the new order form on the Add
 * order page (with its abandoned checkout). Null: nothing open, the list stays.
 */
export function classicPathFor(order: string | null | undefined, abandoned: string | null | undefined): string | null {
  if (!order) return null;
  if (order !== OPEN_NEW) return `/orders/${encodeURIComponent(order)}`;
  return abandoned ? `/orders/new?${ABANDONED_PARAM}=${encodeURIComponent(abandoned)}` : "/orders/new";
}

/** Where Split shows an order's own page: on the Orders page, in `?order=` (the form: `newOrderHref`). */
export function splitPathFor(order: string): string {
  return `/orders?${withOrdersPanel(new URLSearchParams(), order)}`;
}
