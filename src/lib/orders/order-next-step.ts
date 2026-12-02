import type { Order } from "@/types";

export type OrderNextStep = "verify" | "confirm_send" | "send" | "sending" | "retry";

/**
 * The one step an order waits for, as the order panel's main button offers it (owner, 2026-12-02):
 * the same moves the list's row and the order page allowed. `sending` is a send started on this
 * screen that the server has not answered yet; `stuck` is a send pending past three minutes
 * (the server's STUCK_THRESHOLD), which can be tried again.
 */
export function orderNextStep(
  order: Pick<
    Order,
    "status" | "payment_status" | "sent_to_courier" | "courier_dispatch_pending" | "has_unavailable_products"
  >,
  { sending, stuck }: { sending: boolean; stuck: boolean },
): OrderNextStep | null {
  // A line whose product was deleted: the order is edited on its page before it moves on.
  if (order.has_unavailable_products) return null;
  // The shopper sent the bKash or Nagad reference: the merchant verifies it (the order page's rule).
  if (order.status === "payment_pending" && order.payment_status === "submitted") return "verify";
  if (order.status === "pending") return "confirm_send";
  if (order.status !== "confirmed" || order.sent_to_courier) return null;
  if (sending || order.courier_dispatch_pending) return stuck ? "retry" : "sending";
  return "send";
}
