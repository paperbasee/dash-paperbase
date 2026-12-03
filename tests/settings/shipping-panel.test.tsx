/**
 * The Shipping page as delivery areas (owner, 2026-12-03): each area with its name, delivery time, default and
 * on/off, and its options with their prices right in it.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/context/BrandingContext", () => ({ useBranding: () => ({ currencySymbol: "৳" }) }));
vi.mock("@/context/ConfirmDialogContext", () => ({ useConfirm: () => async () => false }));
vi.mock("@/components/navigation/DeferredNavLink", () => ({
  DeferredNavLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import ShippingPanel from "@/app/[locale]/(dashboard)/settings/sections/shipping/ShippingPanel";
import { shippingAreasQueryKey } from "@/lib/query-keys";
import type { ShippingArea } from "@/types";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";

const AREAS: ShippingArea[] = [
  {
    public_id: "z_in",
    name: "Inside Dhaka",
    delivery_time: "1-2",
    is_default: true,
    is_active: true,
    options: [
      { method_public_id: "m_std", name: "Standard", is_active: true, price: "60.00", free_from: null,
        bands: [{ min: null, max: null, price: "60.00" }] },
      { method_public_id: "m_exp", name: "Express", is_active: false, price: "120.00", free_from: "2000.00",
        bands: [{ min: null, max: "2000.00", price: "120.00" }, { min: "2000.00", max: null, price: "0.00" }] },
    ],
  },
  {
    public_id: "z_out",
    name: "Outside Dhaka",
    delivery_time: "",
    is_default: false,
    is_active: false,
    options: [
      { method_public_id: "m_std", name: "Standard", is_active: true, price: null, free_from: null,
        bands: [{ min: null, max: "500.00", price: "100.00" }, { min: "500.00", max: null, price: "50.00" }] },
    ],
  },
  { public_id: "z_new", name: "Chattogram", delivery_time: "", is_default: false, is_active: true, options: [] },
];

function render(locale: "en" | "bn" = "en") {
  const client = new QueryClient();
  client.setQueryData(shippingAreasQueryKey, AREAS);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
        <ShippingPanel />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("the Shipping page", () => {
  test("each area with its delivery time, default and on/off", () => {
    const html = render();
    expect(html).toContain(">Inside Dhaka<");
    expect(html).toContain("1-2 days");
    expect(html).toContain(`>${en.pages.shippingZoneDefaultBadge}<`);
    expect(html).toContain(`>${en.pages.shippingAreaOff}<`);
    expect(html).toContain(`>${en.pages.shippingAreaSwitchOn}<`);
  });

  test("an area switched off moves to the bottom", () => {
    const html = render();
    const at = (name: string) => html.indexOf(`>${name}<`);
    expect(at("Inside Dhaka")).toBeLessThan(at("Chattogram"));
    expect(at("Chattogram")).toBeLessThan(at("Outside Dhaka"));
  });

  test("each option's price in words: one price, free from, or its bands", () => {
    const html = render();
    expect(html).toContain("৳60");
    expect(html).toContain("৳120 · free from ৳2,000");
    expect(html).toContain("৳100 up to ৳500 · ৳50 from ৳500");
    expect(html).toMatch(/role="switch" aria-checked="false"[^>]*aria-label="Offer Express in Inside Dhaka"/);
  });

  test("an area with no option says delivery there is free, and every area can take one", () => {
    const html = render();
    expect(html).toContain(en.pages.shippingAreaNoOptions);
    expect(html.match(new RegExp(`>${en.pages.shippingAddOption}<`, "g"))?.length).toBe(3);
  });

  test("reads in Bangla", () => {
    const html = render("bn");
    expect(html).toContain(bn.pages.shippingAreasTitle);
    expect(html).toContain("1-2 দিন");
  });
});
