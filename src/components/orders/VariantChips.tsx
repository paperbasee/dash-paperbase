"use client";

import { useLocale, useTranslations } from "next-intl";

import { numberTextClass } from "@/lib/number-font";
import { variantChips } from "@/lib/orders/variant-chips";
import { cn } from "@/lib/utils";
import type { ProductVariant } from "@/types";

/**
 * A line's size, colour and so on as chips, one row per option (`lib/orders/variant-chips.ts`): the picked values
 * checked, a sold-out value not offered, the picked variant's stock left said. Nothing for a product without variants.
 */
export function VariantChips({
  variants,
  pickedId,
  loading,
  onPick,
}: {
  variants: readonly ProductVariant[];
  pickedId: string | null;
  loading: boolean;
  onPick: (variantPublicId: string) => void;
}) {
  const t = useTranslations("orderView");
  const tCommon = useTranslations("common");
  const numClass = numberTextClass(useLocale());

  if (loading) return <p className="w-full text-xs text-muted-foreground">{tCommon("loading")}</p>;
  const { groups, picked } = variantChips(variants, pickedId);
  if (groups.length === 0) return null;

  return (
    // Full width: the line card stacks its parts centred, and a narrower block sat in the middle (owner, 2026-12-03).
    <div className="w-full min-w-0 space-y-2">
      {groups.map((group) => (
        <div key={group.attribute}>
          <p className="mb-1 text-xs text-muted-foreground">{group.attribute}</p>
          <div role="radiogroup" aria-label={group.attribute} className="flex flex-wrap gap-1.5">
            {group.values.map((chip) => (
              <button
                key={chip.value}
                type="button"
                role="radio"
                aria-checked={chip.state === "picked"}
                disabled={chip.state === "soldOut"}
                title={chip.state === "soldOut" ? t("variantSoldOut") : undefined}
                onClick={() => onPick(chip.variantId)}
                className={cn(
                  "rounded-ui border px-2.5 py-1 text-xs transition-colors",
                  chip.state === "picked" && "border-foreground bg-foreground text-background",
                  chip.state === "available" && "border-border text-foreground hover:bg-accent",
                  chip.state === "soldOut" && "cursor-not-allowed border-dashed border-border text-muted-foreground line-through",
                )}
              >
                {chip.value}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className={cn("text-xs", picked ? "text-muted-foreground" : "text-destructive", numClass)}>
        {picked
          ? picked.available_quantity > 0
            ? t("variantLeft", { count: picked.available_quantity })
            : t("variantSoldOut")
          : t("variantPick")}
      </p>
    </div>
  );
}
