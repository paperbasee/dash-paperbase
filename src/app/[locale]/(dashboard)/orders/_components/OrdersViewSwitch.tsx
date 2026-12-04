"use client";

import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import type { OrdersView } from "@/lib/orders/orders-view";
import { cn } from "@/lib/utils";
import { setOrdersView } from "../actions";

const VIEWS: OrdersView[] = ["classic", "split"];

function Choices({ current }: { current: OrdersView }) {
  const t = useTranslations("pages");
  const { pending } = useFormStatus();
  return VIEWS.map((view) => (
    <button
      key={view}
      type="submit"
      name="view"
      value={view}
      aria-pressed={view === current}
      disabled={pending || view === current}
      className={cn(
        "flex items-center rounded-button-sm px-3 text-sm font-semibold transition",
        view === current
          ? "bg-primary text-primary-foreground"
          : "text-foreground hover:bg-muted disabled:opacity-50",
      )}
    >
      {t(view === "classic" ? "ordersViewClassic" : "ordersViewSplit")}
    </button>
  ));
}

/**
 * The Orders page's view: Classic (the old list, an order on its own page) or Split (owner, 2026-12-04); kept in
 * this browser.
 */
export function OrdersViewSwitch({ current }: { current: OrdersView }) {
  const t = useTranslations("pages");
  return (
    <form
      action={setOrdersView}
      role="group"
      aria-label={t("ordersViewLabel")}
      // The buttons sit inside a bordered box, the filter button's border (owner, 2026-12-04).
      className="inline-flex h-9 gap-1 rounded-card border border-border-subtle bg-background p-1"
    >
      <Choices current={current} />
    </form>
  );
}
