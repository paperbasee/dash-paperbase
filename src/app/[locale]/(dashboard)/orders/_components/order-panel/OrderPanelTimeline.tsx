"use client";

import type { ComponentType } from "react";
import {
  Check,
  CircleX,
  Mail,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
  StickyNote,
  Truck,
  Undo2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { formatDashboardDateTime } from "@/lib/datetime-display";
import { numberTextClass } from "@/lib/number-font";
import { buildOrderTimeline, type TimelineEvent, type TimelineEventKey } from "@/lib/orders/order-timeline";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import { isFraudRiskLevel } from "../FraudBadge";

const ICON: Partial<Record<TimelineEventKey, ComponentType<{ className?: string }>>> = {
  placed: ShoppingBag,
  fraud: ShieldCheck,
  note: StickyNote,
  confirmed: Check,
  sent: Truck,
  email: Mail,
  delivered: PackageCheck,
  partial: PackageCheck,
  returned: Undo2,
  cancelled: CircleX,
};

const DOT: Record<TimelineEvent["state"], string> = {
  done: "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  bad: "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300",
  info: "border-border bg-muted text-muted-foreground",
  now: "border-2 border-blue-500 bg-card",
  todo: "border-dashed border-muted-foreground/50 bg-card",
};

const FRAUD_NAME = { safe: "riskSafe", caution: "riskCaution", new: "riskNew", risky: "riskRisky" } as const;

/** Couriers by the name the order keeps (`courier_provider`). Steadfast is the one Paperbase sends to today. */
const COURIER_NAME: Record<string, string> = { steadfast: "Steadfast" };

/**
 * The order panel's Timeline tab: what happened to the order, oldest first, then the steps still to
 * come in grey, the next one ringed (owner's pick, 2026-12-02).
 */
export function OrderPanelTimeline({ order }: { order: Order }) {
  const t = useTranslations("orderPanel");
  const tPages = useTranslations("pages");
  const tFraud = useTranslations("fraudCheck");
  const tNote = useTranslations("orderNote");
  const locale = useLocale();
  const numClass = numberTextClass(locale);
  const courier = COURIER_NAME[(order.courier_provider || "").trim().toLowerCase()];
  const sentTitle = courier ? t("tlSent", { courier }) : t("tlSentCourier");

  function title(event: TimelineEvent): string {
    switch (event.key) {
      case "placed":
        return t("tlPlaced");
      case "fraud":
        return t("tlFraud", {
          verdict: isFraudRiskLevel(order.fraud_risk) ? tFraud(FRAUD_NAME[order.fraud_risk]) : "",
        });
      case "note":
        return order.merchant_note_updated_by ? t("tlNote", { name: order.merchant_note_updated_by }) : tNote("title");
      case "confirmed":
        return order.dispatched_by_autopilot ? t("tlConfirmedAuto") : t("tlConfirmed");
      case "next_confirm":
        return t("tlConfirmed");
      case "sent":
      case "next_send":
        return sentTitle;
      case "email":
        return t("tlEmail");
      case "on_the_way":
        return t("tlOnTheWay");
      case "delivered":
      case "next_deliver":
        return t("tlDelivered");
      case "partial":
        return tPages("orderDeliveryStatusPartialDelivered");
      case "returned":
        return t("tlReturned");
      case "cancelled":
        return t("tlCancelled");
    }
  }

  function detail(event: TimelineEvent): string {
    switch (event.key) {
      case "fraud":
        return order.fraud_success_ratio != null && order.fraud_total_parcels
          ? tFraud("riskParcels", {
              count: order.fraud_total_parcels,
              ratio: Math.round(order.fraud_success_ratio),
            })
          : tFraud("riskNoParcels");
      case "note":
        return `“${order.merchant_note}”`;
      case "sent":
        return order.courier_consignment_id
          ? `${tPages("ordersListConsignmentId")}: ${order.courier_consignment_id}`
          : "";
      case "on_the_way":
      case "delivered":
      case "partial":
      case "returned":
        return order.last_tracking_message || "";
      default:
        return "";
    }
  }

  const events = buildOrderTimeline(order);
  return (
    <ol className="relative">
      {events.map((event, index) => {
        const Icon = event.state === "now" || event.state === "todo" ? null : ICON[event.key];
        const sub = detail(event);
        const last = index === events.length - 1;
        return (
          <li key={event.key} className={cn("relative pl-9", !last && "pb-4")}>
            {!last ? <span className="absolute left-[11px] top-6 bottom-0 w-px bg-border" aria-hidden /> : null}
            <span
              className={cn(
                "absolute left-0 top-0 flex size-[23px] items-center justify-center rounded-full border",
                DOT[event.state],
              )}
              aria-hidden
            >
              {Icon ? <Icon className="size-3" /> : event.state === "now" ? <span className="size-2 rounded-full bg-blue-500" /> : null}
            </span>
            <div className="flex items-baseline gap-3">
              <span
                className={cn(
                  "min-w-0 flex-1 text-sm font-medium",
                  event.state === "todo" ? "text-muted-foreground" : "text-foreground",
                )}
              >
                {title(event)}
              </span>
              <span className={cn("shrink-0 text-xs text-muted-foreground", numClass)}>
                {event.at
                  ? formatDashboardDateTime(event.at, locale)
                  : event.state === "now" && event.key.startsWith("next_")
                    ? t("tlNotYet")
                    : ""}
              </span>
            </div>
            {sub ? <p className={cn("mt-0.5 text-xs text-muted-foreground", numClass)}>{sub}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
