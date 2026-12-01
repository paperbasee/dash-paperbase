/**
 * The Plans page's cards (owner chose "the Shopify way", 2026-10-02, and its look on 2026-10-03):
 * each plan once with its monthly and yearly prices, and what it gives -- the first what you get,
 * each after it what it adds. What a plan switches is read from the plan itself (billing/plans/:
 * `features.features` and `features.limits`), never from its name, so a plan the admin changes or
 * adds describes itself.
 */

export type BillingCycle = "monthly" | "yearly";

export interface Plan {
  public_id: string;
  name: string;
  /** What a month costs on this cycle: a yearly plan's is its monthly equivalent. */
  price: string;
  billing_cycle: BillingCycle;
  features: {
    limits?: Record<string, number>;
    features?: Record<string, boolean>;
  };
  /** "Recommended" in Django admin: the page's dark card. */
  is_default: boolean;
  /** The line under the price; a plan's monthly and yearly rows share it (either may hold it). */
  description_en?: string;
  description_bn?: string;
}

export interface PlanGroup {
  name: string;
  monthly: Plan | null;
  yearly: Plan | null;
}

/** One plan per name, with both its cycles, the cheapest first. */
export function groupPlans(plans: Plan[]): PlanGroup[] {
  const byName = new Map<string, PlanGroup>();
  for (const plan of plans) {
    const group = byName.get(plan.name) ?? { name: plan.name, monthly: null, yearly: null };
    group[plan.billing_cycle] = plan;
    byName.set(plan.name, group);
  }
  const monthlyPrice = (group: PlanGroup) => Number((group.monthly ?? group.yearly)?.price ?? 0);
  return [...byName.values()].sort((a, b) => monthlyPrice(a) - monthlyPrice(b));
}

/** The plan a group sells on `cycle`, or its other cycle when it has only one. */
export function planOn(group: PlanGroup, cycle: BillingCycle): Plan | null {
  return group[cycle] ?? group.monthly ?? group.yearly;
}

/** The plan shown as the dark card: the one marked "Recommended", else the dearest. */
export function highlightedGroup(groups: PlanGroup[]): PlanGroup | null {
  const marked = groups.find((group) => group.monthly?.is_default || group.yearly?.is_default);
  return marked ?? groups[groups.length - 1] ?? null;
}

/** A plan's line in the page's language, from whichever of its rows holds one; English if no Bangla. */
export function groupDescription(group: PlanGroup, locale: string): string {
  const rows = [group.monthly, group.yearly].filter((plan): plan is Plan => plan !== null);
  const pick = (field: "description_en" | "description_bn") =>
    rows.map((plan) => (plan[field] ?? "").trim()).find(Boolean) ?? "";
  return (locale === "bn" && pick("description_bn")) || pick("description_en");
}

/** What paying yearly saves on one plan, in whole percent; null without both prices or a saving. */
export function groupSaving(group: PlanGroup): number | null {
  if (!group.monthly || !group.yearly || Number(group.monthly.price) <= 0) return null;
  const percent = Math.round((1 - Number(group.yearly.price) / Number(group.monthly.price)) * 100);
  return percent > 0 ? percent : null;
}

/** What paying yearly saves, in whole percent, from the lowest to the highest across the plans. */
export function yearlySaving(groups: PlanGroup[]): { low: number; high: number } | null {
  const savings = groups.map(groupSaving).filter((percent): percent is number => percent !== null);
  if (!savings.length) return null;
  return { low: Math.min(...savings), high: Math.max(...savings) };
}

/**
 * The shop's own plan while it runs, as the Plans page reads it: when it ends, to the minute, how long
 * it still runs, and when the paid time ends when the next period is already paid (null otherwise).
 */
export type CurrentPlan = {
  id: string;
  name: string;
  trial: boolean;
  /** ISO 8601; null for a contract with Paperbase running with no end. */
  endsAt: string | null;
  msLeft: number;
  /** ISO 8601. */
  paidUntil: string | null;
};

/**
 * Paying is offered in a plan's last this many days (owner, 2026-10-09): approved before the end, a
 * period paid early starts the moment the current one ends, so no time is lost (api billing
 * activate_subscription).
 */
export const PAY_AHEAD_DAYS = 7;
const DAY_MS = 86_400_000;

/**
 * A card's button (owner, 2026-10-03; paying early, 2026-10-09). While the shop's paid plan has
 * more than PAY_AHEAD_DAYS to run, no card has one; in its last week its own card renews, its other
 * cycle and the other plans switch -- the new period starting the moment the current one ends. None
 * once the next period is paid. On a trial, with no plan, or once the plan has ended, every plan is
 * chosen like any other. None on a contract with Paperbase running with no end: it is paid by invoice, not here.
 */
export function cardAction(
  current: CurrentPlan | null,
  plan: Plan,
): "renew" | "switchToYearly" | "switchToMonthly" | "switchTo" | "select" | null {
  if (!current || current.trial) return "select";
  if (!current.endsAt || current.paidUntil) return null;
  if (current.msLeft > PAY_AHEAD_DAYS * DAY_MS) return null;
  if (plan.public_id === current.id) return "renew";
  if (plan.name !== current.name) return "switchTo";
  return plan.billing_cycle === "yearly" ? "switchToYearly" : "switchToMonthly";
}

/** When switching opens on a paid plan: PAY_AHEAD_DAYS before its end. None on a trial or when paid ahead. */
export function switchOpens(current: CurrentPlan | null): string | null {
  if (!current?.endsAt || current.trial || current.paidUntil) return null;
  return new Date(Date.parse(current.endsAt) - PAY_AHEAD_DAYS * DAY_MS).toISOString();
}

/** When a period paid now would start, if approved before then: the moment the current one (or the trial) ends. */
export function nextStart(current: CurrentPlan | null): string | null {
  return current?.endsAt ?? null;
}

/** A switch in `features.features` that a plan may turn on. */
export type PlanLine = { id: string; key: string };

/**
 * What a plan may switch, in the order the cards list it (words: plansPage.lines.<id>). Only what a
 * plan really switches: `themes` is left out, as since the one-theme merge (2026-09-20) it locks
 * nothing a merchant can reach (api billing/feature_gate.py). Analytics is one switch, the whole
 * page (owner, 2026-10-04).
 */
export const PLAN_LINES: PlanLine[] = [
  { id: "analytics", key: "advanced_analytics" },
  { id: "fraudCheck", key: "fraud_check" },
  { id: "orderEmails", key: "order_email_notifications" },
  { id: "premiumSections", key: "premium_sections" },
];

/**
 * What every plan has -- nothing a plan switches, so it is the same text on the first card
 * (owner, 2026-10-03). Steadfast only: the one courier a shop can send to. No plan limits products
 * (owner, 2026-11-10).
 */
export const EVERY_PLAN = ["shop", "orders", "unlimitedProducts", "steadfast", "team", "extras"] as const;

/** One line of a card: its words (plansPage.lines.<id>), and a number for the words that take one. */
export type CardLine = { id: string; count?: number };

/**
 * A plan's fraud checks a day, as the owner sets it in Django admin
 * (`features.limits.fraud_checks_per_day`, api billing/feature_gate.py); null when it names none.
 */
function fraudChecksPerDay(plan: Plan | null): number | null {
  const perDay = plan?.features?.limits?.fraud_checks_per_day;
  return typeof perDay === "number" ? perDay : null;
}

/** A switch's line: fraud check says how many a day when the plan names a number. */
function lineFor(plan: Plan | null, id: string): CardLine {
  const perDay = id === "fraudCheck" ? fraudChecksPerDay(plan) : null;
  return perDay === null ? { id } : { id: "fraudCheckPerDay", count: perDay };
}

/** The switches a plan has on, in PLAN_LINES order. */
function switchedOn(plan: Plan | null): string[] {
  return PLAN_LINES.filter((line) => plan?.features?.features?.[line.key] === true).map((line) => line.id);
}

/** What one plan gives, on its own: unlimited products, then what it switches on (Settings > Billing). */
export function planLines(plan: Plan): CardLine[] {
  return [{ id: "unlimitedProducts" }, ...switchedOn(plan).map((id) => lineFor(plan, id))];
}

/** What a payment for `plan` is: a month, or on yearly twelve of its monthly price at once (api billing/pricing.py). */
export function chargeOf(plan: Plan): number {
  return Number(plan.price) * (plan.billing_cycle === "yearly" ? 12 : 1);
}

/** A monthly plan's yearly row, what it charges and what a year of it saves; none when nothing is saved. */
export function yearlyOffer(plans: Plan[], current: Plan): { plan: Plan; charge: number; saving: number } | null {
  if (current.billing_cycle !== "monthly") return null;
  const yearly = plans.find((plan) => plan.name === current.name && plan.billing_cycle === "yearly");
  if (!yearly) return null;
  const saving = chargeOf(current) * 12 - chargeOf(yearly);
  return saving > 0 ? { plan: yearly, charge: chargeOf(yearly), saving } : null;
}

/**
 * A card's list, Shopify's way: the first plan says what you get -- what every plan has, then what
 * it switches on -- and each plan after it says "Everything in <the plan before>, plus:" and only
 * what it adds: the switches the one before lacks, and more fraud checks a day than it had.
 */
export function cardLines(groups: PlanGroup[], index: number, cycle: BillingCycle): { plus: string | null; lines: CardLine[] } {
  const plan = planOn(groups[index], cycle);
  if (index === 0) {
    return {
      plus: null,
      lines: [...EVERY_PLAN.map((id) => ({ id })), ...switchedOn(plan).map((id) => lineFor(plan, id))],
    };
  }
  const before = planOn(groups[index - 1], cycle);
  const had = new Set(switchedOn(before));
  const [perDay, perDayBefore] = [fraudChecksPerDay(plan), fraudChecksPerDay(before)];
  const moreChecks = perDay !== null && perDayBefore !== null && perDay > perDayBefore;
  const adds = (id: string) => !had.has(id) || (id === "fraudCheck" && moreChecks);
  return {
    plus: groups[index - 1].name,
    lines: switchedOn(plan).filter(adds).map((id) => lineFor(plan, id)),
  };
}
