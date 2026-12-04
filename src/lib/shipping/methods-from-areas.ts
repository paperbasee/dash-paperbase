import type { ShippingArea } from "@/types";

export type ShippingMethodChoice = { public_id: string; name: string };

/**
 * The delivery methods the Classic order pages list (owner, 2026-12-04: the old order list and pages kept beside
 * the split view), read from the delivery areas (`admin/shipping-areas/`) rather than the old methods list, so the
 * API's `admin/shipping-methods/` can go. Each method once, in the areas' order; one switched off in every area
 * is left out.
 */
export function methodsFromAreas(areas: ShippingArea[]): ShippingMethodChoice[] {
  const named = new Map<string, string>();
  const active = new Set<string>();
  for (const area of areas) {
    for (const option of area.options) {
      if (!named.has(option.method_public_id)) named.set(option.method_public_id, option.name);
      if (option.is_active) active.add(option.method_public_id);
    }
  }
  return [...named]
    .filter(([publicId]) => active.has(publicId))
    .map(([public_id, name]) => ({ public_id, name }));
}
