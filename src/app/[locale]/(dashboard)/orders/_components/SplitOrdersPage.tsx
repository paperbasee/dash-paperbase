"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/locale-digits";
import { Pager } from "@/components/page/Pager";
import { usePrefetchPage } from "@/hooks/usePrefetchPage";
import { DEFAULT_PAGE_SIZE, type PageSize } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { digitsInNumberFont, numberTextClass } from "@/lib/number-font";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterBar } from "@/components/filters/FilterBar";
import { FilterPills } from "@/components/filters/FilterPills";
import { FilterToggle } from "@/components/filters/FilterToggle";
import { OrdersViewSwitch } from "./OrdersViewSwitch";
import { PageHeader } from "@/components/page/PageHeader";
import { FilterDropdown } from "@/components/filters/FilterDropdown";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useScrollbarWhileScrolling } from "@/hooks/useScrollbarWhileScrolling";
import { useFilters } from "@/hooks/useFilters";
import { ORDER_QUEUES, isOrderQueue, type OrderQueue } from "@/lib/dashboard/home";
import api from "@/lib/api";
import { flattenCategoryOptionsRich } from "@/lib/category-tree";
import { ORDER_STATUS_OPTIONS, formatOrderStatusLabel } from "@/lib/orders/order-statuses";
import {
  ORDER_PAYMENT_STATUS_OPTIONS,
  formatOrderPaymentStatusLabel,
} from "@/lib/orders/payment-statuses";
import {
  ORDER_DELIVERY_STATUS_OPTIONS,
  formatOrderDeliveryStatusLabel,
} from "@/lib/orders/delivery-statuses";
import { ORDER_FLAG_OPTIONS, formatOrderFlagLabel } from "@/lib/orders/order-flags";
import type { OrderNote } from "@/lib/orders/order-note";
import { ABANDONED_PARAM, ORDER_PARAM, withOrdersPanel } from "@/lib/orders/orders-panel";
import { OPEN_NEW } from "@/lib/open-from-address";
import type { Order, PaginatedResponse } from "@/types";
import { useConfirm } from "@/context/ConfirmDialogContext";
import { notify } from "@/notifications";
import { BelowFoldScrollHint } from "@/components/BelowFoldScrollHint";
import { useOrdersPage } from "@/hooks/useOrdersPage";
import { fetchOrdersList } from "@/hooks/useOrdersQuery";
import { fetchOrderDetail } from "@/hooks/useOrderDetailQuery";
import { useCategoriesQuery } from "@/hooks/useCategoriesQuery";
import { orderDetailQueryKey, orderDetailQueryKeyRoot, ordersListQueryKey } from "@/lib/query-keys";
import { useQueryClient } from "@tanstack/react-query";

import { AutopilotStatusPill } from "./AutopilotStatusPill";
import type { FraudCheckApiOk, FraudRisk } from "./types";
import { OrderListCard } from "./OrderListCard";
import { OrderView, OrderViewEmpty, type OrderViewFraud } from "./order-view/OrderView";
import { NewOrderForm } from "./new-order/NewOrderForm";
import { useOrderActions } from "./useOrderActions";
import { useOrderFraudChecks } from "./useOrderFraudChecks";
import { useFeatures } from "@/hooks/useFeatures";
import { useFraudKeyQuery } from "@/hooks/useFraudKeyQuery";
import { ownKeyRefusal, ownKeyTrouble } from "@/lib/fraud-key";
import { useNavCounts } from "@/hooks/useNavCounts";
import { usePermissions } from "@/context/PermissionsContext";

const FraudCheckDialog = dynamic(
  () => import("./FraudCheckDialog").then((mod) => mod.FraudCheckDialog),
  { ssr: false, loading: () => null }
);

type OrderExportPollResponse = {
  status: string;
  progress: number;
  download_url: string | null;
  expires_at: string | null;
  error_message?: string;
};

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

export function SplitOrdersPage() {
  const router = useRouter();
  const locale = useLocale();
  const numClass = numberTextClass(locale);
  const tNav = useTranslations("nav");
  const tPages = useTranslations("pages");
  const tHints = useTranslations("pageHints");
  const tCommon = useTranslations("common");
  const tFraud = useTranslations("fraudCheck");
  const tView = useTranslations("orderView");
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
  // The open order, in the web address so a refresh and the back button keep it (owner, 2026-12-02:
  // the split view). None opens until one is clicked (owner: "not always open a order"); the right
  // side then says to pick one. `?order=new` is the new order form there instead (owner, 2026-12-03:
  // Add order no longer opens its own page), `&abandoned=<id>` when it starts from an abandoned checkout.
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const openParam = searchParams.get(ORDER_PARAM);
  const newOrderOpen = openParam === OPEN_NEW;
  const abandonedParam = searchParams.get(ABANDONED_PARAM);
  // The open order has unsaved changes (an edit, or a note), or the new order form has something
  // typed: leaving it asks first.
  const [openUnsaved, setOpenUnsaved] = useState(false);
  const openRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Each side's thin bar shows only while it scrolls (owner, 2026-12-02).
  useScrollbarWhileScrolling(listRef);
  useScrollbarWhileScrolling(openRef);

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

  /**
   * Puts an order's new state everywhere the page shows it: its card in the list and the open
   * order. `change` gets what each place holds (the list's row has no items).
   */
  const updateOrder = useCallback(
    (publicId: string, change: (order: Order) => Order) => {
      queryClient.setQueryData(
        ordersListQueryKey(listParams),
        (old: PaginatedResponse<Order> | undefined) => {
          if (!old) return old;
          return {
            ...old,
            results: old.results.map((o) => (o.public_id === publicId ? change(o) : o)),
          };
        }
      );
      queryClient.setQueryData(orderDetailQueryKey(publicId), (old: Order | undefined) =>
        old ? change(old) : old
      );
    },
    [queryClient, listParams]
  );

  /**
   * Asks for the open order again after a change whose answer is not the whole order (its note, a fraud check):
   * the order's timeline has a new line (api 1.227.0, `activity`).
   */
  const refreshOrder = useCallback(
    (publicId: string) => void queryClient.invalidateQueries({ queryKey: orderDetailQueryKey(publicId) }),
    [queryClient]
  );

  /** The server's answer for one order (a whole order), written over what the page held. */
  const patchOrder = useCallback(
    (fresh: Order) => updateOrder(fresh.public_id, (old) => ({ ...old, ...fresh })),
    [updateOrder]
  );

  const actions = useOrderActions({ orders: ordersPage?.results, patchOrder });

  useEffect(() => {
    if (!isError || !error) return;
    notify.error(error, {
      title: tPages("toastTitleOrdersFailedToLoad"),
      fallbackMessage: tPages("toastDescOrdersFailedToLoad"),
    });
  }, [isError, error, tPages]);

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
  const canEditOrders = hasPermission("orders.edit");
  const canRunFraudCheck = canEditOrders;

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
      actions.invalidate();
      // The open order may be one of them.
      void queryClient.invalidateQueries({ queryKey: orderDetailQueryKeyRoot });
    } catch (err) {
      notify.error(err, {
        title: tPages("toastTitleBulkDispatchFailed"),
        fallbackMessage: tPages("toastDescBulkDispatchFailed"),
      });
    } finally {
      setBulkDispatching(false);
    }
  }

  const allSelected =
    globalSelectActive ||
    (orders.length > 0 && selectedIds.size === orders.length);
  const someSelected = globalSelectActive || selectedIds.size > 0;

  // A check's colour reaches the order's card and the open order at once; its timeline line comes with the order.
  const onFraudChecked = useCallback(
    (publicId: string, risk: FraudRisk, hasReport: boolean) => {
      updateOrder(publicId, (o) => ({
        ...o,
        fraud_risk: risk.level,
        fraud_success_ratio: risk.success_ratio,
        fraud_total_parcels: risk.total_parcels,
        fraud_report: o.fraud_report || hasReport,
      }));
      refreshOrder(publicId);
    },
    [updateOrder, refreshOrder]
  );
  const fraudChecks = useOrderFraudChecks({ canCheck: canRunFraudCheck, onChecked: onFraudChecked });
  // The order whose fraud check pop-up is open (today's pop-up, opened from the order's card).
  const [fraudDialogOrder, setFraudDialogOrder] = useState<Order | null>(null);
  const openFraudReport = useCallback(
    (order: Order, options?: { fresh?: boolean }) => {
      setFraudDialogOrder(order);
      void fraudChecks.check(order, options);
    },
    [fraudChecks]
  );
  const viewFraud: OrderViewFraud = {
    canFraudCheck,
    canRunFraudCheck,
    keyTrouble,
    stateFor: fraudChecks.stateFor,
    openReport: openFraudReport,
  };

  const setOpenParam = useCallback(
    (publicId: string | null) => {
      const query = withOrdersPanel(searchParams, publicId);
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const openOrder = useCallback(
    (publicId: string) => {
      markOrderSeen(publicId);
      setOpenParam(publicId);
      // Scrolled down an order, the next one starts at its top.
      if (openRef.current) openRef.current.scrollTop = 0;
    },
    [markOrderSeen, setOpenParam]
  );

  // The whole order is fetched as the pointer reaches its card, so it opens at once.
  const prefetchOrder = useCallback(
    (publicId: string) => {
      void queryClient.prefetchQuery({
        queryKey: orderDetailQueryKey(publicId),
        queryFn: () => fetchOrderDetail(publicId),
        staleTime: 30_000,
      });
    },
    [queryClient]
  );

  /** Whether the open order may be left: unsaved edits are only dropped on the merchant's word. */
  const mayLeaveOpen = useCallback(
    () =>
      !openUnsaved ||
      confirm({
        title: tView("leaveEditTitle"),
        message: tView("leaveEditMessage"),
        confirmText: tView("leaveEditConfirm"),
        cancelText: tView("keepEditing"),
        variant: "danger",
      }),
    [confirm, openUnsaved, tView]
  );

  /** Add order: the form takes the right side (asking first if the open order has unsaved changes). */
  const openNewOrder = useCallback(async () => {
    if (newOrderOpen || !(await mayLeaveOpen())) return;
    setOpenParam(OPEN_NEW);
    if (openRef.current) openRef.current.scrollTop = 0;
  }, [newOrderOpen, mayLeaveOpen, setOpenParam]);

  // Up and down move to the page's previous and next order (not while typing, or with a pop-up open).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=listbox], [role=menu]")) {
        return;
      }
      if (fraudDialogOrder || openUnsaved || newOrderOpen || orders.length === 0) return;
      const at = orders.findIndex((o) => o.public_id === openParam);
      const next = orders[Math.max(0, Math.min(orders.length - 1, at + (event.key === "ArrowDown" ? 1 : -1)))];
      if (!next || next.public_id === openParam) return;
      event.preventDefault();
      openOrder(next.public_id);
      document.querySelector(`[data-order-card="${next.public_id}"]`)?.scrollIntoView({ block: "nearest" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openUnsaved, fraudDialogOrder, newOrderOpen, openParam, openOrder, orders]);

  // What the right side shows: the new order form (only to a member who may add orders, as the Add
  // new menu and the search), an order, or nothing yet.
  const showNewOrder = newOrderOpen && canEditOrders;
  const shownOrderId = openParam && !newOrderOpen ? openParam : null;

  const fraudState = fraudDialogOrder ? fraudChecks.stateFor(fraudDialogOrder.public_id) : undefined;
  const fraudReady = fraudState?.kind === "ready" ? fraudState : null;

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
          <OrdersViewSwitch current="split" />
          <FilterToggle open={filtersOpen} active={filtersActive} onToggle={() => setFiltersOpen((v) => !v)} />
          {canEditOrders ? (
            <button
              type="button"
              onClick={() => void openNewOrder()}
              className="rounded-card bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              {tPages("addOrder")}
            </button>
          ) : null}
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

      {/* The list a little wider than the picture's (owner, 2026-12-02: "so that it does not look congested"). */}
      {/* From md up both sides are as tall as the screen (less the top bars, the title row and the
          page's paddings: 8.5rem; 480px at least) and each scrolls inside itself with a thin bar, the
          page itself not at all (owner, 2026-12-02 night). The list is laid over its column, so it
          takes the column's height and adds none. */}
      <div className="md:grid md:h-[max(480px,calc(100dvh-var(--subscription-banner-offset,0px)-var(--header-height)-8.5rem))] md:grid-cols-[340px_minmax(0,1fr)] md:gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <aside className="md:relative">
          <div className="flex flex-col gap-3 md:absolute md:inset-0">
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={tPages("filtersSearchOrders")}
              title={tPages("filtersSearchOrders")}
              className="w-full"
            />
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {!isLoading ? (
                <p className="min-w-0 flex-1">
                  {totalOrdersCount === null
                    ? tPages("ordersListCountPageOnly", { pageCount: pageOrdersCount })
                    : tPages("ordersListCountWithTotal", {
                        pageCount: pageOrdersCount,
                        totalCount: totalOrdersCount,
                      })}
                </p>
              ) : (
                <span className="flex-1" />
              )}
              {orders.length > 0 ? (
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="form-checkbox h-4 w-4 md:h-3.5 md:w-3.5"
                    aria-label={tPages("ordersListSelectAllAria")}
                  />
                  {tView("selectAll")}
                </label>
              ) : null}
            </div>
            <ul ref={listRef} className="scrollbar-slim scrollbar-autohide flex flex-col gap-2.5 md:-mx-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-1 md:pb-1">
              {isLoading ? (
                [0, 1, 2, 3].map((n) => (
                  <li key={n} className="h-[118px] animate-pulse rounded-card border border-card-border bg-muted/40" />
                ))
              ) : orders.length === 0 ? (
                <li className="rounded-card border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                  {filtersActive ? tView("emptyFiltered") : tView("empty")}
                </li>
              ) : (
                orders.map((order) => (
                  <OrderListCard
                    key={order.public_id}
                    order={order}
                    open={order.public_id === openParam}
                    selected={globalSelectActive || selectedIds.has(order.public_id)}
                    selectDisabled={globalSelectActive}
                    showFraud={canFraudCheck}
                    showAutopilot={isOwner}
                    // A second click on the open order closes it (owner, 2026-12-02).
                    onOpen={async () => {
                    if (!(await mayLeaveOpen())) return;
                    if (order.public_id === openParam) setOpenParam(null);
                    else openOrder(order.public_id);
                  }}
                    onPrefetch={() => prefetchOrder(order.public_id)}
                    onToggleSelect={() => toggleSelect(order.public_id)}
                  />
                ))
              )}
            </ul>
            {!isLoading ? (
              <Pager
                page={shownPage}
                pages={totalPages}
                count={ordersCount ?? 0}
                pageSize={pageSize}
                onPage={setPage}
                onPageSize={(size: PageSize) => setPageSize(size)}
                onPrefetch={prefetchPage}
                compact
              />
            ) : null}
          </div>
        </aside>

        {/* On a phone the open order covers the list, and only when one was opened. From md up the
            whole right side is one shaded body that the order's cards sit on, scrolling inside
            itself (owner, 2026-12-02). */}
        <section
          ref={openRef}
          aria-label={tNav("orders")}
          className={cn(
            "scrollbar-slim scrollbar-autohide min-w-0 md:min-h-0 md:overflow-y-auto md:rounded-card md:border md:border-card-border md:bg-muted/60 md:p-5 md:dark:bg-card/50 xl:p-6",
            showNewOrder || shownOrderId
              ? "fixed inset-0 z-50 overflow-y-auto bg-background p-4 md:static md:z-auto"
              : "hidden md:block"
          )}
        >
          {showNewOrder ? (
            <NewOrderForm
              // Another abandoned checkout starts the form again.
              key={`new:${abandonedParam ?? ""}`}
              abandonedId={abandonedParam}
              onCreated={openOrder}
              onDirtyChange={setOpenUnsaved}
              onCancel={async () => {
                if (await mayLeaveOpen()) setOpenParam(null);
              }}
            />
          ) : shownOrderId ? (
            <OrderView
              // A new order starts with nothing being edited.
              key={shownOrderId}
              publicId={shownOrderId}
              listOrder={orders.find((o) => o.public_id === shownOrderId)}
              canEdit={canEditOrders}
              actions={actions}
              fraud={viewFraud}
              onNoteSaved={(publicId: string, note: OrderNote) => {
                updateOrder(publicId, (o) => ({ ...o, ...note }));
                refreshOrder(publicId);
                actions.invalidate();
              }}
              onSaved={(fresh: Order) => {
                patchOrder(fresh);
                actions.invalidate();
              }}
              onEditingChange={setOpenUnsaved}
              onClose={async () => {
                if (await mayLeaveOpen()) setOpenParam(null);
              }}
            />
          ) : (
            <OrderViewEmpty />
          )}
        </section>
      </div>

      <FraudCheckDialog
        open={Boolean(fraudDialogOrder)}
        onOpenChange={(open) => {
          if (!open) setFraudDialogOrder(null);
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
            ? () => void fraudChecks.check(fraudDialogOrder, { fresh: true })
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
      <BelowFoldScrollHint />
    </div>
  );
}
