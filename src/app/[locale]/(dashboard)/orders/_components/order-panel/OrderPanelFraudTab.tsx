"use client";

import { useEffect } from "react";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { Lock, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ownKeyRefusal } from "@/lib/fraud-key";
import type { Order } from "@/types";

import { isFraudRiskLevel, KEY_TROUBLE_WORDS, type FraudKeyTrouble } from "../FraudBadge";
import { AdvicePanel, FraudCheckReport } from "../FraudCheckReport";
import type { FraudCheckApiOk } from "../types";
import type { OrderFraudChecks } from "../useOrderFraudChecks";

function providerDetail(data: FraudCheckApiOk): string | undefined {
  const resp = data.response;
  if (!resp || typeof resp !== "object" || !("detail" in resp)) return undefined;
  const value = (resp as Record<string, unknown>).detail;
  return typeof value === "string" ? value : undefined;
}

/**
 * The order panel's Fraud Check tab: the fraud check pop-up's report, as it was (owner, 2026-12-02).
 * A report the order keeps opens by itself, for free; a new check -- which spends one of the plan's
 * checks -- only ever on a click.
 */
export function OrderPanelFraudTab({
  order,
  fraud,
  canFraudCheck,
  canRunFraudCheck,
  keyTrouble,
}: {
  order: Order;
  fraud: OrderFraudChecks;
  /** The shop's plan has the fraud check. */
  canFraudCheck: boolean;
  /** This member may spend a check (orders.edit). */
  canRunFraudCheck: boolean;
  keyTrouble: FraudKeyTrouble;
}) {
  const t = useTranslations("fraudCheck");
  const tPanel = useTranslations("orderPanel");
  const tCheckPage = useTranslations("fraudCheckPage");
  const state = fraud.stateFor(order.public_id);
  const kept = Boolean(order.fraud_report);

  useEffect(() => {
    if (canFraudCheck && kept && state.kind === "idle") void fraud.check(order);
  }, [canFraudCheck, kept, state.kind, fraud, order]);

  if (!canFraudCheck) {
    return (
      <div className="flex items-start gap-3 rounded-card border border-dashed border-border p-4 text-sm text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{t("premiumTooltip")}</span>
      </div>
    );
  }

  if (state.kind === "idle" || state.kind === "loading") {
    if (kept || state.kind === "loading") {
      return <FraudCheckReport phone={order.phone} response={null} loading />;
    }
    // Never checked, or checked without a report kept: what the order knows, and a check on a click.
    const warning = keyTrouble ? t(KEY_TROUBLE_WORDS[keyTrouble]) : null;
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{t("phone", { phone: order.phone || "—" })}</p>
        {isFraudRiskLevel(order.fraud_risk) ? (
          <AdvicePanel
            risk={{
              level: order.fraud_risk,
              success_ratio: order.fraud_success_ratio ?? null,
              total_parcels: order.fraud_total_parcels ?? 0,
            }}
          />
        ) : (
          <p className="text-sm font-medium text-foreground">{tPanel("notChecked")}</p>
        )}
        {warning ? (
          <div className="flex items-start gap-2 rounded-ui border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div className="min-w-0">{warning}</div>
          </div>
        ) : null}
        {canRunFraudCheck && order.phone ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" size="sm" onClick={() => void fraud.check(order)}>
              <ShieldCheckIcon className="size-3.5" weight="bold" aria-hidden />
              {t("button")}
            </Button>
            <span className="text-xs text-muted-foreground">{tCheckPage("note")}</span>
          </div>
        ) : null}
      </div>
    );
  }

  if (state.kind === "error") {
    return <FraudCheckReport phone={order.phone} response={null} loading={false} errorText={state.message} />;
  }

  const data = state.data;
  const refusal = ownKeyRefusal(data);
  return (
    <FraudCheckReport
      phone={order.phone}
      // Only an answer is a report: a refusal's body (the provider's error) is no courier's row.
      response={data.status === "success" ? data.response : null}
      loading={false}
      history={data.history ?? null}
      risk={data.risk ?? null}
      checkedAt={data.checked_at ?? null}
      checkingAgain={Boolean(state.refreshing)}
      onCheckAgain={canRunFraudCheck ? () => void fraud.check(order, { fresh: true }) : undefined}
      warningText={
        state.refreshError ??
        (data.status === "limit_exceeded" ? providerDetail(data) ?? t("limitExceeded") : null)
      }
      errorText={
        data.status === "error"
          ? refusal !== null
            ? t("ownKeyFailed", { detail: refusal || t("failed") })
            : providerDetail(data) ?? t("failed")
          : null
      }
    />
  );
}
