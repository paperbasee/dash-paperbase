/**
 * The new order form on the right of the Orders page (owner, 2026-12-03: Add order opens where an
 * open order shows, not on its own page): its title and hint, Cancel and Create order, and the two
 * cards, in both languages.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/context/BrandingContext", () => ({ useBranding: () => ({ currencySymbol: "৳" }) }));
// The delivery picker links to Settings > Shipping.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { NewOrderForm } from "@/app/[locale]/(dashboard)/orders/_components/new-order/NewOrderForm";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";

function form(locale: "en" | "bn" = "en") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
        <NewOrderForm abandonedId={null} onCreated={() => {}} onCancel={() => {}} onDirtyChange={() => {}} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("NewOrderForm", () => {
  test("has the title, Cancel, Create order and both cards", () => {
    const html = form();
    expect(html).toContain(`>${en.pages.orderNewTitle}<`);
    expect(html).toContain(`>${en.common.cancel}<`);
    expect(html).toContain(en.pages.orderNewCreateOrder);
    expect(html).toContain(en.pages.orderNewOrderDetailsTitle);
    expect(html).toContain(en.pages.orderNewItemsTitle);
  });

  test("Create order waits for a product", () => {
    const submit = form().match(/<button[^>]*type="submit"[^>]*>/g) ?? [];
    expect(submit).toHaveLength(1);
    expect(submit[0]).toContain('form="new-order-form"');
    expect(submit[0]).toContain('disabled=""');
  });

  test("on a phone, × closes it like an open order", () => {
    expect(form()).toContain(`aria-label="${en.orderView.close}"`);
  });

  test("speaks Bangla", () => {
    const html = form("bn");
    expect(html).toContain(`>${bn.pages.orderNewTitle}<`);
    expect(html).toContain(bn.pages.orderNewItemsTitle);
  });
});
