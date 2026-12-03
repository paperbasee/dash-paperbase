import { OPEN_NEW } from "@/lib/open-from-address";

/**
 * The Orders page's right side, in the address so a refresh and Back keep it: `?order=<public id>`
 * for an open order (owner, 2026-12-02: the split view), `?order=new` for the new order form (owner,
 * 2026-12-03: Add order opens there, not on its own page; no public id is ever "new"), with
 * `&abandoned=<id>` when the form starts from an abandoned checkout.
 */
export const ORDER_PARAM = "order";
export const ABANDONED_PARAM = "abandoned";

/**
 * The query string with the right side showing `next` -- an order's public id, `OPEN_NEW`, or nothing
 * (null). An abandoned checkout goes only with the form; everything else (filters, page) stays.
 */
export function withOrdersPanel(
  current: URLSearchParams,
  next: string | null,
  abandonedId?: string | null,
): string {
  const params = new URLSearchParams(current.toString());
  params.delete(ABANDONED_PARAM);
  if (next) params.set(ORDER_PARAM, next);
  else params.delete(ORDER_PARAM);
  if (next === OPEN_NEW && abandonedId) params.set(ABANDONED_PARAM, abandonedId);
  return params.toString();
}

/** The Orders page with the new order form open, started from an abandoned checkout when one is given. */
export function newOrderHref(abandonedId?: string | number): string {
  const query = withOrdersPanel(new URLSearchParams(), OPEN_NEW, abandonedId == null ? null : String(abandonedId));
  return `/orders?${query}`;
}
