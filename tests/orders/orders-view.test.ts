import { describe, expect, it } from "vitest";
import { classicPathFor, ordersViewFrom, splitPathFor } from "@/lib/orders/orders-view";

// The Orders page in two views (owner, 2026-12-04): Classic, the old list with the order's own page, and Split.
describe("ordersViewFrom", () => {
  it("is Classic only when the cookie says so", () => {
    expect(ordersViewFrom("classic")).toBe("classic");
  });

  it("is Split without a cookie or with anything else in it", () => {
    for (const value of [undefined, null, "", "split", "Classic", "table"]) {
      expect(ordersViewFrom(value)).toBe("split");
    }
  });
});

describe("classicPathFor (Classic opens an order on its own page)", () => {
  it("sends an open order to the order's own page", () => {
    expect(classicPathFor("ord_abc", null)).toBe("/orders/ord_abc");
  });

  it("sends the new order form to the Add order page, an abandoned checkout with it", () => {
    expect(classicPathFor("new", null)).toBe("/orders/new");
    expect(classicPathFor("new", "42")).toBe("/orders/new?abandoned=42");
  });

  it("keeps the list when no order is open", () => {
    expect(classicPathFor(null, null)).toBeNull();
    expect(classicPathFor("", "42")).toBeNull();
  });

  it("escapes what goes into the address", () => {
    expect(classicPathFor("a/b", null)).toBe("/orders/a%2Fb");
    expect(classicPathFor("new", "4&x=1")).toBe("/orders/new?abandoned=4%26x%3D1");
  });
});

describe("splitPathFor (Split opens an order on the Orders page)", () => {
  it("opens the order on the right side", () => {
    expect(splitPathFor("ord_abc")).toBe("/orders?order=ord_abc");
  });

  it("escapes what goes into the address", () => {
    expect(splitPathFor("a&b")).toBe("/orders?order=a%26b");
  });
});
