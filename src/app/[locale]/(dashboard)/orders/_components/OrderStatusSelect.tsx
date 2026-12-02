"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";

import { Select } from "@/components/ui/select";
import { ORDER_FLAG_OPTIONS, formatOrderFlagLabel } from "@/lib/orders/order-flags";
import {
  ORDER_STATUS_OPTIONS,
  formatOrderStatusLabel,
  orderStatusOptionReading,
  shownOrderStatus,
} from "@/lib/orders/order-statuses";
import {
  ORDER_FLAG_OPTION_COLOR,
  ORDER_FLAG_SELECT,
  ORDER_STATUS_OPTION_COLOR,
  ORDER_STATUS_SELECT,
} from "@/lib/orders/order-tones";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

/** Whether the dashboard is in its dark theme, followed live: an open picker's options are drawn by the OS. */
function useIsDarkTheme(): boolean {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains("dark"));
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

/** Option styling support varies by OS and browser: high contrast on the theme's own background. */
function optionStyle(dark: boolean, color?: string): CSSProperties {
  return {
    backgroundColor: dark ? "#0b0b0c" : "#ffffff",
    color: color ?? (dark ? "#ffffff" : "#0b0b0c"),
  };
}

/**
 * The order's Action (status) picker, coloured by the status it reads as. A cancelled order cannot
 * move, and a prepaid order whose payment is not verified cannot be picked Confirmed: that is the
 * Verify button's job.
 */
export function OrderStatusSelect({
  order,
  disabled,
  onChange,
  className,
}: {
  order: Pick<Order, "status" | "payment_status" | "order_number">;
  disabled?: boolean;
  onChange: (status: string) => void;
  className?: string;
}) {
  const tPages = useTranslations("pages");
  const dark = useIsDarkTheme();
  const shown = shownOrderStatus(order);
  return (
    <Select
      className={cn("capitalize", ORDER_STATUS_SELECT[shown], className)}
      value={order.status}
      disabled={disabled || order.status === "cancelled"}
      onChange={(e) => onChange(e.target.value)}
      aria-label={tPages("ordersListStatusForOrderAria", { orderNumber: order.order_number })}
    >
      {ORDER_STATUS_OPTIONS.filter(
        (s) => !(s === "confirmed" && order.status === "payment_pending" && order.payment_status !== "verified"),
      ).map((s) => {
        const reading = orderStatusOptionReading(order, s);
        return (
          <option key={s} value={s} style={optionStyle(dark, ORDER_STATUS_OPTION_COLOR[reading])}>
            {formatOrderStatusLabel(reading, (key) => tPages(key))}
          </option>
        );
      })}
    </Select>
  );
}

/** The order's Flag picker (the team's call notes: No Response, Call Later...), coloured by its flag. */
export function OrderFlagSelect({
  order,
  disabled,
  onChange,
  className,
}: {
  order: Pick<Order, "flag" | "order_number">;
  disabled?: boolean;
  onChange: (flag: string) => void;
  className?: string;
}) {
  const tPages = useTranslations("pages");
  const dark = useIsDarkTheme();
  const flag = (order.flag || "").trim().toLowerCase();
  return (
    <Select
      className={cn(ORDER_FLAG_SELECT[flag], className)}
      value={flag}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      aria-label={tPages("ordersListFlagAria", { number: order.order_number })}
    >
      <option value="" style={optionStyle(dark)}>
        {formatOrderFlagLabel(null, (key) => tPages(key))}
      </option>
      {ORDER_FLAG_OPTIONS.map((f) => (
        <option key={f} value={f} style={optionStyle(dark, ORDER_FLAG_OPTION_COLOR[f])}>
          {formatOrderFlagLabel(f, (key) => tPages(key))}
        </option>
      ))}
    </Select>
  );
}
