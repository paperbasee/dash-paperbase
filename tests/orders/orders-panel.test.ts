/**
 * The Orders page's right side lives in the address (owner, 2026-12-03: Add order opens there, not on
 * its own page): `?order=<public id>` for an open order, `?order=new` for the new order form, with
 * `&abandoned=<id>` when the form starts from an abandoned checkout.
 */
import { describe, expect, it } from "vitest";

import { OPEN_NEW } from "@/lib/open-from-address";
import { newOrderHref, withOrdersPanel } from "@/lib/orders/orders-panel";

const query = (text: string) => new URLSearchParams(text);
const asObject = (text: string) => Object.fromEntries(new URLSearchParams(text));

describe("withOrdersPanel", () => {
  it("opens the form over the filters and the page, which stay", () => {
    expect(asObject(withOrdersPanel(query("status=pending&page=2&order=ord_1"), OPEN_NEW))).toEqual({
      status: "pending",
      page: "2",
      order: "new",
    });
  });

  it("starts the form from an abandoned checkout", () => {
    expect(asObject(withOrdersPanel(query(""), OPEN_NEW, "7"))).toEqual({ order: "new", abandoned: "7" });
  });

  it("drops the abandoned checkout when an order opens instead", () => {
    expect(asObject(withOrdersPanel(query("order=new&abandoned=5&status=pending"), "ord_9"))).toEqual({
      status: "pending",
      order: "ord_9",
    });
  });

  it("clears the right side, form and abandoned checkout both", () => {
    expect(withOrdersPanel(query("order=new&abandoned=5"), null)).toBe("");
    expect(asObject(withOrdersPanel(query("search=rahim&order=ord_1"), null))).toEqual({ search: "rahim" });
  });

  it("never sends an abandoned checkout with an order", () => {
    expect(asObject(withOrdersPanel(query(""), "ord_2", "5"))).toEqual({ order: "ord_2" });
  });
});

describe("newOrderHref", () => {
  it("is the Orders page with the form open", () => {
    expect(newOrderHref()).toBe("/orders?order=new");
  });

  it("carries the abandoned checkout the form starts from", () => {
    expect(newOrderHref(12)).toBe("/orders?order=new&abandoned=12");
    expect(newOrderHref("12")).toBe("/orders?order=new&abandoned=12");
  });
});
