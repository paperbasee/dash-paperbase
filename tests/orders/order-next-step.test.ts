/**
 * The order panel's main button: the one next step this order is waiting for, as the list's row
 * and the order page already allowed it.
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
  test("pending: confirm it and send it in one go", () => {
    expect(orderNextStep(order({ status: "pending" }), idle)).toBe("confirm_send");
  });

  test("confirmed, not sent: send it", () => {
    expect(orderNextStep(order({ status: "confirmed" }), idle)).toBe("send");
  });

  test("a payment the shopper sent: verify it", () => {
    expect(orderNextStep(order({ status: "payment_pending", payment_status: "submitted" }), idle)).toBe("verify");
  });

  test("waiting for the shopper's payment, cancelled, or already sent: nothing to press", () => {
    expect(orderNextStep(order({ status: "payment_pending" }), idle)).toBeNull();
    expect(orderNextStep(order({ status: "cancelled" }), idle)).toBeNull();
    expect(orderNextStep(order({ status: "confirmed", sent_to_courier: true }), idle)).toBeNull();
  });

  test("a send under way, and one stuck past three minutes", () => {
    const pending = order({ status: "confirmed", courier_dispatch_pending: true });
    expect(orderNextStep(pending, idle)).toBe("sending");
    expect(orderNextStep(order({ status: "confirmed" }), { sending: true, stuck: false })).toBe("sending");
    expect(orderNextStep(pending, { sending: false, stuck: true })).toBe("retry");
  });

  test("an order holding a deleted product cannot move until it is edited", () => {
    expect(orderNextStep(order({ status: "pending", has_unavailable_products: true }), idle)).toBeNull();
  });
});
