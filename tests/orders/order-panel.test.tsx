/**
 * The order panel beside the Orders list (owner, 2026-12-02): its Order tab and its Timeline tab,
 * with an order the new API sends and one an older API sends (no step times, no customer numbers).
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/context/BrandingContext", () => ({ useBranding: () => ({ currencySymbol: "৳" }) }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import { OrderPanelOrderTab } from "@/app/[locale]/(dashboard)/orders/_components/order-panel/OrderPanelOrderTab";
import { OrderPanelTimeline } from "@/app/[locale]/(dashboard)/orders/_components/order-panel/OrderPanelTimeline";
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
    shipping_address: "House 12, Road 3, Chandna, Gazipur Sadar",
    phone: "01712345678",
    district: "Gazipur",
    delivery_status: "not_dispatched",
    delivery_status_updated_at: null,
    last_tracking_message: "",
    created_at: "2026-12-02T08:58:00Z",
    updated_at: "2026-12-02T08:58:00Z",
    items: [],
    ...fields,
  };
}

const tab = (o: Order, locale: "en" | "bn" = "en") =>
  render(<OrderPanelOrderTab order={o} canEdit={false} onNoteSaved={() => {}} />, locale);

describe("the Order tab", () => {
  test("the customer, with a call, and what they bought here", () => {
    const html = tab(
      order({
        customer: {
          public_id: "cus_1",
          name: "Rahim Uddin",
          phone: "01712345678",
          total_orders: 2,
          total_spent: "3790.00",
          is_repeat_customer: true,
        },
      }),
    );
    expect(html).toContain('href="tel:01712345678"');
    expect(html).toContain("2 orders · ৳3,790 spent");
    expect(html).toContain(">Repeated<");
    expect(html).toContain("/customers/cus_1");
  });

  test("a customer with nothing bought yet says so", () => {
    const html = tab(order({ customer: { public_id: "cus_1", name: "", phone: "", total_orders: 0, total_spent: "0.00", is_repeat_customer: false } }));
    expect(html).toContain(en.orderPanel.noPurchases);
    expect(html).not.toContain(">Repeated<");
  });

  test("an order from an older API: no numbers line, nothing invented", () => {
    const html = tab(order({ customer: { public_id: "cus_1", name: "", phone: "" } }));
    expect(html).not.toContain(en.orderPanel.noPurchases);
    expect(html).not.toContain("spent");
  });

  test("an order without a customer record: no See customer", () => {
    expect(tab(order({ customer: null }))).not.toContain(en.orderPanel.seeCustomer);
  });

  test("a bKash payment shows its reference", () => {
    const html = tab(order({ payment_provider: "bKash", transaction_id: "BKX7Q2M9TD", payer_number: "01819552301" }));
    expect(html).toContain("BKX7Q2M9TD");
    expect(html).toContain(en.pages.orderDetailPayerNumberLabel);
  });

  test("a member who may not edit reads the note, without a box to write in", () => {
    const html = tab(order({ merchant_note: "After 5 PM" }));
    expect(html).toContain("After 5 PM");
    expect(html).not.toContain("<textarea");
  });
});

describe("the Timeline tab", () => {
  test("a sent order: who sent it where, with its consignment ID", () => {
    const html = render(
      <OrderPanelTimeline
        order={order({
          status: "confirmed",
          confirmed_at: "2026-12-01T15:15:00Z",
          dispatched_by_autopilot: true,
          sent_to_courier: true,
          courier_provider: "steadfast",
          courier_consignment_id: "172649380",
          dispatched_at: "2026-12-01T15:15:30Z",
          delivery_status: "in_transit",
          delivery_status_updated_at: "2026-12-02T04:40:00Z",
          last_tracking_message: "Parcel picked up from the merchant",
        })}
      />,
    );
    expect(html).toContain(en.orderPanel.tlConfirmedAuto);
    expect(html).toContain("Sent to Steadfast");
    expect(html).toContain("172649380");
    expect(html).toContain("Parcel picked up from the merchant");
    expect(html).toContain("02-12-2026 10:40");
  });

  test("a pending order: the next steps, the first one not yet", () => {
    const html = render(<OrderPanelTimeline order={order()} />);
    expect(html).toContain(en.orderPanel.tlPlaced);
    expect(html).toContain(en.orderPanel.tlNotYet);
    expect(html).toContain(en.orderPanel.tlSentCourier);
  });

  test("reads in Bangla", () => {
    expect(render(<OrderPanelTimeline order={order()} />, "bn")).toContain(bn.orderPanel.tlPlaced);
  });
});

test("every word of the panel has both languages", () => {
  expect(Object.keys(bn.orderPanel).sort()).toEqual(Object.keys(en.orderPanel).sort());
});
