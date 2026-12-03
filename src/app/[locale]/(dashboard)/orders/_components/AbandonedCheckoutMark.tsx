"use client";

import { ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * The team made this order from an abandoned checkout (owner, 2026-12-03): the same small mark on its
 * card in the list and on the open order.
 */
export function AbandonedCheckoutMark() {
  const t = useTranslations("orderView");
  return (
    <span
      className="inline-flex h-5 items-center gap-1 rounded-ui bg-fuchsia-50 px-1.5 text-[11px] font-medium whitespace-nowrap text-fuchsia-800 dark:bg-fuchsia-500/15 dark:text-fuchsia-300"
      title={t("fromAbandonedTitle")}
    >
      <ShoppingCart className="size-3 shrink-0" aria-hidden />
      {t("fromAbandoned")}
    </span>
  );
}
