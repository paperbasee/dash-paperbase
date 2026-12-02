import type { LineItemEdit } from "@/components/orders/order-line-product-card";
import { orderLineEditKey, type EditableOrderItem } from "@/lib/orders/editable-order-item";
import { orderEditAddressPatch } from "@/lib/orders/shipping-address-parts";

/** The open order's edit form (the Orders page, edited in place since 2026-12-02). */
export type OrderEditForm = {
  shipping_name: string;
  phone: string;
  email: string;
  village: string;
  thana: string;
  district: string;
  shipping_zone_public_id: string;
  shipping_method_public_id: string;
};

export type OrderEditRefusal = "no_lines" | "zone" | "thana" | "district";

/**
 * What a Save sends (`PATCH admin/orders/<id>/`), or why it cannot: an order keeps at least one
 * line and a delivery zone, and a changed address needs its thana and district. Only a changed
 * address is sent, so a products-only save keeps what the storefront stored. Lines kept carry
 * their id; new lines their product; lines taken out are sent with `remove`.
 */
export function orderEditPayload({
  form,
  initialForm,
  lines,
  edits,
  savedLineIds,
}: {
  form: OrderEditForm;
  /** The form as editing started. */
  initialForm: OrderEditForm | null;
  lines: EditableOrderItem[];
  /** A line's size, colour and quantity as edited, by `orderLineEditKey`. */
  edits: Record<string, LineItemEdit>;
  /** The order's lines as saved, to tell which were taken out. */
  savedLineIds: string[];
}): { refusal: OrderEditRefusal } | { payload: Record<string, unknown> } {
  if (lines.length === 0) return { refusal: "no_lines" };
  if (!form.shipping_zone_public_id.trim()) return { refusal: "zone" };
  const address = orderEditAddressPatch(form, initialForm);
  if (address.error) return { refusal: address.error };

  const kept = new Set(lines.map((line) => line.public_id).filter(Boolean));
  return {
    payload: {
      shipping_name: form.shipping_name,
      phone: form.phone,
      email: form.email,
      ...(address.patch ?? {}),
      shipping_zone_public_id: form.shipping_zone_public_id,
      shipping_method_public_id: form.shipping_method_public_id || null,
      items: [
        ...lines.map((line) => {
          const edit = edits[orderLineEditKey(line)];
          const variant_public_id = edit?.variant_public_id ?? line.variant_public_id ?? null;
          const quantity = edit?.quantity ?? line.quantity;
          return line.public_id
            ? { public_id: line.public_id, variant_public_id, quantity }
            : { product_public_id: line.product_public_id, variant_public_id, quantity };
        }),
        ...savedLineIds.filter((id) => !kept.has(id)).map((id) => ({ public_id: id, remove: true })),
      ],
    },
  };
}
