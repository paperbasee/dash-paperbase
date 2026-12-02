"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";

import api from "@/lib/api";
import { hitOwnKeyMinute } from "@/lib/fraud-key";
import { normalizeError } from "@/notifications";
import type { Order } from "@/types";

import { errorStatus, loadFraudCheck } from "./fraudCheckApi";
import type { FraudCheckState, FraudRisk } from "./types";

export type OrderFraudChecks = {
  stateFor: (publicId: string) => FraudCheckState;
  /**
   * Opens an order's fraud check: the report it keeps costs nothing; a check when it has none, or
   * "Check again" (`fresh`), asks the provider and spends one of the plan's checks.
   */
  check: (order: Order, options?: { fresh?: boolean }) => Promise<void>;
};

/**
 * The fraud checks opened on the Orders page, by order (moved out of the page on 2026-12-02: the open
 * order's Fraud check card starts them, today's pop-up shows them). `onChecked` hears the colour a
 * check came to, so the list's card and the open order take it at once.
 */
export function useOrderFraudChecks({
  canCheck,
  onChecked,
}: {
  /** May run a check (it spends metered third-party quota, so the API gates it on orders.edit). */
  canCheck: boolean;
  onChecked: (publicId: string, risk: FraudRisk, hasReport: boolean) => void;
}): OrderFraudChecks {
  const tFraud = useTranslations("fraudCheck");
  const [byOrderId, setByOrderId] = useState<Record<string, FraudCheckState>>({});

  const check = useCallback(
    async (order: Order, { fresh = false }: { fresh?: boolean } = {}) => {
      const key = order.public_id;
      const existing = byOrderId[key];
      if (!fresh && existing?.kind === "ready") return;
      if (existing?.kind === "loading" || (existing?.kind === "ready" && existing.refreshing)) return;
      // A "Check again" keeps the report on screen until the new answer comes.
      const kept = fresh && existing?.kind === "ready" && existing.data.status === "success" ? existing : null;

      setByOrderId((prev) => ({
        ...prev,
        [key]: kept ? { ...kept, refreshing: true, refreshError: undefined } : { kind: "loading" },
      }));

      try {
        const data = await loadFraudCheck(api, order, { fresh, canCheck });
        if (kept && data.status !== "success") {
          // No new answer: the order keeps the report it had, and so does this screen.
          setByOrderId((prev) => ({
            ...prev,
            [key]: { ...kept, refreshing: false, refreshError: tFraud("checkAgainFailed") },
          }));
          return;
        }
        setByOrderId((prev) => ({ ...prev, [key]: { kind: "ready", data } }));
        if (data.risk) onChecked(key, data.risk, data.status === "success");
      } catch (err: unknown) {
        const status = errorStatus(err);
        if (kept) {
          setByOrderId((prev) => ({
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
        const normalized = normalizeError(err, tFraud("failed"));
        setByOrderId((prev) => ({
          ...prev,
          [key]: { kind: "error", message: hitOwnKeyMinute(err) ? tFraud("ownKeyMinute") : normalized.message, status },
        }));
      }
    },
    [byOrderId, canCheck, onChecked, tFraud],
  );

  const stateFor = useCallback((publicId: string): FraudCheckState => byOrderId[publicId] ?? { kind: "idle" }, [byOrderId]);

  return { stateFor, check };
}
