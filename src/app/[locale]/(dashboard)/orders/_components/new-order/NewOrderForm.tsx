"use client";

import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Package, Trash } from "lucide-react";
import { useBranding } from "@/context/BrandingContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { DeliveryPicker } from "@/components/orders/DeliveryPicker";
import { VariantChips } from "@/components/orders/VariantChips";
import { pickArea } from "@/lib/orders/delivery-picker";
import { resolveOrderLineImageUrl } from "@/lib/orders/resolve-order-line-image";
import { newOrderLinePrice } from "@/lib/orders/new-order-line-price";
import { DistrictPicker } from "@/components/orders/DistrictPicker";
import { numberTextClass } from "@/lib/number-font";
import { cn } from "@/lib/utils";
import { useEnterNavigation } from "@/hooks/useEnterNavigation";
import { PageHint } from "@/components/page/PageHint";
import { CloseButton } from "../CloseButton";
import { useNewOrder } from "./useNewOrder";

const FORM_ID = "new-order-form";

/**
 * The new order form on the right of the Orders page, where an open order shows (owner, 2026-12-03:
 * Add order no longer opens its own page). The same fields as the old page: the order's details on
 * one card, its products on the other, side by side once the right side has the room. Cancel (× on a
 * phone, where it covers the list) asks the page to close it; a saved order goes to `onCreated`.
 */
export function NewOrderForm({
  abandonedId,
  onCreated,
  onCancel,
  onDirtyChange,
}: {
  /** The abandoned checkout the form starts from (the address's `&abandoned=`), or none. */
  abandonedId: string | null;
  /** The saved order's public id, so the page opens it. */
  onCreated: (publicId: string) => void;
  onCancel: () => void;
  /** Whether the merchant has typed something, so the page can ask before leaving. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const locale = useLocale();
  const numClass = numberTextClass(locale);
  const tPages = useTranslations("pages");
  const tHints = useTranslations("pageHints");
  const tCommon = useTranslations("common");
  const tView = useTranslations("orderView");
  const { currencySymbol } = useBranding();
  const {
    saving,
    touched,
    fromAbandoned,
    fieldErrors,
    form,
    updateForm,
    items,
    query,
    results,
    searching,
    showResults,
    setShowResults,
    searchRef,
    variantsByProductId,
    variantsLoadingByProductId,
    shippingZones,
    displayTotal,
    pricingPreview,
    pricingDisplay,
    handleSearch,
    addProduct,
    updateItem,
    removeItem,
    handleSubmit,
  } = useNewOrder({ abandonedId, onCreated });
  useEffect(() => {
    onDirtyChange(touched);
    return () => onDirtyChange(false);
  }, [touched, onDirtyChange]);
  // Error text is handled via toasts; keep inline field highlighting only.
  const { handleKeyDown } = useEnterNavigation(() => {
    const element = document.getElementById(FORM_ID);
    if (element instanceof HTMLFormElement) element.requestSubmit();
  });

  return (
    <article aria-labelledby="new-order-title" className="space-y-5">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 id="new-order-title" className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {tPages("orderNewTitle")}
            </h2>
            <PageHint>{tHints("orderNew")}</PageHint>
            <span className="ml-auto md:hidden">
              <CloseButton label={tView("close")} onClose={onCancel} />
            </span>
          </div>
          {fromAbandoned ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {tPages("orderNewFromAbandoned", { who: fromAbandoned.name || fromAbandoned.phone })}
            </p>
          ) : null}
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={onCancel}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            className="flex-1 sm:flex-none"
            loading={saving}
            disabled={items.length === 0}
          >
            {tPages("orderNewCreateOrder")}
          </Button>
        </div>
      </header>

      {/* Side by side once the right side has the room (its own width: the list and the menu take some). */}
      <div className="@container">
        <form id={FORM_ID} onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 @6xl:grid-cols-2 @6xl:items-start">
          <Card>
            <CardHeader className="border-b border-border/50">
              <CardTitle>{tPages("orderNewOrderDetailsTitle")}</CardTitle>
              <CardDescription>{tPages("orderNewOrderDetailsDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label={tPages("orderNewName")} required error={fieldErrors.shipping_name}>
                  <Input
                    id="order-shipping-name"
                    type="text"
                    required
                    value={form.shipping_name}
                    onChange={(e) => updateForm({ shipping_name: e.target.value })}
                    placeholder={tPages("orderNewNamePlaceholder")}
                    aria-invalid={!!fieldErrors.shipping_name}
                    className={cn(fieldErrors.shipping_name && "border-destructive")}
                    onKeyDown={handleKeyDown}
                  />
                </FormField>

                <FormField label={tPages("orderNewPhone")} required error={fieldErrors.phone}>
                  <Input
                    id="order-phone"
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => updateForm({ phone: e.target.value })}
                    placeholder={tPages("orderNewPhonePlaceholder")}
                    aria-invalid={!!fieldErrors.phone}
                    className={cn(fieldErrors.phone && "border-destructive")}
                    onKeyDown={handleKeyDown}
                  />
                </FormField>

                <FormField label={tPages("orderNewEmail")} error={fieldErrors.email}>
                  <Input
                    id="order-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => updateForm({ email: e.target.value })}
                    placeholder={tPages("orderNewEmailPlaceholder")}
                    aria-invalid={!!fieldErrors.email}
                    className={cn(fieldErrors.email && "border-destructive")}
                    onKeyDown={handleKeyDown}
                  />
                </FormField>

                <FormField
                  label={tPages("orderFormRoadVillage")}
                  required
                  error={fieldErrors.village}
                >
                  <Input
                    id="order-village"
                    type="text"
                    required
                    value={form.village}
                    onChange={(e) => updateForm({ village: e.target.value })}
                    placeholder={tPages("orderFormRoadVillagePlaceholder")}
                    aria-invalid={!!fieldErrors.village}
                    className={cn(fieldErrors.village && "border-destructive")}
                    onKeyDown={handleKeyDown}
                  />
                </FormField>

                <FormField
                  label={tPages("orderFormThana")}
                  required
                  error={fieldErrors.thana}
                >
                  <Input
                    id="order-thana"
                    type="text"
                    required
                    value={form.thana}
                    onChange={(e) => updateForm({ thana: e.target.value })}
                    placeholder={tPages("orderFormThanaPlaceholder")}
                    aria-invalid={!!fieldErrors.thana}
                    className={cn(fieldErrors.thana && "border-destructive")}
                    onKeyDown={handleKeyDown}
                  />
                </FormField>

                <div className="sm:col-span-2">
                  <FormField
                    label={tPages("orderFormDistrict")}
                    required
                    htmlFor="order-district"
                    error={fieldErrors.district}
                  >
                    <DistrictPicker
                      id="order-district"
                      value={form.district}
                      onChange={(district) => updateForm({ district })}
                      invalid={!!fieldErrors.district}
                    />
                  </FormField>
                </div>

                <div className="sm:col-span-2">
                  <DeliveryPicker
                    zones={shippingZones}
                    zoneId={form.shipping_zone_public_id}
                    display={pricingDisplay}
                    preview={pricingPreview}
                    currencySymbol={currencySymbol}
                    onPickArea={(zonePublicId) => updateForm(pickArea(zonePublicId))}
                    onPickOption={(methodPublicId) => updateForm({ shipping_method_public_id: methodPublicId })}
                  />
                  {fieldErrors.shipping_zone_public_id ? (
                    <p className="mt-1.5 text-xs text-destructive">{fieldErrors.shipping_zone_public_id}</p>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-border/50">
              <CardTitle>{tPages("orderNewItemsTitle")}</CardTitle>
              <CardDescription>{tPages("orderNewItemsDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div ref={searchRef} className="relative">
                <Input
                  type="text"
                  value={query}
                  onChange={(e) => handleSearch(e.target.value)}
                  onFocus={() => results.length > 0 && setShowResults(true)}
                  placeholder={tPages("orderNewSearchProductsPlaceholder")}
                  onKeyDown={handleKeyDown}
                />
                {searching && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                )}

                {showResults && results.length > 0 && (
                  <div className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto border border-card-border bg-card shadow-lg">
                    {results.map((product) => (
                      <button
                        key={product.public_id}
                        type="button"
                        onClick={() => addProduct(product)}
                        disabled={!product.public_id}
                        className="flex w-full items-center px-4 py-2.5 text-left text-sm hover:bg-muted"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">
                            {product.name || tPages("orderNewProductUnavailable")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            <span className={numClass}>
                              {currencySymbol}
                              {Number(product.price || 0).toLocaleString()}
                            </span>{" "}
                            · {tPages("orderNewStock")}:{" "}
                            <span className={numClass}>
                              {product.available_quantity ?? product.total_stock ?? 0}
                            </span>
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto border border-border/70">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className="th">{tPages("orderNewColProduct")}</th>
                      <th className="th">{tPages("orderNewColVariant")}</th>
                      <th className="th">{tPages("orderNewColQty")}</th>
                      <th className="th">{tPages("orderNewColPrice")}</th>
                      <th className="th text-right">{tPages("orderNewColDelete")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-3 py-8 text-center text-sm text-muted-foreground"
                        >
                          {tPages("orderNewEmptyLineItems")}
                        </td>
                      </tr>
                    ) : (
                      items.map((item, index) => {
                        const variants = variantsByProductId[item.product_public_id] ?? [];
                        const loadingVariants =
                          variantsLoadingByProductId[item.product_public_id] ?? false;
                        const selectedVariant =
                          item.variant_public_id != null
                            ? variants.find((v) => v.public_id === item.variant_public_id) ?? null
                            : null;
                        const rowVariantErr =
                          fieldErrors[`items.${index}.variant_public_id`];
                        const rowProductErr = fieldErrors[`items.${index}.product_public_id`];
                        const imageUrl = resolveOrderLineImageUrl(item.product_image);
                        const rowQtyErr = fieldErrors[`items.${index}.quantity`];
                        const linePrice = newOrderLinePrice({
                          variantPrice: selectedVariant?.effective_price,
                          productPrice: item.product_price,
                          // The preview prices the lines in the form's order.
                          previewUnit:
                            pricingPreview?.lines?.length === items.length
                              ? pricingPreview.lines[index]?.unit_price
                              : null,
                        });
                        return (
                          <tr key={item.key} className="bg-card">
                            <td className="px-3 py-2">
                              {/* The product's photo, a big square, with its name beside it (owner,
                                  2026-12-03); the name wraps in a narrow block, so a long one takes more
                                  lines rather than widening the column (owner, 2026-12-03). */}
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="size-24 shrink-0 overflow-hidden rounded-card bg-muted">
                                  {imageUrl ? (
                                    <img src={imageUrl} alt="" className="size-full object-cover" />
                                  ) : (
                                    <div className="flex size-full items-center justify-center">
                                      <Package className="size-6 text-muted-foreground" aria-hidden />
                                    </div>
                                  )}
                                </div>
                                <p className="line-clamp-4 w-40 min-w-0 break-words font-medium text-foreground">
                                  {item.product_name}
                                </p>
                              </div>
                              {rowProductErr && (
                                <p className="mt-1 text-xs text-destructive">{rowProductErr}</p>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex min-w-[190px] flex-col gap-1">
                                <VariantChips
                                  variants={variants}
                                  pickedId={item.variant_public_id}
                                  loading={loadingVariants}
                                  onPick={(variantPublicId) => updateItem(item.key, "variant_public_id", variantPublicId)}
                                />
                                {rowVariantErr && <p className="text-xs text-destructive">{rowVariantErr}</p>}
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <Input
                                size="sm"
                                type="number"
                                min={1}
                                value={item.quantity}
                                onChange={(e) =>
                                  updateItem(
                                    item.key,
                                    "quantity",
                                    Math.max(
                                      1,
                                      Math.min(
                                        parseInt(e.target.value) || 1,
                                        selectedVariant?.available_quantity ?? Number.MAX_SAFE_INTEGER,
                                      ),
                                    )
                                  )
                                }
                                className={cn(
                                  "w-20 text-center",
                                  numClass,
                                  rowQtyErr && "border-destructive",
                                )}
                                aria-invalid={!!rowQtyErr}
                                onKeyDown={handleKeyDown}
                              />
                              {rowQtyErr && (
                                <p className="mt-1 text-xs text-destructive">{rowQtyErr}</p>
                              )}
                            </td>
                            {/* The price comes from the product and its size or colour, shown, never
                                typed (the owner, 2026-12-03); the API prices the line the same way. */}
                            <td className={cn("whitespace-nowrap px-3 py-2 font-medium text-foreground", numClass)}>
                              {linePrice != null
                                ? `${currencySymbol}${Number(linePrice).toLocaleString()}`
                                : "—"}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => removeItem(item.key)}
                                className="text-muted-foreground hover:text-destructive"
                                aria-label={tPages("orderNewRemoveItemAria")}
                              >
                                <Trash className="size-4" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-border pt-4">
                <span className="text-sm text-muted-foreground">{tPages("orderNewEstimatedTotal")}</span>
                <span className={`text-lg font-semibold text-foreground ${numClass}`}>
                  {pricingDisplay === "totals" || pricingDisplay === "empty"
                    ? `${currencySymbol}${displayTotal.toLocaleString()}`
                    : "—"}
                </span>
              </div>
              {pricingDisplay === "totals" && pricingPreview && (
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p>
                    {tPages("orderNewSubtotalBeforeDiscount")}:{" "}
                    <span className={numClass}>
                      {currencySymbol}
                      {Number(pricingPreview.subtotal_before_discount || 0).toLocaleString()}
                    </span>
                  </p>
                  <p>
                    {tPages("orderNewDiscount")}: −
                    <span className={numClass}>
                      {currencySymbol}
                      {Number(pricingPreview.discount_total || 0).toLocaleString()}
                    </span>
                  </p>
                  <p>
                    {tPages("orderNewSubtotalAfterDiscount")}:{" "}
                    <span className={numClass}>
                      {currencySymbol}
                      {Number(pricingPreview.subtotal_after_discount || 0).toLocaleString()}
                    </span>
                  </p>
                  <p>
                    {tPages("orderNewShippingLine")}:{" "}
                    <span className={numClass}>
                      {currencySymbol}
                      {Number(pricingPreview.shipping_cost || 0).toLocaleString()}
                    </span>
                  </p>
                  <p className="font-medium text-foreground">
                    {tPages("orderNewTotalLine")}:{" "}
                    <span className={numClass}>
                      {currencySymbol}
                      {Number(pricingPreview.total || 0).toLocaleString()}
                    </span>
                  </p>
                </div>
              )}
              {pricingDisplay === "unavailable" && (
                <p className="text-xs text-muted-foreground">{tPages("toastDescTotalsPreviewPaused")}</p>
              )}
            </CardContent>
          </Card>
        </form>
      </div>
    </article>
  );
}
