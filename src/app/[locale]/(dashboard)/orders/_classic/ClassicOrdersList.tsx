"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { DeferredNavLink } from "@/components/navigation/DeferredNavLink";
import { toLocaleDigits } from "@/lib/locale-digits";
import { Pager } from "@/components/page/Pager";
import { usePrefetchPage } from "@/hooks/usePrefetchPage";
import { DEFAULT_PAGE_SIZE, type PageSize } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { digitsInNumberFont, numberTextClass } from "@/lib/number-font";
import { Download, Loader2, RefreshCcw, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClickableTableRow } from "@/components/ui/clickable-table-row";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FilterBar } from "@/components/filters/FilterBar";
import { FilterPills } from "@/components/filters/FilterPills";
import { FilterToggle } from "@/components/filters/FilterToggle";
import { OrdersViewSwitch } from "../_components/OrdersViewSwitch";
import { PageHeader } from "@/components/page/PageHeader";
import { FilterDropdown } from "@/components/filters/FilterDropdown";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useFilters } from "@/hooks/useFilters";
import { ORDER_QUEUES, isOrderQueue, type OrderQueue } from "@/lib/dashboard/home";
import { useHorizontalWheelScroll } from "@/hooks/useHorizontalWheelScroll";
import api from "@/lib/api";
import { useBranding } from "@/context/BrandingContext";
import { formatDashboardDateTime } from "@/lib/datetime-display";
import { flattenCategoryOptionsRich } from "@/lib/category-tree";
import {
  ORDER_STATUS_OPTIONS,
  formatOrderStatusLabel,
  orderStatusOptionReading,
  shownOrderStatus,
} from "@/lib/orders/order-statuses";
import {
  ORDER_PAYMENT_STATUS_OPTIONS,
  formatOrderPaymentStatusLabel,
} from "@/lib/orders/payment-statuses";
import {
  ORDER_DELIVERY_STATUS_OPTIONS,
  formatOrderDeliveryStatusLabel,
} from "@/lib/orders/delivery-statuses";
import { ORDER_FLAG_OPTIONS, formatOrderFlagLabel } from "@/lib/orders/order-flags";
import { DeliveryStatusBadge } from "@/components/orders/DeliveryStatusBadge";
import type { Order, PaginatedResponse } from "@/types";
import { useConfirm } from "@/context/ConfirmDialogContext";
import { notify, normalizeError } from "@/notifications";
import { BelowFoldScrollHint } from "@/components/BelowFoldScrollHint";
import { useOrdersPage } from "@/hooks/useOrdersPage";
import { fetchOrdersList } from "@/hooks/useOrdersQuery";
import { useCategoriesQuery } from "@/hooks/useCategoriesQuery";
import {
  navCountsQueryKey,
  ordersListQueryKey,
  ordersListQueryKeyRoot,
} from "@/lib/query-keys";
import { invalidateOrderEditorVariants } from "@/lib/orders/order-editor-variants";
import { useQueryClient } from "@tanstack/react-query";

import { OrderNoteButton } from "@/components/orders/order-note";
import { OrderPreviewTriggerButton } from "@/components/orders/order-preview";
import { FraudCheckButton } from "../_components/FraudCheckButton";
import { AutopilotStatusPill } from "../_components/AutopilotStatusPill";
import type { FraudCheckApiOk, FraudCheckState } from "../_components/types";
import { errorStatus, loadFraudCheck } from "../_components/fraudCheckApi";
import { FraudBadge, isFraudRiskLevel } from "../_components/FraudBadge";
import { useFeatures } from "@/hooks/useFeatures";
import { useFraudKeyQuery } from "@/hooks/useFraudKeyQuery";
import { hitOwnKeyMinute, ownKeyRefusal, ownKeyTrouble } from "@/lib/fraud-key";
import { useNavCounts } from "@/hooks/useNavCounts";
import { usePermissions } from "@/context/PermissionsContext";

const FraudCheckDialog = dynamic(
  () => import("../_components/FraudCheckDialog").then((mod) => mod.FraudCheckDialog),
  { ssr: false, loading: () => null }
);

const OrderPreviewDialog = dynamic(
  () =>
    import("@/components/orders/order-preview").then((mod) => mod.OrderPreviewDialog),
  { ssr: false, loading: () => null }
);

type OrderExportPollResponse = {
  status: string;
  progress: number;
  download_url: string | null;
  expires_at: string | null;
  error_message?: string;
};

/** Shown after dispatch: Steadfast consignment id only (not provider name). */
function courierCell(order: Order): string {
  if (!order.sent_to_courier) return "—";
  const c = (order.courier_consignment_id || "").trim();
  return c || "—";
}


type BulkCourierResultRow = { public_id: string; ok: boolean; error: string | null };

/** Strip legacy API blobs like ``ErrorDetail(string='…', code='…')`` from bulk error strings. */
function humanizeBulkDispatchError(message: string): string {
  const s = message.trim();
  if (!s.includes("ErrorDetail(string=")) return s;
  const m = s.match(/ErrorDetail\(string=['"]([^'"]*)['"]/);
  return (m?.[1] ?? s).trim();
}

const BULK_DISPATCH_DETAIL_MAX = 160;

function truncateBulkDetail(text: string, max = BULK_DISPATCH_DETAIL_MAX): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

/** One readable toast body: no per-order ID spam when every row failed for the same reason. */
function bulkDispatchFailureBody(
  results: BulkCourierResultRow[],
  summary: { ok: number; failed: number },
  locale: string,
  tPages: (key: string, values?: Record<string, string>) => string,
): string {
  const okStr = toLocaleDigits(String(summary.ok), locale);
  const failedStr = toLocaleDigits(String(summary.failed), locale);
  const intro = tPages("ordersBulkDispatchIntro", { ok: okStr, failed: failedStr });

  const failedRows = results.filter((r) => !r.ok);
  if (failedRows.length === 0) return intro;

  const normalized = failedRows.map((r) => {
    const e = humanizeBulkDispatchError((r.error || "").trim());
    return e || tPages("ordersBulkDispatchRowFailed");
  });

  const nNoCourier = normalized.filter((m) => m.includes("No active courier configured")).length;
  if (nNoCourier > 0 && nNoCourier < failedRows.length) {
    const other = failedRows.length - nNoCourier;
    return tPages("ordersBulkDispatchMixedShort", {
      failed: failedStr,
      ok: okStr,
      other: toLocaleDigits(String(other), locale),
    });
  }

  const unique = [...new Set(normalized)];

  if (unique.length === 1) {
    const only = unique[0];
    if (only.includes("No active courier configured")) {
      return tPages("ordersBulkDispatchAllNoCourier", { failed: failedStr, ok: okStr });
    }
    if (only.includes("already been sent to a courier")) {
      return tPages("ordersBulkDispatchAllAlreadySent", { failed: failedStr, ok: okStr });
    }
    return `${intro}\n${truncateBulkDetail(only)}`;
  }

  const counts = new Map<string, number>();
  for (const msg of normalized) {
    counts.set(msg, (counts.get(msg) || 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const lines = sorted.slice(0, 8).map(([msg, n]) =>
    tPages("ordersBulkDispatchGroupedErrorLine", {
      count: toLocaleDigits(String(n), locale),
      message: truncateBulkDetail(msg, 96),
    }),
  );
  const trailing = sorted.length > 8 ? `\n${tPages("ordersBulkDispatchMoreErrors")}` : "";
  return `${intro}\n${lines.join("\n")}${trailing}`;
}

const ORDER_QUEUE_LABEL_KEYS: Record<OrderQueue, string> = {
  pending_over_day: "ordersQueuePendingOverDay",
  stuck: "ordersQueueStuck",
  delivered_today: "ordersQueueDeliveredToday",
  returned_recently: "ordersQueueReturnedRecently",
  risky: "ordersQueueRisky",
};

export function ClassicOrdersList() {
  const router = useRouter();
  const locale = useLocale();
  const numClass = numberTextClass(locale);
  const tNav = useTranslations("nav");
  const tPages = useTranslations("pages");
  const tHints = useTranslations("pageHints");
  const tCommon = useTranslations("common");
  const tFraud = useTranslations("fraudCheck");
  const tAutopilot = useTranslations("autopilot");
  const { currencySymbol } = useBranding();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { page, pageSize, filters, setFilter, setPage, setPageSize, clearFilters } = useFilters([
    "customer",
    "status",
    "flag",
    "date_range",
    "payment_status",
    "delivery_status",
    "category",
    "search",
    "queue",
  ]);
  const [searchInput, setSearchInput] = useState(filters.search || "");
  const debouncedSearch = useDebouncedValue(searchInput);
  // Opened from a home page number (?queue=), the panel opens on it, so the list says why it is short.
  const [filtersOpen, setFiltersOpen] = useState(() => isOrderQueue(filters.queue));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDispatching, setBulkDispatching] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [flagUpdatingId, setFlagUpdatingId] = useState<string | null>(null);
  const [courierSendingId, setCourierSendingId] = useState<string | null>(null);
  const [pendingCourierDispatchIds, setPendingCourierDispatchIds] = useState<Set<string>>(
    new Set()
  );
  // Ids with a poll loop already running, so a set that grows does not restart
  // the loops that were already in flight.
  const courierPollsInFlightRef = useRef<Set<string>>(new Set());
  // Ids whose poll ended without the server clearing the flag. Not re-seeded.
  const abandonedCourierPollsRef = useRef<Set<string>>(new Set());
  const ordersUnmountedRef = useRef(false);
  const [retryingCourierId, setRetryingCourierId] = useState<string | null>(null);
  const setScrollContainer = useHorizontalWheelScroll<HTMLDivElement>();

  const paramsForPage = useCallback(
    (wanted: number) => {
      const params: Record<string, string> = {};
      // Page 1 and the default size are left out, so the list as it opens is one set of
      // parameters -- one key in the dashboard's cache and one in the API's.
      if (wanted > 1) params.page = String(wanted);
      if (pageSize !== DEFAULT_PAGE_SIZE) params.page_size = String(pageSize);
      if (filters.customer) params.customer = filters.customer;
      if (filters.status) params.status = filters.status;
      if (filters.flag) params.flag = filters.flag;
      if (filters.date_range) params.date_range = filters.date_range;
      if (filters.payment_status) params.payment_status = filters.payment_status;
      if (filters.delivery_status) params.delivery_status = filters.delivery_status;
      if (filters.category) params.category = filters.category;
      if (filters.search) params.search = filters.search;
      if (isOrderQueue(filters.queue)) params.queue = filters.queue;
      return params;
    },
    [
      pageSize,
      filters.customer,
      filters.date_range,
      filters.flag,
      filters.category,
      filters.payment_status,
      filters.delivery_status,
      filters.search,
      filters.status,
      filters.queue,
    ]
  );

  const listParams = useMemo(() => paramsForPage(page), [paramsForPage, page]);

  const { data: ordersPage, isLoading, isError, error, markOrderSeen } =
    useOrdersPage(listParams);

  const orders = ordersPage?.results ?? [];
  const ordersCount =
    typeof ordersPage?.count === "number" ? ordersPage.count : null;
  // The server's own answer, not the web address: a page past the end is served as the last
  // one (engine/core/pagination.py), and the pager must show where the merchant really is.
  const shownPage = ordersPage?.page ?? page;
  const totalPages = ordersPage?.pages ?? 1;

  const prefetchPage = usePrefetchPage(shownPage, paramsForPage, ordersListQueryKey, fetchOrdersList);

  const invalidateOrdersCaches = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ordersListQueryKeyRoot });
    void queryClient.invalidateQueries({ queryKey: navCountsQueryKey });
    // Status changes (confirm, cancel) move stock: order editors must not keep the old quantities.
    void invalidateOrderEditorVariants(queryClient);
  }, [queryClient]);

  const patchOrdersList = useCallback(
    (updater: (results: Order[]) => Order[]) => {
      queryClient.setQueryData(
        ordersListQueryKey(listParams),
        (old: PaginatedResponse<Order> | undefined) => {
          if (!old) return old;
          return { ...old, results: updater(old.results) };
        }
      );
    },
    [queryClient, listParams]
  );

  useEffect(() => {
    if (!isError || !error) return;
    notify.error(error, {
      title: tPages("toastTitleOrdersFailedToLoad"),
      fallbackMessage: tPages("toastDescOrdersFailedToLoad"),
    });
  }, [isError, error, tPages]);

  // Seeds the poll set from rows the server says are mid-dispatch.
  //
  // Returning `prev` unchanged when nothing was added is load-bearing, not a
  // micro-optimisation. This used to build a new Set every time, and polling
  // writes its results back into the orders query cache -- which gives
  // `ordersPage` a new identity, which re-ran this effect, which produced a new
  // Set, which restarted every poll loop with its attempt counter back at zero.
  // The 20-attempt ceiling could never be reached, so the list polled one
  // request per pending order every 1.5s for as long as the tab stayed open.
  useEffect(() => {
    const results = ordersPage?.results;
    if (!results?.length) return;
    setPendingCourierDispatchIds((prev) => {
      let added = false;
      const next = new Set(prev);
      for (const o of results) {
        if (!o.courier_dispatch_pending) continue;
        // Orders we already gave up on are not re-seeded; the row shows the
        // retry button instead, which is the merchant's way back in.
        if (abandonedCourierPollsRef.current.has(o.public_id)) continue;
        if (next.has(o.public_id)) continue;
        next.add(o.public_id);
        added = true;
      }
      return added ? next : prev;
    });
  }, [ordersPage]);

  const [fraudByOrderId, setFraudByOrderId] = useState<Record<string, FraudCheckState>>(
    {}
  );
  const [fraudDialogOrderId, setFraudDialogOrderId] = useState<string | null>(null);
  const [previewOrder, setPreviewOrder] = useState<{
    public_id: string;
    order_number: string;
  } | null>(null);
  const { hasFeature } = useFeatures();
  const canFraudCheck = hasFeature("fraud_check");
  // On the shop's own fraud key, a failing key means new orders arrive unchecked (phase 5a): said on
  // each order the provider has not answered for.
  const { data: fraudKey } = useFraudKeyQuery({ enabled: canFraudCheck });
  const keyTrouble = ownKeyTrouble(fraudKey);
  const { counts: navCounts } = useNavCounts();
  const { has: hasPermission, isOwner } = usePermissions();
  const canExportOrders = hasPermission("orders.export");
  // Fraud checks spend metered third-party quota, so the API gates them on
  // orders.edit. Hide the control rather than reusing `locked`, which renders a
  // "Premium Feature" label — misleading when the store's plan is fine and it is
  // the role that lacks the permission.
  const canRunFraudCheck = hasPermission("orders.edit");

  // The home page's order views, each the same list as its home count (API orders/queues.py).
  const queuePillOptions: { value: string; label: string }[] = [
    { value: "", label: tCommon("all") },
    ...ORDER_QUEUES.map((queue) => ({ value: queue, label: tPages(ORDER_QUEUE_LABEL_KEYS[queue]) })),
  ];

  const deliveryPillOptions: { value: string; label: string }[] = [
    { value: "", label: tCommon("all") },
    ...ORDER_DELIVERY_STATUS_OPTIONS.map((s) => ({
      value: s,
      label: formatOrderDeliveryStatusLabel(s, (key) => tPages(key)),
    })),
  ];

  function statusSelectToneClass(status: string | null | undefined): string {
    const s = (status || "").toLowerCase();
    if (s === "confirmed") {
      return [
        // Light theme: darker text + slightly stronger tint
        "[&_[data-slot=select]]:bg-emerald-50",
        "[&_[data-slot=select]]:text-emerald-950",
        // Dark theme: brighter text + stronger tint for contrast
        "dark:[&_[data-slot=select]]:bg-emerald-500/20",
        "dark:[&_[data-slot=select]]:text-emerald-200",
      ].join(" ");
    }
    if (s === "cancelled") {
      return [
        "[&_[data-slot=select]]:bg-rose-50",
        "[&_[data-slot=select]]:text-rose-950",
        "dark:[&_[data-slot=select]]:bg-rose-500/20",
        "dark:[&_[data-slot=select]]:text-rose-200",
      ].join(" ");
    }
    if (s === "pending" || s === "payment_pending") {
      return [
        "[&_[data-slot=select]]:bg-amber-50",
        "[&_[data-slot=select]]:text-amber-950",
        "dark:[&_[data-slot=select]]:bg-amber-500/20",
        "dark:[&_[data-slot=select]]:text-amber-200",
      ].join(" ");
    }
    // The shopper has paid and it is the merchant's turn: not amber like an
    // order still waiting on the shopper.
    if (s === "payment_submitted") {
      return [
        "[&_[data-slot=select]]:bg-sky-50",
        "[&_[data-slot=select]]:text-sky-950",
        "dark:[&_[data-slot=select]]:bg-sky-500/20",
        "dark:[&_[data-slot=select]]:text-sky-200",
      ].join(" ");
    }
    return "";
  }

  const [isDarkTheme, setIsDarkTheme] = useState(true);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setIsDarkTheme(root.classList.contains("dark"));
    read();
    const obs = new MutationObserver(read);
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  function themedOptionBaseStyle(): React.CSSProperties {
    return isDarkTheme
      ? { backgroundColor: "#0b0b0c", color: "#ffffff" }
      : { backgroundColor: "#ffffff", color: "#0b0b0c" };
  }

  function statusOptionStyleFor(status: string): React.CSSProperties {
    const base = themedOptionBaseStyle();
    const s = (status || "").toLowerCase();
    // Note: option styling support varies by OS/browser; keep high contrast.
    if (s === "confirmed") return { ...base, color: "#34d399" }; // emerald-400
    if (s === "cancelled") return { ...base, color: "#fb7185" }; // rose-400
    if (s === "pending" || s === "payment_pending") return { ...base, color: "#fbbf24" }; // amber-400
    if (s === "payment_submitted") return { ...base, color: "#38bdf8" }; // sky-400
    return base;
  }

  function flagSelectToneClass(flag: string | null | undefined): string {
    const f = (flag || "").trim().toLowerCase();
    if (!f) return "";
    if (f === "high_priority") {
      return [
        "[&_[data-slot=select]]:bg-rose-50",
        "[&_[data-slot=select]]:text-rose-950",
        "dark:[&_[data-slot=select]]:bg-rose-500/20",
        "dark:[&_[data-slot=select]]:text-rose-200",
      ].join(" ");
    }
    if (f === "wrong_number") {
      return [
        "[&_[data-slot=select]]:bg-amber-50",
        "[&_[data-slot=select]]:text-amber-950",
        "dark:[&_[data-slot=select]]:bg-amber-500/20",
        "dark:[&_[data-slot=select]]:text-amber-200",
      ].join(" ");
    }
    if (f === "call_later") {
      return [
        "[&_[data-slot=select]]:bg-blue-50",
        "[&_[data-slot=select]]:text-blue-950",
        "dark:[&_[data-slot=select]]:bg-blue-500/20",
        "dark:[&_[data-slot=select]]:text-blue-200",
      ].join(" ");
    }
    if (f === "no_response") {
      return [
        "[&_[data-slot=select]]:bg-slate-50",
        "[&_[data-slot=select]]:text-slate-950",
        "dark:[&_[data-slot=select]]:bg-slate-500/20",
        "dark:[&_[data-slot=select]]:text-slate-200",
      ].join(" ");
    }
    if (f === "busy") {
      return [
        "[&_[data-slot=select]]:bg-violet-50",
        "[&_[data-slot=select]]:text-violet-950",
        "dark:[&_[data-slot=select]]:bg-violet-500/20",
        "dark:[&_[data-slot=select]]:text-violet-200",
      ].join(" ");
    }
    if (f === "zone_changed") {
      return [
        "[&_[data-slot=select]]:bg-teal-50",
        "[&_[data-slot=select]]:text-teal-950",
        "dark:[&_[data-slot=select]]:bg-teal-500/20",
        "dark:[&_[data-slot=select]]:text-teal-200",
      ].join(" ");
    }
    return "";
  }

  function flagOptionStyle(flag: string): React.CSSProperties {
    const base = themedOptionBaseStyle();
    const f = (flag || "").trim().toLowerCase();
    // Note: option styling support varies by OS/browser; keep high contrast.
    if (f === "high_priority") return { ...base, color: "#fb7185" }; // rose-400
    if (f === "wrong_number") return { ...base, color: "#fbbf24" }; // amber-400
    if (f === "call_later") return { ...base, color: "#60a5fa" }; // blue-400
    if (f === "busy") return { ...base, color: "#c4b5fd" }; // violet-300
    if (f === "no_response") return { ...base, color: "#cbd5e1" }; // slate-300
    if (f === "zone_changed") return { ...base, color: "#5eead4" }; // teal-300
    return base;
  }

  const [globalSelectActive, setGlobalSelectActive] = useState(false);
  const [exportSubmitting, setExportSubmitting] = useState(false);
  const [activeExportJobId, setActiveExportJobId] = useState<string | null>(null);
  const [exportPoll, setExportPoll] = useState<OrderExportPollResponse | null>(null);
  const { data: categoryTree = [] } = useCategoriesQuery();
  const categoryOptions = useMemo(
    () => flattenCategoryOptionsRich(categoryTree),
    [categoryTree],
  );

  function fraudStatus(data: FraudCheckApiOk | null | undefined): string | undefined {
    return data?.status ? String(data.status) : undefined;
  }

  function fraudDetail(data: FraudCheckApiOk | null | undefined): string | undefined {
    const resp = data?.response;
    if (!resp || typeof resp !== "object") return undefined;
    if (!("detail" in resp)) return undefined;
    const val = (resp as Record<string, unknown>).detail;
    return typeof val === "string" ? val : undefined;
  }

  useEffect(() => {
    const next = debouncedSearch.trim();
    if (next === (filters.search || "")) return;
    setFilter("search", next);
  }, [debouncedSearch, filters.search, setFilter]);

  useEffect(() => {
    setGlobalSelectActive(false);
  }, [
    filters.customer,
    filters.date_range,
    filters.flag,
    filters.category,
    filters.payment_status,
    filters.delivery_status,
    filters.search,
    filters.status,
    filters.queue,
  ]);

  const filtersActive = Boolean(
    (filters.customer || "").trim() ||
      (filters.status || "").trim() ||
      (filters.flag || "").trim() ||
      (filters.date_range || "").trim() ||
      (filters.payment_status || "").trim() ||
      (filters.delivery_status || "").trim() ||
      (filters.category || "").trim() ||
      (filters.search || "").trim() ||
      isOrderQueue(filters.queue)
  );

  const pageOrdersCount = orders.length;
  const totalOrdersCount = filtersActive
    ? ordersCount ?? null
    : ordersCount ?? navCounts?.orders ?? null;

  useEffect(() => {
    if (!activeExportJobId) return;

    let cancelled = false;
    const terminal = new Set(["COMPLETED", "FAILED", "EXPIRED"]);

    async function pollOnce() {
      try {
        const { data } = await api.get<OrderExportPollResponse>(
          `admin/orders/export/${activeExportJobId}/`
        );
        if (cancelled) return;
        setExportPoll(data);
        return terminal.has(data.status);
      } catch (e) {
        if (!cancelled) {
          notify.error(e, {
            title: tPages("toastTitleExportStatusUnavailable"),
            fallbackMessage: tPages("toastDescExportStatusUnavailable"),
          });
        }
        return true;
      }
    }

    let interval: ReturnType<typeof setInterval> | undefined;
    (async () => {
      const done = await pollOnce();
      if (done || cancelled) return;
      interval = setInterval(async () => {
        const stop = await pollOnce();
        if (stop && interval) clearInterval(interval);
      }, 2500);
    })();

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [activeExportJobId, tPages]);

  // Cancellation is scoped to unmount, not to this effect's dependencies. A
  // cleanup that cancelled on every change killed in-flight polls each time the
  // set was rebuilt, which is what let the attempt counter reset forever.
  useEffect(() => {
    ordersUnmountedRef.current = false;
    return () => {
      ordersUnmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (pendingCourierDispatchIds.size === 0) return;

    const dropFromPending = (publicId: string) =>
      setPendingCourierDispatchIds((prev) => {
        if (!prev.has(publicId)) return prev;
        const next = new Set(prev);
        next.delete(publicId);
        return next;
      });

    async function pollOrder(publicId: string) {
      let attempts = 0;
      let settled = false;
      try {
        while (!ordersUnmountedRef.current && attempts < 20) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          if (ordersUnmountedRef.current) return;
          attempts++;
          try {
            const { data } = await api.get<Order>(`admin/orders/${publicId}/`);
            if (ordersUnmountedRef.current) return;
            patchOrdersList((prev) =>
              prev.map((o) => (o.public_id === publicId ? data : o))
            );
            if (!data.courier_dispatch_pending) {
              settled = true;
              dropFromPending(publicId);
              // The send ended without a parcel: say so, and why -- the order keeps the reason
              // (2026-09-29). The button used to go back to Send with nothing said.
              if (!data.sent_to_courier) {
                notify.error(data.courier_dispatch_error || tPages("ordersSendToCourierErrorFallback"), {
                  title: tPages("toastTitleCourierSendFailed", { number: data.order_number }),
                });
              }
              return;
            }
          } catch {
            if (ordersUnmountedRef.current) return;
            dropFromPending(publicId);
            return;
          }
        }
        if (!settled) {
          // Ran out of attempts with the order still pending. Give up rather
          // than poll forever, and remember it so the next list refresh does
          // not queue the same order straight back up.
          abandonedCourierPollsRef.current.add(publicId);
          dropFromPending(publicId);
        }
      } finally {
        courierPollsInFlightRef.current.delete(publicId);
      }
    }

    for (const publicId of pendingCourierDispatchIds) {
      if (courierPollsInFlightRef.current.has(publicId)) continue;
      courierPollsInFlightRef.current.add(publicId);
      void pollOrder(publicId);
    }
  }, [pendingCourierDispatchIds, patchOrdersList, tPages]);

  const toggleSelect = (id: string) => {
    setGlobalSelectActive(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (globalSelectActive) {
      setGlobalSelectActive(false);
      setSelectedIds(new Set());
      return;
    }
    if (selectedIds.size === orders.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(orders.map((o) => o.public_id)));
    }
  };

  function selectAllMatchingFilters() {
    setGlobalSelectActive(true);
    setSelectedIds(new Set());
  }

  async function handleExportCsv() {
    if (!canExportOrders) return;
    if (!globalSelectActive && selectedIds.size === 0) return;
    setExportSubmitting(true);
    try {
      type CreateResp = { job_id: string; status: string };
      const body = globalSelectActive
        ? {
            select_all: true,
            filters: {
              customer: filters.customer || "",
              status: filters.status || "",
              flag: filters.flag || "",
              date_range: filters.date_range || "",
              payment_status: filters.payment_status || "",
              delivery_status: filters.delivery_status || "",
              category: filters.category || "",
              search: filters.search || "",
              queue: isOrderQueue(filters.queue) ? filters.queue : "",
            },
          }
        : { select_all: false, order_ids: Array.from(selectedIds) };
      const { data } = await api.post<CreateResp>("admin/orders/export/", body);
      setActiveExportJobId(data.job_id);
      setExportPoll({
        status: (data.status || "PENDING").toUpperCase(),
        progress: 0,
        download_url: null,
        expires_at: null,
      });
      // A download by anyone but the owner is emailed to the owner (roles plan step 3): say so.
      notify.success(
        tPages(isOwner ? "toastDescCsvExportQueued" : "toastDescCsvExportQueuedOwnerTold"),
        { title: tPages("toastTitleCsvExportQueued") },
      );
    } catch (err) {
      notify.error(err, {
        title: tPages("toastTitleExportCouldntStart"),
        fallbackMessage: tPages("toastDescExportCouldntStart"),
      });
    } finally {
      setExportSubmitting(false);
    }
  }

  async function handleExportDownload() {
    const path = exportPoll?.download_url;
    if (!path) return;
    try {
      type DownloadMeta = { url: string; filename?: string };
      const { data } = await api.get<DownloadMeta>(path);
      const href = typeof data?.url === "string" ? data.url.trim() : "";
      if (!href) {
        notify.error(null, {
          title: tPages("toastTitleDownloadLinkNotReady"),
          fallbackMessage: tPages("toastDescDownloadLinkNotReady"),
        });
        return;
      }
      const filename =
        (typeof data.filename === "string" && data.filename.trim()) ||
        "orders-export.csv";
      const a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      notify.error(err, {
        title: tPages("toastTitleDownloadFailed"),
        fallbackMessage: tPages("toastDescDownloadFailed"),
      });
    }
  }

  function dismissExportPanel() {
    setActiveExportJobId(null);
    setExportPoll(null);
  }

  async function handleBulkConfirmSendCourier() {
    if (globalSelectActive || selectedIds.size === 0) return;
    const ok = await confirm({
      title: tPages("confirmDialogTitleSendCourier", {
        count: selectedIds.size,
      }),
      message: tPages("ordersBulkConfirmCourier", {
        count: selectedIds.size,
      }),
      variant: "default",
    });
    if (!ok) return;
    setBulkDispatching(true);
    try {
      type BulkResp = {
        results: { public_id: string; ok: boolean; error: string | null }[];
        summary: { ok: number; failed: number };
      };
      const { data } = await api.post<BulkResp>(
        "admin/orders/bulk-confirm-send-courier/",
        { order_public_ids: Array.from(selectedIds) }
      );
      const { summary, results } = data;
      if (summary.failed > 0) {
        notify.warning(bulkDispatchFailureBody(results, summary, locale, tPages), {
          title: tPages("toastTitleSomeOrdersNotDispatched"),
        });
      }
      if (summary.ok > 0) {
        notify.success(tPages("toastDescCourierDispatchConfirmed"), {
          title: tPages("toastTitleCourierDispatchConfirmed"),
        });
      }
      setSelectedIds(new Set());
      invalidateOrdersCaches();
    } catch (err) {
      notify.error(err, {
        title: tPages("toastTitleBulkDispatchFailed"),
        fallbackMessage: tPages("toastDescBulkDispatchFailed"),
      });
    } finally {
      setBulkDispatching(false);
    }
  }

  async function handleRowStatusChange(order: Order, next: string) {
    if (
      order.status === "cancelled" ||
      order.has_unavailable_products ||
      next === order.status
    ) {
      return;
    }
    if (next === "cancelled") {
      const ok = await confirm({
        title: tPages("confirmDialogTitleCancelOrder"),
        message: tPages("confirmCancelOrder"),
        confirmText: tPages("orderStatusCancelled"),
        cancelText: tCommon("cancel"),
        variant: "danger",
      });
      if (!ok) return;
    }
    setStatusUpdatingId(order.public_id);
    try {
      const { data } = await api.patch<{ order: Order }>(
        `admin/orders/${order.public_id}/status/`,
        { status: next }
      );
      patchOrdersList((prev) =>
        prev.map((o) => (o.public_id === order.public_id ? data.order : o))
      );
      invalidateOrdersCaches();
    } catch (e) {
      notify.error(e, {
        title: tPages("toastTitleOrderStatusNotUpdated"),
        fallbackMessage: tPages("toastDescOrderStatusNotUpdated"),
      });
    } finally {
      setStatusUpdatingId(null);
    }
  }

  async function handleRowFlagChange(order: Order, next: string) {
    const normalized = (next || "").trim().toLowerCase();
    const current = ((order.flag || "") as string).trim().toLowerCase();
    if (normalized === current) return;
    setFlagUpdatingId(order.public_id);
    try {
      const payload = { flag: normalized || null };
      const { data } = await api.patch<Order>(
        `admin/orders/${order.public_id}/`,
        payload
      );
      patchOrdersList((prev) =>
        prev.map((o) => (o.public_id === order.public_id ? data : o))
      );
      invalidateOrdersCaches();
    } catch (e) {
      notify.error(e, {
        title: tPages("toastTitleFlagNotSaved"),
        fallbackMessage: tPages("toastDescFlagNotSaved"),
      });
    } finally {
      setFlagUpdatingId(null);
    }
  }

  async function handleSendToCourierRow(order: Order) {
    if (
      order.status !== "confirmed" ||
      order.sent_to_courier ||
      order.courier_dispatch_pending
    ) {
      return;
    }
    setCourierSendingId(order.public_id);
    try {
      const { data } = await api.post<Order>(
        `admin/orders/${order.public_id}/send-to-courier/`
      );
      patchOrdersList((prev) =>
        prev.map((o) => (o.public_id === order.public_id ? data : o))
      );
      if (data.courier_dispatch_pending) {
        abandonedCourierPollsRef.current.delete(order.public_id);
        setPendingCourierDispatchIds((prev) => new Set(prev).add(order.public_id));
      }
      invalidateOrdersCaches();
    } catch (err: unknown) {
      const normalized = normalizeError(err, tPages("ordersSendToCourierErrorFallback"));
      notify.error(normalized.message, {
        title: tPages("toastTitleCourierHandoffFailed"),
      });
    } finally {
      setCourierSendingId(null);
    }
  }

  async function handleRetryCourierDispatch(order: Order) {
    if (order.sent_to_courier || !order.courier_dispatch_pending) return;
    setRetryingCourierId(order.public_id);
    try {
      const { data } = await api.post<Order>(
        `admin/orders/${order.public_id}/retry-courier-dispatch/`
      );
      patchOrdersList((prev) =>
        prev.map((o) => (o.public_id === order.public_id ? data : o))
      );
      // The server flips pending back to true after clearing it, so keep the
      // "Sending..." UI state until the next server refresh confirms outcome.
      abandonedCourierPollsRef.current.delete(order.public_id);
      setPendingCourierDispatchIds((prev) => new Set(prev).add(order.public_id));
      invalidateOrdersCaches();
    } catch (err: unknown) {
      const normalized = normalizeError(err, tPages("ordersSendToCourierErrorFallback"));
      notify.error(normalized.message, {
        title: tPages("toastTitleCourierHandoffFailed"),
      });
    } finally {
      setRetryingCourierId(null);
    }
  }

  // A pending dispatch counts as stuck only after 3 minutes — matches the
  // server-side STUCK_THRESHOLD. Just-clicked orders (tracked in
  // pendingCourierDispatchIds this session) never show the retry button.
  const STUCK_THRESHOLD_MS = 3 * 60 * 1000;
  function isStuckPending(order: Order): boolean {
    if (order.sent_to_courier || !order.courier_dispatch_pending) return false;
    if (pendingCourierDispatchIds.has(order.public_id)) return false;
    if (!order.updated_at) return false;
    const updated = Date.parse(order.updated_at);
    if (Number.isNaN(updated)) return false;
    return Date.now() - updated >= STUCK_THRESHOLD_MS;
  }

  const allSelected =
    globalSelectActive ||
    (orders.length > 0 && selectedIds.size === orders.length);
  const someSelected = globalSelectActive || selectedIds.size > 0;

  async function handleFraudCheck(order: Order, { fresh = false }: { fresh?: boolean } = {}) {
    const key = order.public_id;
    const existing = fraudByOrderId[key];
    if (!fresh && existing?.kind === "ready") {
      setFraudDialogOrderId(key);
      return;
    }
    if (existing?.kind === "loading" || (existing?.kind === "ready" && existing.refreshing)) return;
    // A "Check again" keeps the report on screen until the new answer comes.
    const kept = fresh && existing?.kind === "ready" && existing.data.status === "success" ? existing : null;

    setFraudByOrderId((prev) => ({
      ...prev,
      [key]: kept ? { ...kept, refreshing: true, refreshError: undefined } : { kind: "loading" },
    }));
    setFraudDialogOrderId(key);

    try {
      const data = await loadFraudCheck(api, order, { fresh, canCheck: canRunFraudCheck });
      if (kept && data.status !== "success") {
        // No new answer: the order keeps the report it had, and so does this screen.
        setFraudByOrderId((prev) => ({
          ...prev,
          [key]: { ...kept, refreshing: false, refreshError: tFraud("checkAgainFailed") },
        }));
        return;
      }
      setFraudByOrderId((prev) => ({
        ...prev,
        [key]: { kind: "ready", data },
      }));
      const found = data.risk;
      if (found) {
        patchOrdersList((results) =>
          results.map((row) =>
            row.public_id === order.public_id
              ? {
                  ...row,
                  fraud_risk: found.level,
                  fraud_success_ratio: found.success_ratio,
                  fraud_total_parcels: found.total_parcels,
                  fraud_report: row.fraud_report || data.status === "success",
                }
              : row
          )
        );
      }
    } catch (err: unknown) {
      const status = errorStatus(err);
      if (kept) {
        setFraudByOrderId((prev) => ({
          ...prev,
          [key]: {
            ...kept,
            refreshing: false,
            refreshError: hitOwnKeyMinute(err)
              ? tFraud("ownKeyMinute")
              : tFraud(status === 429 ? "checkAgainLimit" : "checkAgainFailed"),
          },
        }));
        return;
      }
      const normalized = normalizeError(err, "Failed to run fraud check.");
      setFraudByOrderId((prev) => ({
        ...prev,
        [key]: { kind: "error", message: hitOwnKeyMinute(err) ? tFraud("ownKeyMinute") : normalized.message, status },
      }));
    }
  }

  const fraudState = fraudDialogOrderId ? fraudByOrderId[fraudDialogOrderId] : undefined;
  const fraudReady = fraudState?.kind === "ready" ? fraudState : null;
  const fraudDialogOrder = fraudDialogOrderId
    ? orders.find((o) => o.public_id === fraudDialogOrderId)
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader title={tNav("orders")} hint={tHints("orders")}>
          <AutopilotStatusPill />
          {canExportOrders &&
          orders.length > 0 &&
          selectedIds.size > 0 &&
          !globalSelectActive ? (
            <button
              type="button"
              onClick={selectAllMatchingFilters}
              className="rounded-card border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted whitespace-nowrap"
            >
              {tPages("ordersExportSelectAllMatching")}
            </button>
          ) : null}
          {canExportOrders && someSelected && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportSubmitting}
              className="rounded-card border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50 inline-flex items-center gap-2"
            >
              {exportSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden />
              ) : (
                <Download className="h-4 w-4 shrink-0" aria-hidden />
              )}
              {exportSubmitting ? tPages("ordersExportStarting") : tPages("ordersExportCsv")}
            </button>
          )}
          {someSelected && (
            <>
              <button
                type="button"
                onClick={handleBulkConfirmSendCourier}
                disabled={bulkDispatching || globalSelectActive}
                className="rounded-card border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
              >
                {bulkDispatching
                  ? tPages("ordersSending")
                  : tPages("ordersConfirmSendCourier")}
              </button>
            </>
          )}
          <OrdersViewSwitch current="classic" />
          <FilterToggle open={filtersOpen} active={filtersActive} onToggle={() => setFiltersOpen((v) => !v)} />
          <DeferredNavLink
            href="/orders/new"
            className="rounded-card bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            {tPages("addOrder")}
          </DeferredNavLink>
      </PageHeader>

      {filtersOpen ? (
        <FilterBar>
          <FilterPills
            label={tPages("filtersQueue")}
            options={queuePillOptions}
            value={isOrderQueue(filters.queue) ? filters.queue : ""}
            onChange={(value) => setFilter("queue", value)}
          />
          <FilterPills
            label={tPages("filtersDeliveryStatus")}
            options={deliveryPillOptions}
            value={filters.delivery_status || ""}
            onChange={(value) => setFilter("delivery_status", value)}
          />
          <FilterDropdown
            value={filters.status}
            onChange={(value) => setFilter("status", value)}
            placeholder={tPages("filtersAction")}
            options={ORDER_STATUS_OPTIONS.map((s) => ({
              value: s,
              label: formatOrderStatusLabel(s, (key) => tPages(key)),
            }))}
          />
          <FilterDropdown
            value={filters.flag}
            onChange={(value) => setFilter("flag", value)}
            placeholder={tPages("filtersFlag")}
            options={ORDER_FLAG_OPTIONS.map((f) => ({
              value: f,
              label: formatOrderFlagLabel(f, (key) => tPages(key)),
            }))}
          />
          <FilterDropdown
            value={filters.date_range}
            onChange={(value) => setFilter("date_range", value)}
            placeholder={tPages("filtersDateRange")}
            options={[
              { value: "today", label: tPages("filtersToday") },
              {
                value: "last_7_days",
                label: tPages("filtersLast7Days"),
                labelDisplay: digitsInNumberFont(tPages("filtersLast7Days"), locale),
              },
              {
                value: "last_30_days",
                label: tPages("filtersLast30Days"),
                labelDisplay: digitsInNumberFont(tPages("filtersLast30Days"), locale),
              },
            ]}
          />
          <FilterDropdown
            value={filters.payment_status}
            onChange={(value) => setFilter("payment_status", value)}
            placeholder={tPages("filtersPaymentStatus")}
            options={ORDER_PAYMENT_STATUS_OPTIONS.map((s) => ({
              value: s,
              label: formatOrderPaymentStatusLabel(s, (key) => tPages(key)),
            }))}
          />
          <FilterDropdown
            value={filters.category}
            onChange={(value) => setFilter("category", value)}
            placeholder={tPages("filtersCategory")}
            options={categoryOptions}
            className="min-w-[180px]"
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={tPages("filtersSearchOrders")}
            className="w-full md:w-72"
          />
          <button
            type="button"
            onClick={() => {
              setSearchInput("");
              clearFilters();
              setFiltersOpen(false);
            }}
            className="h-9 rounded-ui border border-border px-3 text-sm hover:bg-muted"
          >
            {tPages("filtersClear")}
          </button>
        </FilterBar>
      ) : null}

      {!isLoading ? (
        <p className="text-xs text-muted-foreground">
          {totalOrdersCount === null
            ? tPages("ordersListCountPageOnly", { pageCount: pageOrdersCount })
            : tPages("ordersListCountWithTotal", {
                pageCount: pageOrdersCount,
                totalCount: totalOrdersCount,
              })}
        </p>
      ) : null}

      {globalSelectActive ? (
        <div className="rounded-card border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
          {tPages("ordersExportGlobalSelectionBanner")}
        </div>
      ) : null}

      {activeExportJobId && exportPoll ? (
        <div className="rounded-card border border-border bg-card p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-medium text-foreground">{tPages("ordersExportTitle")}</p>
              <p className="text-xs text-muted-foreground break-all">{activeExportJobId}</p>
            </div>
            <button
              type="button"
              onClick={dismissExportPanel}
              className="shrink-0 text-xs text-muted-foreground hover:text-foreground underline"
            >
              {tPages("ordersExportDismiss")}
            </button>
          </div>
          {exportPoll.status === "PENDING" || exportPoll.status === "PROCESSING" ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden />
                {exportPoll.status === "PENDING"
                  ? tPages("ordersExportStatusPending")
                  : tPages("ordersExportStatusProcessing")}
              </p>
              <div className="h-2 w-full rounded-xs bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-[width] duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, exportPoll.progress))}%` }}
                />
              </div>
              <p className={`text-xs tabular-nums ${numClass}`}>
                {toLocaleDigits(String(exportPoll.progress), locale)}%
              </p>
            </div>
          ) : null}
          {exportPoll.status === "COMPLETED" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" onClick={handleExportDownload}>
                <Download className="h-4 w-4 mr-1.5" aria-hidden />
                {tPages("ordersExportDownload")}
              </Button>
              {exportPoll.expires_at ? (
                <span className="text-xs text-muted-foreground">
                  {tPages("ordersExportExpiresHint")}
                </span>
              ) : null}
            </div>
          ) : null}
          {exportPoll.status === "FAILED" ? (
            <p className="text-sm text-destructive">
              {exportPoll.error_message || tPages("ordersExportFailed")}
            </p>
          ) : null}
          {exportPoll.status === "EXPIRED" ? (
            <p className="text-sm text-muted-foreground">{tPages("ordersExportExpired")}</p>
          ) : null}
        </div>
      ) : null}

      {!isLoading ? (
        <>
          <div
            ref={setScrollContainer}
            className="overflow-x-auto rounded-card border border-card-border bg-card"
          >
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className={cn("form-checkbox", "h-4 w-4 md:h-3.5 md:w-3.5")}
                      aria-label={tPages("ordersListSelectAllAria")}
                    />
                  </th>
                  <th className="th">{tPages("ordersListColOrderNumber")}</th>
                  <th className="th">{tPages("ordersListColCustomer")}</th>
                  <th className="th">{tPages("ordersListColPhone")}</th>
                  <th className="th">{tPages("ordersListColFraudCheck")}</th>
                  <th className="th">{tPages("ordersListColAction")}</th>
                  <th className="th">{tPages("ordersListColFlag")}</th>
                  <th className="th">{tPages("ordersListColDeliveryStatus")}</th>
                  <th className="th">{tPages("ordersListColTotal")}</th>
                  <th className="th">{tPages("ordersListColPayment")}</th>
                  <th className="th">{tPages("ordersListConsignmentId")}</th>
                  <th className="th">{tPages("ordersListColDate")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {orders.map((order) => {
                  const fraud = fraudByOrderId[order.public_id] || { kind: "idle" };
                  const isNew = order.is_new === true;

                  return (
                    <Fragment key={order.public_id}>
                      <ClickableTableRow
                        onNavigate={() => {
                          markOrderSeen(order.public_id);
                          router.push(`/orders/${order.public_id}`);
                        }}
                        aria-label={order.order_number}
                        className={cn(
                          isNew && isOwner && order.dispatched_by_autopilot
                            ? "rounded-none bg-[#EDE9FE] transition-colors duration-400 dark:bg-[#4C1D95]/20"
                            : isNew &&
                                "rounded-none bg-[#EEF5FF] transition-colors duration-400 dark:bg-[#0C447C]/20"
                        )}
                      >
                        <td className="w-10 px-4 py-3">
                          <input
                            type="checkbox"
                            checked={globalSelectActive || selectedIds.has(order.public_id)}
                            disabled={globalSelectActive}
                            onChange={() => toggleSelect(order.public_id)}
                            className={cn("form-checkbox", "h-4 w-4 md:h-3.5 md:w-3.5")}
                            aria-label={tPages("ordersListSelectOrderAria", {
                              orderNumber: order.order_number,
                            })}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <OrderPreviewTriggerButton
                              orderNumber={String(order.order_number)}
                              onClick={() => {
                                markOrderSeen(order.public_id);
                                setPreviewOrder({
                                  public_id: order.public_id,
                                  order_number: String(order.order_number),
                                });
                              }}
                            />
                            <span
                              className={cn(
                                "text-sm leading-none",
                                isNew && isOwner && order.dispatched_by_autopilot
                                  ? "font-medium text-violet-700 dark:text-violet-300"
                                  : isNew
                                    ? "font-medium text-[#185FA5] dark:text-[#85B7EB]"
                                    : cn("font-medium text-foreground", numClass)
                              )}
                            >
                              {order.order_number}
                            </span>
                            <OrderNoteButton
                              order={order}
                              className="-my-2 -ml-3 md:-ml-1.5"
                              onSaved={(note) => {
                                patchOrdersList((prev) =>
                                  prev.map((o) =>
                                    o.public_id === order.public_id ? { ...o, ...note } : o
                                  )
                                );
                                invalidateOrdersCaches();
                              }}
                            />
                            {isOwner && order.dispatched_by_autopilot && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-medium leading-none text-muted-foreground"
                                title={tAutopilot("dispatchedTitle")}
                              >
                                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                                {tAutopilot("label")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-foreground whitespace-nowrap">
                          {order.shipping_name || "—"}
                        </td>
                        <td className="px-4 py-3 text-foreground whitespace-nowrap">
                          {order.phone || "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {canFraudCheck && isFraudRiskLevel(order.fraud_risk) ? (
                            // Checked already (on arrival, or by hand): its colour, which opens the
                            // kept report -- for anyone who sees orders, since it costs nothing.
                            <FraudBadge
                              level={order.fraud_risk}
                              successRatio={order.fraud_success_ratio}
                              totalParcels={order.fraud_total_parcels}
                              keyTrouble={order.fraud_report ? null : keyTrouble}
                              onClick={
                                order.fraud_report || canRunFraudCheck ? () => handleFraudCheck(order) : undefined
                              }
                            />
                          ) : canRunFraudCheck ? (
                            <FraudCheckButton
                              loading={fraud.kind === "loading"}
                              disabled={!order.phone}
                              locked={!canFraudCheck}
                              keyTrouble={order.phone ? keyTrouble : null}
                              onClick={() => handleFraudCheck(order)}
                            />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="space-y-1">
                            {order.has_unavailable_products ? (
                              <p className="text-xs text-rose-600 dark:text-rose-400">
                                {formatOrderStatusLabel(shownOrderStatus(order), (key) =>
                                  tPages(key)
                                )}{" "}
                                •{" "}
                                {tPages("orderProductsDataCorrupted", { count: order.unavailable_products_count ?? 0 })}
                              </p>
                            ) : (
                              <Select
                                className={`w-[180px] capitalize ${statusSelectToneClass(shownOrderStatus(order))}`}
                                value={order.status}
                                disabled={
                                  order.status === "cancelled" ||
                                  statusUpdatingId === order.public_id
                                }
                                onChange={(e) =>
                                  handleRowStatusChange(order, e.target.value)
                                }
                                aria-label={tPages("ordersListStatusForOrderAria", {
                                  orderNumber: order.order_number,
                                })}
                              >
                                {ORDER_STATUS_OPTIONS.filter((s) => {
                                  // Prevent manually picking confirmed when a
                                  // payment-pending order still lacks verification;
                                  // admins must use the verify-payment action.
                                  if (
                                    s === "confirmed" &&
                                    order.status === "payment_pending" &&
                                    order.payment_status !== "verified"
                                  ) {
                                    return false;
                                  }
                                  return true;
                                }).map((s) => (
                                  <option
                                    key={s}
                                    value={s}
                                    style={statusOptionStyleFor(orderStatusOptionReading(order, s))}
                                  >
                                    {formatOrderStatusLabel(orderStatusOptionReading(order, s), (key) =>
                                      tPages(key)
                                    )}
                                  </option>
                                ))}
                              </Select>
                            )}
                            {!order.has_unavailable_products &&
                            (order.unavailable_products_count ?? 0) > 0 ? (
                              <p className="text-xs text-rose-600 dark:text-rose-400">
                                {formatOrderStatusLabel(shownOrderStatus(order), (key) =>
                                  tPages(key)
                                )}{" "}
                                •{" "}
                                {tPages("orderProductsDataCorrupted", { count: order.unavailable_products_count ?? 0 })}
                              </p>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Select
                            className={`w-[180px] ${flagSelectToneClass(order.flag as string)}`}
                            value={(order.flag || "") as string}
                            disabled={flagUpdatingId === order.public_id}
                            onChange={(e) =>
                              handleRowFlagChange(order, e.target.value)
                            }
                            aria-label={tPages("ordersListFlagAria", { number: order.order_number })}
                          >
                            <option value="" style={themedOptionBaseStyle()}>
                              {formatOrderFlagLabel(null, (key) => tPages(key))}
                            </option>
                            {ORDER_FLAG_OPTIONS.map((f) => (
                              <option key={f} value={f} style={flagOptionStyle(f)}>
                                {formatOrderFlagLabel(f, (key) => tPages(key))}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {<DeliveryStatusBadge status={order.delivery_status} nowrap />}
                        </td>
                        <td
                          className={`px-4 py-3 whitespace-nowrap text-foreground ${numClass}`}
                        >
                          {currencySymbol}
                          {Number(order.total).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-foreground">
                          {formatOrderPaymentStatusLabel(order.payment_status, (key) =>
                            tPages(key)
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-muted-foreground whitespace-nowrap max-w-[220px] ${numClass}`}
                        >
                          {courierSendingId === order.public_id ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 gap-1 px-2.5 text-xs"
                              disabled
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              aria-label={tPages("ordersListSendCourierAria", {
                                orderNumber: order.order_number,
                              })}
                            >
                              <Truck className="size-3.5 shrink-0" />
                              {tPages("ordersSending")}
                            </Button>
                          ) : pendingCourierDispatchIds.has(order.public_id) ||
                            order.courier_dispatch_pending ? (
                            isStuckPending(order) ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1 px-2.5 text-xs"
                                disabled={retryingCourierId === order.public_id}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleRetryCourierDispatch(order);
                                }}
                                title={tPages("ordersListDispatchStuckTitle")}
                              >
                                {retryingCourierId === order.public_id ? (
                                  <Loader2 className="size-3.5 shrink-0 animate-spin" />
                                ) : (
                                  <RefreshCcw className="size-3.5 shrink-0" />
                                )}
                                {tCommon("toastActionRetry")}
                              </Button>
                            ) : (
                              <span className="text-muted-foreground text-xs">
                                {tPages("ordersSending")}
                              </span>
                            )
                          ) : order.status === "confirmed" && !order.sent_to_courier ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 gap-1 px-2.5 text-xs"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleSendToCourierRow(order);
                              }}
                              aria-label={tPages("ordersListSendCourierAria", {
                                orderNumber: order.order_number,
                              })}
                            >
                              <Truck className="size-3.5 shrink-0" />
                              {tPages("ordersSendToCourier")}
                            </Button>
                          ) : (
                            <span className="block truncate" title={courierCell(order)}>
                              {courierCell(order)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                          {formatDashboardDateTime(order.created_at, locale)}
                        </td>
                      </ClickableTableRow>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <OrderPreviewDialog
            open={Boolean(previewOrder)}
            onOpenChange={(open) => {
              if (!open) setPreviewOrder(null);
            }}
            orderPublicId={previewOrder?.public_id ?? null}
            orderNumber={previewOrder?.order_number ?? null}
          />

          <FraudCheckDialog
            open={Boolean(fraudDialogOrderId)}
            onOpenChange={(open) => {
              if (!open) setFraudDialogOrderId(null);
            }}
            phone={fraudDialogOrder?.phone ?? null}
            loading={fraudState?.kind === "loading"}
            // Only an answer is a report: a refusal's body (the provider's error) is no courier's row.
            response={fraudReady?.data.status === "success" ? fraudReady.data.response : null}
            history={fraudReady?.data.history ?? null}
            risk={fraudReady?.data.risk ?? null}
            checkedAt={fraudReady?.data.checked_at ?? null}
            checkingAgain={Boolean(fraudReady?.refreshing)}
            onCheckAgain={
              fraudReady && fraudDialogOrder && canRunFraudCheck && canFraudCheck
                ? () => handleFraudCheck(fraudDialogOrder, { fresh: true })
                : undefined
            }
            warningText={
              fraudReady?.refreshError ??
              (fraudReady && fraudStatus(fraudReady.data) === "limit_exceeded"
                ? fraudDetail(fraudReady.data) ?? tFraud("limitExceeded")
                : null)
            }
            errorText={
              fraudState?.kind === "error"
                ? fraudState.message
                : fraudReady && fraudStatus(fraudReady.data) === "error"
                  ? ownKeyRefusal(fraudReady.data) !== null
                    ? tFraud("ownKeyFailed", { detail: ownKeyRefusal(fraudReady.data) || tFraud("failed") })
                    : fraudDetail(fraudReady.data) ?? tFraud("failed")
                  : null
            }
          />

          <Pager
            page={shownPage}
            pages={totalPages}
            count={ordersCount ?? 0}
            pageSize={pageSize}
            onPage={setPage}
            onPageSize={(size: PageSize) => setPageSize(size)}
            onPrefetch={prefetchPage}
          />
        </>
      ) : null}
      <BelowFoldScrollHint />
    </div>
  );
}
