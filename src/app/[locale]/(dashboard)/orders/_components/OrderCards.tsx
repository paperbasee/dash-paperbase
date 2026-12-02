"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { DeliveryStatusBadge } from "@/components/orders/DeliveryStatusBadge";
import { useBranding } from "@/context/BrandingContext";
import { numberTextClass } from "@/lib/number-font";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import type { FraudKeyTrouble } from "./FraudBadge";
import { OrderFraudLabel, OrderStatusLabel } from "./OrderRowParts";

/**
 * The order list on a phone (owner's pick, 2026-12-02): a card per order instead of a table to scroll
 * sideways. A tap opens the order, full screen.
 */
export function OrderCards({
  orders,
  openId,
  onOpen,
  canFraudCheck,
  keyTrouble,
}: {
  orders: Order[];
  openId: string | null;
  onOpen: (order: Order) => void;
  canFraudCheck: boolean;
  keyTrouble: FraudKeyTrouble;
}) {
  const tPanel = useTranslations("orderPanel");
  const locale = useLocale();
  const format = useFormatter();
  const numClass = numberTextClass(locale);
  const { currencySymbol } = useBranding();

  return (
    <ul className="space-y-2 md:hidden">
      {orders.map((order) => (
        <li key={order.public_id}>
          <button
            type="button"
            onClick={() => onOpen(order)}
            aria-label={tPanel("openRow", { orderNumber: order.order_number })}
            className={cn(
              "w-full rounded-card border border-card-border bg-card p-3 text-left transition-colors hover:bg-muted/40",
              order.is_new && "bg-[#EEF5FF] dark:bg-[#0C447C]/20",
              openId === order.public_id && "shadow-[inset_3px_0_0_hsl(var(--accent-blue))]",
            )}
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm text-foreground">
                <span
                  className={cn(
                    "font-semibold",
                    numClass,
                    order.is_new && "text-[#185FA5] dark:text-[#85B7EB]",
                  )}
                >
                  #{order.order_number}
                </span>{" "}
                · {order.shipping_name || "—"}
              </span>
              <span className={cn("shrink-0 text-sm font-medium text-foreground", numClass)}>
                {currencySymbol}
                {Number(order.total).toLocaleString()}
              </span>
            </span>
            <span className="mt-0.5 flex items-center justify-between gap-3">
              <span className={cn("min-w-0 truncate text-xs text-muted-foreground", numClass)}>
                {order.phone || "—"} · {format.relativeTime(new Date(order.created_at), new Date())}
              </span>
              <DeliveryStatusBadge status={order.delivery_status} nowrap />
            </span>
            <span className="mt-2 flex items-center justify-between gap-3">
              <OrderFraudLabel order={order} canFraudCheck={canFraudCheck} keyTrouble={keyTrouble} />
              <OrderStatusLabel order={order} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
