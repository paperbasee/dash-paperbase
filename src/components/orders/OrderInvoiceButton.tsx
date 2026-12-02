"use client";

import { useEffect } from "react";
import { DownloadIcon } from "@phosphor-icons/react";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useOrderInvoice, type InvoiceStage } from "@/hooks/useOrderInvoice";
import { notify } from "@/notifications";

interface OrderInvoiceButtonProps {
  orderPublicId: string;
  /** Classes for the button's words, e.g. to hide them where the row is narrow (the name stays on the button). */
  labelClassName?: string;
}

// Backend-reported stage -> its words (`pages` messages).
const STAGE_LABEL: Record<InvoiceStage, string> = {
  queued: "orderInvoiceQueued",
  rendering: "orderInvoiceGenerating",
  uploading: "orderInvoiceAlmostReady",
};

/**
 * Get Invoice. While the invoice is made the button stays the same size and says how far it got,
 * with a spinner -- no progress bar under it (owner, 2026-12-03: the button "grew"); a failure is
 * a toast, and the button is back for another try.
 */
export function OrderInvoiceButton({ orderPublicId, labelClassName }: OrderInvoiceButtonProps) {
  const t = useTranslations("pages");
  const { state, getInvoice, reset } = useOrderInvoice(orderPublicId);

  useEffect(() => {
    if (state.status !== "error") return;
    notify.error(
      state.reason === "timed_out" ? t("orderInvoiceTimedOut") : state.detail || t("orderInvoiceRequestFailed"),
    );
    reset();
  }, [state, reset, t]);

  const busy = state.status === "generating" || state.status === "ready";
  const label =
    state.status === "ready"
      ? t("orderInvoiceOpening")
      : state.status === "generating"
        ? t(STAGE_LABEL[state.stage])
        : t("orderInvoiceGet");

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="gap-2 rounded-card"
      aria-label={label}
      title={label}
      aria-busy={busy}
      disabled={busy}
      onClick={() => void getInvoice()}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : (
        <DownloadIcon className="size-4" aria-hidden />
      )}
      <span className={labelClassName}>{label}</span>
    </Button>
  );
}
