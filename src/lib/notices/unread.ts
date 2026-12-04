import type { Notice, NoticeLevel } from "@/lib/api/notices";

/**
 * The siren's dot: red (important) while any unread notice is important, blue (normal) when
 * every unread one is normal, none when nothing is unread. "Unread" comes from the API: a
 * notice opened its daily limit times today is read until tomorrow.
 */
export function dotLevel(notices: readonly Pick<Notice, "level" | "unread">[]): NoticeLevel | null {
  const unread = notices.filter((n) => n.unread);
  if (unread.length === 0) return null;
  return unread.some((n) => n.level === "important") ? "important" : "normal";
}
