import type { ShippingAreaBand, ShippingAreaOption } from "@/types";

/**
 * An area's delivery option on the Shipping page (owner, 2026-12-03): one price -- with "free from ৳X" when wanted --
 * or, priced any other way (an older rate, a weight rate), its bands, written as bands (api 1.228.0
 * admin/shipping-areas/).
 */

export type OptionPrice =
  | { kind: "price"; price: string; freeFrom: string | null }
  | { kind: "bands"; bands: ShippingAreaBand[] };

export function optionPrice(option: ShippingAreaOption): OptionPrice {
  return option.price != null
    ? { kind: "price", price: option.price, freeFrom: option.free_from }
    : { kind: "bands", bands: option.bands };
}

export type OptionFormBand = { min: string; max: string; price: string };

export type OptionForm = {
  name: string;
  mode: "price" | "bands";
  price: string;
  freeFrom: string;
  bands: OptionFormBand[];
};

/** The form for `option`, in the shape it has; a new option starts as one empty price. */
export function optionForm(option?: ShippingAreaOption): OptionForm {
  if (!option) return { name: "", mode: "price", price: "", freeFrom: "", bands: [{ min: "", max: "", price: "" }] };
  return {
    name: option.name,
    mode: option.price != null ? "price" : "bands",
    price: option.price ?? "",
    freeFrom: option.free_from ?? "",
    bands: option.bands.map((band) => ({ min: band.min ?? "", max: band.max ?? "", price: band.price })),
  };
}

export type OptionPayload = {
  name: string;
  price?: string;
  free_from?: string | null;
  bands?: { min: string | null; max: string | null; price: string }[];
};

const isAmount = (raw: string) => raw.trim() !== "" && Number.isFinite(Number(raw)) && Number(raw) >= 0;

/** What the form sends, or the first thing to fix. */
export function optionPayload(
  form: OptionForm,
): { body: OptionPayload } | { problem: "name" | "price" | "freeFrom" | "band" } {
  const name = form.name.trim();
  if (!name) return { problem: "name" };
  if (form.mode === "price") {
    if (!isAmount(form.price)) return { problem: "price" };
    const freeFrom = form.freeFrom.trim();
    if (freeFrom && !(isAmount(freeFrom) && Number(freeFrom) > 0)) return { problem: "freeFrom" };
    return { body: { name, price: form.price.trim(), free_from: freeFrom || null } };
  }
  const bands = [];
  for (const band of form.bands) {
    const min = band.min.trim();
    const max = band.max.trim();
    if (!isAmount(band.price) || (min && !isAmount(min)) || (max && !isAmount(max))) return { problem: "band" };
    if (min && max && Number(min) > Number(max)) return { problem: "band" };
    bands.push({ min: min || null, max: max || null, price: band.price.trim() });
  }
  if (bands.length === 0) return { problem: "band" };
  return { body: { name, bands } };
}
