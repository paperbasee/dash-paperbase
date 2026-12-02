import type { Order } from "@/types";

export type TimelineEventKey =
  | "placed"
  | "fraud"
  | "note"
  | "confirmed"
  | "sent"
  | "email"
  | "on_the_way"
  | "delivered"
  | "partial"
  | "returned"
  | "cancelled"
  | "next_confirm"
  | "next_send"
  | "next_deliver";

/** done / bad (a warning) / info (the team's note) / now (under way, or next) / todo (still to come). */
export type TimelineEventState = "done" | "bad" | "info" | "now" | "todo";

export type TimelineEvent = { key: TimelineEventKey; at: string | null; state: TimelineEventState };

/** A parcel delivered, partly delivered or returned ("cancelled" is the wire value of Delivery Failed). */
const DELIVERY_ENDED = new Set(["delivered", "partial_delivered", "cancelled"]);

/**
 * What happened to an order, oldest first, then the steps still to come (owner, 2026-12-02: the order
 * panel's Timeline tab). A step comes from what the order says it reached; its time from the step times
 * the API keeps (api 1.226.0) -- an older API, or an order from before they were kept (2026-09-27),
 * shows the step without a time rather than leaving it out.
 */
export function buildOrderTimeline(order: Order): TimelineEvent[] {
  const steps: TimelineEvent[] = [{ key: "placed", at: order.created_at, state: "done" }];

  if (order.fraud_risk && order.fraud_checked_at) {
    steps.push({ key: "fraud", at: order.fraud_checked_at, state: order.fraud_risk === "risky" ? "bad" : "done" });
  }
  const confirmed = order.status === "confirmed" || Boolean(order.confirmed_at);
  if (confirmed) steps.push({ key: "confirmed", at: order.confirmed_at ?? null, state: "done" });
  const sent = Boolean(order.sent_to_courier || order.dispatched_at);
  if (sent) steps.push({ key: "sent", at: order.dispatched_at ?? null, state: "done" });
  if (order.customer_confirmation_sent_at) {
    steps.push({ key: "email", at: order.customer_confirmation_sent_at, state: "done" });
  }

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

  // The note goes where its time puts it among the steps that have one.
  if (order.merchant_note && order.merchant_note_updated_at) {
    const at = Date.parse(order.merchant_note_updated_at);
    const later = steps.findIndex((step) => step.at !== null && Date.parse(step.at) > at);
    steps.splice(later === -1 ? steps.length : later, 0, {
      key: "note",
      at: order.merchant_note_updated_at,
      state: "info",
    });
  }

  if (cancelled || DELIVERY_ENDED.has(delivery)) return steps;

  const next: TimelineEvent[] = [];
  if (!confirmed) next.push({ key: "next_confirm", at: null, state: "todo" });
  if (!sent) next.push({ key: "next_send", at: null, state: "todo" });
  next.push({ key: "next_deliver", at: null, state: "todo" });
  // On its way, the parcel's own step is the one under way; otherwise the first step to come is.
  if (delivery !== "in_transit") next[0] = { ...next[0], state: "now" };
  return [...steps, ...next];
}
