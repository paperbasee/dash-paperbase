"use client";

import { useEffect, useState } from "react";
import { Loader2, PencilLine, ReceiptText, RefreshCcw, Truck, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { OrderInvoiceButton } from "@/components/orders/OrderInvoiceButton";
import { Button } from "@/components/ui/button";
import { useOrderDetailQuery } from "@/hooks/useOrderDetailQuery";
import { formatDashboardDateTime } from "@/lib/datetime-display";
import { numberTextClass } from "@/lib/number-font";
import type { OrderNote } from "@/lib/orders/order-note";
import { orderNextStep } from "@/lib/orders/order-next-step";
import { formatOrderStatusLabel, shownOrderStatus } from "@/lib/orders/order-statuses";
import { ORDER_STATUS_BADGE } from "@/lib/orders/order-tones";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import type { FraudKeyTrouble } from "../FraudBadge";
import { OrderFlagSelect, OrderStatusSelect } from "../OrderStatusSelect";
import type { FraudCheckState } from "../types";
import type { OrderActions } from "../useOrderActions";
import { OrderViewMain } from "./OrderViewMain";
import { OrderViewSide } from "./OrderViewSide";
import { useOrderEdit } from "./useOrderEdit";

export type OrderViewFraud = {
  /** The shop's plan has the fraud check. */
  canFraudCheck: boolean;
  /** May run a check (orders.edit: it spends metered quota). */
  canRunFraudCheck: boolean;
  keyTrouble: FraudKeyTrouble;
  stateFor: (publicId: string) => FraudCheckState;
  /** Opens today's fraud check pop-up; `fresh` asks the provider again. */
  openReport: (order: Order, options?: { fresh?: boolean }) => void;
};

/**
 * The open order on the right of the Orders page (owner, 2026-12-02: the split view): its number,
 * Action and when it came; the Action and Flag pickers and the one next step; then its cards, the
 * order itself on the left (products, bill, note) and what surrounds it on the right (progress,
 * customer, fraud check, courier). The list's row fills it while the whole order loads. Edit order
 * turns the cards into the form in place (owner, 2026-12-02: the order's own page is gone).
 */
export function OrderView({
  publicId,
  listOrder,
  canEdit,
  actions,
  fraud,
  onNoteSaved,
  onSaved,
  onEditingChange,
  onClose,
}: {
  publicId: string;
  /** The order as the list has it (no items, no step times), shown until the whole order comes. */
  listOrder: Order | undefined;
  /** May change the order (orders.edit). */
  canEdit: boolean;
  actions: OrderActions;
  fraud: OrderViewFraud;
  onNoteSaved: (publicId: string, note: OrderNote) => void;
  /** The order an edit saved. */
  onSaved: (order: Order) => void;
  /** Whether the order has unsaved changes (an edit, or a note), so the page can ask before leaving. */
  onEditingChange: (editing: boolean) => void;
  /** Closes the order on a phone, where it covers the list. */
  onClose: () => void;
}) {
  const t = useTranslations("orderView");
  const tPages = useTranslations("pages");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const format = useFormatter();
  const numClass = numberTextClass(locale);
  const { data: detail, isError, refetch } = useOrderDetailQuery(publicId);

  const whole = detail?.public_id === publicId ? detail : undefined;
  const order = whole ?? listOrder;
  // Editing starts from the whole order: the list's row has no products.
  const edit = useOrderEdit({ order: whole, onSaved });
  // A note written and not saved counts as an unsaved change too.
  const [noteChanged, setNoteChanged] = useState(false);
  const unsaved = edit.editing || noteChanged;
  useEffect(() => {
    onEditingChange(unsaved);
    return () => onEditingChange(false);
  }, [unsaved, onEditingChange]);

  if (!order) {
    return (
      <div className="space-y-4" aria-busy={!isError}>
        <div className="flex justify-end md:hidden">
          <CloseButton label={t("close")} onClose={onClose} />
        </div>
        {isError ? (
          <LoadFailed message={t("loadFailed")} retry={tCommon("toastActionRetry")} onRetry={() => void refetch()} />
        ) : (
          <>
            <div className="h-8 w-56 animate-pulse rounded-ui bg-muted" />
            <div className="h-64 animate-pulse rounded-card bg-muted/60" />
          </>
        )}
      </div>
    );
  }

  const shown = shownOrderStatus(order);
  const busy = actions.busyFor(order.public_id);
  const next = canEdit
    ? orderNextStep(order, { sending: actions.isSending(order), stuck: actions.isStuck(order) })
    : null;

  return (
    <article aria-labelledby="open-order-title" className="space-y-5">
      <header className="space-y-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h2
              id="open-order-title"
              className={cn("text-xl font-semibold tracking-tight text-foreground sm:text-2xl", numClass)}
            >
              {t("title", { orderNumber: order.order_number })}
            </h2>
            <span className={cn("inline-flex rounded-ui px-2 py-0.5 text-xs font-medium", ORDER_STATUS_BADGE[shown])}>
              {formatOrderStatusLabel(shown, (key) => tPages(key))}
            </span>
            <span className="ml-auto md:hidden">
              <CloseButton label={t("close")} onClose={onClose} />
            </span>
          </div>
          <p className={cn("mt-1 text-sm text-muted-foreground", numClass)}>
            {formatDashboardDateTime(order.created_at, locale)} ·{" "}
            {format.relativeTime(new Date(order.created_at), new Date())}
          </p>
          {order.status === "cancelled" ? (
            <p className="mt-1 text-xs text-muted-foreground">{tPages("orderDetailOrderCancelledHint")}</p>
          ) : null}
          {(order.unavailable_products_count ?? 0) > 0 ? (
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
              {tPages("orderProductsDataCorrupted", { count: order.unavailable_products_count ?? 0 })}
            </p>
          ) : null}
        </div>

        {/* Under the title: the Action and Flag pickers and the next step on the left, the invoice and
            Edit order on the right (owner, 2026-12-02). Where the row is too narrow for their words (the
            menu open, a smaller screen), those two show their icons only, so they stay on the line. */}
        {edit.editing ? null : (
          <div className="@container flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {tPages("ordersListColAction")}
              </span>
              <OrderStatusSelect
                order={order}
                disabled={!canEdit || busy === "status" || Boolean(order.has_unavailable_products)}
                onChange={(status) => void actions.changeStatus(order, status)}
                className="w-full sm:w-[180px]"
              />
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {tPages("ordersListColFlag")}
              </span>
              <OrderFlagSelect
                order={order}
                disabled={!canEdit || busy === "flag"}
                onChange={(flag) => void actions.changeFlag(order, flag)}
                className="w-full sm:w-[170px]"
              />
            </label>
            {next === "verify" ? (
              <div className="flex w-full gap-2 sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  disabled={Boolean(busy)}
                  onClick={() => void actions.verifyPayment(order, false)}
                >
                  {busy === "rejecting" ? tPages("orderDetailRejectingPayment") : tPages("orderDetailRejectPayment")}
                </Button>
                <Button
                  type="button"
                  className="flex-1 sm:flex-none"
                  disabled={Boolean(busy)}
                  onClick={() => void actions.verifyPayment(order, true)}
                >
                  {busy === "verifying" ? tPages("orderDetailVerifyingPayment") : tPages("orderDetailVerifyPayment")}
                </Button>
              </div>
            ) : next === "confirm" ? (
              <Button
                type="button"
                className="w-full sm:w-auto"
                disabled={Boolean(busy)}
                onClick={() => void actions.changeStatus(order, "confirmed")}
              >
                {busy === "status" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {busy === "status" ? t("confirming") : t("confirmOrder")}
              </Button>
            ) : next === "send" ? (
              <Button
                type="button"
                className="w-full sm:w-auto"
                disabled={Boolean(busy)}
                onClick={() => void actions.sendToCourier(order)}
              >
                <Truck className="size-4" aria-hidden />
                {tPages("ordersSendToCourier")}
              </Button>
            ) : next === "sending" ? (
              <Button type="button" className="w-full sm:w-auto" disabled>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {tPages("ordersSending")}
              </Button>
            ) : next === "retry" ? (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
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
            ) : null}
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              <OrderInvoiceButton orderPublicId={order.public_id} labelClassName="hidden @[52rem]:inline" />
              {canEdit && whole ? (
                <Button
                  type="button"
                  variant="outline"
                  aria-label={tPages("orderDetailEditOrder")}
                  title={tPages("orderDetailEditOrder")}
                  onClick={edit.start}
                >
                  <PencilLine className="size-4" aria-hidden />
                  <span className="hidden @[52rem]:inline">{tPages("orderDetailEditOrder")}</span>
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </header>

      {/* While editing, Cancel and Save sit under the order's title (owner, 2026-12-02: not floating). */}
      {edit.editing ? (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-card-border bg-card px-4 py-3">
          <PencilLine className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p className={cn("min-w-0 flex-1 text-sm font-medium text-foreground", numClass)}>
            {t("editing", { orderNumber: order.order_number })}
          </p>
          <Button type="button" variant="outline" size="sm" disabled={edit.saving} onClick={edit.cancel}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" size="sm" loading={edit.saving} disabled={edit.saving} onClick={() => void edit.save()}>
            {tPages("orderDetailSaveChanges")}
          </Button>
        </div>
      ) : null}

      {/* Two columns once the order has the room (its own width: the list and the menu take some). */}
      <div className="@container">
        <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] @3xl:items-start">
          <OrderViewMain
            order={order}
            whole={whole}
            canEdit={canEdit}
            edit={edit}
            loadFailed={isError && !whole}
            onRetry={() => void refetch()}
            onNoteSaved={(note) => onNoteSaved(order.public_id, note)}
            onNoteChanged={setNoteChanged}
          />
          <OrderViewSide order={order} whole={whole} fraud={fraud} edit={edit} />
        </div>
      </div>
    </article>
  );
}

/**
 * The right side while no order is open (owner, 2026-12-02: an order opens only when clicked). It
 * fills the right side, which is as tall as the screen from md up.
 */
export function OrderViewEmpty() {
  const t = useTranslations("orderView");
  return (
    <div className="flex min-h-[480px] flex-col items-center justify-center gap-2 px-6 py-16 text-center md:h-full md:min-h-0">
      <span className="mb-1 flex size-12 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-card-border">
        <ReceiptText className="size-5" aria-hidden />
      </span>
      <p className="text-base font-medium text-foreground">{t("pickTitle")}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{t("pickHint")}</p>
    </div>
  );
}

function CloseButton({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={label}
      title={label}
      className="inline-flex size-9 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <X className="size-5" aria-hidden />
    </button>
  );
}

export function LoadFailed({ message, retry, onRetry }: { message: string; retry: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-card-border bg-card p-4 text-sm">
      <span className="text-muted-foreground">{message}</span>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        {retry}
      </Button>
    </div>
  );
}
