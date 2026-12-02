"use client";

import { useEffect, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { TONE } from "@/components/dashboard/HomeOrdersPanel";
import { useHomeNumbers } from "@/hooks/useHomeNumbers";
import { ORDER_STEP_FILTERS, type OrderStep, type WaitingStep } from "@/lib/dashboard/home";
import { toLocaleDigits } from "@/lib/locale-digits";
import { numberTextClass } from "@/lib/number-font";
import { cn } from "@/lib/utils";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The list filters a step card sets; the others it leaves as they are. */
const STEP_FILTER_KEYS = ["status", "delivery_status", "queue"] as const;

type Card = {
  step: OrderStep;
  name: string;
  count: number;
  swatch: string;
  note: { text: string; tone: string } | null;
};

/** The step whose filters the list has now, exactly (nothing more among the step keys). */
function activeStep(filters: Record<string, string | undefined>): OrderStep | null {
  for (const [step, wanted] of Object.entries(ORDER_STEP_FILTERS) as [OrderStep, Record<string, string>][]) {
    if (STEP_FILTER_KEYS.every((key) => (filters[key] || "") === (wanted[key] || ""))) return step;
  }
  return null;
}

/**
 * Where the shop's orders are now, above the list (owner's pick, 2026-12-02: option A's cards): the
 * home page's own "Right now" numbers (GET admin/home/), so the two pages always agree. A card shows
 * its orders in the list; the card already shown, clicked again, shows them all. Hidden for a member
 * who may not open these lists (the API sends no numbers then).
 */
export function OrderStepCards({
  filters,
  onPick,
}: {
  filters: Record<string, string | undefined>;
  /** The filters to set for a step (every step key: the ones it does not use are cleared). */
  onPick: (values: Record<string, string | null>) => void;
}) {
  const t = useTranslations("dashboard.home");
  const tPages = useTranslations("pages");
  const tPanel = useTranslations("orderPanel");
  const format = useFormatter();
  const locale = useLocale();
  const { data } = useHomeNumbers();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const flow = data?.flow;
  if (!flow) return null;

  const waited = (step: WaitingStep) => {
    if (!step.oldest_at) return null;
    const since = new Date(step.oldest_at);
    return {
      text: t("oldest", { when: format.relativeTime(since, now) }),
      tone: now - since.getTime() >= DAY_MS ? TONE.late : "text-muted-foreground",
    };
  };
  const digits = (n: number) => toLocaleDigits(String(n), locale);

  const cards: Card[] = [
    { step: "pending", name: tPages("orderStatusPending"), count: flow.pending.count, swatch: "bg-[hsl(var(--accent-blue))]", note: waited(flow.pending) },
    {
      step: "payment_pending",
      name: tPages("orderStatusPaymentPending"),
      count: flow.payment_pending.count,
      swatch: "bg-[hsl(var(--accent-blue)/0.55)]",
      note: waited(flow.payment_pending),
    },
    { step: "to_send", name: t("flowToSend"), count: flow.to_send.count, swatch: "bg-[hsl(var(--accent-blue)/0.25)]", note: waited(flow.to_send) },
    {
      step: flow.in_transit.stuck ? "stuck" : "in_transit",
      name: t("flowOnTheWay"),
      count: flow.in_transit.count,
      swatch: "bg-violet-400",
      note: flow.in_transit.stuck ? { text: t("stuckShort", { count: digits(flow.in_transit.stuck) }), tone: TONE.risk } : null,
    },
    { step: "delivered_today", name: t("flowDeliveredToday"), count: flow.delivered_today.count, swatch: "bg-emerald-500", note: null },
    {
      step: "returned_recently",
      name: t("flowReturned"),
      count: flow.returned_recently.count,
      swatch: "bg-rose-500",
      note: { text: t("lastSevenDaysShort"), tone: "text-muted-foreground" },
    },
  ];
  const active = activeStep(filters);

  return (
    <nav
      aria-label={tPanel("stepsLabel")}
      className="flex overflow-x-auto rounded-card border border-card-border bg-card [scrollbar-width:none] md:grid md:grid-cols-6 md:overflow-visible"
    >
      {cards.map((card) => {
        const on = active === card.step || (card.step === "stuck" && active === "in_transit");
        return (
          <button
            key={card.name}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const wanted: Record<string, string> = on ? {} : ORDER_STEP_FILTERS[card.step];
              onPick(Object.fromEntries(STEP_FILTER_KEYS.map((key) => [key, wanted[key] ?? null])));
            }}
            className={cn(
              "relative min-w-[8.5rem] flex-none border-l border-border px-4 py-3 text-left transition-colors first:border-l-0 hover:bg-muted/50 md:min-w-0",
              on && "bg-muted/60 before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-[hsl(var(--accent-blue))]",
            )}
          >
            <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <span className={cn("size-[7px] shrink-0 rounded-[2px]", card.swatch)} aria-hidden />
              <span className="truncate">{card.name}</span>
            </span>
            <span className={cn("mt-0.5 block text-2xl font-semibold leading-tight text-foreground", numberTextClass(locale))}>
              {digits(card.count)}
            </span>
            <span className={cn("block min-h-4 truncate text-[11px]", card.note?.tone)}>{card.note?.text ?? ""}</span>
          </button>
        );
      })}
    </nav>
  );
}
