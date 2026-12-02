/**
 * The order panel's Timeline tab (owner, 2026-12-02): what happened to an order, oldest first,
 * then the steps still to come, greyed, with the next one marked.
 */
import { describe, expect, test } from "vitest";

import { buildOrderTimeline } from "@/lib/orders/order-timeline";
import type { Order } from "@/types";

function order(fields: Partial<Order> = {}): Order {
  return {
    public_id: "ord_1",
    order_number: "1058",
    email: "",
    status: "pending",
    payment_status: "none",
    subtotal_before_discount: "2100.00",
    discount_total: "0.00",
    subtotal_after_discount: "2100.00",
    total: "2220.00",
    shipping_name: "Rahim Uddin",
    shipping_address: "House 12",
    phone: "01712345678",
    district: "Gazipur",
    delivery_status: "not_dispatched",
    delivery_status_updated_at: null,
    last_tracking_message: "",
    created_at: "2026-12-02T08:58:00Z",
    updated_at: "2026-12-02T08:58:00Z",
    ...fields,
  };
}

const keys = (o: Order) => buildOrderTimeline(o).map((e) => `${e.key}:${e.state}`);

describe("an order's timeline", () => {
  test("a new pending order: placed, then what comes next", () => {
    expect(keys(order())).toEqual([
      "placed:done",
      "next_confirm:now",
      "next_send:todo",
      "next_deliver:todo",
    ]);
    expect(buildOrderTimeline(order())[0].at).toBe("2026-12-02T08:58:00Z");
  });

  test("its fraud check and its note, the note where its time puts it", () => {
    const o = order({
      fraud_risk: "caution",
      fraud_checked_at: "2026-12-02T08:58:30Z",
      merchant_note: "After 5 PM",
      merchant_note_updated_at: "2026-12-02T09:02:00Z",
    });
    expect(keys(o)).toEqual([
      "placed:done",
      "fraud:done",
      "note:info",
      "next_confirm:now",
      "next_send:todo",
      "next_deliver:todo",
    ]);
  });

  test("a risky fraud check is marked as a warning", () => {
    expect(keys(order({ fraud_risk: "risky", fraud_checked_at: "2026-12-02T08:59:00Z" }))[1]).toBe("fraud:bad");
  });

  test("an order sent by the courier and on its way", () => {
    const o = order({
      status: "confirmed",
      confirmed_at: "2026-12-01T15:15:00Z",
      sent_to_courier: true,
      courier_consignment_id: "172649380",
      dispatched_at: "2026-12-01T15:15:30Z",
      customer_confirmation_sent_at: "2026-12-01T15:16:00Z",
      delivery_status: "in_transit",
      delivery_status_updated_at: "2026-12-02T04:40:00Z",
      last_tracking_message: "Parcel picked up",
    });
    expect(keys(o)).toEqual([
      "placed:done",
      "confirmed:done",
      "sent:done",
      "email:done",
      "on_the_way:now",
      "next_deliver:todo",
    ]);
    expect(buildOrderTimeline(o).find((e) => e.key === "on_the_way")?.at).toBe("2026-12-02T04:40:00Z");
  });

  test("delivered: nothing left to come", () => {
    const o = order({
      status: "confirmed",
      confirmed_at: "2026-11-28T04:30:00Z",
      sent_to_courier: true,
      dispatched_at: "2026-11-28T04:31:00Z",
      delivery_status: "delivered",
      delivered_at: "2026-11-30T07:22:00Z",
    });
    expect(keys(o)).toEqual(["placed:done", "confirmed:done", "sent:done", "delivered:done"]);
  });

  test("partly delivered and returned are their own ends", () => {
    const sent = { status: "confirmed", sent_to_courier: true } as const;
    expect(keys(order({ ...sent, delivery_status: "partial_delivered" })).at(-1)).toBe("partial:done");
    expect(keys(order({ ...sent, delivery_status: "cancelled", returned_at: "2026-11-29T11:05:00Z" })).at(-1)).toBe(
      "returned:bad",
    );
  });

  test("a cancelled order ends there", () => {
    expect(keys(order({ status: "cancelled", cancelled_at: "2026-11-28T05:02:00Z" }))).toEqual([
      "placed:done",
      "cancelled:bad",
    ]);
  });

  test("an order read from an older API keeps its facts, without their times", () => {
    const o = order({ status: "confirmed", sent_to_courier: true, delivery_status: "delivered" });
    const events = buildOrderTimeline(o);
    expect(events.map((e) => e.key)).toEqual(["placed", "confirmed", "sent", "delivered"]);
    expect(events.find((e) => e.key === "confirmed")?.at).toBeNull();
  });

  test("a confirmed order being sent right now: sending is the step under way", () => {
    expect(keys(order({ status: "confirmed", courier_dispatch_pending: true }))).toEqual([
      "placed:done",
      "confirmed:done",
      "next_send:now",
      "next_deliver:todo",
    ]);
  });

  test("an order waiting for its payment still has confirming next", () => {
    expect(keys(order({ status: "payment_pending" }))[1]).toBe("next_confirm:now");
  });
});
