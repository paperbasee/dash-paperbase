/**
 * What the open order's Save sends (owner, 2026-12-02: orders are edited in place on the Orders
 * page, the order's own page is gone), and when it refuses.
 */
import { describe, expect, test } from "vitest";

import type { EditableOrderItem } from "@/lib/orders/editable-order-item";
import { orderEditPayload, type OrderEditForm } from "@/lib/orders/order-edit-payload";

const form: OrderEditForm = {
  shipping_name: "Rahim Uddin",
  phone: "01712345678",
  email: "",
  village: "House 12",
  thana: "Gazipur Sadar",
  district: "Gazipur",
  shipping_zone_public_id: "zone_1",
  shipping_method_public_id: "",
};

function line(fields: Partial<EditableOrderItem>): EditableOrderItem {
  return {
    key: fields.public_id ?? "new-1",
    public_id: null,
    product_public_id: "prd_1",
    product_name: "Cotton Panjabi",
    product_image: null,
    variant_public_id: null,
    quantity: 1,
    unit_price: "1450",
    isNew: false,
    ...fields,
  };
}

describe("an order edit's Save", () => {
  test("refuses an order with no lines, or no delivery zone", () => {
    expect(orderEditPayload({ form, initialForm: form, lines: [], edits: {}, savedLineIds: [] })).toEqual({
      refusal: "no_lines",
    });
    const noZone = { ...form, shipping_zone_public_id: "  " };
    expect(
      orderEditPayload({ form: noZone, initialForm: form, lines: [line({ public_id: "itm_1" })], edits: {}, savedLineIds: ["itm_1"] }),
    ).toEqual({ refusal: "zone" });
  });

  test("a changed address needs its thana and district", () => {
    const changed = { ...form, village: "Road 3", thana: "" };
    expect(
      orderEditPayload({ form: changed, initialForm: form, lines: [line({ public_id: "itm_1" })], edits: {}, savedLineIds: ["itm_1"] }),
    ).toEqual({ refusal: "thana" });
  });

  test("an unchanged address is not sent; kept, new and removed lines are", () => {
    const result = orderEditPayload({
      form,
      initialForm: form,
      lines: [line({ public_id: "itm_1", key: "itm_1" }), line({ key: "new-9", product_public_id: "prd_2" })],
      edits: { itm_1: { variant_public_id: "var_L", quantity: 3, unit_price: "1450" } },
      savedLineIds: ["itm_1", "itm_2"],
    });
    expect("payload" in result).toBe(true);
    const payload = (result as { payload: Record<string, unknown> }).payload;
    expect(payload).not.toHaveProperty("shipping_address");
    expect(payload.shipping_method_public_id).toBeNull();
    expect(payload.items).toEqual([
      { public_id: "itm_1", variant_public_id: "var_L", quantity: 3 },
      { product_public_id: "prd_2", variant_public_id: null, quantity: 1 },
      { public_id: "itm_2", remove: true },
    ]);
  });

  test("a changed address is sent whole, with its district", () => {
    const changed = { ...form, village: "Road 3" };
    const result = orderEditPayload({
      form: changed,
      initialForm: form,
      lines: [line({ public_id: "itm_1", key: "itm_1" })],
      edits: {},
      savedLineIds: ["itm_1"],
    }) as { payload: Record<string, unknown> };
    expect(result.payload.district).toBe("Gazipur");
    expect(String(result.payload.shipping_address)).toContain("Road 3");
  });
});
