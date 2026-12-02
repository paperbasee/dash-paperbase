/**
 * The open order's main button (owner, 2026-12-02: the picture's "Confirm Order"): the one next step
 * this order is waiting for, as the list's row and the order page already allowed it.
 */
import { describe, expect, test } from "vitest";

import { orderNextStep } from "@/lib/orders/order-next-step";
import type { Order } from "@/types";

function order(fields: Partial<Order>): Order {
  return {
    public_id: "ord_1",
    order_number: "1058",
    email: "",
    status: "pending",
    payment_status: "none",
    subtotal_before_discount: "0.00",
    discount_total: "0.00",
    subtotal_after_discount: "0.00",
    total: "0.00",
    shipping_name: "",
    shipping_address: "",
    phone: "01712345678",
    district: "",
    delivery_status: "not_dispatched",
    delivery_status_updated_at: null,
    last_tracking_message: "",
    created_at: "2026-12-02T08:58:00Z",
    updated_at: "2026-12-02T08:58:00Z",
    ...fields,
  };
}

const idle = { sending: false, stuck: false };

describe("the next step of an order", () => {
  test("pending: confirm it", () => {
    expect(orderNextStep(order({ status: "pending" }), idle)).toBe("confirm");
  });

  test("the shopper sent a bKash or Nagad reference: verify it", () => {
    expect(orderNextStep(order({ status: "payment_pending", payment_status: "submitted" }), idle)).toBe("verify");
  });

  test("a prepaid order with no reference yet waits on the shopper: no button", () => {
    expect(orderNextStep(order({ status: "payment_pending", payment_status: "none" }), idle)).toBeNull();
  });

  test("confirmed and not sent: send it to the courier", () => {
    expect(orderNextStep(order({ status: "confirmed" }), idle)).toBe("send");
  });

  test("a send under way: sending, and stuck past three minutes: retry", () => {
    const o = order({ status: "confirmed", courier_dispatch_pending: true });
    expect(orderNextStep(o, idle)).toBe("sending");
    expect(orderNextStep(order({ status: "confirmed" }), { sending: true, stuck: false })).toBe("sending");
    expect(orderNextStep(o, { sending: true, stuck: true })).toBe("retry");
  });

  test("sent, or cancelled: nothing to do here", () => {
    expect(orderNextStep(order({ status: "confirmed", sent_to_courier: true }), idle)).toBeNull();
    expect(orderNextStep(order({ status: "cancelled" }), idle)).toBeNull();
  });

  test("a line whose product is gone: edited on the order page first", () => {
    expect(orderNextStep(order({ status: "pending", has_unavailable_products: true }), idle)).toBeNull();
  });
});
