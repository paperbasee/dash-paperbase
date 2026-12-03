import { describe, expect, it } from "vitest";

import { orderFromAbandoned } from "@/lib/orders/order-from-abandoned";
import type { AbandonedCheckout } from "@/types";

const row: AbandonedCheckout = {
  id: 7,
  cart_public_id: "crt_1",
  account_public_id: null,
  name: "Rahim",
  phone: "01712345678",
  email: "",
  shipping_address: "House 12, Road 4",
  thana: "Mirpur",
  district: "Dhaka",
  items: [
    { name: "Panjabi", variant: "PJ-XL", product_public_id: "prd_1", variant_public_id: "var_1", quantity: 2, unit_price: "1200.00" },
    { name: "Gone", variant: "", product_public_id: "", variant_public_id: null, quantity: 1, unit_price: "10.00" },
  ],
  item_count: 3,
  value: "2410.00",
  created_at: "2026-09-27T08:00:00Z",
  updated_at: "2026-09-27T08:00:00Z",
};

describe("converting an abandoned checkout", () => {
  it("starts from what the shopper typed", () => {
    const { form } = orderFromAbandoned(row);
    expect(form).toMatchObject({ shipping_name: "Rahim", phone: "01712345678", district: "Dhaka" });
    expect(form.thana).toBe("Mirpur");
    expect(form.village).toBe("House 12, Road 4");
  });

  it("leaves the thana empty for a shopper who left before typing it, never a piece of their street", () => {
    const { form } = orderFromAbandoned({ ...row, thana: "" });
    expect(form.thana).toBe("");
    expect(form.village).toBe("House 12, Road 4");
  });

  // Priced at today's prices: a line's price comes from the shop, never from the basket (the owner,
  // 2026-12-03: "the price is derived from the product").
  it("starts from their basket, with no price of its own", () => {
    const { items } = orderFromAbandoned(row);
    expect(items).toEqual([
      {
        product_public_id: "prd_1",
        product_name: "Panjabi",
        product_image: null,
        variant_public_id: "var_1",
        quantity: 2,
        product_price: null,
      },
    ]);
  });
});
