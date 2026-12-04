import api from "@/lib/api";

/** Normal shows a blue dot on the siren, Important a red one. */
export const NOTICE_LEVELS = ["normal", "important"] as const;

export type NoticeLevel = (typeof NOTICE_LEVELS)[number];

export interface NoticeText {
  en: string;
  bn: string;
}

/** One notice from Paperbase, written in the API's Django admin (Platform notifications). */
export interface Notice {
  public_id: string;
  level: NoticeLevel;
  title: NoticeText;
  message: NoticeText;
  /** The day it was made, `YYYY-MM-DD` (Bangladesh calendar). */
  date: string;
  /** False once this person opened the notices the notice's daily limit times today. */
  unread: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value: unknown): NoticeText | null {
  if (!isRecord(value)) return null;
  const { en, bn } = value;
  return typeof en === "string" && typeof bn === "string" ? { en, bn } : null;
}

function asNotice(row: unknown): Notice | null {
  if (!isRecord(row)) return null;
  const { public_id, level, date, unread } = row;
  const title = asText(row.title);
  const message = asText(row.message);
  if (typeof public_id !== "string" || !public_id.trim()) return null;
  if (!NOTICE_LEVELS.includes(level as NoticeLevel)) return null;
  if (typeof date !== "string" || typeof unread !== "boolean" || !title || !message) return null;
  return { public_id, level: level as NoticeLevel, title, message, date, unread };
}

/** The API's list, newest first, with any row the siren cannot show safely left out. */
export function parseNotices(data: unknown): Notice[] {
  if (!Array.isArray(data)) return [];
  return data.map(asNotice).filter((n): n is Notice => n !== null);
}

/**
 * Never saved in the browser's query cache: a notice added in admin shows on the next page load,
 * and a saved empty list cannot hide it.
 */
export const noticesQueryMeta = { persist: false } as const;

/** GET system-notifications/ — every switched-on notice, newest first. */
export async function getNotices(): Promise<Notice[]> {
  const { data } = await api.get<unknown>("system-notifications/");
  return parseNotices(data);
}

/** POST system-notifications/opened/ — the siren was opened; answers with the list as it now stands. */
export async function markNoticesOpened(): Promise<Notice[]> {
  const { data } = await api.post<unknown>("system-notifications/opened/");
  return parseNotices(data);
}
