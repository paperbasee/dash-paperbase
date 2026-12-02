"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { useConfirm } from "@/context/ConfirmDialogContext";
import api from "@/lib/api";
import { humanizeBulkDispatchError } from "@/lib/orders/bulk-dispatch-errors";
import { invalidateOrderEditorVariants } from "@/lib/orders/order-editor-variants";
import { homeNumbersQueryKey, navCountsQueryKey, ordersListQueryKeyRoot } from "@/lib/query-keys";
import { notify, normalizeError } from "@/notifications";
import type { Order } from "@/types";

/** What one order is doing right now, so its panel shows the right button busy. */
export type OrderBusy = "status" | "flag" | "sending" | "retrying" | "confirming" | "verifying" | "rejecting";

export type OrderActions = {
  busyFor: (publicId: string) => OrderBusy | null;
  /** A courier send this screen is waiting on (started here, or seen pending on the list). */
  isSending: (order: Order) => boolean;
  /** A send pending past three minutes, which can be tried again. */
  isStuck: (order: Order) => boolean;
  changeStatus: (order: Order, next: string) => Promise<void>;
  changeFlag: (order: Order, next: string) => Promise<void>;
  sendToCourier: (order: Order) => Promise<void>;
  retryDispatch: (order: Order) => Promise<void>;
  confirmAndSend: (order: Order) => Promise<void>;
  verifyPayment: (order: Order, valid: boolean) => Promise<void>;
  /** Every list, count and editor that an order's move changes. */
  invalidate: () => void;
};

/** Matches the server's STUCK_THRESHOLD: only then does a pending send count as stuck. */
const STUCK_THRESHOLD_MS = 3 * 60 * 1000;

/**
 * What a merchant can do to one order from the Orders page: its Action and Flag, sending it to the
 * courier (and trying again when a send is stuck), confirming and sending in one go, and checking a
 * bKash or Nagad payment. Moved here from the list's rows (2026-12-02), which only show now: the
 * order panel calls these. `patchOrder` puts the server's answer where the page shows the order.
 */
export function useOrderActions({
  orders,
  patchOrder,
}: {
  /** The list's current rows: an order pending a send there is watched until it settles. */
  orders: Order[] | undefined;
  patchOrder: (order: Order) => void;
}): OrderActions {
  const tPages = useTranslations("pages");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const [busy, setBusy] = useState<Record<string, OrderBusy>>({});
  const [pendingDispatchIds, setPendingDispatchIds] = useState<Set<string>>(new Set());
  // Ids with a poll loop already running, so a set that grows does not restart the loops in flight.
  const pollsInFlightRef = useRef<Set<string>>(new Set());
  // Ids whose poll ended without the server clearing the flag. Not re-seeded.
  const abandonedPollsRef = useRef<Set<string>>(new Set());
  const unmountedRef = useRef(false);

  const mark = useCallback((publicId: string, what: OrderBusy | null) => {
    setBusy((prev) => {
      const next = { ...prev };
      if (what) next[publicId] = what;
      else delete next[publicId];
      return next;
    });
  }, []);

  const watchDispatch = useCallback((publicId: string) => {
    abandonedPollsRef.current.delete(publicId);
    setPendingDispatchIds((prev) => (prev.has(publicId) ? prev : new Set(prev).add(publicId)));
  }, []);

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ordersListQueryKeyRoot });
    void queryClient.invalidateQueries({ queryKey: navCountsQueryKey });
    // The step cards above the list count orders by step.
    void queryClient.invalidateQueries({ queryKey: homeNumbersQueryKey });
    // Status changes (confirm, cancel) move stock: order editors must not keep the old quantities.
    void invalidateOrderEditorVariants(queryClient);
  }, [queryClient]);

  // Seeds the poll set from rows the server says are mid-dispatch.
  //
  // Returning `prev` unchanged when nothing was added is load-bearing, not a micro-optimisation:
  // polling writes its results back into the orders cache, which gives `orders` a new identity and
  // re-runs this effect. A new Set every time restarted every poll loop with its attempt counter at
  // zero, so the 20-attempt ceiling was never reached and the list polled forever.
  useEffect(() => {
    if (!orders?.length) return;
    setPendingDispatchIds((prev) => {
      let added = false;
      const next = new Set(prev);
      for (const o of orders) {
        if (!o.courier_dispatch_pending) continue;
        // Orders already given up on are not re-seeded; the panel offers Retry instead.
        if (abandonedPollsRef.current.has(o.public_id)) continue;
        if (next.has(o.public_id)) continue;
        next.add(o.public_id);
        added = true;
      }
      return added ? next : prev;
    });
  }, [orders]);

  // Cancellation is scoped to unmount, not to the poll effect's dependencies: a cleanup that
  // cancelled on every change killed in-flight polls each time the set was rebuilt.
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (pendingDispatchIds.size === 0) return;

    const dropFromPending = (publicId: string) =>
      setPendingDispatchIds((prev) => {
        if (!prev.has(publicId)) return prev;
        const next = new Set(prev);
        next.delete(publicId);
        return next;
      });

    async function pollOrder(publicId: string) {
      let attempts = 0;
      let settled = false;
      try {
        while (!unmountedRef.current && attempts < 20) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          if (unmountedRef.current) return;
          attempts++;
          try {
            const { data } = await api.get<Order>(`admin/orders/${publicId}/`);
            if (unmountedRef.current) return;
            patchOrder(data);
            if (!data.courier_dispatch_pending) {
              settled = true;
              dropFromPending(publicId);
              // The send ended without a parcel: say so, and why -- the order keeps the reason.
              if (!data.sent_to_courier) {
                notify.error(data.courier_dispatch_error || tPages("ordersSendToCourierErrorFallback"), {
                  title: tPages("toastTitleCourierSendFailed", { number: data.order_number }),
                });
              }
              return;
            }
          } catch {
            if (unmountedRef.current) return;
            dropFromPending(publicId);
            return;
          }
        }
        if (!settled) {
          // Out of attempts with the order still pending: give up rather than poll forever, and
          // remember it so the next list refresh does not queue the same order straight back up.
          abandonedPollsRef.current.add(publicId);
          dropFromPending(publicId);
        }
      } finally {
        pollsInFlightRef.current.delete(publicId);
      }
    }

    for (const publicId of pendingDispatchIds) {
      if (pollsInFlightRef.current.has(publicId)) continue;
      pollsInFlightRef.current.add(publicId);
      void pollOrder(publicId);
    }
  }, [pendingDispatchIds, patchOrder, tPages]);

  const isSending = useCallback(
    (order: Order) =>
      busy[order.public_id] === "sending" ||
      pendingDispatchIds.has(order.public_id) ||
      Boolean(order.courier_dispatch_pending && !order.sent_to_courier),
    [busy, pendingDispatchIds],
  );

  // A send just started on this screen never counts as stuck.
  const isStuck = useCallback(
    (order: Order) => {
      if (order.sent_to_courier || !order.courier_dispatch_pending) return false;
      if (pendingDispatchIds.has(order.public_id)) return false;
      if (!order.updated_at) return false;
      const updated = Date.parse(order.updated_at);
      if (Number.isNaN(updated)) return false;
      return Date.now() - updated >= STUCK_THRESHOLD_MS;
    },
    [pendingDispatchIds],
  );

  const changeStatus = useCallback(
    async (order: Order, next: string) => {
      if (order.status === "cancelled" || order.has_unavailable_products || next === order.status) return;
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
      mark(order.public_id, "status");
      try {
        const { data } = await api.patch<{ order: Order }>(`admin/orders/${order.public_id}/status/`, {
          status: next,
        });
        patchOrder(data.order);
        invalidate();
      } catch (e) {
        notify.error(e, {
          title: tPages("toastTitleOrderStatusNotUpdated"),
          fallbackMessage: tPages("toastDescOrderStatusNotUpdated"),
        });
      } finally {
        mark(order.public_id, null);
      }
    },
    [confirm, invalidate, mark, patchOrder, tCommon, tPages],
  );

  const changeFlag = useCallback(
    async (order: Order, next: string) => {
      const normalized = (next || "").trim().toLowerCase();
      if (normalized === ((order.flag || "") as string).trim().toLowerCase()) return;
      mark(order.public_id, "flag");
      try {
        const { data } = await api.patch<Order>(`admin/orders/${order.public_id}/`, { flag: normalized || null });
        patchOrder(data);
        invalidate();
      } catch (e) {
        notify.error(e, {
          title: tPages("toastTitleFlagNotSaved"),
          fallbackMessage: tPages("toastDescFlagNotSaved"),
        });
      } finally {
        mark(order.public_id, null);
      }
    },
    [invalidate, mark, patchOrder, tPages],
  );

  const sendToCourier = useCallback(
    async (order: Order) => {
      if (order.status !== "confirmed" || order.sent_to_courier || order.courier_dispatch_pending) return;
      mark(order.public_id, "sending");
      try {
        const { data } = await api.post<Order>(`admin/orders/${order.public_id}/send-to-courier/`);
        patchOrder(data);
        if (data.courier_dispatch_pending) watchDispatch(order.public_id);
        invalidate();
      } catch (err: unknown) {
        notify.error(normalizeError(err, tPages("ordersSendToCourierErrorFallback")).message, {
          title: tPages("toastTitleCourierHandoffFailed"),
        });
      } finally {
        mark(order.public_id, null);
      }
    },
    [invalidate, mark, patchOrder, tPages, watchDispatch],
  );

  const retryDispatch = useCallback(
    async (order: Order) => {
      if (order.sent_to_courier || !order.courier_dispatch_pending) return;
      mark(order.public_id, "retrying");
      try {
        const { data } = await api.post<Order>(`admin/orders/${order.public_id}/retry-courier-dispatch/`);
        patchOrder(data);
        // The server flips pending back on after clearing it: keep "Sending…" until it answers.
        watchDispatch(order.public_id);
        invalidate();
      } catch (err: unknown) {
        notify.error(normalizeError(err, tPages("ordersSendToCourierErrorFallback")).message, {
          title: tPages("toastTitleCourierHandoffFailed"),
        });
      } finally {
        mark(order.public_id, null);
      }
    },
    [invalidate, mark, patchOrder, tPages, watchDispatch],
  );

  // One pending order confirmed and sent: the bulk button's own step (bulk-confirm-send-courier),
  // which answers per order.
  const confirmAndSend = useCallback(
    async (order: Order) => {
      if (order.status !== "pending" || order.has_unavailable_products) return;
      mark(order.public_id, "confirming");
      try {
        type BulkResp = { results: { public_id: string; ok: boolean; error: string | null }[] };
        const { data } = await api.post<BulkResp>("admin/orders/bulk-confirm-send-courier/", {
          order_public_ids: [order.public_id],
        });
        const result = data.results.find((r) => r.public_id === order.public_id);
        if (!result?.ok) {
          notify.error(
            humanizeBulkDispatchError(result?.error || "") || tPages("ordersSendToCourierErrorFallback"),
            { title: tPages("toastTitleCourierHandoffFailed") },
          );
        }
        const { data: fresh } = await api.get<Order>(`admin/orders/${order.public_id}/`);
        patchOrder(fresh);
        if (fresh.courier_dispatch_pending) watchDispatch(order.public_id);
        invalidate();
      } catch (err: unknown) {
        notify.error(normalizeError(err, tPages("ordersSendToCourierErrorFallback")).message, {
          title: tPages("toastTitleCourierHandoffFailed"),
        });
      } finally {
        mark(order.public_id, null);
      }
    },
    [invalidate, mark, patchOrder, tPages, watchDispatch],
  );

  const verifyPayment = useCallback(
    async (order: Order, valid: boolean) => {
      if (busy[order.public_id]) return;
      mark(order.public_id, valid ? "verifying" : "rejecting");
      try {
        const { data } = await api.post<{ order: Order }>(`admin/orders/${order.public_id}/verify-payment/`, {
          valid,
        });
        patchOrder(data.order);
        invalidate();
        notify.success(tPages("toastDescPaymentReviewRecorded"), {
          title: tPages("toastTitlePaymentReviewRecorded"),
        });
      } catch (err: unknown) {
        notify.error(err, {
          title: tPages("toastTitlePaymentReviewFailed"),
          fallbackMessage: tPages("toastDescPaymentReviewFailed"),
        });
      } finally {
        mark(order.public_id, null);
      }
    },
    [busy, invalidate, mark, patchOrder, tPages],
  );

  const busyFor = useCallback((publicId: string) => busy[publicId] ?? null, [busy]);

  return {
    busyFor,
    isSending,
    isStuck,
    changeStatus,
    changeFlag,
    sendToCourier,
    retryDispatch,
    confirmAndSend,
    verifyPayment,
    invalidate,
  };
}
