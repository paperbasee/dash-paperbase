"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, Loader2, TargetIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { DeferredNavLink } from "@/components/navigation/DeferredNavLink";
import { toLocaleDigits } from "@/lib/locale-digits";
import { Pager } from "@/components/page/Pager";
import { usePrefetchPage } from "@/hooks/usePrefetchPage";
import { DEFAULT_PAGE_SIZE, type PageSize } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { digitsInNumberFont, numberTextClass } from "@/lib/number-font";
import { Button } from "@/components/ui/button";
import { ClickableTableRow } from "@/components/ui/clickable-table-row";
import { Input } from "@/components/ui/input";
import { FilterBar } from "@/components/filters/FilterBar";
import { FilterPills } from "@/components/filters/FilterPills";
import { FilterToggle } from "@/components/filters/FilterToggle";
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
import { DeliveryStatusBadge } from "@/components/orders/DeliveryStatusBadge";
import { humanizeBulkDispatchError } from "@/lib/orders/bulk-dispatch-errors";
import type { OrderNote } from "@/lib/orders/order-note";
import type { Order, PaginatedResponse } from "@/types";
import { useConfirm } from "@/context/ConfirmDialogContext";
import { notify } from "@/notifications";
import { BelowFoldScrollHint } from "@/components/BelowFoldScrollHint";
import { useOrdersPage } from "@/hooks/useOrdersPage";
import { fetchOrdersList } from "@/hooks/useOrdersQuery";
import { useCategoriesQuery } from "@/hooks/useCategoriesQuery";
import { orderDetailQueryKey, ordersListQueryKey } from "@/lib/query-keys";

import { AutopilotStatusPill } from "./_components/AutopilotStatusPill";
import type { FraudRisk } from "./_components/types";
import { OrderCards } from "./_components/OrderCards";
import { OrderPanel, type OrderPanelTab } from "./_components/order-panel/OrderPanel";
import { OrderCourierLabel, OrderFlagLabel, OrderFraudLabel, OrderStatusLabel } from "./_components/OrderRowParts";
import { OrderStepCards } from "./_components/OrderStepCards";
import { useOrderActions } from "./_components/useOrderActions";
import { useOrderFraudChecks } from "./_components/useOrderFraudChecks";
import { useFeatures } from "@/hooks/useFeatures";
import { useFraudKeyQuery } from "@/hooks/useFraudKeyQuery";
import { ownKeyTrouble } from "@/lib/fraud-key";
import { useNavCounts } from "@/hooks/useNavCounts";
import { usePermissions } from "@/context/PermissionsContext";

type OrderExportPollResponse = {
  status: string;
  progress: number;
  download_url: string | null;
  expires_at: string | null;
  error_message?: string;
};

type BulkCourierResultRow = { public_id: string; ok: boolean; error: string | null };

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

export default function OrdersPage() {
  const locale = useLocale();
  const numClass = numberTextClass(locale);
  const tNav = useTranslations("nav");
  const tPages = useTranslations("pages");
  const tHints = useTranslations("pageHints");
  const tCommon = useTranslations("common");
  const tPanel = useTranslations("orderPanel");
  const tAutopilot = useTranslations("autopilot");
  const { currencySymbol } = useBranding();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { page, pageSize, filters, setFilter, setFilters, setPage, setPageSize, clearFilters } = useFilters([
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

  // A server answer about one order, where the page shows it: its list row, and the order panel's own
  // copy of the order (only when it has one: a row carries less than the order itself).
  const patchOrder = useCallback(
    (next: Partial<Order> & Pick<Order, "public_id">) => {
      patchOrdersList((rows) => rows.map((o) => (o.public_id === next.public_id ? { ...o, ...next } : o)));
      queryClient.setQueryData(orderDetailQueryKey(next.public_id), (old: Order | undefined) =>
        old ? { ...old, ...next } : old,
      );
    },
    [patchOrdersList, queryClient],
  );
  const actions = useOrderActions({ orders: ordersPage?.results, patchOrder });
  const onFraudChecked = useCallback(
    (publicId: string, risk: FraudRisk, hasReport: boolean) =>
      patchOrder({
        public_id: publicId,
        fraud_risk: risk.level,
        fraud_success_ratio: risk.success_ratio,
        fraud_total_parcels: risk.total_parcels,
        ...(hasReport ? { fraud_report: true } : {}),
      }),
    [patchOrder],
  );
  const fraud = useOrderFraudChecks({ canCheck: canRunFraudCheck, onChecked: onFraudChecked });

  // The order open in the side panel (owner, 2026-12-02: a click anywhere on a row opens it), and the
  // row it came from, so focus goes back there when it closes.
  const [panel, setPanel] = useState<{ publicId: string; tab: OrderPanelTab } | null>(null);
  const openedFromRef = useRef<HTMLElement | null>(null);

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

  const panelIndex = panel ? orders.findIndex((o) => o.public_id === panel.publicId) : -1;
  const panelOrder = panelIndex >= 0 ? orders[panelIndex] : null;

  const openOrder = useCallback(
    (order: Order, from?: HTMLElement | null) => {
      if (from) openedFromRef.current = from;
      markOrderSeen(order.public_id);
      // Already open on another order: the same tab, so a merchant can walk the fraud checks.
      setPanel((open) => ({ publicId: order.public_id, tab: open?.tab ?? "order" }));
    },
    [markOrderSeen],
  );

  const closePanel = useCallback(() => {
    setPanel(null);
    openedFromRef.current?.focus({ preventScroll: true });
  }, []);

  const onNoteSaved = useCallback(
    (publicId: string, note: OrderNote) => patchOrder({ public_id: publicId, ...note }),
    [patchOrder],
  );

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
          <FilterToggle open={filtersOpen} active={filtersActive} onToggle={() => setFiltersOpen((v) => !v)} />
          <DeferredNavLink
            href="/orders/new"
            className="rounded-card bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            {tPages("addOrder")}
          </DeferredNavLink>
      </PageHeader>

      <OrderStepCards filters={filters} onPick={setFilters} />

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
          <OrderCards
            orders={orders}
            openId={panelOrder?.public_id ?? null}
            onOpen={(order) => openOrder(order, document.activeElement as HTMLElement | null)}
            canFraudCheck={canFraudCheck}
            keyTrouble={keyTrouble}
          />

          {/* The rows only show (owner, 2026-12-02): a click anywhere on one opens the order panel. */}
          <div
            ref={setScrollContainer}
            className="hidden overflow-x-auto rounded-card border border-card-border bg-card md:block"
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
                  const isNew = order.is_new === true;
                  const isOpen = panelOrder?.public_id === order.public_id;
                  return (
                    <ClickableTableRow
                      key={order.public_id}
                      onNavigate={() => openOrder(order, document.activeElement as HTMLElement | null)}
                      aria-label={tPanel("openRow", { orderNumber: order.order_number })}
                      aria-current={isOpen ? "true" : undefined}
                      className={cn(
                        isNew && isOwner && order.dispatched_by_autopilot
                          ? "rounded-none bg-[#EDE9FE] transition-colors duration-400 dark:bg-[#4C1D95]/20"
                          : isNew &&
                              "rounded-none bg-[#EEF5FF] transition-colors duration-400 dark:bg-[#0C447C]/20",
                        isOpen && "bg-muted/60 shadow-[inset_3px_0_0_hsl(var(--accent-blue))]",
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
                        <div className="flex items-center gap-2">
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
                          {order.merchant_note ? (
                            <span title={order.merchant_note} className="text-amber-600 dark:text-amber-400">
                              <TargetIcon className="size-4 fill-amber-400/25" strokeWidth={1.75} aria-hidden />
                            </span>
                          ) : null}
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
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-foreground">{order.shipping_name || "—"}</div>
                        <div className={cn("text-xs text-muted-foreground", numClass)}>{order.phone || "—"}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <OrderFraudLabel order={order} canFraudCheck={canFraudCheck} keyTrouble={keyTrouble} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <OrderStatusLabel order={order} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <OrderFlagLabel order={order} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <DeliveryStatusBadge status={order.delivery_status} nowrap />
                      </td>
                      <td className={`px-4 py-3 whitespace-nowrap text-foreground ${numClass}`}>
                        {currencySymbol}
                        {Number(order.total).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-foreground">
                        {formatOrderPaymentStatusLabel(order.payment_status, (key) => tPages(key))}
                      </td>
                      <td className={`px-4 py-3 whitespace-nowrap max-w-[220px] ${numClass}`}>
                        <OrderCourierLabel order={order} sending={actions.isSending(order)} />
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatDashboardDateTime(order.created_at, locale)}
                      </td>
                    </ClickableTableRow>
                  );
                })}
              </tbody>
            </table>
          </div>

          {panelOrder ? (
            <OrderPanel
              order={panelOrder}
              tab={panel?.tab ?? "order"}
              onTab={(tab) => setPanel((open) => (open ? { ...open, tab } : open))}
              onClose={closePanel}
              onStep={{
                previous: panelIndex > 0 ? () => openOrder(orders[panelIndex - 1]) : undefined,
                next: panelIndex < orders.length - 1 ? () => openOrder(orders[panelIndex + 1]) : undefined,
              }}
              actions={actions}
              fraud={fraud}
              onNoteSaved={onNoteSaved}
              canEdit={canRunFraudCheck}
              canFraudCheck={canFraudCheck}
              keyTrouble={keyTrouble}
            />
          ) : null}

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
