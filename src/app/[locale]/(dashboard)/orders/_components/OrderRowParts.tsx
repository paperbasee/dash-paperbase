"use client";

import { useLocale, useTranslations } from "next-intl";

import { formatOrderFlagLabel } from "@/lib/orders/order-flags";
import { formatOrderStatusLabel, shownOrderStatus } from "@/lib/orders/order-statuses";
import { ORDER_FLAG_BADGE, ORDER_STATUS_BADGE } from "@/lib/orders/order-tones";
import { numberTextClass } from "@/lib/number-font";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import { FraudBadge, isFraudRiskLevel, type FraudKeyTrouble } from "./FraudBadge";

/*
 * What an order's row shows (owner, 2026-12-02: the rows only show now -- a click anywhere opens the
 * order panel, where everything is changed). Shared by the desktop table and the phone's cards.
 */

const LABEL = "inline-flex items-center whitespace-nowrap rounded-ui px-2 py-0.5 text-xs font-medium";

/** The order's Action, as a coloured label; an order holding a deleted product says so instead. */
export function OrderStatusLabel({ order }: { order: Order }) {
  const tPages = useTranslations("pages");
  const shown = shownOrderStatus(order);
  const label = formatOrderStatusLabel(shown, (key) => tPages(key));
  if (order.has_unavailable_products || (order.unavailable_products_count ?? 0) > 0) {
    return (
      <span className="text-xs text-rose-600 dark:text-rose-400">
        {label} • {tPages("orderProductsDataCorrupted", { count: order.unavailable_products_count ?? 0 })}
      </span>
    );
  }
  return <span className={cn(LABEL, "capitalize", ORDER_STATUS_BADGE[shown] ?? "bg-muted text-foreground")}>{label}</span>;
}

/** The team's flag (No Response, Call Later...), as a coloured label; "—" when there is none. */
export function OrderFlagLabel({ order }: { order: Order }) {
  const tPages = useTranslations("pages");
  const flag = (order.flag || "").trim().toLowerCase();
  if (!flag) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn(LABEL, ORDER_FLAG_BADGE[flag] ?? "bg-muted text-foreground")}>
      {formatOrderFlagLabel(flag, (key) => tPages(key))}
    </span>
  );
}

/** The fraud colour the order was checked to, or that it has not been checked. */
export function OrderFraudLabel({
  order,
  canFraudCheck,
  keyTrouble,
}: {
  order: Order;
  /** The shop's plan has the fraud check. */
  canFraudCheck: boolean;
  keyTrouble: FraudKeyTrouble;
}) {
  const tPanel = useTranslations("orderPanel");
  if (!canFraudCheck) return <span className="text-xs text-muted-foreground">—</span>;
  if (isFraudRiskLevel(order.fraud_risk)) {
    return (
      <FraudBadge
        level={order.fraud_risk}
        successRatio={order.fraud_success_ratio}
        totalParcels={order.fraud_total_parcels}
        keyTrouble={order.fraud_report ? null : keyTrouble}
      />
    );
  }
  return <span className="text-xs text-muted-foreground">{tPanel("notChecked")}</span>;
}

/** After a send, the courier's consignment ID; before it, whether it waits to be sent or is being sent. */
export function OrderCourierLabel({ order, sending }: { order: Order; sending: boolean }) {
  const tPages = useTranslations("pages");
  const tHome = useTranslations("dashboard.home");
  const locale = useLocale();
  if (order.sent_to_courier && (order.courier_consignment_id || "").trim()) {
    return <span className={cn("text-muted-foreground", numberTextClass(locale))}>{order.courier_consignment_id}</span>;
  }
  if (sending) return <span className="text-xs text-muted-foreground">{tPages("ordersSending")}</span>;
  if (order.status === "confirmed" && !order.sent_to_courier) {
    return <span className={cn(LABEL, ORDER_STATUS_BADGE.pending)}>{tHome("flowToSend")}</span>;
  }
  return <span className="text-muted-foreground">—</span>;
}
