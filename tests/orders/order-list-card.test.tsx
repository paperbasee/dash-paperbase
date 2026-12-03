/**
 * One order in the Orders page's list (owner, 2026-12-02: the split view): its number, how long ago,
 * the customer, the total and the Action colour, and small marks only when they matter.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/context/BrandingContext", () => ({ useBranding: () => ({ currencySymbol: "৳" }) }));

import { OrderListCard } from "@/app/[locale]/(dashboard)/orders/_components/OrderListCard";
import type { Order } from "@/types";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";

function render(node: ReactNode, locale: "en" | "bn" = "en") {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
      {node}
    </NextIntlClientProvider>,
  );
}

function order(fields: Partial<Order> = {}): Order {
  return {
    public_id: "ord_1",
    order_number: "1058",
    email: "",
    status: "pending",
    payment_status: "none",
    subtotal_before_discount: "2100.00",
    discount_total: "0.00",
    subtotal_after_discount: "2100.00",
    shipping_cost: "120.00",
    total: "2220.00",
    shipping_name: "Rahim Uddin",
    shipping_address: "",
    phone: "01712345678",
    district: "Gazipur",
    delivery_status: "not_dispatched",
    delivery_status_updated_at: null,
    last_tracking_message: "",
    created_at: "2026-12-02T08:58:00Z",
    updated_at: "2026-12-02T08:58:00Z",
    ...fields,
  };
}

const card = (o: Order, more: Partial<Parameters<typeof OrderListCard>[0]> = {}, locale: "en" | "bn" = "en") =>
  render(
    <OrderListCard
      order={o}
      open={false}
      selected={false}
      selectDisabled={false}
      showFraud
      showAutopilot={false}
      onOpen={() => {}}
      onPrefetch={() => {}}
      onToggleSelect={() => {}}
      {...more}
    />,
    locale,
  );

describe("an order card", () => {
  test("its number, the customer, the total and the Action", () => {
    const html = card(order());
    expect(html).toContain("Order #1058");
    expect(html).toContain(">Rahim Uddin<");
    expect(html).toContain("৳2,220");
    expect(html).toContain(">Pending<");
    expect(html).toContain('aria-label="Open order 1058"');
    expect(html).toContain('type="checkbox"');
  });

  test("no marks when nothing needs saying", () => {
    const html = card(order());
    expect(html).not.toContain("Note");
    expect(html).not.toContain("Autopilot");
    expect(html).not.toContain("Be careful");
  });

  test("the fraud colour, the flag, the note and the delivery once sent", () => {
    const html = card(
      order({
        fraud_risk: "caution",
        fraud_success_ratio: 68,
        fraud_total_parcels: 22,
        flag: "call_later",
        merchant_note: "After 5 PM",
        delivery_status: "in_transit",
        sent_to_courier: true,
      }),
    );
    expect(html).toContain("Be careful");
    expect(html).toContain(" 68%");
    expect(html).toContain(en.pages.orderFlagCallLater);
    expect(html).toContain('title="After 5 PM"');
    expect(html).toContain(">Note<");
  });

  test("no fraud colour on a plan without the fraud check", () => {
    const html = card(order({ fraud_risk: "risky", fraud_success_ratio: 30, fraud_total_parcels: 9 }), { showFraud: false });
    expect(html).not.toContain(en.fraudCheck.riskRisky);
  });

  test("Autopilot's mark for the owner only", () => {
    const o = order({ dispatched_by_autopilot: true, status: "confirmed" });
    expect(card(o, { showAutopilot: true })).toContain(">Autopilot<");
    expect(card(o, { showAutopilot: false })).not.toContain(">Autopilot<");
  });

  test("an order the team made from an abandoned checkout says so; any other does not", () => {
    expect(card(order({ from_abandoned_checkout: true }))).toContain(">Abandoned checkout<");
    expect(card(order({ from_abandoned_checkout: true }), {}, "bn")).toContain(">অসমাপ্ত চেকআউট<");
    expect(card(order({ from_abandoned_checkout: false }))).not.toContain("Abandoned checkout");
    expect(card(order())).not.toContain("Abandoned checkout");
  });

  test("the open card is marked, and a click on it closes it", () => {
    const html = card(order(), { open: true });
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('aria-label="Close order 1058"');
  });

  /** The card's own classes (the Autopilot badge inside it is violet too). */
  const cardClass = (html: string) => html.match(/<li data-order-card="[^"]*" class="([^"]*)"/)?.[1] ?? "";

  test("an order nobody opened is light blue, the whole card (owner, 2026-12-03: like Facebook), no dot", () => {
    const html = card(order({ is_new: true }));
    expect(cardClass(html)).toContain("bg-blue-50");
    expect(html).not.toContain("rounded-full bg-[#2563EB]");
    expect(html).not.toContain("text-[#185FA5]");
  });

  test("one Autopilot sent is light violet for the owner, light blue for anyone else", () => {
    const o = order({ is_new: true, dispatched_by_autopilot: true, status: "confirmed" });
    expect(cardClass(card(o, { showAutopilot: true }))).toContain("bg-violet-50");
    expect(cardClass(card(o, { showAutopilot: true }))).not.toContain("bg-blue-50");
    expect(cardClass(card(o, { showAutopilot: false }))).toContain("bg-blue-50");
  });

  test("an order already opened is plain", () => {
    const plain = cardClass(card(order({ is_new: false })));
    expect(plain).toContain("bg-card");
    expect(plain).not.toContain("bg-blue-50");
    expect(plain).not.toContain("bg-violet-50");
  });

  test("a line whose product is gone says so", () => {
    expect(card(order({ unavailable_products_count: 1 }))).toContain("Product data corrupted.");
    expect(card(order())).not.toContain("data corrupted");
  });

  test("reads in Bangla", () => {
    expect(card(order(), {}, "bn")).toContain("অর্ডার #1058");
  });
});
