/**
 * The open order's Order progress card (owner, 2026-12-02: the Orders split view): the steps an order
 * reached, oldest first, then the steps still to come, greyed, with the next one marked.
 */
import { describe, expect, test } from "vitest";

import { buildOrderProgress } from "@/lib/orders/order-progress";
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

const keys = (o: Order) => buildOrderProgress(o).map((s) => `${s.key}:${s.state}`);

describe("an order's progress", () => {
  test("a new pending order: placed, then what comes next", () => {
    expect(keys(order())).toEqual(["placed:done", "next_confirm:now", "next_send:todo", "next_deliver:todo"]);
    expect(buildOrderProgress(order())[0].at).toBe("2026-12-02T08:58:00Z");
  });

  test("a fraud check, a note and the customer's email are not steps", () => {
    const o = order({
      fraud_risk: "caution",
      fraud_checked_at: "2026-12-02T08:58:30Z",
      merchant_note: "After 5 PM",
      merchant_note_updated_at: "2026-12-02T09:02:00Z",
      customer_confirmation_sent_at: "2026-12-02T09:03:00Z",
    });
    expect(keys(o)).toEqual(["placed:done", "next_confirm:now", "next_send:todo", "next_deliver:todo"]);
  });

  test("confirmed and on its way, with the step times the API keeps", () => {
    const o = order({
      status: "confirmed",
      sent_to_courier: true,
      delivery_status: "in_transit",
      delivery_status_updated_at: "2026-12-02T10:00:00Z",
      confirmed_at: "2026-12-02T09:10:00Z",
      dispatched_at: "2026-12-02T09:11:00Z",
    });
    expect(keys(o)).toEqual(["placed:done", "confirmed:done", "sent:done", "on_the_way:now", "next_deliver:todo"]);
    const steps = buildOrderProgress(o);
    expect(steps[1].at).toBe("2026-12-02T09:10:00Z");
    expect(steps[2].at).toBe("2026-12-02T09:11:00Z");
    expect(steps[3].at).toBe("2026-12-02T10:00:00Z");
  });

  test("delivered: nothing left to come", () => {
    const o = order({
      status: "confirmed",
      sent_to_courier: true,
      delivery_status: "delivered",
      delivered_at: "2026-12-03T07:20:00Z",
    });
    expect(keys(o)).toEqual(["placed:done", "confirmed:done", "sent:done", "delivered:done"]);
    expect(buildOrderProgress(o)[3].at).toBe("2026-12-03T07:20:00Z");
  });

  test("partly delivered", () => {
    const o = order({ status: "confirmed", sent_to_courier: true, delivery_status: "partial_delivered" });
    expect(keys(o)).toEqual(["placed:done", "confirmed:done", "sent:done", "partial:done"]);
  });

  test("returned (the courier's Delivery Failed, sent as cancelled)", () => {
    const o = order({
      status: "confirmed",
      sent_to_courier: true,
      delivery_status: "cancelled",
      returned_at: "2026-12-04T06:30:00Z",
    });
    expect(keys(o)).toEqual(["placed:done", "confirmed:done", "sent:done", "returned:bad"]);
    expect(buildOrderProgress(o)[3].at).toBe("2026-12-04T06:30:00Z");
  });

  test("a cancelled order stops there", () => {
    const o = order({ status: "cancelled", cancelled_at: "2026-12-02T12:10:00Z" });
    expect(keys(o)).toEqual(["placed:done", "cancelled:bad"]);
    expect(buildOrderProgress(o)[1].at).toBe("2026-12-02T12:10:00Z");
  });

  test("confirmed once, then set back to Pending: it waits to be confirmed again", () => {
    const o = order({ status: "pending", confirmed_at: "2026-12-02T17:19:00Z" });
    expect(keys(o)).toEqual(["placed:done", "next_confirm:now", "next_send:todo", "next_deliver:todo"]);
  });

  test("confirmed, then cancelled: both steps show", () => {
    const o = order({ status: "cancelled", confirmed_at: "2026-12-02T09:10:00Z", cancelled_at: "2026-12-02T12:10:00Z" });
    expect(keys(o)).toEqual(["placed:done", "confirmed:done", "cancelled:bad"]);
  });

  test("confirmed, not sent yet: sending is next", () => {
    const o = order({ status: "confirmed" });
    expect(keys(o)).toEqual(["placed:done", "confirmed:done", "next_send:now", "next_deliver:todo"]);
  });

  test("an older API sends no step times: the steps show without one", () => {
    const o = order({ status: "confirmed", sent_to_courier: true, delivery_status: "in_transit" });
    const steps = buildOrderProgress(o);
    expect(steps.map((s) => s.key)).toEqual(["placed", "confirmed", "sent", "on_the_way", "next_deliver"]);
    expect(steps[1].at).toBeNull();
    expect(steps[2].at).toBeNull();
  });
});
