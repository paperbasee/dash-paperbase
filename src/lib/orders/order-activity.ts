import type { OrderActivityLine } from "@/types";

/** The words a timeline line is told in; the card passes the page's (orderView, pages, fraudCheck). */
export type ActivityWords = {
  /** `orderView` messages. */
  t: (key: string, values?: Record<string, string | number>) => string;
  /** An amount as the shop writes money ("৳1,200"). */
  money: (amount: string) => string;
  /** bKash or Nagad, from the order's "bkash". */
  wallet: (provider: string) => string;
  /** A flag in the page's words ("Call Later"). */
  flag: (flag: string) => string;
  /** The fraud check's colour in words ("Good buyer"); null for none known. */
  risk: (risk: string) => string | null;
  /** "22 parcels, 68% delivered". */
  parcels: (count: number, ratio: number) => string;
};

/** One line of the card: what happened, who did it (none when nobody was kept), and its short details. */
export type ActivityRow = {
  key: string;
  at: string;
  title: string;
  who: string | null;
  details: string[];
  /** Cancelled, returned, a payment rejected: the line's dot is red. */
  bad: boolean;
};

/** How many lines the card shows before "Show all" (owner, 2026-12-03). */
export const ACTIVITY_SHOWN = 10;

const CUSTOMER_FIELD_KEYS: Record<string, string> = {
  shipping_name: "actFieldName",
  phone: "actFieldPhone",
  shipping_address: "actFieldAddress",
  district: "actFieldDistrict",
};

function str(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

/** The courier as the order names it ("steadfast"), as a name ("Steadfast"). */
export function courierName(provider: string | null | undefined): string {
  const name = (provider || "").trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : "";
}

type ItemChange = {
  product?: string;
  variant?: string;
  quantity?: [number, number];
  price?: [string, string];
  variant_from?: string;
};

function itemChange(change: ItemChange, w: ActivityWords): string {
  const variant = str(change.variant);
  const parts: string[] = [];
  if (change.variant_from !== undefined) parts.push(w.t("actFromTo", { from: change.variant_from || "—", to: variant || "—" }));
  if (change.quantity) {
    const [from, to] = change.quantity;
    if (from === 0) parts.push(w.t("actAdded", { count: to }));
    else if (to === 0) parts.push(w.t("actRemoved"));
    else parts.push(w.t("actQty", { from, to }));
  }
  if (change.price) parts.push(w.t("actPrice", { from: w.money(change.price[0]), to: w.money(change.price[1]) }));
  // A switched variant says both in its part; otherwise the line is named with its variant.
  const name = variant && change.variant_from === undefined ? `${str(change.product)} (${variant})` : str(change.product);
  return `${name}: ${parts.join(", ")}`;
}

function describe(line: OrderActivityLine, w: ActivityWords): Pick<ActivityRow, "title" | "details" | "bad"> {
  const d = line.detail ?? {};
  const to = str(d.to);
  switch (line.kind) {
    case "placed":
      return { title: d.from === "team" ? w.t("actOrderAdded") : w.t("placed"), details: [], bad: false };
    case "status":
      if (to === "confirmed") return { title: w.t("confirmed"), details: [], bad: false };
      if (to === "cancelled") return { title: w.t("cancelled"), details: [], bad: true };
      if (to === "payment_pending") return { title: w.t("actPaymentPending"), details: [], bad: false };
      return { title: w.t("actPendingAgain"), details: [], bad: false };
    case "payment": {
      if (to === "submitted") {
        const wallet = str(d.provider);
        return { title: wallet ? w.t("actPaymentSentWith", { wallet: w.wallet(wallet) }) : w.t("actPaymentSent"), details: [], bad: false };
      }
      if (to === "verified") return { title: w.t("actPaymentVerified"), details: [], bad: false };
      if (to === "failed") return { title: w.t("actPaymentRejected"), details: [], bad: true };
      return { title: w.t("actPaymentCleared"), details: [], bad: false };
    }
    case "items": {
      const changes = Array.isArray(d.changes) ? (d.changes as ItemChange[]) : [];
      return { title: w.t("actProducts"), details: changes.map((change) => itemChange(change, w)), bad: false };
    }
    case "customer": {
      const fields = Array.isArray(d.fields) ? (d.fields as string[]) : [];
      const named = fields.map((field) => (CUSTOMER_FIELD_KEYS[field] ? w.t(CUSTOMER_FIELD_KEYS[field]) : field));
      return { title: w.t("actCustomerChanged"), details: named.length ? [named.join(", ")] : [], bad: false };
    }
    case "shipping":
      return {
        title: w.t("actShipping"),
        details: [w.t("actFromTo", { from: w.money(str(d.from)), to: w.money(to) })],
        bad: false,
      };
    case "note": {
      const key = { added: "actNoteAdded", changed: "actNoteChanged", cleared: "actNoteCleared" }[str(d.action)];
      return { title: w.t(key ?? "actNoteWritten"), details: [], bad: false };
    }
    case "flag":
      return { title: to ? w.t("actFlagSet", { flag: w.flag(to) }) : w.t("actFlagCleared"), details: [], bad: false };
    case "fraud": {
      const risk = w.risk(str(d.risk));
      const parcels = Number(d.parcels ?? 0);
      return {
        title: risk ? w.t("actFraud", { risk }) : w.t("actFraudDone"),
        details: parcels > 0 ? [w.parcels(parcels, Math.round(Number(d.ratio ?? 0)))] : [],
        bad: false,
      };
    }
    case "courier": {
      const from = str(d.from);
      if (to === "in_transit" && (from === "" || from === "not_dispatched")) {
        const courier = courierName(str(d.provider));
        const consignment = str(d.consignment);
        return {
          title: courier ? w.t("sentTo", { courier }) : w.t("sentCourier"),
          details: consignment ? [w.t("actConsignment", { id: consignment })] : [],
          bad: false,
        };
      }
      if (to === "in_transit") return { title: w.t("onTheWay"), details: [], bad: false };
      if (to === "delivered") return { title: w.t("delivered"), details: [], bad: false };
      if (to === "partial_delivered") return { title: w.t("partial"), details: [], bad: false };
      // "cancelled" is the wire value of Delivery Failed: the parcel came back.
      if (to === "cancelled") return { title: w.t("returned"), details: [], bad: true };
      if (to === "not_dispatched") return { title: w.t("actCourierBack"), details: [], bad: false };
      return { title: w.t("actCourierUnknown"), details: [], bad: false };
    }
    default:
      return { title: str(line.kind), details: [], bad: false };
  }
}

/** Who did it, in the card's words: a person or courier by name, Autopilot, the customer; Paperbase says nothing. */
function who(line: OrderActivityLine, w: ActivityWords): string | null {
  const actor = line.actor;
  if (!actor) return null;
  switch (actor.kind) {
    case "staff":
    case "courier":
      return actor.name || null;
    case "autopilot":
      return w.t("actAutopilot");
    case "customer":
      return line.kind === "placed" ? w.t("actFromShop") : w.t("actByCustomer");
    default:
      return null;
  }
}

/**
 * The open order's timeline (owner, 2026-12-03: only what happened, newest first, who + when): the lines the API
 * sends (api 1.227.0, `activity`, newest first -- an older order's rebuilt from the times it kept), in words.
 */
export function describeOrderActivity(lines: readonly OrderActivityLine[], w: ActivityWords): ActivityRow[] {
  return lines.map((line, index) => ({
    key: `${line.at}-${line.kind}-${index}`,
    at: line.at,
    who: who(line, w),
    ...describe(line, w),
  }));
}
