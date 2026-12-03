/**
 * Picking a size or colour in the order editors as the shop's product page does (owner, 2026-12-03): one row per
 * option, each value a chip; a chip picks the variant nearest the one picked; sold-out values greyed; the picked
 * variant's stock said. A product without variants has no chips (no "Default").
 */
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, test } from "vitest";

import { VariantChips } from "@/components/orders/VariantChips";
import { variantChips } from "@/lib/orders/variant-chips";
import type { ProductVariant } from "@/types";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";

function variant(id: string, color: string, size: string, stock: number, is_active = true): ProductVariant {
  return {
    public_id: id,
    product_public_id: "p1",
    sku: id,
    price_override: null,
    price_note: null,
    available_quantity: stock,
    is_active,
    attribute_value_public_ids: [`c-${color}`, `s-${size}`],
    option_labels: [`Color: ${color}`, `Size: ${size}`],
    options: [
      { attribute: "Color", value: color, value_public_id: `c-${color}` },
      { attribute: "Size", value: size, value_public_id: `s-${size}` },
    ],
    created_at: "",
    updated_at: "",
  };
}

// White comes in S and M; Navy in M only, and it is sold out; an old Red, switched off.
const VARIANTS = [
  variant("w-s", "White", "S", 4),
  variant("w-m", "White", "M", 2),
  variant("n-m", "Navy", "M", 0),
  variant("r-s", "Red", "S", 9, false),
];

const groups = (picked: string | null) =>
  variantChips(VARIANTS, picked).groups.map((group) => [
    group.attribute,
    group.values.map((one) => `${one.value}:${one.state}:${one.variantId}`),
  ]);

describe("the chips", () => {
  test("one row per option, its values in order, switched-off variants left out", () => {
    expect(groups("w-m")).toEqual([
      ["Color", ["White:picked:w-m", "Navy:soldOut:n-m"]],
      ["Size", ["S:available:w-s", "M:picked:w-m"]],
    ]);
  });

  test("a value picks the variant nearest the one picked", () => {
    // From White S, Navy has only M: the chip picks Navy M.
    expect(groups("w-s")[0]).toEqual(["Color", ["White:picked:w-s", "Navy:soldOut:n-m"]]);
  });

  test("nothing picked yet: each value picks its first variant in stock", () => {
    expect(groups(null)).toEqual([
      ["Color", ["White:available:w-s", "Navy:soldOut:n-m"]],
      ["Size", ["S:available:w-s", "M:available:w-m"]],
    ]);
    expect(variantChips(VARIANTS, null).picked).toBeNull();
  });

  test("a product without variants has no chips", () => {
    expect(variantChips([], null).groups).toEqual([]);
  });
});

function render(picked: string | null, locale: "en" | "bn" = "en") {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn} timeZone="Asia/Dhaka">
      <VariantChips variants={VARIANTS} pickedId={picked} loading={false} onPick={() => {}} />
    </NextIntlClientProvider>,
  );
}

describe("the chip rows", () => {
  test("the picked values checked, a sold-out one not offered, the stock left said", () => {
    const html = render("w-m");
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>White</);
    expect(html).toMatch(/role="radio" aria-checked="false" disabled=""[^>]*>Navy</);
    expect(html).toContain("2 left");
  });

  test("nothing picked yet asks for one", () => {
    expect(render(null)).toContain(en.orderView.variantPick);
  });

  test("reads in Bangla", () => {
    expect(render("w-m", "bn")).toContain(bn.orderView.variantSoldOut);
  });
});
