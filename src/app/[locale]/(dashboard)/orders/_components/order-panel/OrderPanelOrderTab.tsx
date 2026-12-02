"use client";

import type { ReactNode } from "react";
import { ArrowRight, Mail, Phone, PhoneCall } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { DeliveryStatusBadge } from "@/components/orders/DeliveryStatusBadge";
import { OrderNoteForm, useOrderNoteDraft } from "@/components/orders/order-note";
import { OrderPreviewLineItem } from "@/components/orders/order-preview/OrderPreviewLineItem";
import { OrderPreviewShippingAddress } from "@/components/orders/order-preview/OrderPreviewShippingAddress";
import { useBranding } from "@/context/BrandingContext";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/locale-digits";
import { numberTextClass } from "@/lib/number-font";
import type { OrderNote } from "@/lib/orders/order-note";
import { formatOrderPaymentStatusLabel } from "@/lib/orders/payment-statuses";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import { CopyIconButton } from "./CopyIconButton";

function Section({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-border py-4 first:border-t-0 first:pt-0">
      {title ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

function Row({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "border-t border-border pt-2 font-semibold text-foreground")}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

/**
 * The order panel's Order tab: where the parcel and the payment stand, the customer (with a call and
 * what they bought here), the items, the money and the team's note -- the order summary pop-up's
 * contents, one under the other (owner, 2026-12-02).
 */
export function OrderPanelOrderTab({
  order,
  canEdit,
  onNoteSaved,
}: {
  order: Order;
  /** May write the note (orders.edit). */
  canEdit: boolean;
  onNoteSaved: (note: OrderNote) => void;
}) {
  const t = useTranslations("orderPanel");
  const tPages = useTranslations("pages");
  const tNote = useTranslations("orderNote");
  const locale = useLocale();
  const format = useFormatter();
  const numClass = numberTextClass(locale);
  const { currencySymbol } = useBranding();
  const amount = (value: string | number | undefined) => `${currencySymbol}${Number(value || 0).toLocaleString()}`;

  const items = order.items ?? [];
  const discount = Number(order.discount_total || 0);
  const shipping = Number(order.shipping_cost || 0);
  const customer = order.customer;
  const paidBy = (order.payment_provider || "").trim();
  const reference = (order.transaction_id || "").trim();
  const initials = (order.shipping_name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");

  return (
    <div>
      <Section>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="mb-1 text-xs text-muted-foreground">{tPages("ordersListColDeliveryStatus")}</dt>
            <dd>
              <DeliveryStatusBadge status={order.delivery_status} nowrap />
            </dd>
          </div>
          <div>
            <dt className="mb-1 text-xs text-muted-foreground">{tPages("ordersListColPayment")}</dt>
            <dd className="text-foreground">
              {formatOrderPaymentStatusLabel(order.payment_status, (key) => tPages(key))}
            </dd>
          </div>
          {order.courier_consignment_id ? (
            <div className="col-span-2">
              <dt className="mb-1 text-xs text-muted-foreground">{tPages("ordersListConsignmentId")}</dt>
              <dd className={cn("flex items-center gap-1 text-foreground", numClass)}>
                {order.courier_consignment_id}
                <CopyIconButton value={order.courier_consignment_id} label={t("copyConsignment")} />
              </dd>
            </div>
          ) : null}
          {order.last_tracking_message ? (
            <div className="col-span-2 text-xs text-muted-foreground">
              <p className="text-sm text-foreground">{order.last_tracking_message}</p>
              {order.delivery_status_updated_at
                ? tPages("orderDeliveryLastUpdated", {
                    when: format.relativeTime(new Date(order.delivery_status_updated_at), new Date()),
                  })
                : null}
            </div>
          ) : null}
        </dl>
      </Section>

      <Section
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
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
            {initials || "—"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
              {order.shipping_name || "—"}
              {customer?.is_repeat_customer ? (
                <span className="rounded-ui bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                  {tPages("filtersRepeatedCustomerYes")}
                </span>
              ) : null}
            </p>
            {customer && typeof customer.total_orders === "number" ? (
              <p className={cn("text-xs text-muted-foreground", numClass)}>
                {customer.total_orders > 0
                  ? t("bought", { count: customer.total_orders, spent: amount(customer.total_spent) })
                  : t("noPurchases")}
              </p>
            ) : null}
          </div>
        </div>
        <div className="mt-3 space-y-2 text-sm">
          {order.phone ? (
            <div className="flex items-center gap-2.5">
              <Phone className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className={cn("min-w-0 flex-1 text-foreground", numClass)}>{order.phone}</span>
              <a
                href={`tel:${order.phone}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-ui border border-border px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <PhoneCall className="size-3.5" aria-hidden />
                {t("call")}
              </a>
              <CopyIconButton value={order.phone} label={t("copyPhone")} className="size-8 border border-border" />
            </div>
          ) : null}
          {order.email ? (
            <div className="flex items-center gap-2.5">
              <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 break-all text-foreground">{order.email}</span>
            </div>
          ) : null}
        </div>
        <div className="mt-3">
          <OrderPreviewShippingAddress shippingAddress={order.shipping_address} district={order.district} />
        </div>
      </Section>

      <Section
        title={tPages("orderDetailProductCardTitle")}
        aside={<span className={cn("text-xs text-muted-foreground", numClass)}>{toLocaleDigits(String(items.length), locale)}</span>}
      >
        {items.length === 0 ? (
          <p className="rounded-card border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            {tPages("orderDetailNoLineItems")}
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <OrderPreviewLineItem key={item.public_id} item={item} currencySymbol={currencySymbol} />
            ))}
          </ul>
        )}
      </Section>

      <Section title={tPages("orderDetailPaymentTitle")}>
        <dl className={cn("space-y-1.5 text-sm", numClass)}>
          <Row label={tPages("orderDetailSubtotalBeforeDiscount")}>{amount(order.subtotal_before_discount)}</Row>
          {discount > 0 ? <Row label={tPages("orderDetailDiscount")}>−{amount(discount)}</Row> : null}
          <Row label={tPages("orderDetailShippingCost")}>{shipping > 0 ? amount(shipping) : "—"}</Row>
          <Row label={tPages("orderDetailTotal")} strong>
            {amount(order.total)}
          </Row>
        </dl>
        {paidBy || reference ? (
          <dl className="mt-3 space-y-1.5 rounded-card border border-border/70 bg-muted/20 p-3 text-sm">
            {paidBy ? <Row label={tPages("orderDetailPaymentProviderLabel")}>{paidBy}</Row> : null}
            {reference ? (
              <Row label={tPages("orderDetailTransactionIdLabel")}>
                <span className="break-all">{reference}</span>
              </Row>
            ) : null}
            {order.payer_number ? (
              <Row label={tPages("orderDetailPayerNumberLabel")}>
                <span className={numClass}>{order.payer_number}</span>
              </Row>
            ) : null}
          </dl>
        ) : null}
      </Section>

      <Section title={tNote("title")}>
        {canEdit ? (
          <PanelNote key={order.public_id} order={order} onSaved={onNoteSaved} />
        ) : order.merchant_note ? (
          <p className="whitespace-pre-wrap text-sm text-foreground">{order.merchant_note}</p>
        ) : (
          <p className="text-sm text-muted-foreground">{tNote("teamOnly")}</p>
        )}
      </Section>
    </div>
  );
}

/** The note, written in place. Keyed by order, so moving to the next order starts from its own note. */
function PanelNote({ order, onSaved }: { order: Order; onSaved: (note: OrderNote) => void }) {
  const draft = useOrderNoteDraft(order, { onSaved });
  return <OrderNoteForm draft={draft} orderNumber={order.order_number} />;
}
