"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Loader2, PencilLine, RefreshCcw, SquareArrowOutUpRight, Truck, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { OrderInvoiceButton } from "@/components/orders/OrderInvoiceButton";
import { Button } from "@/components/ui/button";
import { useOrderDetailQuery } from "@/hooks/useOrderDetailQuery";
import { Link } from "@/i18n/navigation";
import { formatDashboardDateTime } from "@/lib/datetime-display";
import { numberTextClass } from "@/lib/number-font";
import { orderNextStep } from "@/lib/orders/order-next-step";
import type { OrderNote } from "@/lib/orders/order-note";
import { formatOrderStatusLabel, shownOrderStatus } from "@/lib/orders/order-statuses";
import { orderDetailQueryKey } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import type { FraudKeyTrouble } from "../FraudBadge";
import { OrderFlagSelect, OrderStatusSelect } from "../OrderStatusSelect";
import type { OrderActions } from "../useOrderActions";
import type { OrderFraudChecks } from "../useOrderFraudChecks";
import { CopyIconButton } from "./CopyIconButton";
import { OrderPanelFraudTab } from "./OrderPanelFraudTab";
import { OrderPanelOrderTab } from "./OrderPanelOrderTab";
import { OrderPanelTimeline } from "./OrderPanelTimeline";

export type OrderPanelTab = "order" | "fraud" | "timeline";

/** The colour a fraud check came to, as a dot on the Fraud Check tab. */
const FRAUD_DOT: Record<string, string> = {
  safe: "bg-emerald-500",
  caution: "bg-amber-500",
  new: "bg-amber-500",
  risky: "bg-red-500",
};

/** Typing in a field, or choosing in a picker, keeps its own keys. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export type OrderPanelProps = {
  /** The order as its list row has it: the panel shows at once, then fills in from the order itself. */
  order: Order;
  tab: OrderPanelTab;
  onTab: (tab: OrderPanelTab) => void;
  onClose: () => void;
  /** Moves to the previous (-1) or next (1) order of the list's page; absent at either end. */
  onStep: { previous?: () => void; next?: () => void };
  actions: OrderActions;
  fraud: OrderFraudChecks;
  onNoteSaved: (publicId: string, note: OrderNote) => void;
  /** May change the order (orders.edit): Action, Flag, the main button, the note, a fraud check. */
  canEdit: boolean;
  canFraudCheck: boolean;
  keyTrouble: FraudKeyTrouble;
};

/**
 * One order beside the Orders list (owner, 2026-12-02: the order summary and the fraud check pop-ups
 * became this). It slides over the list's right-hand side without shrinking it, with no dark cover, so
 * another row can be clicked to switch; on a phone it fills the screen. At the top: the order, its
 * Action and Flag and the one next step; then Order, Fraud Check and Timeline; at the bottom the
 * invoice and the full page.
 */
export function OrderPanel({
  order: row,
  tab,
  onTab,
  onClose,
  onStep,
  actions,
  fraud,
  onNoteSaved,
  canEdit,
  canFraudCheck,
  keyTrouble,
}: OrderPanelProps) {
  const t = useTranslations("orderPanel");
  const tPages = useTranslations("pages");
  const tFraud = useTranslations("fraudCheck");
  const tCommon = useTranslations("common");
  const tAutopilot = useTranslations("autopilot");
  const locale = useLocale();
  const format = useFormatter();
  const numClass = numberTextClass(locale);
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();

  const { data: detail } = useOrderDetailQuery(row.public_id);
  // The row's own fields (is_new...) stay; the order itself adds items, address and step times.
  const order: Order = detail ? { ...row, ...detail } : row;

  // Focus comes into the panel when it opens, so the keys below and a screen reader start here.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || isTyping(event.target)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if ((event.key === "ArrowDown" || event.key === "j") && onStep.next) {
        event.preventDefault();
        onStep.next();
      } else if ((event.key === "ArrowUp" || event.key === "k") && onStep.previous) {
        event.preventDefault();
        onStep.previous();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onStep]);

  const busy = actions.busyFor(order.public_id);
  const step = canEdit ? orderNextStep(order, { sending: actions.isSending(order), stuck: actions.isStuck(order) }) : null;

  const tabs: { key: OrderPanelTab; label: string; dot?: string }[] = [
    { key: "order", label: t("tabOrder") },
    // The colour only where the list shows it: a plan without the fraud check shows none.
    { key: "fraud", label: tFraud("title"), dot: canFraudCheck ? FRAUD_DOT[order.fraud_risk || ""] : undefined },
    { key: "timeline", label: t("tabTimeline") },
  ];

  return (
    <aside
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={cn(
        // A phone: the whole screen, sized to it as its browser bars come and go.
        "fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-card outline-none animate-in fade-in-0 slide-in-from-right-8 duration-200",
        "md:inset-x-auto md:bottom-0 md:right-0 md:top-[calc(var(--subscription-banner-offset,0px)+var(--header-height))] md:z-40 md:h-auto md:w-[480px]",
        "md:border-l md:border-border md:shadow-[-24px_0_50px_-24px_rgba(15,23,42,0.35)] dark:md:shadow-[-28px_0_60px_-24px_rgba(0,0,0,0.6)]",
      )}
    >
      <header className="shrink-0 border-b border-border px-4 pb-4 pt-3 md:px-5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <h2 id={titleId} className={cn("text-xl font-semibold tracking-tight text-foreground", numClass)}>
                #{order.order_number}
              </h2>
              <CopyIconButton value={String(order.order_number)} label={t("copyNumber")} />
              {order.dispatched_by_autopilot ? (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground"
                  title={tAutopilot("dispatchedTitle")}
                >
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                  {tAutopilot("label")}
                </span>
              ) : null}
            </div>
            <p className={cn("text-xs text-muted-foreground", numClass)}>
              {formatDashboardDateTime(order.created_at, locale)} ·{" "}
              {format.relativeTime(new Date(order.created_at), new Date())}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <IconButton label={t("previous")} onClick={onStep.previous}>
              <ChevronUp className="size-4" aria-hidden />
            </IconButton>
            <IconButton label={t("next")} onClick={onStep.next}>
              <ChevronDown className="size-4" aria-hidden />
            </IconButton>
            <Link
              href={`/orders/${order.public_id}`}
              title={t("openFull")}
              aria-label={t("openFull")}
              className="inline-flex size-8 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <SquareArrowOutUpRight className="size-4" aria-hidden />
            </Link>
            <IconButton label={t("close")} onClick={onClose}>
              <X className="size-4" aria-hidden />
            </IconButton>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {order.has_unavailable_products ? (
            <p className="col-span-2 text-xs text-rose-600 dark:text-rose-400">
              {formatOrderStatusLabel(shownOrderStatus(order), (key) => tPages(key))} •{" "}
              {tPages("orderProductsDataCorrupted", { count: order.unavailable_products_count ?? 0 })}
            </p>
          ) : (
            <OrderStatusSelect
              order={order}
              disabled={!canEdit || busy === "status"}
              onChange={(next) => void actions.changeStatus(order, next)}
            />
          )}
          <OrderFlagSelect
            order={order}
            disabled={!canEdit || busy === "flag"}
            onChange={(next) => void actions.changeFlag(order, next)}
            className={order.has_unavailable_products ? "col-span-2" : undefined}
          />
        </div>

        {step ? (
          <div className="mt-3 flex gap-2">
            {step === "verify" ? (
              <>
                <Button
                  type="button"
                  className="flex-1"
                  disabled={busy !== null}
                  onClick={() => void actions.verifyPayment(order, true)}
                >
                  {busy === "verifying" ? tPages("orderDetailVerifyingPayment") : tPages("orderDetailVerifyPayment")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  disabled={busy !== null}
                  onClick={() => void actions.verifyPayment(order, false)}
                >
                  {busy === "rejecting" ? tPages("orderDetailRejectingPayment") : tPages("orderDetailRejectPayment")}
                </Button>
              </>
            ) : step === "confirm_send" ? (
              <Button
                type="button"
                className="w-full"
                disabled={busy !== null}
                onClick={() => void actions.confirmAndSend(order)}
              >
                {busy === "confirming" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Truck className="size-4" aria-hidden />
                )}
                {busy === "confirming" ? tPages("ordersSending") : tPages("ordersConfirmSendCourier")}
              </Button>
            ) : step === "send" ? (
              <Button
                type="button"
                className="w-full"
                disabled={busy !== null}
                onClick={() => void actions.sendToCourier(order)}
              >
                <Truck className="size-4" aria-hidden />
                {tPages("ordersSendToCourier")}
              </Button>
            ) : step === "retry" ? (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={busy === "retrying"}
                title={tPages("ordersListDispatchStuckTitle")}
                onClick={() => void actions.retryDispatch(order)}
              >
                {busy === "retrying" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <RefreshCcw className="size-4" aria-hidden />
                )}
                {tCommon("toastActionRetry")}
              </Button>
            ) : (
              <Button type="button" className="w-full" disabled>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {tPages("ordersSending")}
              </Button>
            )}
          </div>
        ) : null}
      </header>

      <div role="tablist" aria-label={t("label", { orderNumber: order.order_number })} className="flex shrink-0 gap-1 border-b border-border px-3">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => onTab(item.key)}
            className={cn(
              "-mb-px inline-flex items-center gap-2 border-b-2 px-2.5 py-2.5 text-sm transition-colors",
              tab === item.key
                ? "border-foreground font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {item.dot ? <span className={cn("size-2 rounded-full", item.dot)} aria-hidden /> : null}
            {item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-5 [scrollbar-width:thin]">
        {tab === "order" ? (
          <OrderPanelOrderTab
            order={order}
            canEdit={canEdit}
            onNoteSaved={(note) => {
              onNoteSaved(order.public_id, note);
              queryClient.setQueryData(orderDetailQueryKey(order.public_id), (old: Order | undefined) =>
                old ? { ...old, ...note } : old,
              );
            }}
          />
        ) : tab === "fraud" ? (
          <OrderPanelFraudTab
            order={order}
            fraud={fraud}
            canFraudCheck={canFraudCheck}
            canRunFraudCheck={canEdit}
            keyTrouble={order.fraud_report ? null : keyTrouble}
          />
        ) : (
          <OrderPanelTimeline order={order} />
        )}
      </div>

      <footer className="grid shrink-0 grid-cols-2 gap-2 border-t border-border px-4 py-3 md:px-5">
        <OrderInvoiceButton orderPublicId={order.public_id} />
        <Link
          href={`/orders/${order.public_id}`}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-card border border-border-subtle bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          <PencilLine className="size-4" aria-hidden />
          {tPages("orderDetailEditOrder")}
        </Link>
      </footer>
    </aside>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={!onClick}
      onClick={onClick}
      className="inline-flex size-8 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}
