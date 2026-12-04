"use client";

import { useCallback, useEffect, useState, useRef, useMemo, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { useDeferredNavigate } from "@/hooks/useDeferredNavigate";
import { useShippingAreasQuery } from "@/hooks/useShippingAreasQuery";
import { methodsFromAreas } from "@/lib/shipping/methods-from-areas";
import { useShippingZonesQuery } from "@/hooks/useShippingZonesQuery";
import { useOrderEditorVariants } from "@/hooks/useOrderEditorVariants";
import api from "@/lib/api";
import { notify } from "@/notifications";
import type {
  AbandonedCheckout,
  Product,
  PaginatedResponse,
  OrderPricingPreview,
} from "@/types";
import { joinVillageThanaDistrict } from "@/lib/orders/shipping-address-parts";
import { orderFromAbandoned } from "@/lib/orders/order-from-abandoned";
import {
  createOrderEditorVariantsFailureReporter,
  ensureOrderEditorVariants,
  invalidateOrderEditorVariants,
} from "@/lib/orders/order-editor-variants";
import { createProductSearchScheduler } from "@/lib/orders/product-search-scheduler";
import {
  pricingPreviewDisplay,
  shouldRequestPricingPreview,
} from "@/lib/orders/order-pricing-preview";
import { buildOrderCreateSchema, parseValidation } from "@/lib/validation";
import {
  abandonedCheckoutsQueryKeyRoot,
  homeQueryKeyRoot,
  navCountsQueryKey,
  ordersListQueryKeyRoot,
} from "@/lib/query-keys";

export interface OrderItemRow {
  key: number;
  product_public_id: string;
  product_name: string;
  product_image: string | null;
  variant_public_id: string | null;
  quantity: number;
  /** The catalogue price, shown only: the API prices every line itself (owner, 2026-12-03). */
  product_price: string | null;
}

export interface OrderForm {
  shipping_name: string;
  phone: string;
  email: string;
  /** Composed with thana + district into API `shipping_address`. */
  village: string;
  thana: string;
  district: string;
  shipping_zone_public_id: string;
  shipping_method_public_id: string;
}

export function useClassicNewOrder() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const navigate = useDeferredNavigate();

  const invalidateAfterOrderCreate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ordersListQueryKeyRoot });
    // A converted abandoned checkout leaves that list with this order.
    void queryClient.invalidateQueries({ queryKey: abandonedCheckoutsQueryKeyRoot });
    void queryClient.invalidateQueries({ queryKey: navCountsQueryKey });
    void queryClient.invalidateQueries({ queryKey: homeQueryKeyRoot });
    // The order took stock: the next editor must not show the old available quantities.
    void invalidateOrderEditorVariants(queryClient);
  }, [queryClient]);
  const t = useTranslations("pages");
  const tCommon = useTranslations("common");
  const orderCreateSchema = useMemo(
    () =>
      buildOrderCreateSchema({
        shippingNameRequired: t("orderValidationShippingNameRequired"),
        phoneRequired: t("orderValidationPhoneRequired"),
        emailInvalid: t("orderValidationEmailInvalid"),
        roadVillageRequired: t("orderValidationRoadVillageRequired"),
        thanaRequired: t("orderValidationThanaRequired"),
        districtRequired: t("orderValidationDistrictRequired"),
        zoneRequired: t("orderValidationZoneRequired"),
        itemsRequired: t("orderValidationItemsRequired"),
      }),
    [t],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(""); // kept for legacy callers; do not render inline
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState<OrderForm>({
    shipping_name: "",
    phone: "",
    email: "",
    village: "",
    thana: "",
    district: "",
    shipping_zone_public_id: "",
    shipping_method_public_id: "",
  });

  const [items, setItems] = useState<OrderItemRow[]>([]);
  const nextKey = useRef(0);

  /**
   * Converting an abandoned checkout (owner, 2026-09-27): the merchant rang
   * the shopper, who said yes. `?abandoned=<id>` starts this form from that
   * row -- their details and their basket -- and its id goes with the order,
   * so the API takes the row off the Abandoned list in the same save.
   */
  const searchParams = useSearchParams();
  const abandonedParam = searchParams.get("abandoned");
  const [fromAbandoned, setFromAbandoned] = useState<AbandonedCheckout | null>(null);
  useEffect(() => {
    const id = Number(abandonedParam);
    if (!abandonedParam || !Number.isInteger(id) || id <= 0) return;
    let cancelled = false;
    api
      .get<AbandonedCheckout>(`admin/abandoned-checkouts/${id}/`)
      .then(({ data }) => {
        if (cancelled) return;
        const start = orderFromAbandoned(data);
        setForm((prev) => ({ ...prev, ...start.form }));
        setItems(start.items.map((item) => ({ ...item, key: nextKey.current++ })));
        setFromAbandoned(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        notify.error(err, {
          title: t("orderNewFromAbandonedFailedTitle"),
          fallbackMessage: t("orderNewFromAbandonedFailed"),
        });
      });
    return () => {
      cancelled = true;
    };
    // Once per address: the row is read when the form opens, not on every render.
  }, [abandonedParam]);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Same shared per-product cache as the order edit page: products loaded together share a request.
  const itemProductIds = useMemo(
    () => [...new Set(items.map((item) => item.product_public_id).filter(Boolean))],
    [items],
  );
  const { variantsByProductId, variantsLoadingByProductId, variantErrors } =
    useOrderEditorVariants(itemProductIds);

  // Report each failed variants request once (a retry that fails again is a new failure).
  const [unreportedVariantErrors] = useState(createOrderEditorVariantsFailureReporter);
  useEffect(() => {
    for (const { error } of unreportedVariantErrors(variantErrors)) {
      notify.error(error, {
        title: t("toastTitleVariantsUnavailable"),
        fallbackMessage: t("toastDescVariantsUnavailable"),
      });
    }
  }, [variantErrors, unreportedVariantErrors, t]);

  const zonesQuery = useShippingZonesQuery();
  const methodsQuery = useShippingAreasQuery();
  const shippingZones = zonesQuery.data ?? [];
  const shippingMethods = useMemo(() => methodsFromAreas(methodsQuery.data ?? []), [methodsQuery.data]);

  // The shop's default delivery area, as its checkout starts on it
  // (Settings > Shipping). Only while nothing has been chosen.
  const defaultZoneId = shippingZones.find((z) => z.is_default && z.is_active)?.public_id ?? "";
  useEffect(() => {
    if (!defaultZoneId) return;
    setForm((prev) =>
      prev.shipping_zone_public_id ? prev : { ...prev, shipping_zone_public_id: defaultZoneId },
    );
  }, [defaultZoneId]);
  const [pricingPreview, setPricingPreview] = useState<OrderPricingPreview | null>(null);
  const [pricingPreviewFailed, setPricingPreviewFailed] = useState(false);

  const shippingSetupError = zonesQuery.isError
    ? zonesQuery.error
    : methodsQuery.isError
      ? methodsQuery.error
      : null;
  useEffect(() => {
    if (!shippingSetupError) return;
    notify.error(shippingSetupError, {
      title: t("toastTitleShippingSetupUnavailable"),
      fallbackMessage: t("toastDescShippingSetupUnavailable"),
    });
  }, [shippingSetupError, t]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced, newest-query-wins product search: an older response never replaces newer results.
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const [productSearch] = useState(() =>
    createProductSearchScheduler(
      async (search, signal) => {
        // The spinner shows while a request runs, not while the user is still typing.
        setSearching(true);
        const { data } = await api.get<PaginatedResponse<Product>>("admin/products/", {
          params: { search, status: "active" },
          signal,
        });
        return data.results;
      },
      {
        onSearching: () => {},
        onResults: (found) => {
          setResults(found);
          setShowResults(true);
        },
        onError: (err) => {
          setResults([]);
          notify.error(err, {
            title: tRef.current("toastTitleProductSearchFailed"),
            fallbackMessage: tRef.current("toastDescProductSearchFailed"),
          });
        },
        onSettled: () => setSearching(false),
        onCleared: () => {
          setResults([]);
          setShowResults(false);
          setSearching(false);
        },
      },
    ),
  );
  useEffect(() => () => productSearch.cancel(), [productSearch]);

  function handleSearch(value: string) {
    setQuery(value);
    productSearch.search(value);
  }

  function ensureVariantsLoaded(productId: string) {
    ensureOrderEditorVariants(queryClient, productId);
  }

  function addProduct(product: Product) {
    if (!product?.public_id) return;
    setFieldErrors({});
    // Adding the row adds its product to itemProductIds, which loads its variants.
    setItems((prev) => [
      ...prev,
      {
        key: nextKey.current++,
        product_public_id: product.public_id,
        product_name: product.name || t("orderNewProductUnavailable"),
        product_image: product.image_url ?? product.image ?? null,
        variant_public_id: null,
        quantity: 1,
        product_price: product.price ?? null,
      },
    ]);
    // A search still pending for an older query must not reopen the results after the pick.
    productSearch.cancel();
    setSearching(false);
    setQuery("");
    setResults([]);
    setShowResults(false);
  }

  function updateItem<K extends keyof OrderItemRow>(
    key: number,
    field: K,
    value: OrderItemRow[K]
  ) {
    setFieldErrors({});
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, [field]: value } : item))
    );
  }

  function removeItem(key: number) {
    setFieldErrors({});
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  function updateForm(patch: Partial<OrderForm>) {
    setFieldErrors({});
    setForm((prev) => ({ ...prev, ...patch }));
  }

  const displayTotal = pricingPreview ? Number(pricingPreview.total || 0) : 0;
  const pricingDisplay = pricingPreviewDisplay({
    lineCount: items.length,
    zonePublicId: form.shipping_zone_public_id,
    hasPreview: pricingPreview != null,
    failed: pricingPreviewFailed,
  });

  useEffect(() => {
    setPricingPreviewFailed(false);
    if (
      !shouldRequestPricingPreview({
        lineCount: items.length,
        zonePublicId: form.shipping_zone_public_id,
      })
    ) {
      // The API cannot price an order without a zone: do not ask, and drop older totals.
      setPricingPreview(null);
      return;
    }
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      api
        .post<OrderPricingPreview>(
          "admin/orders/pricing-preview/",
          {
            shipping_zone_public_id: form.shipping_zone_public_id,
            shipping_method_public_id: form.shipping_method_public_id || null,
            items: items.map((item) => ({
              product_public_id: item.product_public_id,
              variant_public_id: item.variant_public_id,
              quantity: item.quantity,
            })),
          },
          { signal: ac.signal }
        )
        .then(({ data }) => setPricingPreview(data))
        .catch((err) => {
          if (ac.signal.aborted) return;
          setPricingPreview(null);
          setPricingPreviewFailed(true);
          notify.info(t("toastDescTotalsPreviewPaused"), {
            title: t("toastTitleTotalsPreviewPaused"),
            dedupeKey: "orderNewTotalsPreviewPaused",
          });
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [items, form.shipping_zone_public_id, form.shipping_method_public_id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const hasMissingRequiredVariant = items.some((item, index) => {
      const variants = variantsByProductId[item.product_public_id] ?? [];
      return variants.length > 0 && !item.variant_public_id && index >= 0;
    });
    if (hasMissingRequiredVariant) {
      const firstMissingIndex = items.findIndex((item) => {
        const variants = variantsByProductId[item.product_public_id] ?? [];
        return variants.length > 0 && !item.variant_public_id;
      });
      setFieldErrors(
        firstMissingIndex >= 0
          ? { [`items.${firstMissingIndex}.variant_public_id`]: t("orderValidationVariantRequired") }
          : {}
      );
      setError("");
      notify.validation(
        "orderNew",
        firstMissingIndex >= 0
          ? { [`items.${firstMissingIndex}.variant_public_id`]: t("orderValidationVariantRequired") }
          : {},
      );
      return;
    }

    const validation = parseValidation(orderCreateSchema, { ...form, items });
    if (!validation.success) {
      setFieldErrors(validation.errors);
      notify.validation("orderNew", validation.errors);
      const hasItemErrors = Object.keys(validation.errors).some(
        (k) => k === "items" || k.startsWith("items."),
      );
      if (hasItemErrors) {
        setError("");
        return;
      }
      const firstMessage =
        Object.values(validation.errors)[0] ?? t("orderFormFixHighlightedFields");
      setError(firstMessage);
      return;
    }

    const { village, thana, district, items: validatedItems, ...rest } = validation.data;

    setFieldErrors({});
    setSaving(true);
    setError("");

    try {
      const payload = {
        shipping_name: rest.shipping_name,
        phone: rest.phone,
        email: rest.email,
        shipping_address: joinVillageThanaDistrict(village, thana, district),
        district,
        shipping_zone_public_id: rest.shipping_zone_public_id,
        shipping_method_public_id: rest.shipping_method_public_id || null,
        items: validatedItems.map((item) => ({
          product_public_id: item.product_public_id,
          variant_public_id: item.variant_public_id,
          quantity: item.quantity,
        })),
        ...(fromAbandoned ? { abandoned_checkout_id: fromAbandoned.id } : {}),
      };
      await api.post("admin/orders/", payload);
      invalidateAfterOrderCreate();
      notify.success(t("toastDescOrderCreated"), {
        title: t("toastTitleOrderCreated"),
        action: {
          label: tCommon("toastActionViewOrders"),
          onClick: () => void navigate("/orders"),
        },
      });
      void navigate("/orders");
    } catch (err: unknown) {
      const data =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: Record<string, unknown> } }).response?.data
          : undefined;
      const backendDetail =
        typeof data?.detail === "string"
          ? data.detail
          : undefined;
      const backendFieldErrors: Record<string, string> = {};
      if (data && typeof data === "object") {
        for (const [key, value] of Object.entries(data)) {
          if (key === "detail") continue;
          if (Array.isArray(value) && typeof value[0] === "string") {
            backendFieldErrors[key] = value[0];
          } else if (typeof value === "string") {
            backendFieldErrors[key] = value;
          }
        }
      }
      if (Object.keys(backendFieldErrors).length > 0) {
        setFieldErrors(backendFieldErrors);
        notify.validation("orderNew", backendFieldErrors);
      }
      if (backendDetail) {
        setError(backendDetail);
        notify.error(err, {
          title: t("toastTitleOrderNotCreated"),
          fallbackMessage: t("toastDescOrderNotCreated"),
        });
      } else {
        setError(t("orderNewCreateFailed"));
        notify.error(err, {
          title: t("toastTitleOrderNotCreated"),
          fallbackMessage: t("toastDescOrderNotCreated"),
        });
      }
    } finally {
      setSaving(false);
    }
  }

  return {
    saving,
    fromAbandoned,
    error,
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
    shippingMethods,
    displayTotal,
    pricingPreview,
    pricingDisplay,
    handleSearch,
    addProduct,
    updateItem,
    removeItem,
    ensureVariantsLoaded,
    handleSubmit,
    router,
    navigate,
  };
}
