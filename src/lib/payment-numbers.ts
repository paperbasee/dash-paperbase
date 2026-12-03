/**
 * Settings > Payments (owner, 2026-10-02): the numbers a shop's shoppers send a prepaid order's
 * money to -- one for bKash, one for Nagad -- set by the owner alone (config/owner-powers.ts
 * "payments"; API: PATCH store/payment-numbers/). An empty one means that wallet isn't offered.
 */

export const WALLETS = ["bkash", "nagad"] as const;

export type Wallet = (typeof WALLETS)[number];

/** The wallet a payment names (an order's `payment_provider`), in any case; null for none or another. */
export function walletOf(provider: string | null | undefined): Wallet | null {
  const value = (provider || "").trim().toLowerCase();
  return WALLETS.find((wallet) => wallet === value) ?? null;
}

/**
 * Each wallet's own colour (bKash #E2136E, Nagad #F6921E): a small mark beside its name, and the box a payment with it
 * sits in on an open order -- a wash of the colour and an edge in it (owner, 2026-12-03). Written out in full on
 * purpose: Tailwind only builds classes it can read in the source.
 */
export const WALLET_TONE: Record<Wallet, { dot: string; panel: string }> = {
  bkash: {
    dot: "bg-[#E2136E]",
    panel: "border-[#E2136E]/35 bg-[#E2136E]/[0.09] dark:border-[#E2136E]/45 dark:bg-[#E2136E]/[0.16]",
  },
  nagad: {
    dot: "bg-[#F6921E]",
    panel: "border-[#F6921E]/35 bg-[#F6921E]/[0.09] dark:border-[#F6921E]/45 dark:bg-[#F6921E]/[0.16]",
  },
};

export type PaymentNumbers = {
  numbers: Record<Wallet, string>;
  /** Products a shopper must pay for before delivery: warned about when no number is set. */
  prepaidProducts: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The API's answer, read carefully: a missing wallet is an empty one. */
export function parsePaymentNumbers(raw: unknown): PaymentNumbers {
  const body = isRecord(raw) ? raw : {};
  const numbers = isRecord(body.numbers) ? body.numbers : {};
  return {
    numbers: {
      bkash: typeof numbers.bkash === "string" ? numbers.bkash : "",
      nagad: typeof numbers.nagad === "string" ? numbers.nagad : "",
    },
    prepaidProducts: typeof body.prepaid_products === "number" ? body.prepaid_products : 0,
  };
}

/** The wallets whose typed number differs from the saved one: what a save sends. */
export function changedWallets(
  saved: Record<Wallet, string>,
  typed: Record<Wallet, string>
): Partial<Record<Wallet, string>> {
  const changes: Partial<Record<Wallet, string>> = {};
  for (const wallet of WALLETS) {
    if (typed[wallet].trim() !== saved[wallet]) changes[wallet] = typed[wallet].trim();
  }
  return changes;
}
