/**
 * The Shipping page as delivery areas (owner, 2026-12-03: "make the shipping page more easy"): each area with its
 * options and their prices; an option is one price (with "free from ৳X" if wanted) or, priced any other way, bands.
 */
import { describe, expect, test } from "vitest";

import { optionForm, optionPayload, optionPrice } from "@/lib/shipping/area-options";
import type { ShippingAreaOption } from "@/types";

const option = (more: Partial<ShippingAreaOption> = {}): ShippingAreaOption => ({
  method_public_id: "m1",
  name: "Standard",
  is_active: true,
  price: "60.00",
  free_from: null,
  bands: [{ min: null, max: null, price: "60.00" }],
  ...more,
});
const BANDS = [
  { min: null, max: "500.00", price: "100.00" },
  { min: "500.00", max: null, price: "50.00" },
];

describe("how an option's price reads", () => {
  test("one price, free from an amount, or its bands", () => {
    expect(optionPrice(option())).toEqual({ kind: "price", price: "60.00", freeFrom: null });
    expect(optionPrice(option({ price: "120.00", free_from: "2000.00" }))).toEqual({
      kind: "price",
      price: "120.00",
      freeFrom: "2000.00",
    });
    expect(optionPrice(option({ price: null, bands: BANDS }))).toEqual({ kind: "bands", bands: BANDS });
  });
});

describe("the option form", () => {
  test("a new option starts as one empty price", () => {
    expect(optionForm()).toEqual({ name: "", mode: "price", price: "", freeFrom: "", bands: [{ min: "", max: "", price: "" }] });
  });

  test("an option opens in the shape it has", () => {
    expect(optionForm(option({ free_from: "2000.00" }))).toMatchObject({
      name: "Standard",
      mode: "price",
      price: "60.00",
      freeFrom: "2000.00",
    });
    expect(optionForm(option({ price: null, bands: BANDS }))).toMatchObject({
      mode: "bands",
      bands: [
        { min: "", max: "500.00", price: "100.00" },
        { min: "500.00", max: "", price: "50.00" },
      ],
    });
  });

  test("one price, with free from or without", () => {
    expect(optionPayload({ ...optionForm(), name: " Bike ", price: "40" })).toEqual({
      body: { name: "Bike", price: "40", free_from: null },
    });
    expect(optionPayload({ ...optionForm(), name: "Bike", price: "40", freeFrom: "1500" })).toEqual({
      body: { name: "Bike", price: "40", free_from: "1500" },
    });
  });

  test("bands, open at either end", () => {
    const form = { ...optionForm(option({ price: null, bands: BANDS })), name: "Express" };
    expect(optionPayload(form)).toEqual({
      body: {
        name: "Express",
        bands: [
          { min: null, max: "500.00", price: "100.00" },
          { min: "500.00", max: null, price: "50.00" },
        ],
      },
    });
  });

  test("what is refused before it is sent", () => {
    expect(optionPayload({ ...optionForm(), name: "", price: "40" })).toEqual({ problem: "name" });
    expect(optionPayload({ ...optionForm(), name: "Bike", price: "" })).toEqual({ problem: "price" });
    expect(optionPayload({ ...optionForm(), name: "Bike", price: "-1" })).toEqual({ problem: "price" });
    expect(optionPayload({ ...optionForm(), name: "Bike", price: "40", freeFrom: "0" })).toEqual({ problem: "freeFrom" });
    const upsideDown = { ...optionForm(), name: "Bike", mode: "bands" as const, bands: [{ min: "500", max: "100", price: "40" }] };
    expect(optionPayload(upsideDown)).toEqual({ problem: "band" });
  });
});
