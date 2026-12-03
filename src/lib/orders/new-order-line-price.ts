/**
 * The price a new order's line is charged, shown as text, never typed (the owner, 2026-12-03: "the
 * price is derived from the product and it must not be editable here"). The API's own rule
 * (`unit_price_for_line`): the picked size or colour's own price, else the product's. The totals
 * preview's price stands in when the form knows neither -- an abandoned checkout's line, whose
 * product came without its price. Null while nothing is known yet.
 */
export function newOrderLinePrice({
  variantPrice,
  productPrice,
  previewUnit,
}: {
  /** The picked size or colour's `effective_price`. */
  variantPrice?: string | null;
  /** The product's price, from the product search. */
  productPrice?: string | null;
  /** The line's `unit_price` in the totals preview. */
  previewUnit?: string | number | null;
}): string | null {
  for (const price of [variantPrice, productPrice, previewUnit]) {
    if (price != null && String(price).trim() !== "") return String(price);
  }
  return null;
}
