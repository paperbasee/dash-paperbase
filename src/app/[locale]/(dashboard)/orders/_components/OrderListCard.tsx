"use client";

import { Flag, NotebookPen } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { DeliveryStatusBadge } from "@/components/orders/DeliveryStatusBadge";
import { useBranding } from "@/context/BrandingContext";
import { formatDashboardDateTime } from "@/lib/datetime-display";
import { numberTextClass } from "@/lib/number-font";
import { formatOrderFlagLabel } from "@/lib/orders/order-flags";
import { formatOrderStatusLabel, shownOrderStatus } from "@/lib/orders/order-statuses";
import { ORDER_FLAG_BADGE, ORDER_STATUS_BADGE } from "@/lib/orders/order-tones";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import { FraudMark, isFraudRiskLevel } from "./FraudBadge";

/**
 * One order in the Orders page's list (owner, 2026-12-02: the split view, "this looks clean"): its
 * number and how long ago, the customer, the total and the Action colour, then small marks only when
 * they matter. The whole card opens the order on the right, and closes it when it is already open;
 * the tick box only selects it for the bulk buttons (Confirm & Send, Export CSV).
 */
export function OrderListCard({
  order,
  open,
  selected,
  selectDisabled,
  showFraud,
  showAutopilot,
  onOpen,
  onPrefetch,
  onToggleSelect,
}: {
  order: Order;
  /** This is the order shown on the right: a click on it closes it. */
  open: boolean;
  selected: boolean;
  /** Every matching order is picked (the header's "Select all matching"): the boxes only show it. */
  selectDisabled: boolean;
  /** The shop's plan has the fraud check: the colour it kept is shown. */
  showFraud: boolean;
  /** Only the owner sees which orders Autopilot sent (today's rule on the list). */
  showAutopilot: boolean;
  onOpen: () => void;
  /** The pointer reached the card: the whole order can be fetched before the click. */
  onPrefetch: () => void;
  onToggleSelect: () => void;
}) {
  const t = useTranslations("orderView");
  const tPages = useTranslations("pages");
  const tNote = useTranslations("orderNote");
  const tAutopilot = useTranslations("autopilot");
  const locale = useLocale();
  const format = useFormatter();
  const numClass = numberTextClass(locale);
  const { currencySymbol } = useBranding();

  const isNew = order.is_new === true;
  const byAutopilot = showAutopilot && Boolean(order.dispatched_by_autopilot);
  const shown = shownOrderStatus(order);
  const flag = (order.flag || "").trim().toLowerCase();
  const gone = order.unavailable_products_count ?? 0;
  const fraudLevel = showFraud && isFraudRiskLevel(order.fraud_risk) ? order.fraud_risk : null;

  return (
    <li
      data-order-card={order.public_id}
      className={cn(
        "relative rounded-card border bg-card px-3.5 py-3 transition-colors",
        open
          ? "border-foreground ring-1 ring-inset ring-foreground"
          : "border-card-border hover:border-muted-foreground/40",
      )}
    >
      {/* The card is one button under its words; the tick box sits above it with its own click. */}
      <button
        type="button"
        onClick={onOpen}
        onPointerEnter={onPrefetch}
        onFocus={onPrefetch}
        aria-current={open ? "true" : undefined}
        aria-label={t(open ? "closeOrder" : "openOrder", { orderNumber: order.order_number })}
        className="absolute inset-0 rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="pointer-events-none relative">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={selected}
            disabled={selectDisabled}
            onChange={onToggleSelect}
            className="form-checkbox pointer-events-auto relative z-10 h-4 w-4 md:h-3.5 md:w-3.5"
            aria-label={tPages("ordersListSelectOrderAria", { orderNumber: order.order_number })}
          />
          <span
            className={cn(
              "text-sm font-semibold",
              byAutopilot && isNew
                ? "text-violet-700 dark:text-violet-300"
                : isNew
                  ? "text-[#185FA5] dark:text-[#85B7EB]"
                  : "text-foreground",
              numClass,
            )}
          >
            {t("title", { orderNumber: order.order_number })}
          </span>
          {isNew ? <span className="size-1.5 shrink-0 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" aria-hidden /> : null}
          <span
            className="ml-auto whitespace-nowrap text-xs text-muted-foreground"
            title={formatDashboardDateTime(order.created_at, locale)}
          >
            {format.relativeTime(new Date(order.created_at), new Date())}
          </span>
        </div>

        <dl className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
          <dt className="text-muted-foreground">{tPages("ordersListColCustomer")}</dt>
          <dd className="truncate text-right text-foreground">{order.shipping_name || "—"}</dd>
          <dt className="text-muted-foreground">{tPages("ordersListColTotal")}</dt>
          <dd className={cn("text-right text-foreground", numClass)}>
            {currencySymbol}
            {Number(order.total).toLocaleString()}
          </dd>
          <dt className="text-muted-foreground">{tPages("ordersListColAction")}</dt>
          <dd className="text-right">
            <span className={cn("inline-flex rounded-ui px-2 py-0.5 text-xs font-medium", ORDER_STATUS_BADGE[shown])}>
              {formatOrderStatusLabel(shown, (key) => tPages(key))}
            </span>
          </dd>
        </dl>

        {gone > 0 ? (
          <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
            {tPages("orderProductsDataCorrupted", { count: gone })}
          </p>
        ) : null}

        {fraudLevel || flag || order.delivery_status !== "not_dispatched" || order.merchant_note || byAutopilot ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {fraudLevel ? (
              <FraudMark
                level={fraudLevel}
                successRatio={order.fraud_success_ratio}
                totalParcels={order.fraud_total_parcels}
              />
            ) : null}
            {flag ? (
              <span
                className={cn(
                  "inline-flex h-5 items-center gap-1 rounded-ui px-1.5 text-[11px] font-medium",
                  ORDER_FLAG_BADGE[flag] ?? "bg-muted text-foreground",
                )}
              >
                <Flag className="size-3 shrink-0" aria-hidden />
                {formatOrderFlagLabel(flag, (key) => tPages(key))}
              </span>
            ) : null}
            {order.delivery_status !== "not_dispatched" ? (
              <DeliveryStatusBadge status={order.delivery_status} nowrap />
            ) : null}
            {order.merchant_note ? (
              <span
                className="inline-flex h-5 items-center gap-1 rounded-ui bg-muted px-1.5 text-[11px] font-medium text-muted-foreground"
                title={order.merchant_note}
              >
                <NotebookPen className="size-3 shrink-0" aria-hidden />
                {tNote("title")}
              </span>
            ) : null}
            {byAutopilot ? (
              <span
                className="inline-flex h-5 items-center gap-1 rounded-ui bg-violet-50 px-1.5 text-[11px] font-medium text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
                title={tAutopilot("dispatchedTitle")}
              >
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                {tAutopilot("label")}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}
