import type { AbandonedCheckout } from "@/types";

/**
 * What the new order form starts from when an abandoned checkout is converted
 * (owner, 2026-09-27): the shopper's details as they typed them, and their
 * basket. The merchant checks both on the phone before saving, and picks the
 * delivery area -- a checkout that stopped short has none on record. A line
 * is charged today's price, never the basket's (the owner, 2026-12-03: "the
 * price is derived from the product"), so it carries none of its own.
 */
export function orderFromAbandoned(row: AbandonedCheckout) {
  return {
    form: {
      shipping_name: row.name,
      phone: row.phone,
      email: row.email,
      village: row.shipping_address,
      thana: row.thana,
      district: row.district,
    },
    // A line whose product has since gone has nothing to order.
    items: row.items
      .filter((item) => item.product_public_id)
      .map((item) => ({
        product_public_id: item.product_public_id,
        product_name: item.name,
        product_image: null as string | null,
        variant_public_id: item.variant_public_id,
        quantity: item.quantity,
        product_price: null as string | null,
      })),
  };
}
