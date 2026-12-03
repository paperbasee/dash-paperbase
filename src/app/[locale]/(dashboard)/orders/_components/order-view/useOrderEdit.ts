"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import type { LineItemEdit } from "@/components/orders/order-line-product-card";
import { useOrderEditorVariants } from "@/hooks/useOrderEditorVariants";
import { useShippingZonesQuery } from "@/hooks/useShippingZonesQuery";
import api from "@/lib/api";
import { orderLineEditKey, type EditableOrderItem } from "@/lib/orders/editable-order-item";
import { orderEditPayload, type OrderEditForm } from "@/lib/orders/order-edit-payload";
import { ensureOrderEditorVariants } from "@/lib/orders/order-editor-variants";
import {
  pricingPreviewDisplay,
  shouldRequestPricingPreview,
  type PricingPreviewDisplay,
} from "@/lib/orders/order-pricing-preview";
import { pickArea as pickAreaFields } from "@/lib/orders/delivery-picker";
import { createProductSearchScheduler } from "@/lib/orders/product-search-scheduler";
import { splitShippingAddressForForm } from "@/lib/orders/shipping-address-parts";
import { notify } from "@/notifications";
import type { Order, OrderPricingPreview, PaginatedResponse, Product } from "@/types";

const EMPTY_FORM: OrderEditForm = {
  shipping_name: "",
  phone: "",
  email: "",
  village: "",
  thana: "",
  district: "",
  shipping_zone_public_id: "",
  shipping_method_public_id: "",
};

/** A saved line as the editor holds it. */
function editableLine(item: NonNullable<Order["items"]>[number]): EditableOrderItem {
  return {
    key: item.public_id,
    public_id: item.public_id,
    product: item.product ?? null,
    product_public_id: item.product_public_id ?? null,
    product_name: item.product_name,
    product_name_snapshot: item.product_name_snapshot ?? item.product_name,
    variant_snapshot: item.variant_snapshot ?? null,
    product_brand: item.product_brand,
    product_image: item.product_image,
    status: item.status,
    is_unavailable: item.is_unavailable,
    in_your_categories: item.in_your_categories,
    variant_public_id: item.variant_public_id ?? null,
    quantity: item.quantity,
    unit_price: String(item.unit_price),
    unit_price_snapshot: item.unit_price_snapshot ?? String(item.unit_price),
    original_price: item.original_price,
    line_subtotal: item.line_subtotal,
    line_total: item.line_total,
    catalog_unit_price: item.catalog_unit_price ?? null,
    catalog_list_price: item.catalog_list_price ?? null,
    variant_option_labels: item.variant_option_labels,
    variant_sku: item.variant_sku,
    variant_inventory_quantity: item.variant_inventory_quantity,
    isNew: false,
  };
}

export type OrderEdit = ReturnType<typeof useOrderEdit>;

/**
 * Editing the open order in place (owner, 2026-12-02: the order's own page is gone): its products
 * (search to add, size, colour and quantity, take out), the customer and address, the delivery
 * area and option (the delivery picker), and the new total while it changes.
 * `onSaved` gets the order the API saved.
 */
export function useOrderEdit({ order, onSaved }: { order: Order | undefined; onSaved: (fresh: Order) => void }) {
  const tPages = useTranslations("pages");
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<OrderEditForm>(EMPTY_FORM);
  /** The form as editing started; an unchanged address is not re-sent. */
  const initialFormRef = useRef<OrderEditForm | null>(null);
  const [lines, setLines] = useState<EditableOrderItem[]>([]);
  const [edits, setEdits] = useState<Record<string, LineItemEdit>>({});
  const [preview, setPreview] = useState<OrderPricingPreview | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [showing, setShowing] = useState(false);

  const { data: zones = [] } = useShippingZonesQuery({ enabled: editing });

  // Debounced, newest-query-wins product search (a request per pause, not per keystroke).
  const [productSearch] = useState(() =>
    createProductSearchScheduler(
      async (text, signal) => {
        const { data } = await api.get<PaginatedResponse<Product>>("admin/products/", {
          params: { search: text, status: "active" },
          signal,
        });
        return data.results ?? [];
      },
      {
        onSearching: () => setSearching(true),
        onResults: (found) => {
          setResults(found);
          setShowing(true);
        },
        onError: () => setResults([]),
        onSettled: () => setSearching(false),
        onCleared: () => {
          setResults([]);
          setShowing(false);
          setSearching(false);
        },
      },
    ),
  );
  useEffect(() => () => productSearch.cancel(), [productSearch]);

  const productIds = useMemo(() => {
    if (!editing) return [];
    return [...new Set(lines.map((line) => line.product_public_id).filter((id): id is string => Boolean(id)))];
  }, [editing, lines]);
  // One shared cache entry per product, loaded together: an Edit click costs one request.
  const { variantsByProductId, variantsLoadingByProductId } = useOrderEditorVariants(productIds);

  function resetSearch() {
    productSearch.cancel();
    setQuery("");
    setResults([]);
    setSearching(false);
    setShowing(false);
  }

  function start() {
    if (!order) return;
    const address = splitShippingAddressForForm(order.shipping_address, order.district);
    const initial: OrderEditForm = {
      shipping_name: order.shipping_name,
      phone: order.phone,
      email: order.email,
      village: address.village,
      thana: address.thana,
      district: (order.district ?? "").trim(),
      shipping_zone_public_id: order.shipping_zone_public_id ?? "",
      shipping_method_public_id: order.shipping_method_public_id ?? "",
    };
    initialFormRef.current = initial;
    setForm(initial);
    const saved = order.items ?? [];
    setLines(saved.map(editableLine));
    setEdits(
      Object.fromEntries(
        saved.map((item) => [
          item.public_id,
          { variant_public_id: item.variant_public_id ?? null, quantity: item.quantity, unit_price: String(item.unit_price) },
        ]),
      ),
    );
    setPreview(null);
    resetSearch();
    setEditing(true);
  }

  function cancel() {
    resetSearch();
    setPreview(null);
    setEditing(false);
  }

  /** Lines the preview can price: a line whose product was deleted is not sent. */
  const pricedLines = useMemo(() => lines.filter((line) => line.product_public_id), [lines]);

  useEffect(() => {
    setPreviewFailed(false);
    if (
      !editing ||
      !shouldRequestPricingPreview({ lineCount: pricedLines.length, zonePublicId: form.shipping_zone_public_id })
    ) {
      // The API cannot price an order without a zone: do not ask, and drop older totals.
      setPreview(null);
      return;
    }
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      const items = pricedLines.map((line) => {
        const edit = edits[orderLineEditKey(line)];
        return {
          product_public_id: line.product_public_id,
          variant_public_id: edit?.variant_public_id ?? line.variant_public_id ?? null,
          quantity: edit?.quantity ?? line.quantity,
        };
      });
      api
        .post<OrderPricingPreview>(
          "admin/orders/pricing-preview/",
          {
            shipping_zone_public_id: form.shipping_zone_public_id,
            shipping_method_public_id: form.shipping_method_public_id || null,
            items,
          },
          { signal: abort.signal },
        )
        .then(({ data }) => setPreview(data))
        .catch(() => {
          if (abort.signal.aborted) return;
          setPreview(null);
          setPreviewFailed(true);
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [editing, pricedLines, edits, form.shipping_zone_public_id, form.shipping_method_public_id]);

  const pricing: { display: PricingPreviewDisplay; preview: OrderPricingPreview | null } = {
    display: pricingPreviewDisplay({
      lineCount: pricedLines.length,
      zonePublicId: form.shipping_zone_public_id,
      hasPreview: preview != null,
      failed: previewFailed,
    }),
    preview,
  };

  const setField = useCallback(<K extends keyof OrderEditForm>(key: K, value: OrderEditForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  /** An area picked: its cheapest option is priced until another is picked (lib/orders/delivery-picker.ts). */
  const pickArea = useCallback(
    (zonePublicId: string) => setForm((prev) => ({ ...prev, ...pickAreaFields(zonePublicId) })),
    [],
  );
  const pickOption = useCallback(
    (methodPublicId: string) => setForm((prev) => ({ ...prev, shipping_method_public_id: methodPublicId })),
    [],
  );

  function lineEdit(line: EditableOrderItem): LineItemEdit {
    return (
      edits[orderLineEditKey(line)] ?? {
        variant_public_id: line.variant_public_id ?? null,
        quantity: line.quantity,
        unit_price: String(line.unit_price),
      }
    );
  }

  /** A quantity typed in, kept between 1 and what the chosen size or colour has in stock. */
  function setQuantity(line: EditableOrderItem, raw: string, inStock: number | null | undefined) {
    const quantity = Math.max(1, Math.min(parseInt(raw, 10) || 1, inStock ?? Number.MAX_SAFE_INTEGER));
    setEdits((prev) => ({ ...prev, [orderLineEditKey(line)]: { ...lineEdit(line), quantity } }));
  }

  function setVariant(line: EditableOrderItem, raw: string) {
    setEdits((prev) => ({ ...prev, [orderLineEditKey(line)]: { ...lineEdit(line), variant_public_id: raw || null } }));
  }

  function loadVariants(line: EditableOrderItem) {
    if (line.product_public_id) ensureOrderEditorVariants(queryClient, line.product_public_id);
  }

  function removeLine(line: EditableOrderItem) {
    setLines((prev) => prev.filter((one) => one.key !== line.key));
  }

  function pick(product: Product) {
    if (!product.public_id) return;
    // A search still pending for a newer query must not reopen the results after the pick.
    resetSearch();
    // Adding the line adds its product to `productIds`, which loads its variants.
    setLines((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}-${product.public_id}-${prev.length}`,
        public_id: null,
        product_public_id: product.public_id,
        product_name: product.name || tPages("orderNewProductUnavailable"),
        product_brand: product.brand_name ?? undefined,
        product_image: product.image_url ?? product.image ?? null,
        status: "active",
        variant_public_id: null,
        quantity: 1,
        unit_price: String(product.price ?? "0"),
        original_price: product.original_price ?? undefined,
        variant_option_labels: [],
        variant_sku: null,
        variant_inventory_quantity: null,
        isNew: true,
      },
    ]);
  }

  async function save() {
    if (!order || saving) return;
    const result = orderEditPayload({
      form,
      initialForm: initialFormRef.current,
      lines,
      edits,
      savedLineIds: (order.items ?? []).map((item) => item.public_id),
    });
    if ("refusal" in result) {
      if (result.refusal === "no_lines") {
        notify.warning(tPages("toastDescAddAtLeastOneProduct"), { title: tPages("toastTitleAddAtLeastOneProduct") });
      } else {
        const why =
          result.refusal === "zone"
            ? "orderValidationZoneRequired"
            : result.refusal === "thana"
              ? "orderValidationThanaRequired"
              : "orderValidationDistrictRequired";
        notify.warning(tPages(why), { title: tPages("toastTitleChangesNotSavedOrder") });
      }
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.patch<Order>(`admin/orders/${order.public_id}/`, result.payload);
      onSaved(data);
      cancel();
      notify.success(tPages("toastDescOrderUpdated"), { title: tPages("toastTitleOrderUpdated") });
    } catch (err: unknown) {
      notify.error(err, {
        title: tPages("toastTitleChangesNotSavedOrder"),
        fallbackMessage: tPages("toastDescChangesNotSavedOrder"),
      });
    } finally {
      setSaving(false);
    }
  }

  return {
    editing,
    saving,
    start,
    cancel,
    save,
    form,
    setField,
    lines,
    lineEdit,
    setQuantity,
    setVariant,
    loadVariants,
    removeLine,
    variantsByProductId,
    variantsLoadingByProductId,
    search: {
      query,
      results,
      searching,
      showing,
      change: (value: string) => {
        setQuery(value);
        productSearch.search(value);
      },
      pick,
      dismiss: () => setShowing(false),
    },
    pricing,
    zones,
    pickArea,
    pickOption,
  };
}
