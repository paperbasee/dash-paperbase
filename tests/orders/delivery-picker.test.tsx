/**
 * The order editors' delivery picker (owner, 2026-12-03: "simplify the zone and delivery selection in edit order"):
 * the areas as buttons, then the chosen area's options with their prices, the shop's own checkout in the dashboard.
 * Picking an area clears the option, so the cheapest is priced and shows picked.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { DeliveryPicker } from "@/components/orders/DeliveryPicker";
import { deliveryAreas, deliveryChoice, pickArea } from "@/lib/orders/delivery-picker";
import type { OrderPricingPreview, ShippingZone } from "@/types";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";

const zone = (public_id: string, name: string, is_active = true): ShippingZone => ({
  public_id,
  name,
  is_active,
  created_at: "",
  updated_at: "",
});
const ZONES = [zone("z_in", "Inside Dhaka"), zone("z_out", "Outside Dhaka"), zone("z_old", "Old area", false)];

const preview = (more: Partial<OrderPricingPreview> = {}): OrderPricingPreview => ({
  subtotal_before_discount: "300.00",
  discount_total: "0.00",
  subtotal_after_discount: "300.00",
  shipping_cost: "120.00",
  total: "420.00",
  delivery_options: [
    { method_public_id: "m_std", name: "Standard", price: "120.00" },
    { method_public_id: "m_exp", name: "Express", price: "210.00" },
  ],
  shipping_method_public_id: "m_std",
  ...more,
});

describe("what the picker offers", () => {
  test("the active areas, and the order's own even if switched off since", () => {
    expect(deliveryAreas(ZONES, "z_in").map((z) => z.name)).toEqual(["Inside Dhaka", "Outside Dhaka"]);
    expect(deliveryAreas(ZONES, "z_old").map((z) => z.name)).toEqual(["Inside Dhaka", "Outside Dhaka", "Old area"]);
  });

  test("the area's options with their prices, the priced one picked", () => {
    expect(deliveryChoice("totals", preview())).toEqual({
      kind: "options",
      options: [
        { methodPublicId: "m_std", name: "Standard", price: "120.00", picked: true },
        { methodPublicId: "m_exp", name: "Express", price: "210.00", picked: false },
      ],
    });
  });

  test("an area with no price, no area, no product, on the way, paused", () => {
    expect(deliveryChoice("totals", preview({ delivery_options: [] })).kind).toBe("noPrice");
    expect(deliveryChoice("chooseZone", null).kind).toBe("pickArea");
    expect(deliveryChoice("empty", null).kind).toBe("addProduct");
    expect(deliveryChoice("calculating", null).kind).toBe("loading");
    expect(deliveryChoice("unavailable", null).kind).toBe("paused");
  });

  test("picking an area clears the option, so the cheapest is priced", () => {
    expect(pickArea("z_out")).toEqual({ shipping_zone_public_id: "z_out", shipping_method_public_id: "" });
  });
});

function render(props: Partial<Parameters<typeof DeliveryPicker>[0]> = {}, locale: "en" | "bn" = "en") {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
      <DeliveryPicker
        zones={ZONES}
        zoneId="z_out"
        display="totals"
        preview={preview()}
        currencySymbol="৳"
        onPickArea={() => {}}
        onPickOption={() => {}}
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

describe("the picker", () => {
  test("the areas as buttons, the chosen one checked", () => {
    const html = render();
    expect(html).toContain(en.orderView.deliveryArea);
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>Outside Dhaka</);
    expect(html).toMatch(/role="radio" aria-checked="false"[^>]*>Inside Dhaka</);
    expect(html).not.toContain("Old area");
  });

  test("the options with their prices, the priced one checked, free said so", () => {
    const html = render({ preview: preview({ delivery_options: [
      { method_public_id: "m_std", name: "Standard", price: "0.00" },
      { method_public_id: "m_exp", name: "Express", price: "210.00" },
    ] }) });
    expect(html).toContain(en.orderView.deliveryOption);
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>.*Standard.*Free/);
    expect(html).toMatch(/role="radio" aria-checked="false"[^>]*>.*Express.*৳210/);
  });

  test("an area with no price says delivery there is free and links to the Shipping page", () => {
    const html = render({ preview: preview({ delivery_options: [] }) });
    expect(html).toContain(en.orderView.deliveryNoPrice);
    expect(html).toContain('href="/settings?tab=shipping"');
  });

  test("a shop with no area yet is told where to set them", () => {
    const html = render({ zones: [], zoneId: "", display: "chooseZone", preview: null });
    expect(html).toContain(en.orderView.deliveryNoAreas);
    expect(html).toContain('href="/settings?tab=shipping"');
  });

  test("reads in Bangla", () => {
    const html = render({}, "bn");
    expect(html).toContain(bn.orderView.deliveryArea);
    expect(html).toContain(bn.orderView.deliveryOption);
  });
});
