"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, Check, PhoneCall, X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { DeliveryStatusBadge } from "@/components/orders/DeliveryStatusBadge";
import { DistrictPicker } from "@/components/orders/DistrictPicker";
import { OrderPreviewShippingAddress } from "@/components/orders/order-preview/OrderPreviewShippingAddress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBranding } from "@/context/BrandingContext";
import { useEnterNavigation } from "@/hooks/useEnterNavigation";
import { Link } from "@/i18n/navigation";
import { formatDashboardDateTime } from "@/lib/datetime-display";
import { numberTextClass } from "@/lib/number-font";
import { ACTIVITY_SHOWN, courierName, describeOrderActivity, type ActivityWords } from "@/lib/orders/order-activity";
import { formatOrderFlagLabel } from "@/lib/orders/order-flags";
import { formatPaymentProviderLabel } from "@/lib/orders/payment-statuses";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import { CopyIconButton } from "../CopyIconButton";
import { FRAUD_RISK_NAME_KEY, FraudBadge, isFraudRiskLevel } from "../FraudBadge";
import { FraudCheckButton } from "../FraudCheckButton";
import type { OrderViewFraud } from "./OrderView";
import { PHONE_ORDER, ViewCard } from "./OrderViewMain";
import type { OrderEdit } from "./useOrderEdit";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 flex-wrap items-center justify-end gap-1 text-right text-foreground">{children}</dd>
    </div>
  );
}

/**
 * What surrounds the order, the open order's right column: how far it got, who ordered it, the
 * fraud check (today's badge, button and pop-up) and the courier's side of it.
 */
export function OrderViewSide({
  order,
  whole,
  fraud,
  edit,
}: {
  order: Order;
  whole: Order | undefined;
  fraud: OrderViewFraud;
  edit: OrderEdit;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4 @max-3xl:contents">
      {edit.editing ? (
        <CustomerForm edit={edit} className={PHONE_ORDER.customer} />
      ) : (
        <CustomerCard order={order} whole={whole} className={PHONE_ORDER.customer} />
      )}
      <FraudCard order={order} fraud={fraud} className={PHONE_ORDER.fraud} />
      <ProgressCard order={order} className={PHONE_ORDER.progress} />
      <CourierCard order={order} className={PHONE_ORDER.courier} />
    </div>
  );
}

/** The timeline's words: this page's own, the flag and wallet names, the fraud check's colours. */
function useActivityWords(): ActivityWords {
  const t = useTranslations("orderView");
  const tPages = useTranslations("pages");
  const tFraud = useTranslations("fraudCheck");
  const { currencySymbol } = useBranding();
  return {
    t: (key, values) => t(key, values),
    money: (amount) => `${currencySymbol}${Number(amount || 0).toLocaleString()}`,
    wallet: (provider) => formatPaymentProviderLabel(provider, (key) => tPages(key)),
    flag: (flag) => formatOrderFlagLabel(flag, (key) => tPages(key)),
    risk: (risk) => (isFraudRiskLevel(risk) ? tFraud(FRAUD_RISK_NAME_KEY[risk]) : null),
    parcels: (count, ratio) => tFraud("riskParcels", { count, ratio }),
  };
}

/**
 * The order's timeline (owner, 2026-12-03): only what happened, newest first -- what, when, who and a short detail --
 * the last 10, then Show all. Until the whole order comes (or from an older API), the card waits.
 */
function ProgressCard({ order, className }: { order: Order; className: string }) {
  const t = useTranslations("orderView");
  const locale = useLocale();
  const numClass = numberTextClass(locale);
  const words = useActivityWords();
  const [showAll, setShowAll] = useState(false);

  if (!order.activity) {
    return (
      <ViewCard title={t("progress")} className={className}>
        <div className="flex flex-col gap-3" aria-hidden>
          <div className="h-9 animate-pulse rounded-card bg-muted/70" />
          <div className="h-9 animate-pulse rounded-card bg-muted/50" />
        </div>
      </ViewCard>
    );
  }

  const rows = describeOrderActivity(order.activity, words);
  const shown = showAll ? rows : rows.slice(0, ACTIVITY_SHOWN);
  return (
    <ViewCard title={t("progress")} className={className}>
      <ol className="text-sm">
        {shown.map((row, index) => {
          const last = index === shown.length - 1;
          return (
            <li key={row.key} className={cn("relative pl-7", !last && "pb-4")}>
              {!last ? (
                <span aria-hidden className="absolute left-[7px] top-5 bottom-0 border-l-[1.5px] border-foreground/30" />
              ) : null}
              {/* What happened is done: a green tick; cancelled, returned, a payment rejected: a red cross. */}
              <span
                aria-hidden
                className={cn(
                  "absolute left-0 top-0.5 flex size-4 items-center justify-center rounded-full text-white",
                  row.bad ? "bg-rose-500" : "bg-emerald-600 dark:bg-emerald-500",
                )}
              >
                {row.bad ? <X className="size-2.5" strokeWidth={3} /> : <Check className="size-2.5" strokeWidth={3} />}
              </span>
              <p className={cn("font-medium", row.bad ? "text-rose-700 dark:text-rose-300" : "text-foreground")}>
                {row.title}
              </p>
              <p className={cn("text-xs text-muted-foreground", numClass)}>
                {formatDashboardDateTime(row.at, locale)}
                {row.who ? ` · ${row.who}` : null}
              </p>
              {row.details.map((detail, at) => (
                <p key={at} className={cn("text-xs text-muted-foreground", numClass)}>
                  {detail}
                </p>
              ))}
            </li>
          );
        })}
      </ol>
      {rows.length > ACTIVITY_SHOWN ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="mt-2 h-auto px-0"
          onClick={() => setShowAll((all) => !all)}
        >
          {showAll ? t("actShowFewer") : t("actShowAll", { count: rows.length })}
        </Button>
      ) : null}
    </ViewCard>
  );
}

function CustomerCard({ order, whole, className }: { order: Order; whole: Order | undefined; className: string }) {
  const t = useTranslations("orderView");
  const tPages = useTranslations("pages");
  const locale = useLocale();
  const numClass = numberTextClass(locale);
  const { currencySymbol } = useBranding();
  const customer = whole?.customer ?? order.customer;
  const numbers = whole?.customer && typeof whole.customer.total_orders === "number" ? whole.customer : null;

  return (
    <ViewCard
      className={className}
      title={tPages("orderDetailCustomerTitle")}
      aside={
        customer?.public_id ? (
          <Link
            href={`/customers/${customer.public_id}`}
            className="inline-flex items-center gap-1 text-sm font-medium text-foreground hover:underline"
          >
            {t("seeCustomer")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : null
      }
    >
      <dl className="space-y-2.5 text-sm">
        <Fact label={t("name")}>{order.shipping_name || "—"}</Fact>
        <Fact label={tPages("ordersListColPhone")}>
          {order.phone ? (
            <>
              <span className={numClass}>{order.phone}</span>
              <CopyIconButton value={order.phone} label={t("copyPhone")} />
              <a
                href={`tel:${order.phone}`}
                title={t("call")}
                aria-label={t("call")}
                className="inline-flex size-7 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <PhoneCall className="size-3.5" aria-hidden />
              </a>
            </>
          ) : (
            "—"
          )}
        </Fact>
        {order.email ? (
          <Fact label={t("email")}>
            <span className="break-all">{order.email}</span>
          </Fact>
        ) : null}
        <Fact label={t("orderDate")}>
          <span className={numClass}>{formatDashboardDateTime(order.created_at, locale)}</span>
        </Fact>
      </dl>
      {whole ? (
        <div className="mt-3">
          <OrderPreviewShippingAddress shippingAddress={whole.shipping_address} district={whole.district} />
        </div>
      ) : null}
      {numbers ? (
        <div className="mt-3 flex items-center gap-2 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
          <span className={numClass}>
            {(numbers.total_orders ?? 0) > 0
              ? t("bought", {
                  count: numbers.total_orders ?? 0,
                  spent: `${currencySymbol}${Number(numbers.total_spent || 0).toLocaleString()}`,
                })
              : t("noPurchases")}
          </span>
          {numbers.is_repeat_customer ? (
            <span className="ml-auto rounded-ui bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
              {tPages("filtersRepeatedCustomerYes")}
            </span>
          ) : null}
        </div>
      ) : null}
    </ViewCard>
  );
}

/** The customer and the address while the order is edited (Enter moves on, and saves at the last field). */
function CustomerForm({ edit, className }: { edit: OrderEdit; className: string }) {
  const tPages = useTranslations("pages");
  const { handleKeyDown } = useEnterNavigation(() => void edit.save());
  const field = (label: string, required: boolean, input: ReactNode, wide = false) => (
    <label className={cn("block", wide && "sm:col-span-2")}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
        {required ? <span className="ml-0.5 text-destructive">*</span> : null}
      </span>
      {input}
    </label>
  );
  return (
    <ViewCard title={tPages("orderDetailCustomerTitle")} className={className}>
      <div className="grid gap-3 sm:grid-cols-2">
        {field(
          tPages("orderNewName"),
          true,
          <Input
            value={edit.form.shipping_name}
            onChange={(e) => edit.setField("shipping_name", e.target.value)}
            onKeyDown={handleKeyDown}
          />,
        )}
        {field(
          tPages("orderNewPhone"),
          true,
          <Input value={edit.form.phone} onChange={(e) => edit.setField("phone", e.target.value)} onKeyDown={handleKeyDown} />,
        )}
        {field(
          tPages("orderNewEmail"),
          false,
          <Input
            type="email"
            value={edit.form.email}
            onChange={(e) => edit.setField("email", e.target.value)}
            onKeyDown={handleKeyDown}
          />,
          true,
        )}
        {field(
          tPages("orderFormRoadVillage"),
          false,
          <Input value={edit.form.village} onChange={(e) => edit.setField("village", e.target.value)} onKeyDown={handleKeyDown} />,
          true,
        )}
        {field(
          tPages("orderDetailCityThana"),
          true,
          <Input value={edit.form.thana} onChange={(e) => edit.setField("thana", e.target.value)} onKeyDown={handleKeyDown} />,
        )}
        {field(
          tPages("orderFormDistrict"),
          true,
          <DistrictPicker
            id="open-order-district"
            value={edit.form.district}
            onChange={(district) => edit.setField("district", district)}
          />,
        )}
      </div>
    </ViewCard>
  );
}

function FraudCard({ order, fraud, className }: { order: Order; fraud: OrderViewFraud; className: string }) {
  const t = useTranslations("orderView");
  const tFraud = useTranslations("fraudCheck");
  const checked = fraud.canFraudCheck && isFraudRiskLevel(order.fraud_risk) ? order.fraud_risk : null;
  // A kept report is free to read for anyone who sees orders; a new check spends the plan's quota.
  const canRead = Boolean(checked && (order.fraud_report || fraud.canRunFraudCheck));
  if (!checked && !fraud.canRunFraudCheck) return null;
  const state = fraud.stateFor(order.public_id);

  return (
    <ViewCard title={tFraud("title")} className={className}>
      {checked ? (
        <>
          <FraudBadge
            level={checked}
            successRatio={order.fraud_success_ratio}
            totalParcels={order.fraud_total_parcels}
            keyTrouble={order.fraud_report ? null : fraud.keyTrouble}
            onClick={canRead ? () => fraud.openReport(order) : undefined}
            className="-ml-1"
          />
          {canRead || (fraud.canRunFraudCheck && fraud.canFraudCheck) ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {canRead ? (
                <Button type="button" variant="outline" size="sm" onClick={() => fraud.openReport(order)}>
                  {t("seeReport")}
                </Button>
              ) : null}
              {fraud.canRunFraudCheck && fraud.canFraudCheck ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!order.phone || state.kind === "loading"}
                  onClick={() => fraud.openReport(order, { fresh: true })}
                >
                  {tFraud("checkAgain")}
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("notChecked")}</p>
          <FraudCheckButton
            className="mt-3"
            loading={state.kind === "loading"}
            disabled={!order.phone}
            locked={!fraud.canFraudCheck}
            keyTrouble={order.phone ? fraud.keyTrouble : null}
            onClick={() => fraud.openReport(order)}
          />
        </>
      )}
    </ViewCard>
  );
}

function CourierCard({ order, className }: { order: Order; className: string }) {
  const t = useTranslations("orderView");
  const tPages = useTranslations("pages");
  const locale = useLocale();
  const format = useFormatter();
  const numClass = numberTextClass(locale);
  const consignment = (order.courier_consignment_id || "").trim();
  const failure = !order.sent_to_courier && !order.courier_dispatch_pending ? (order.courier_dispatch_error || "").trim() : "";

  return (
    <ViewCard title={tPages("orderDetailCourier")} className={className}>
      {order.sent_to_courier ? (
        <dl className="space-y-2.5 text-sm">
          {order.courier_provider ? <Fact label={tPages("orderDetailCourier")}>{courierName(order.courier_provider)}</Fact> : null}
          {consignment ? (
            <Fact label={tPages("ordersListConsignmentId")}>
              <span className={numClass}>{consignment}</span>
              <CopyIconButton value={consignment} label={t("copyConsignment")} />
            </Fact>
          ) : null}
          <Fact label={tPages("ordersListColDeliveryStatus")}>
            <DeliveryStatusBadge status={order.delivery_status} nowrap />
          </Fact>
          {order.last_tracking_message ? (
            <div className="border-t border-border/60 pt-2.5">
              <p className="text-foreground">{order.last_tracking_message}</p>
              {order.delivery_status_updated_at ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {tPages("orderDeliveryLastUpdated", {
                    when: format.relativeTime(new Date(order.delivery_status_updated_at), new Date()),
                  })}
                </p>
              ) : null}
            </div>
          ) : null}
        </dl>
      ) : order.courier_dispatch_pending ? (
        <p className="text-sm text-muted-foreground">{tPages("ordersSending")}</p>
      ) : (
        <div className="space-y-1.5 text-sm">
          <p className="text-muted-foreground">{t("notSent")}</p>
          {failure ? <p className="text-rose-700 dark:text-rose-300">{t("sendFailed", { reason: failure })}</p> : null}
        </div>
      )}
    </ViewCard>
  );
}
