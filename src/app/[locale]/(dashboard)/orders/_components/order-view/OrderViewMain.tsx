"use client";

import { useEffect, type ReactNode } from "react";
import { Banknote } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { OrderLineProductCard } from "@/components/orders/order-line-product-card";
import { OrderNoteForm, useOrderNoteDraft } from "@/components/orders/order-note";
import { OrderPreviewLineItem } from "@/components/orders/order-preview/OrderPreviewLineItem";
import { ProductSearchBar } from "@/components/orders/product-search-bar";
import { WalletLogo } from "@/components/payments/WalletLogo";
import { Select } from "@/components/ui/select";
import { useBranding } from "@/context/BrandingContext";
import { toLocaleDigits } from "@/lib/locale-digits";
import { numberTextClass } from "@/lib/number-font";
import type { OrderNote } from "@/lib/orders/order-note";
import { PAYMENT_STATUS_BADGE } from "@/lib/orders/order-tones";
import { formatOrderPaymentStatusLabel, formatPaymentProviderLabel } from "@/lib/orders/payment-statuses";
import { WALLET_TONE, walletOf } from "@/lib/payment-numbers";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import { LoadFailed } from "./OrderView";
import type { OrderEdit } from "./useOrderEdit";

/**
 * Each card's place when the open order is one column (owner, 2026-12-03: on a phone, who orders and whether to trust
 * them before the money). Wider, the two columns keep their own order; narrower, they open into one list
 * (`@max-3xl:contents`) and these places set it. Written out in full: Tailwind only builds classes it can read.
 */
export const PHONE_ORDER = {
  products: "@max-3xl:order-1",
  customer: "@max-3xl:order-2",
  fraud: "@max-3xl:order-3",
  bill: "@max-3xl:order-4",
  note: "@max-3xl:order-5",
  progress: "@max-3xl:order-6",
  courier: "@max-3xl:order-7",
} as const;

/** One of the open order's cards: a title, what sits at its right, and its body. */
export function ViewCard({
  title,
  aside,
  className,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("rounded-card border border-card-border bg-card p-4 md:p-5", className)}>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {aside}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function MoneyRow({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "mt-2 border-t border-border pt-2.5 font-semibold text-foreground")}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  );
}

/**
 * The order itself, the open order's left column: its products, the bill (with how it is paid) and the
 * team's note, written in place. Products come with the whole order.
 * While the order is edited, the products take the search and the editable lines, and the bill the
 * delivery zone, the shipping method and the new total.
 */
export function OrderViewMain({
  order,
  whole,
  canEdit,
  edit,
  loadFailed,
  onRetry,
  onNoteSaved,
  onNoteChanged,
}: {
  order: Order;
  /** The whole order, once it came (the list's row has no items). */
  whole: Order | undefined;
  canEdit: boolean;
  edit: OrderEdit;
  loadFailed: boolean;
  onRetry: () => void;
  onNoteSaved: (note: OrderNote) => void;
  /** The note has words not saved yet, so leaving the order asks first. */
  onNoteChanged: (changed: boolean) => void;
}) {
  const t = useTranslations("orderView");
  const tPages = useTranslations("pages");
  const tNote = useTranslations("orderNote");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const format = useFormatter();
  const numClass = numberTextClass(locale);
  const { currencySymbol } = useBranding();
  const amount = (value: string | number | undefined) => `${currencySymbol}${Number(value || 0).toLocaleString()}`;

  const items = whole?.items;
  const count = items?.length ?? order.items_count;
  const discount = Number(order.discount_total || 0);
  const shipping = Number(order.shipping_cost || 0);
  const wallet = walletOf(order.payment_provider);
  const reference = (order.transaction_id || "").trim();
  const payment = (order.payment_status || "none").toLowerCase();
  const note = order.merchant_note ?? "";
  const editing = edit.editing;
  const referenceRows = (
    <>
      {reference ? (
        <MoneyRow label={tPages("orderDetailTransactionIdLabel")}>
          <span className="break-all font-mono text-xs">{reference}</span>
        </MoneyRow>
      ) : null}
      {order.payer_number ? (
        <MoneyRow label={tPages("orderDetailPayerNumberLabel")}>
          <span className={numClass}>{order.payer_number}</span>
        </MoneyRow>
      ) : null}
    </>
  );
  const method = order.shipping_method_public_id
    ? edit.methods.find((one) => one.public_id === order.shipping_method_public_id)?.name
    : null;

  return (
    <div className="flex min-w-0 flex-col gap-4 @max-3xl:contents">
      <ViewCard
        className={PHONE_ORDER.products}
        title={
          <>
            {t("products")}
            {typeof count === "number" ? (
              <span className={cn("ml-1.5 font-normal text-muted-foreground", numClass)}>
                ({toLocaleDigits(String(count), locale)})
              </span>
            ) : null}
          </>
        }
      >
        {editing ? (
          <div className="space-y-3">
            <div className="-mx-4 -mt-1 md:-mx-5 [&>div]:py-0 [&>div]:pb-1">
              <ProductSearchBar
                value={edit.search.query}
                onValueChange={edit.search.change}
                searchingProducts={edit.search.searching}
                showProductResults={edit.search.showing}
                productResults={edit.search.results}
                currencySymbol={currencySymbol}
                onSelectProduct={edit.search.pick}
                onDismissResults={edit.search.dismiss}
              />
            </div>
            {edit.lines.length === 0 ? (
              <p className="rounded-card border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                {tPages("orderDetailNoLineItems")}
              </p>
            ) : (
              <div className="@container">
                <div className="grid gap-3 @md:grid-cols-2">
                  {edit.lines.map((line) => {
                    const lineEdit = edit.lineEdit(line);
                    const variants = line.product_public_id ? (edit.variantsByProductId[line.product_public_id] ?? []) : [];
                    const chosen = variants.find((one) => one.public_id === lineEdit.variant_public_id) ?? null;
                    return (
                      <OrderLineProductCard
                        key={line.key}
                        item={line}
                        editing
                        currencySymbol={currencySymbol}
                        edit={lineEdit}
                        variants={variants}
                        variantsLoading={
                          line.product_public_id ? (edit.variantsLoadingByProductId[line.product_public_id] ?? false) : false
                        }
                        onQuantityChange={(e) => edit.setQuantity(line, e.target.value, chosen?.available_quantity)}
                        onVariantChange={(e) => edit.setVariant(line, e.target.value)}
                        onVariantFocus={() => edit.loadVariants(line)}
                        onRemove={() => edit.removeLine(line)}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : items ? (
          items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tPages("orderDetailNoLineItems")}</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {items.map((item) => (
                <OrderPreviewLineItem
                  key={item.public_id}
                  item={item}
                  currencySymbol={currencySymbol}
                  className="rounded-none border-0 bg-transparent px-0 py-3 first:pt-0 last:pb-0 md:px-0 md:py-3"
                />
              ))}
            </ul>
          )
        ) : loadFailed ? (
          <LoadFailed message={t("loadFailed")} retry={tCommon("toastActionRetry")} onRetry={onRetry} />
        ) : (
          <div className="space-y-3" aria-busy>
            <div className="h-14 animate-pulse rounded-card bg-muted/70" />
            <div className="h-14 animate-pulse rounded-card bg-muted/50" />
          </div>
        )}
      </ViewCard>

      <ViewCard title={t("bill")} className={PHONE_ORDER.bill}>
        {editing ? (
          <div className="mb-4 grid gap-3 @container sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">
                {tPages("orderNewDeliveryZone")}
                <span className="ml-0.5 text-destructive">*</span>
              </span>
              <Select
                value={edit.form.shipping_zone_public_id}
                onChange={(e) => edit.setField("shipping_zone_public_id", e.target.value)}
              >
                <option value="">{tPages("orderNewSelectZone")}</option>
                {edit.zones.map((zone) => (
                  <option key={zone.public_id} value={zone.public_id}>
                    {zone.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">{tPages("orderNewShippingMethod")}</span>
              <Select
                value={edit.form.shipping_method_public_id}
                onChange={(e) => edit.setField("shipping_method_public_id", e.target.value)}
              >
                <option value="">{tPages("orderNewShippingMethodAuto")}</option>
                {edit.methods.map((one) => (
                  <option key={one.public_id} value={one.public_id}>
                    {one.name}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        ) : null}
        {editing ? (
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {tPages("orderDetailSavedPersisted")}
          </p>
        ) : null}
        <dl className={cn("space-y-1.5 text-sm", numClass)}>
          <MoneyRow label={tPages("orderDetailSubtotalBeforeDiscount")}>{amount(order.subtotal_before_discount)}</MoneyRow>
          {discount > 0 ? <MoneyRow label={tPages("orderDetailDiscount")}>−{amount(discount)}</MoneyRow> : null}
          {discount > 0 ? (
            <MoneyRow label={tPages("orderDetailSubtotalAfterDiscount")}>{amount(order.subtotal_after_discount)}</MoneyRow>
          ) : null}
          <MoneyRow label={tPages("orderDetailShippingCost")}>{shipping > 0 ? amount(shipping) : "—"}</MoneyRow>
          {method ? <MoneyRow label={tPages("orderDetailShippingMethodLabel")}>{method}</MoneyRow> : null}
          <MoneyRow label={tPages("orderDetailTotal")} strong>
            {amount(order.total)}
          </MoneyRow>
        </dl>
        {editing ? (
          <div className="mt-4 border-t border-border pt-3">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {tPages("orderDetailNewTotalPreview")}
            </p>
            {edit.pricing.display === "totals" && edit.pricing.preview ? (
              <dl className={cn("space-y-1.5 text-sm", numClass)}>
                <MoneyRow label={tPages("orderDetailSubtotalBeforeDiscount")}>
                  {amount(edit.pricing.preview.subtotal_before_discount)}
                </MoneyRow>
                {Number(edit.pricing.preview.discount_total) > 0 ? (
                  <MoneyRow label={tPages("orderDetailDiscount")}>−{amount(edit.pricing.preview.discount_total)}</MoneyRow>
                ) : null}
                <MoneyRow label={tPages("orderDetailShippingCost")}>
                  {Number(edit.pricing.preview.shipping_cost) > 0 ? amount(edit.pricing.preview.shipping_cost) : "—"}
                </MoneyRow>
                <MoneyRow label={tPages("orderDetailTotal")} strong>
                  {amount(edit.pricing.preview.total)}
                </MoneyRow>
              </dl>
            ) : edit.pricing.display === "chooseZone" ? (
              <p className="text-sm text-muted-foreground">{tPages("orderNewSelectZoneForPreview")}</p>
            ) : edit.pricing.display === "unavailable" ? (
              <p className="text-sm text-muted-foreground">{tPages("toastDescTotalsPreviewPaused")}</p>
            ) : edit.pricing.display === "calculating" ? (
              <p className="text-sm text-muted-foreground">{tPages("orderDetailCalculating")}</p>
            ) : null}
          </div>
        ) : null}
        {wallet ? (
          // A bKash or Nagad payment in the wallet's own colour, its logo naming it (owner, 2026-12-03).
          <div data-wallet={wallet} className={cn("mt-3 rounded-card border p-3 text-sm", WALLET_TONE[wallet].panel)}>
            <div className="flex items-center justify-between gap-3">
              <WalletLogo
                wallet={wallet}
                width={wallet === "bkash" ? 238 : 223}
                height={100}
                className="h-5"
                label={formatPaymentProviderLabel(wallet, (key) => tPages(key))}
              />
              {PAYMENT_STATUS_BADGE[payment] ? (
                <span className={cn("inline-flex rounded-ui px-2 py-0.5 text-xs font-medium", PAYMENT_STATUS_BADGE[payment])}>
                  {formatOrderPaymentStatusLabel(payment, (key) => tPages(key))}
                </span>
              ) : null}
            </div>
            {reference || order.payer_number ? <dl className="mt-2 space-y-1.5">{referenceRows}</dl> : null}
          </div>
        ) : reference || payment !== "none" ? (
          <dl className="mt-3 space-y-1.5 rounded-card bg-muted/60 p-3 text-sm">
            <MoneyRow label={tPages("filtersPaymentStatus")}>
              {formatOrderPaymentStatusLabel(order.payment_status, (key) => tPages(key))}
            </MoneyRow>
            {referenceRows}
          </dl>
        ) : (
          <p className="mt-3 flex items-center gap-2.5 rounded-card bg-muted/60 p-3 text-sm text-foreground">
            <Banknote className="size-4 text-muted-foreground" aria-hidden />
            {t("cashOnDelivery")}
          </p>
        )}
      </ViewCard>

      {canEdit ? (
        <NoteCard key={order.public_id} order={order} onSaved={onNoteSaved} onChanged={onNoteChanged} className={PHONE_ORDER.note} />
      ) : (
        <ViewCard title={tNote("title")} className={PHONE_ORDER.note}>
          {note ? (
            <div>
              <p className="whitespace-pre-wrap text-sm text-foreground">{note}</p>
              {order.merchant_note_updated_at ? (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {tNote("by", {
                    name: order.merchant_note_updated_by ?? "",
                    when: format.relativeTime(new Date(order.merchant_note_updated_at), new Date()),
                  })}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noNote")}</p>
          )}
        </ViewCard>
      )}
    </div>
  );
}

/** The team's note, written in place under its heading (owner, 2026-12-02: no pop-up). */
function NoteCard({
  order,
  onSaved,
  onChanged,
  className,
}: {
  order: Order;
  onSaved: (note: OrderNote) => void;
  onChanged: (changed: boolean) => void;
  className: string;
}) {
  const tNote = useTranslations("orderNote");
  const draft = useOrderNoteDraft(order, { onSaved });
  useEffect(() => {
    onChanged(draft.changed);
    return () => onChanged(false);
  }, [draft.changed, onChanged]);
  return (
    <ViewCard title={tNote("title")} className={className}>
      <OrderNoteForm draft={draft} orderNumber={order.order_number} />
    </ViewCard>
  );
}
