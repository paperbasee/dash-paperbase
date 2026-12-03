/**
 * The open order on the right of the Orders page (owner, 2026-12-02: the split view): its header with
 * the pickers and the one next step, and its cards, with an order the new API sends and one an older
 * API sends (no step times, no customer numbers).
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
vi.mock("@/components/navigation/DeferredNavLink", () => ({
  DeferredNavLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/orders/OrderInvoiceButton", () => ({ OrderInvoiceButton: () => <button>invoice</button> }));

import { OrderView, OrderViewEmpty, type OrderViewFraud } from "@/app/[locale]/(dashboard)/orders/_components/order-view/OrderView";
import type { OrderActions } from "@/app/[locale]/(dashboard)/orders/_components/useOrderActions";
import { orderDetailQueryKey } from "@/lib/query-keys";
import type { Order, OrderActivityLine } from "@/types";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";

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

const actions: OrderActions = {
  busyFor: () => null,
  isSending: () => false,
  isStuck: () => false,
  changeStatus: vi.fn(),
  changeFlag: vi.fn(),
  sendToCourier: vi.fn(),
  retryDispatch: vi.fn(),
  verifyPayment: vi.fn(),
  invalidate: vi.fn(),
};

const fraud = (more: Partial<OrderViewFraud> = {}): OrderViewFraud => ({
  canFraudCheck: true,
  canRunFraudCheck: true,
  keyTrouble: null,
  stateFor: () => ({ kind: "idle" }),
  openReport: () => {},
  ...more,
});

/** The open order; `whole` is the order the API sent for it (put in the cache), `row` the list's. */
function view(
  { whole, row, canEdit = true, fraudAccess }: { whole?: Order; row?: Order; canEdit?: boolean; fraudAccess?: Partial<OrderViewFraud> },
  locale: "en" | "bn" = "en",
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (whole) client.setQueryData(orderDetailQueryKey(whole.public_id), whole);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
        <OrderView
          publicId={(whole ?? row)!.public_id}
          listOrder={row}
          canEdit={canEdit}
          actions={actions}
          fraud={fraud(fraudAccess)}
          onNoteSaved={() => {}}
          onSaved={() => {}}
          onEditingChange={() => {}}
          onClose={() => {}}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** The Order progress card's markup: from its title to the Courier card's. */
function progressCard(html: string): string {
  const start = html.indexOf(`>${en.orderView.progress}<`);
  return html.slice(start, html.indexOf(`>${en.pages.orderDetailCourier}<`, start));
}

/** A timeline line (api 1.227.0 `activity`), by Rahim unless said. */
function line(
  kind: OrderActivityLine["kind"],
  at: string,
  detail: Record<string, unknown>,
  actor: OrderActivityLine["actor"] = { kind: "staff", name: "Rahim" },
): OrderActivityLine {
  return { kind, at, actor, detail, rebuilt: false };
}

const customer = {
  public_id: "cus_1",
  name: "Rahim Uddin",
  phone: "01712345678",
  total_orders: 2,
  total_spent: "3790.00",
  is_repeat_customer: true,
};

describe("the open order's header", () => {
  test("a pending order: its number, its Action, and Confirm order", () => {
    const html = view({ whole: order() });
    expect(html).toContain("Order #1058");
    expect(html).toContain(">Confirm order<");
    expect(html).toContain(en.pages.ordersListStatusForOrderAria.replace("{orderNumber}", "1058"));
  });

  test("a bKash or Nagad payment sent: Verify and Reject", () => {
    const html = view({ whole: order({ status: "payment_pending", payment_status: "submitted", payment_provider: "bKash", transaction_id: "BKX7Q2M9TD" }) });
    expect(html).toContain(`>${en.pages.orderDetailVerifyPayment}<`);
    expect(html).toContain(`>${en.pages.orderDetailRejectPayment}<`);
    expect(html).toContain("BKX7Q2M9TD");
    expect(html).not.toContain(en.orderView.cashOnDelivery);
  });

  test("Edit order is here, once the whole order came (the order's own page is gone)", () => {
    const html = view({ whole: order() });
    expect(html).toMatch(new RegExp(`<button[^>]*>.*?${en.pages.orderDetailEditOrder}<`));
    expect(html).not.toContain('href="/orders/ord_1"');
    // The list's row alone has no products to edit yet.
    expect(view({ row: order({ items: undefined }) })).not.toContain(en.pages.orderDetailEditOrder);
  });

  test("the note is written in place under its heading, no pop-up", () => {
    const html = view({ whole: order({ merchant_note: "After 5 PM" }) });
    expect(html).toMatch(/<textarea[^>]*>After 5 PM<\/textarea>/);
    expect(html).toContain(`>${en.orderNote.save}<`);
    // Read only without orders.edit.
    const read = view({ whole: order({ merchant_note: "After 5 PM" }), canEdit: false });
    expect(read).not.toContain("<textarea");
    expect(read).toContain(">After 5 PM<");
  });

  test("an order the team made from an abandoned checkout says so under its number", () => {
    expect(view({ whole: order({ from_abandoned_checkout: true }) })).toContain(">Abandoned checkout<");
    expect(view({ whole: order() })).not.toContain("Abandoned checkout");
  });

  test("a cancelled order says it cannot change", () => {
    expect(view({ whole: order({ status: "cancelled" }) })).toContain(en.pages.orderDetailOrderCancelledHint);
  });

  test("confirmed, not sent: Send to Courier", () => {
    expect(view({ whole: order({ status: "confirmed" }) })).toContain(`${en.pages.ordersSendToCourier}<`);
  });

  test("a member without orders.edit reads only: pickers off, no next step, no Edit order", () => {
    const html = view({ whole: order(), canEdit: false });
    expect(html).not.toContain(">Confirm order<");
    expect(html).not.toContain(en.pages.orderDetailEditOrder);
    expect((html.match(/<select[^>]*disabled/g) ?? []).length).toBe(2);
  });
});

describe("the open order's cards", () => {
  test("the whole order from the new API: progress with times, and what the customer bought here", () => {
    const html = view({
      whole: order({
        status: "confirmed",
        sent_to_courier: true,
        courier_provider: "steadfast",
        courier_consignment_id: "SF-88213490",
        delivery_status: "in_transit",
        confirmed_at: "2026-12-02T09:10:00Z",
        dispatched_at: "2026-12-02T09:11:00Z",
        customer,
        activity: [
          line("courier", "2026-12-02T09:11:00Z", { from: "not_dispatched", to: "in_transit", provider: "steadfast", consignment: "SF-88213490" }),
          line("status", "2026-12-02T09:10:00Z", { from: "pending", to: "confirmed" }, { kind: "autopilot", name: "" }),
          line("placed", "2026-12-02T08:58:00Z", { from: "shop" }, { kind: "customer", name: "" }),
        ],
      }),
    });
    expect(html).toContain(en.orderView.progress);
    // Only what happened, newest first: no step still to come.
    const progress = progressCard(html);
    const order_ = ["Sent to Steadfast", ">Confirmed<", ">Order placed<"].map((text) => progress.indexOf(text));
    expect(order_.every((at) => at > 0)).toBe(true);
    expect([...order_].sort((a, b) => a - b)).toEqual(order_);
    expect(progress).toContain("Rahim");
    expect(progress).toContain("Autopilot");
    expect(progress).toContain("from the shop");
    expect(progress).not.toContain(">Delivered<");
    expect(html).toContain("Bought here: 2 orders · ৳3,790");
    expect(html).toContain(">Repeated<");
    expect(html).toContain('href="tel:01712345678"');
    expect(html).toContain("/customers/cus_1");
    expect(html).toContain("SF-88213490");
    expect(html).toContain(en.orderView.cashOnDelivery);
  });

  test("an order with no timeline yet (an older API): the card waits, no bought-here line", () => {
    const html = view({ whole: order({ status: "confirmed", customer: { public_id: "cus_1", name: "R", phone: "0" } }) });
    const progress = progressCard(html);
    expect(progress).toContain("animate-pulse");
    expect(progress).not.toContain(">Confirmed<");
    expect(html).not.toContain("Bought here");
    expect(html).toContain(en.orderView.notSent);
  });

  test("the last 10 lines, then Show all", () => {
    const activity = Array.from({ length: 12 }, (_, i) =>
      line("note", `2026-12-02T${String(20 - i).padStart(2, "0")}:00:00Z`, { action: "changed" }),
    );
    const html = view({ whole: order({ activity }) });
    expect(html.match(/>Note changed</g)?.length).toBe(10);
    expect(html).toContain(">Show all (12)<");
  });

  test("a link to an order not on this page still opens it (no list row)", () => {
    const html = view({ whole: order({ public_id: "ord_9", order_number: "999" }) });
    expect(html).toContain("Order #999");
  });

  test("while the whole order loads, the list's row fills the header and the products wait", () => {
    const html = view({ row: order({ items: undefined, items_count: 2 }) });
    expect(html).toContain("Order #1058");
    expect(html).toContain("(2)");
    expect(html).toContain("animate-pulse");
  });

  test("the fraud check: the kept colour opens today's report", () => {
    const html = view({ whole: order({ fraud_risk: "caution", fraud_success_ratio: 68, fraud_total_parcels: 22, fraud_report: true }) });
    expect(html).toContain(en.fraudCheck.riskCaution);
    expect(html).toContain(`>${en.orderView.seeReport}<`);
    expect(html).toContain(`>${en.fraudCheck.checkAgain}<`);
  });

  test("not checked: today's Check button, or the Premium lock", () => {
    expect(view({ whole: order() })).toContain(`>${en.fraudCheck.button}<`);
    expect(view({ whole: order(), fraudAccess: { canFraudCheck: false } })).toContain(`>${en.fraudCheck.premiumButton}<`);
  });

  test("no fraud card for a member who can neither check nor read a kept report", () => {
    const html = view({ whole: order(), fraudAccess: { canRunFraudCheck: false } });
    expect(html).not.toContain(`>${en.fraudCheck.title}<`);
  });

  test("reads in Bangla", () => {
    const html = view({ whole: order() }, "bn");
    expect(html).toContain("অর্ডার #1058");
    expect(html).toContain(bn.orderView.confirmOrder);
  });
});

describe("on a phone, one column in the owner's order (2026-12-03)", () => {
  /** The opening tag of the card a title heads. */
  const cardOf = (html: string, title: string) => {
    const start = html.lastIndexOf("<section", html.indexOf(`>${title}<`));
    return html.slice(start, html.indexOf(">", start));
  };

  test("Products, Customer, Fraud check, Bill, Note, Order progress, then Courier", () => {
    const html = view({ whole: order() });
    const titles = [
      en.orderView.products,
      en.pages.orderDetailCustomerTitle,
      en.fraudCheck.title,
      en.orderView.bill,
      en.orderNote.title,
      en.orderView.progress,
      en.pages.orderDetailCourier,
    ];
    titles.forEach((title, place) => expect(cardOf(html, title), title).toContain(`@max-3xl:order-${place + 1}`));
  });

  test("wide, the right column reads Customer, Fraud check, Order progress, then Courier (owner, 2026-12-03)", () => {
    const html = view({ whole: order() });
    const at = (title: string) => html.indexOf(`>${title}<`);
    const right = [en.pages.orderDetailCustomerTitle, en.fraudCheck.title, en.orderView.progress, en.pages.orderDetailCourier];
    right.forEach((title) => expect(at(title), title).toBeGreaterThan(-1));
    expect(right.map(at)).toEqual([...right.map(at)].sort((a, b) => a - b));
  });

  test("the two columns open into that one list only there; the wide layout is as it was", () => {
    const html = view({ whole: order() });
    expect(html.match(/flex min-w-0 flex-col gap-4 @max-3xl:contents/g)).toHaveLength(2);
    expect(html).toContain("@3xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]");
  });
});

describe("the payment on the open order (owner, 2026-12-03: in the wallet's own colour)", () => {
  const paid = (fields: Partial<Order>) =>
    order({ status: "confirmed", payment_provider: "bkash", transaction_id: "TESTTRX", payer_number: "01884957605", ...fields });
  const chip = (html: string, tone: string, label: string) =>
    new RegExp(`class="[^"]*${tone}[^"]*">${label}<`).test(html);

  test("bKash, verified: its colour, its logo and a green Verified; no Paid with row", () => {
    const html = view({ whole: paid({ payment_status: "verified" }) });
    expect(html).toContain('data-wallet="bkash"');
    expect(html).toContain('alt="bKash"');
    expect(chip(html, "bg-emerald-50", en.pages.orderPaymentStatusVerified)).toBe(true);
    expect(html).toContain("TESTTRX");
    expect(html).toContain("01884957605");
    expect(html).not.toContain("Paid with");
  });

  test("Nagad, submitted: its colour and logo, Submitted in the list's sky blue", () => {
    const html = view({ whole: paid({ payment_provider: "nagad", payment_status: "submitted" }) });
    expect(html).toContain('data-wallet="nagad"');
    expect(html).toContain('alt="Nagad"');
    expect(chip(html, "bg-sky-50", en.pages.orderPaymentStatusSubmitted)).toBe(true);
  });

  test("failed: a red Failed, the wallet's colour kept", () => {
    const html = view({ whole: paid({ payment_status: "failed" }) });
    expect(html).toContain('data-wallet="bkash"');
    expect(chip(html, "bg-rose-50", en.pages.orderPaymentStatusFailed)).toBe(true);
  });

  test("the wallet in another case is still known", () => {
    expect(view({ whole: paid({ payment_provider: "bKash", payment_status: "verified" }) })).toContain('data-wallet="bkash"');
  });

  test("no reference, no payer, no status: the logo alone, no empty rows or chip", () => {
    const html = view({ whole: paid({ payment_status: "none", transaction_id: "", payer_number: "" }) });
    expect(html).toContain('data-wallet="bkash"');
    expect(html).not.toContain(`>${en.pages.orderDetailTransactionIdLabel}<`);
    expect(html).not.toContain(`>${en.pages.orderDetailPayerNumberLabel}<`);
    expect(html).not.toContain(`>${en.pages.orderPaymentStatusNone}<`);
  });

  test("a payment that never said which wallet keeps the grey box and its Payment row", () => {
    const html = view({ whole: paid({ payment_provider: "", payment_status: "submitted", transaction_id: "X1" }) });
    expect(html).not.toContain("data-wallet");
    expect(html).toContain(`>${en.pages.filtersPaymentStatus}<`);
    expect(html).toContain("X1");
  });

  test("cash on delivery is unchanged", () => {
    const html = view({ whole: order() });
    expect(html).not.toContain("data-wallet");
    expect(html).toContain(en.orderView.cashOnDelivery);
  });

  test("reads in Bangla", () => {
    const html = view({ whole: paid({ payment_status: "verified" }) }, "bn");
    expect(chip(html, "bg-emerald-50", bn.pages.orderPaymentStatusVerified)).toBe(true);
  });
});

describe("no order open", () => {
  test("the right side says to pick one, in both languages", () => {
    const say = (locale: "en" | "bn") =>
      renderToStaticMarkup(
        <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
          <OrderViewEmpty />
        </NextIntlClientProvider>,
      );
    expect(say("en")).toContain("Select an order to see its details");
    expect(say("bn")).toContain(bn.orderView.pickTitle);
  });
});
