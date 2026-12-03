/**
 * The open order's timeline (owner, 2026-12-03): only what happened, newest first, each line what, when, who and a
 * short detail. The lines come from the API (api 1.227.0, `activity`); an older order's are rebuilt there from the
 * times it kept, with nobody named.
 */
import { createTranslator } from "next-intl";
import { describe, expect, test } from "vitest";

import { describeOrderActivity, type ActivityWords } from "@/lib/orders/order-activity";
import type { OrderActivityLine } from "@/types";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";

function words(locale: "en" | "bn" = "en"): ActivityWords {
  const messages = locale === "en" ? en : bn;
  const t = createTranslator({ locale, messages, namespace: "orderView" });
  const tFraud = createTranslator({ locale, messages, namespace: "fraudCheck" });
  return {
    t: (key, values) => t(key as never, values as never),
    money: (amount) => `৳${Number(amount).toLocaleString("en")}`,
    wallet: (provider) => (provider === "bkash" ? "bKash" : "Nagad"),
    flag: (flag) => (flag === "call_later" ? "Call Later" : flag),
    risk: (risk) => (risk === "safe" ? tFraud("riskSafe") : null),
    parcels: (count, ratio) => tFraud("riskParcels", { count, ratio }),
  };
}

const RAHIM = { kind: "staff", name: "Rahim" } as const;

function line(kind: OrderActivityLine["kind"], detail: Record<string, unknown> = {}, more: Partial<OrderActivityLine> = {}): OrderActivityLine {
  return { kind, at: "2026-12-03T09:00:00Z", actor: RAHIM, detail, rebuilt: false, ...more };
}

const one = (l: OrderActivityLine, locale: "en" | "bn" = "en") => describeOrderActivity([l], words(locale))[0];

describe("each line says what happened", () => {
  test("placed from the shop, or added by the team", () => {
    const shop = one(line("placed", { from: "shop" }, { actor: { kind: "customer", name: "" } }));
    expect([shop.title, shop.who]).toEqual(["Order placed", "from the shop"]);
    const team = one(line("placed", { from: "team" }));
    expect([team.title, team.who]).toEqual(["Order added", "Rahim"]);
  });

  test("a status change; a cancel is red", () => {
    expect(one(line("status", { from: "pending", to: "confirmed" })).title).toBe("Confirmed");
    const cancelled = one(line("status", { from: "confirmed", to: "cancelled" }));
    expect([cancelled.title, cancelled.bad]).toEqual(["Cancelled", true]);
    expect(one(line("status", { from: "confirmed", to: "pending" })).title).toBe("Set back to Pending");
  });

  test("a payment: sent with its wallet by the customer, verified, rejected in red", () => {
    const sent = one(line("payment", { to: "submitted", provider: "bkash" }, { actor: { kind: "customer", name: "" } }));
    expect([sent.title, sent.who]).toEqual(["Payment sent with bKash", "the customer"]);
    expect(one(line("payment", { to: "verified" })).title).toBe("Payment verified");
    expect(one(line("payment", { to: "failed" })).bad).toBe(true);
  });

  test("products changed: each line's change", () => {
    const row = one(line("items", {
      changes: [
        { product: "Kids Polo Shirt", variant: "", quantity: [1, 2] },
        { product: "Kurta", variant: "Size: L", variant_from: "Size: M" },
        { product: "Shawl", variant: "", quantity: [0, 2] },
        { product: "Cap", variant: "Red", quantity: [1, 0] },
        { product: "Mug", variant: "", price: ["500.00", "450.00"] },
      ],
    }));
    expect(row.title).toBe("Products changed");
    expect(row.details).toEqual([
      "Kids Polo Shirt: qty 1 → 2",
      "Kurta: Size: M → Size: L",
      "Shawl: added, qty 2",
      "Cap (Red): removed",
      "Mug: price ৳500 → ৳450",
    ]);
  });

  test("the customer's details, the delivery charge, the note, the flag", () => {
    expect(one(line("customer", { fields: ["phone", "shipping_address"] })).details).toEqual(["phone, address"]);
    expect(one(line("shipping", { from: "60.00", to: "120.00" })).details).toEqual(["৳60 → ৳120"]);
    expect(one(line("note", { action: "added" })).title).toBe("Note added");
    expect(one(line("note", {}, { rebuilt: true })).title).toBe("Note written");
    expect(one(line("flag", { from: "", to: "call_later" })).title).toBe("Flagged: Call Later");
    expect(one(line("flag", { from: "call_later", to: "" })).title).toBe("Flag removed");
  });

  test("the fraud check, by Paperbase: its colour and parcels, nobody named", () => {
    const row = one(line("fraud", { risk: "safe", ratio: 100, parcels: 2 }, { actor: { kind: "system", name: "" } }));
    expect([row.title, row.who, row.details]).toEqual(["Fraud check: Good buyer", null, ["2 parcels, 100% delivered"]]);
  });

  test("the courier: sent by who asked, then its own steps by name; returned is red", () => {
    const sent = one(line("courier", { from: "not_dispatched", to: "in_transit", provider: "steadfast", consignment: "CN1" }));
    expect([sent.title, sent.who, sent.details]).toEqual(["Sent to Steadfast", "Rahim", ["Consignment CN1"]]);
    const delivered = one(line("courier", { from: "in_transit", to: "delivered" }, { actor: { kind: "courier", name: "Steadfast" } }));
    expect([delivered.title, delivered.who]).toEqual(["Delivered", "Steadfast"]);
    expect(one(line("courier", { from: "in_transit", to: "cancelled" })).bad).toBe(true);
    const auto = one(line("status", { to: "confirmed" }, { actor: { kind: "autopilot", name: "" } }));
    expect(auto.who).toBe("Autopilot");
  });

  test("a line rebuilt for an older order names nobody", () => {
    const row = one(line("courier", { to: "in_transit", provider: "steadfast", consignment: "CN1" }, { actor: null, rebuilt: true }));
    expect([row.title, row.who]).toEqual(["Sent to Steadfast", null]);
  });

  test("reads in Bangla", () => {
    expect(one(line("status", { to: "confirmed" }), "bn").title).toBe(bn.orderView.confirmed);
    expect(one(line("note", { action: "added" }), "bn").title).toBe(bn.orderView.actNoteAdded);
  });
});

test("every timeline word is in both languages", () => {
  const keys = Object.keys(en.orderView).filter((key) => key.startsWith("act"));
  expect(keys.length).toBeGreaterThan(30);
  for (const key of keys) expect(bn.orderView).toHaveProperty(key);
});
