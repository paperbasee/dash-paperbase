import type { OrderPricingPreview, ShippingZone } from "@/types";

import type { PricingPreviewDisplay } from "./order-pricing-preview";

/**
 * The order editors' delivery picker (owner, 2026-12-03: "simplify the zone and delivery selection"): the delivery
 * areas as buttons, then the options the chosen area offers with their prices -- the shop's own checkout, in the
 * dashboard. Picking an area clears the option, so the cheapest is priced and shown picked; picking an option keeps it.
 */

/** The areas offered: the active ones, and the order's own even if it was switched off since. */
export function deliveryAreas(zones: readonly ShippingZone[], chosen: string): ShippingZone[] {
  return zones.filter((zone) => zone.is_active || zone.public_id === chosen);
}

export type DeliveryOptionRow = { methodPublicId: string; name: string; price: string; picked: boolean };

/** What the options part shows. */
export type DeliveryChoice =
  /** No product yet: nothing to price. */
  | { kind: "addProduct" }
  /** No area picked yet. */
  | { kind: "pickArea" }
  /** The prices are on their way. */
  | { kind: "loading" }
  /** The order cannot be priced yet (the bill says why). */
  | { kind: "paused" }
  /** The area has no price: delivery there is free. */
  | { kind: "noPrice" }
  | { kind: "options"; options: DeliveryOptionRow[] };

export function deliveryChoice(display: PricingPreviewDisplay, preview: OrderPricingPreview | null): DeliveryChoice {
  switch (display) {
    case "empty":
      return { kind: "addProduct" };
    case "chooseZone":
      return { kind: "pickArea" };
    case "calculating":
      return { kind: "loading" };
    case "unavailable":
      return { kind: "paused" };
    case "totals": {
      const options = preview?.delivery_options ?? [];
      if (options.length === 0) return { kind: "noPrice" };
      return {
        kind: "options",
        options: options.map((option) => ({
          methodPublicId: option.method_public_id,
          name: option.name,
          price: option.price,
          picked: option.method_public_id === preview?.shipping_method_public_id,
        })),
      };
    }
  }
}

/** The form's change when an area is picked: the option is cleared, so the area's cheapest is priced. */
export function pickArea(zonePublicId: string): { shipping_zone_public_id: string; shipping_method_public_id: string } {
  return { shipping_zone_public_id: zonePublicId, shipping_method_public_id: "" };
}
