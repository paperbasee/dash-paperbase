import type { Order } from "@/types";

export type OrderProgressKey =
  | "placed"
  | "confirmed"
  | "sent"
  | "on_the_way"
  | "delivered"
  | "partial"
  | "returned"
  | "cancelled"
  | "next_confirm"
  | "next_send"
  | "next_deliver";

/** done / bad (cancelled, returned) / now (under way, or next) / todo (still to come). */
export type OrderProgressState = "done" | "bad" | "now" | "todo";

export type OrderProgressStep = { key: OrderProgressKey; at: string | null; state: OrderProgressState };

/** A parcel delivered, partly delivered or returned ("cancelled" is the wire value of Delivery Failed). */
const DELIVERY_ENDED = new Set(["delivered", "partial_delivered", "cancelled"]);

/**
 * The steps an order reached, oldest first, then the steps still to come (owner, 2026-12-02: the open
 * order's Order progress card on the Orders page). A step comes from what the order says it reached;
 * its time from the step times the API keeps (api 1.226.0) -- an older API, or an order from before
 * they were kept (2026-09-27), shows the step without a time rather than leaving it out.
 */
export function buildOrderProgress(order: Order): OrderProgressStep[] {
  const steps: OrderProgressStep[] = [{ key: "placed", at: order.created_at, state: "done" }];

  // Set back to Pending (or Payment pending), an order waits to be confirmed again, whatever the time
  // of its first confirmation says (owner's order #99, 2026-12-02).
  const waiting = order.status === "pending" || order.status === "payment_pending";
  const confirmed = !waiting && (order.status === "confirmed" || Boolean(order.confirmed_at));
  if (confirmed) steps.push({ key: "confirmed", at: order.confirmed_at ?? null, state: "done" });
  const sent = Boolean(order.sent_to_courier || order.dispatched_at);
  if (sent) steps.push({ key: "sent", at: order.dispatched_at ?? null, state: "done" });

  const delivery = order.delivery_status;
  const deliveryAt = order.delivery_status_updated_at ?? null;
  if (delivery === "in_transit") steps.push({ key: "on_the_way", at: deliveryAt, state: "now" });
  if (delivery === "delivered") steps.push({ key: "delivered", at: order.delivered_at ?? deliveryAt, state: "done" });
  if (delivery === "partial_delivered") {
    steps.push({ key: "partial", at: order.delivered_at ?? deliveryAt, state: "done" });
  }
  if (delivery === "cancelled") steps.push({ key: "returned", at: order.returned_at ?? deliveryAt, state: "bad" });
  const cancelled = order.status === "cancelled";
  if (cancelled) steps.push({ key: "cancelled", at: order.cancelled_at ?? null, state: "bad" });

  if (cancelled || DELIVERY_ENDED.has(delivery)) return steps;

  const next: OrderProgressStep[] = [];
  if (!confirmed) next.push({ key: "next_confirm", at: null, state: "todo" });
  if (!sent) next.push({ key: "next_send", at: null, state: "todo" });
  next.push({ key: "next_deliver", at: null, state: "todo" });
  // On its way, the parcel's own step is the one under way; otherwise the first step to come is.
  if (delivery !== "in_transit") next[0] = { ...next[0], state: "now" };
  return [...steps, ...next];
}
