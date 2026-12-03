"use client";

import { ShieldCheck, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type { FraudRiskLevel } from "./types";

/** Why the shop's checks fail on its own fraud key (lib/fraud-key.ts `ownKeyTrouble`), for the list to warn. */
export type FraudKeyTrouble = "failing" | "missing" | null;

/** The warning's words for each trouble. */
export const KEY_TROUBLE_WORDS: Record<"failing" | "missing", "ownKeyFailing" | "ownKeyMissing"> = {
  failing: "ownKeyFailing",
  missing: "ownKeyMissing",
};

/**
 * An order's fraud colour (owner, 2026-09-30: "the colour badge on orders"), as the API decided
 * and kept it (engine/apps/fraud_check/risk.py): a ring filled to the share of the customer's
 * parcels that were delivered, everywhere, in the colour it earns -- green safe, amber caution
 * or new, red risky -- with what that means and how many parcels it rests on beside it.
 *
 * Owner, 2026-09-30, of the first version (a "● 96%" pill): "looks so poorly designed ... make this
 * more premium and polished".
 */

const RING: Record<FraudRiskLevel, string> = {
  safe: "text-emerald-500",
  caution: "text-amber-500",
  new: "text-amber-500",
  risky: "text-red-500",
};

const NAME_TONE: Record<FraudRiskLevel, string> = {
  safe: "text-emerald-700 dark:text-emerald-400",
  caution: "text-amber-700 dark:text-amber-400",
  new: "text-amber-700 dark:text-amber-400",
  risky: "text-red-700 dark:text-red-400",
};

/** A colour's name in `fraudCheck` messages: the badge, and the order's timeline ("Fraud check: Good buyer"). */
export const FRAUD_RISK_NAME_KEY: Record<FraudRiskLevel, string> = {
  safe: "riskSafe",
  caution: "riskCaution",
  new: "riskNew",
  risky: "riskRisky",
};

export function isFraudRiskLevel(value: unknown): value is FraudRiskLevel {
  return value === "safe" || value === "caution" || value === "new" || value === "risky";
}

const MARK_TONE: Record<FraudRiskLevel, string> = {
  safe: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  caution: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  new: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  risky: "bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-300",
};

/**
 * The fraud colour as a small chip on an order list card (owner, 2026-12-02: the Orders split view):
 * the same words and colours as the badge, with the share delivered when there are parcels to say it.
 */
export function FraudMark({
  level,
  successRatio,
  totalParcels,
  className,
}: {
  level: FraudRiskLevel;
  successRatio: number | null | undefined;
  totalParcels: number | null | undefined;
  className?: string;
}) {
  const t = useTranslations("fraudCheck");
  const known = level !== "new" && successRatio != null && !!totalParcels;
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-ui px-1.5 text-[11px] font-medium whitespace-nowrap tabular-nums",
        MARK_TONE[level],
        className,
      )}
    >
      <ShieldCheck className="size-3 shrink-0" aria-hidden />
      {t(FRAUD_RISK_NAME_KEY[level])}
      {known ? ` ${Math.round(successRatio as number)}%` : null}
    </span>
  );
}

const SIZE = 40;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const AROUND = 2 * Math.PI * RADIUS;

/**
 * The share delivered, as a ring filled that far round over a soft wash of its colour, with the
 * number alone inside -- no "%", which crowded it in the dashboard's font (owner, 2026-09-30:
 * "remove the % and show the number only ... the design must be polished"); the words beside it
 * and the tooltip say what it counts. A new customer's ring is empty and dashed.
 */
function Ring({ level, share }: { level: FraudRiskLevel; share: number | null }) {
  const filled = share === null ? 0 : Math.max(0, Math.min(100, share));
  return (
    <span className="relative inline-flex size-10 shrink-0 items-center justify-center" aria-hidden>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full -rotate-90">
        {share !== null ? (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS - STROKE / 2}
            className={cn("fill-current opacity-15", RING[level])}
          />
        ) : null}
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          className="stroke-current text-foreground/10"
          strokeDasharray={share === null ? "2.5 3.5" : undefined}
        />
        {share !== null ? (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            className={cn("stroke-current", RING[level])}
            strokeDasharray={`${(filled / 100) * AROUND} ${AROUND}`}
          />
        ) : null}
      </svg>
      <span className="relative text-[13px] font-semibold leading-none tabular-nums tracking-tight text-foreground">
        {share === null ? "–" : Math.round(filled)}
      </span>
    </span>
  );
}

export function FraudBadge({
  level,
  successRatio,
  totalParcels,
  keyTrouble = null,
  onClick,
  className,
}: {
  level: FraudRiskLevel;
  successRatio: number | null | undefined;
  totalParcels: number | null | undefined;
  /**
   * The shop's own fraud key fails (phase 5a): this order's colour came without the provider's report,
   * and new orders get none until the key is fixed -- said on the badge (owner, 2026-11-17).
   */
  keyTrouble?: FraudKeyTrouble;
  /** Opens the full fraud check; without it the badge only tells. */
  onClick?: () => void;
  className?: string;
}) {
  const t = useTranslations("fraudCheck");
  const warning = keyTrouble ? t(KEY_TROUBLE_WORDS[keyTrouble]) : null;
  const name = t(FRAUD_RISK_NAME_KEY[level]);
  const known = level !== "new" && successRatio != null && !!totalParcels;
  const share = known ? (successRatio as number) : null;
  const under = known ? t("riskParcelsShort", { count: totalParcels as number }) : t("riskNoParcelsShort");
  const detail = known
    ? t("riskParcels", { count: totalParcels as number, ratio: Math.round(successRatio as number) })
    : t("riskNoParcels");
  const body = (
    <>
      <Ring level={level} share={share} />
      <span className="flex min-w-0 flex-col text-left leading-tight">
        <span className={cn("flex items-center gap-1 text-xs font-semibold", NAME_TONE[level])}>
          {name}
          {warning ? <TriangleAlert className="size-3 shrink-0 text-red-600 dark:text-red-400" aria-hidden /> : null}
        </span>
        <span className="text-[11px] tabular-nums text-muted-foreground">{under}</span>
      </span>
    </>
  );
  const classes = cn(
    "inline-flex items-center gap-3 rounded-ui py-1 pl-1 pr-3 whitespace-nowrap",
    onClick &&
      "cursor-pointer transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    className
  );
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          {onClick ? (
            <button
              type="button"
              className={classes}
              aria-label={warning ? `${name}: ${detail}. ${warning}` : `${name}: ${detail}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onClick();
              }}
            >
              {body}
            </button>
          ) : (
            <span className={classes} aria-label={warning ? `${name}: ${detail}. ${warning}` : `${name}: ${detail}`}>
              {body}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6}>
          <span className="font-semibold">{name}</span> · {detail}
          {warning ? <span className="mt-1 block text-red-300 dark:text-red-700">{warning}</span> : null}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
