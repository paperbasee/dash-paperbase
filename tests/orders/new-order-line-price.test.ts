/**
 * A new order's line price is shown, never typed (the owner, 2026-12-03: "the price is derived from
 * the product and it must not be editable here"). The API prices the line as the picked size or
 * colour's own price, else the product's; the form shows the same, and the totals preview's price
 * when it knows no other (an abandoned checkout's line).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { newOrderLinePrice } from "@/lib/orders/new-order-line-price";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("newOrderLinePrice", () => {
  it("is the picked size or colour's own price", () => {
    expect(newOrderLinePrice({ variantPrice: "250.00", productPrice: "200.00", previewUnit: "200.00" })).toBe("250.00");
  });

  it("is the product's price without a size or colour", () => {
    expect(newOrderLinePrice({ variantPrice: null, productPrice: "200.00", previewUnit: null })).toBe("200.00");
  });

  it("is the totals preview's when the product's price is not known", () => {
    expect(newOrderLinePrice({ variantPrice: null, productPrice: null, previewUnit: "180.00" })).toBe("180.00");
  });

  it("is nothing yet when no price is known", () => {
    expect(newOrderLinePrice({ variantPrice: null, productPrice: null, previewUnit: undefined })).toBeNull();
    expect(newOrderLinePrice({ variantPrice: "", productPrice: "", previewUnit: "" })).toBeNull();
  });
});

describe("no dashboard order screen sends a price", () => {
  // What each sends: the new order form's hook (save and totals preview), the order editor's save, and
  // an abandoned checkout's start. (The form only reads the price the preview sends back.)
  it("the new order form and the order editor leave the price to the API", () => {
    for (const file of [
      "src/app/[locale]/(dashboard)/orders/_components/new-order/useNewOrder.ts",
      "src/lib/orders/order-edit-payload.ts",
      "src/lib/orders/order-from-abandoned.ts",
    ]) {
      expect(read(file), file).not.toContain("unit_price");
    }
  });
});
