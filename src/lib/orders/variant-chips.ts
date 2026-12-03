import type { ProductVariant } from "@/types";

/**
 * A product's variants as the order editors offer them (owner, 2026-12-03: "the variant selection in edit order"),
 * the shop's product page in the dashboard: one row per option (Color, Size), each value a chip. A chip picks the
 * variant nearest the one picked -- the same other values where one exists, else the most of them, in stock first --
 * so a line always holds a whole variant. Switched-off variants are not offered.
 */

export type VariantChip = {
  value: string;
  /** The variant this chip picks. */
  variantId: string;
  state: "picked" | "available" | "soldOut";
};

export type VariantChipGroup = { attribute: string; values: VariantChip[] };

function optionsOf(variant: ProductVariant): Map<string, string> {
  return new Map((variant.options ?? []).map((option) => [option.attribute, option.value]));
}

/** The variant with `attribute` = `value` that keeps the most of `picked`'s other values; in stock first; listed order. */
function nearest(
  variants: readonly ProductVariant[],
  picked: Map<string, string> | null,
  attribute: string,
  value: string,
): ProductVariant {
  const candidates = variants.filter((variant) => optionsOf(variant).get(attribute) === value);
  const score = (variant: ProductVariant) => {
    const options = optionsOf(variant);
    let same = 0;
    picked?.forEach((pickedValue, name) => {
      if (name !== attribute && options.get(name) === pickedValue) same += 1;
    });
    return same * 2 + (variant.available_quantity > 0 ? 1 : 0);
  };
  return candidates.reduce((best, variant) => (score(variant) > score(best) ? variant : best));
}

export function variantChips(
  allVariants: readonly ProductVariant[],
  pickedId: string | null,
): { groups: VariantChipGroup[]; picked: ProductVariant | null } {
  const variants = allVariants.filter((variant) => variant.is_active);
  const picked = variants.find((variant) => variant.public_id === pickedId) ?? null;
  const pickedOptions = picked ? optionsOf(picked) : null;

  const values = new Map<string, string[]>();
  for (const variant of variants) {
    for (const option of variant.options ?? []) {
      const known = values.get(option.attribute) ?? [];
      if (!known.includes(option.value)) known.push(option.value);
      values.set(option.attribute, known);
    }
  }

  const groups = [...values].map(([attribute, attributeValues]) => ({
    attribute,
    values: attributeValues.map((value): VariantChip => {
      const variant = nearest(variants, pickedOptions, attribute, value);
      const state = pickedOptions?.get(attribute) === value
        ? "picked"
        : variant.available_quantity > 0
          ? "available"
          : "soldOut";
      return { value, variantId: state === "picked" && picked ? picked.public_id : variant.public_id, state };
    }),
  }));
  return { groups, picked };
}
