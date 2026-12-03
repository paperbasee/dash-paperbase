"use client";

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { deliveryAreas, deliveryChoice } from "@/lib/orders/delivery-picker";
import type { PricingPreviewDisplay } from "@/lib/orders/order-pricing-preview";
import { numberTextClass } from "@/lib/number-font";
import { cn } from "@/lib/utils";
import type { OrderPricingPreview, ShippingZone } from "@/types";

import { SHIPPING_SETTINGS_HREF } from "@/app/[locale]/(dashboard)/settings/sections/shipping/shippingHref";

/**
 * The delivery area and option of an order being made or edited (owner, 2026-12-03), as the shop's checkout asks
 * them: the areas as buttons, then the chosen area's options with their prices (`lib/orders/delivery-picker.ts`).
 */
export function DeliveryPicker({
  zones,
  zoneId,
  display,
  preview,
  currencySymbol,
  onPickArea,
  onPickOption,
}: {
  zones: readonly ShippingZone[];
  zoneId: string;
  display: PricingPreviewDisplay;
  preview: OrderPricingPreview | null;
  currencySymbol: string;
  onPickArea: (zonePublicId: string) => void;
  onPickOption: (methodPublicId: string) => void;
}) {
  const t = useTranslations("orderView");
  const numClass = numberTextClass(useLocale());
  const areas = deliveryAreas(zones, zoneId);
  const choice = deliveryChoice(display, preview);
  const settings = (
    <Link href={SHIPPING_SETTINGS_HREF} className="font-medium text-foreground underline underline-offset-2">
      {t("deliverySettings")}
    </Link>
  );

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
          {t("deliveryArea")}
          <span className="ml-0.5 text-destructive">*</span>
        </p>
        {areas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("deliveryNoAreas")} {settings}
          </p>
        ) : (
          <div role="radiogroup" aria-label={t("deliveryArea")} className="flex flex-wrap gap-2">
            {areas.map((area) => {
              const picked = area.public_id === zoneId;
              return (
                <button
                  key={area.public_id}
                  type="button"
                  role="radio"
                  aria-checked={picked}
                  onClick={() => onPickArea(area.public_id)}
                  className={cn(
                    "rounded-ui border px-3 py-1.5 text-sm transition-colors",
                    picked
                      ? "border-foreground bg-foreground text-background"
                      : "border-border text-foreground hover:bg-accent",
                  )}
                >
                  {area.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {areas.length > 0 ? (
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("deliveryOption")}</p>
          {choice.kind === "options" ? (
            <div role="radiogroup" aria-label={t("deliveryOption")} className="space-y-1.5">
              {choice.options.map((option) => (
                <button
                  key={option.methodPublicId}
                  type="button"
                  role="radio"
                  aria-checked={option.picked}
                  onClick={() => onPickOption(option.methodPublicId)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-ui border px-3 py-2 text-left text-sm transition-colors",
                    option.picked ? "border-foreground bg-accent/60" : "border-border hover:bg-accent",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-full border",
                        option.picked ? "border-foreground bg-foreground text-background" : "border-border",
                      )}
                    >
                      {option.picked ? <Check className="size-2.5" strokeWidth={3} /> : null}
                    </span>
                    <span className="truncate text-foreground">{option.name}</span>
                  </span>
                  <span className={cn("shrink-0 font-medium text-foreground", numClass)}>
                    {Number(option.price) > 0
                      ? `${currencySymbol}${Number(option.price).toLocaleString()}`
                      : t("deliveryFree")}
                  </span>
                </button>
              ))}
            </div>
          ) : choice.kind === "loading" ? (
            <div className="h-9 animate-pulse rounded-ui bg-muted/70" aria-busy />
          ) : choice.kind === "noPrice" ? (
            <p className="text-sm text-muted-foreground">
              {t("deliveryNoPrice")} {settings}
            </p>
          ) : choice.kind === "pickArea" ? (
            <p className="text-sm text-muted-foreground">{t("deliveryPickArea")}</p>
          ) : choice.kind === "addProduct" ? (
            <p className="text-sm text-muted-foreground">{t("deliveryAddProduct")}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
