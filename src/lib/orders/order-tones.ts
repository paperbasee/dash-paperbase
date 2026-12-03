/**
 * An order's Action (status) and Flag colours: as a label on the order list's cards, and as the
 * coloured picker on the open order (the table rows' pickers until 2026-12-02, same colours).
 * Written out in full on purpose -- Tailwind only builds classes it can read in the source.
 */

/** The label on a list card, by the status the order READS as (`shownOrderStatus`). */
export const ORDER_STATUS_BADGE: Record<string, string> = {
  confirmed: "bg-emerald-50 text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-200",
  cancelled: "bg-rose-50 text-rose-950 dark:bg-rose-500/20 dark:text-rose-200",
  pending: "bg-amber-50 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200",
  payment_pending: "bg-amber-50 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200",
  // The shopper has paid and it is the merchant's turn: not amber like an order still waiting on the shopper.
  payment_submitted: "bg-sky-50 text-sky-950 dark:bg-sky-500/20 dark:text-sky-200",
};

/**
 * A list card nobody has opened yet, the whole card (owner, 2026-12-03: like Facebook) -- light blue, or light violet
 * for one Autopilot sent (its number's colour before), shown to the owner alone.
 */
export const UNREAD_CARD: Record<"new" | "autopilot", string> = {
  new: "border-blue-200 bg-blue-50 hover:border-blue-300 dark:border-blue-500/40 dark:bg-blue-500/[0.14] dark:hover:border-blue-500/60",
  autopilot:
    "border-violet-200 bg-violet-50 hover:border-violet-300 dark:border-violet-500/40 dark:bg-violet-500/[0.16] dark:hover:border-violet-500/60",
};

/**
 * A bKash or Nagad payment's status, as a chip on the open order (owner, 2026-12-03): sent is the merchant's turn, sky
 * like `payment_submitted` above; verified green like `confirmed`; failed rose like `cancelled`. None has no chip.
 */
export const PAYMENT_STATUS_BADGE: Record<string, string> = {
  submitted: "bg-sky-50 text-sky-950 dark:bg-sky-500/20 dark:text-sky-200",
  verified: "bg-emerald-50 text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-200",
  failed: "bg-rose-50 text-rose-950 dark:bg-rose-500/20 dark:text-rose-200",
};

/** The same colours on the open order's status picker (`Select` draws a `data-slot="select"`). */
export const ORDER_STATUS_SELECT: Record<string, string> = {
  confirmed:
    "[&_[data-slot=select]]:bg-emerald-50 [&_[data-slot=select]]:text-emerald-950 dark:[&_[data-slot=select]]:bg-emerald-500/20 dark:[&_[data-slot=select]]:text-emerald-200",
  cancelled:
    "[&_[data-slot=select]]:bg-rose-50 [&_[data-slot=select]]:text-rose-950 dark:[&_[data-slot=select]]:bg-rose-500/20 dark:[&_[data-slot=select]]:text-rose-200",
  pending:
    "[&_[data-slot=select]]:bg-amber-50 [&_[data-slot=select]]:text-amber-950 dark:[&_[data-slot=select]]:bg-amber-500/20 dark:[&_[data-slot=select]]:text-amber-200",
  payment_pending:
    "[&_[data-slot=select]]:bg-amber-50 [&_[data-slot=select]]:text-amber-950 dark:[&_[data-slot=select]]:bg-amber-500/20 dark:[&_[data-slot=select]]:text-amber-200",
  payment_submitted:
    "[&_[data-slot=select]]:bg-sky-50 [&_[data-slot=select]]:text-sky-950 dark:[&_[data-slot=select]]:bg-sky-500/20 dark:[&_[data-slot=select]]:text-sky-200",
};

/** A status option's text colour in the open picker (an `<option>` takes no classes). */
export const ORDER_STATUS_OPTION_COLOR: Record<string, string> = {
  confirmed: "#34d399", // emerald-400
  cancelled: "#fb7185", // rose-400
  pending: "#fbbf24", // amber-400
  payment_pending: "#fbbf24",
  payment_submitted: "#38bdf8", // sky-400
};

export const ORDER_FLAG_BADGE: Record<string, string> = {
  high_priority: "bg-rose-50 text-rose-950 dark:bg-rose-500/20 dark:text-rose-200",
  wrong_number: "bg-amber-50 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200",
  call_later: "bg-blue-50 text-blue-950 dark:bg-blue-500/20 dark:text-blue-200",
  no_response: "bg-slate-50 text-slate-950 dark:bg-slate-500/20 dark:text-slate-200",
  busy: "bg-violet-50 text-violet-950 dark:bg-violet-500/20 dark:text-violet-200",
  zone_changed: "bg-teal-50 text-teal-950 dark:bg-teal-500/20 dark:text-teal-200",
};

export const ORDER_FLAG_SELECT: Record<string, string> = {
  high_priority:
    "[&_[data-slot=select]]:bg-rose-50 [&_[data-slot=select]]:text-rose-950 dark:[&_[data-slot=select]]:bg-rose-500/20 dark:[&_[data-slot=select]]:text-rose-200",
  wrong_number:
    "[&_[data-slot=select]]:bg-amber-50 [&_[data-slot=select]]:text-amber-950 dark:[&_[data-slot=select]]:bg-amber-500/20 dark:[&_[data-slot=select]]:text-amber-200",
  call_later:
    "[&_[data-slot=select]]:bg-blue-50 [&_[data-slot=select]]:text-blue-950 dark:[&_[data-slot=select]]:bg-blue-500/20 dark:[&_[data-slot=select]]:text-blue-200",
  no_response:
    "[&_[data-slot=select]]:bg-slate-50 [&_[data-slot=select]]:text-slate-950 dark:[&_[data-slot=select]]:bg-slate-500/20 dark:[&_[data-slot=select]]:text-slate-200",
  busy: "[&_[data-slot=select]]:bg-violet-50 [&_[data-slot=select]]:text-violet-950 dark:[&_[data-slot=select]]:bg-violet-500/20 dark:[&_[data-slot=select]]:text-violet-200",
  zone_changed:
    "[&_[data-slot=select]]:bg-teal-50 [&_[data-slot=select]]:text-teal-950 dark:[&_[data-slot=select]]:bg-teal-500/20 dark:[&_[data-slot=select]]:text-teal-200",
};

export const ORDER_FLAG_OPTION_COLOR: Record<string, string> = {
  high_priority: "#fb7185", // rose-400
  wrong_number: "#fbbf24", // amber-400
  call_later: "#60a5fa", // blue-400
  busy: "#c4b5fd", // violet-300
  no_response: "#cbd5e1", // slate-300
  zone_changed: "#5eead4", // teal-300
};
