/**
 * Unread tracking for the notices bell. Same rule as What's new (`computeUnread`,
 * `readLastSeen`, `writeLastSeen` in `@/lib/whats-new/unread`), under its own key so
 * opening one panel never clears the other's dot.
 */

import type { NoticeLevel } from "@/content/notices";

/** Same-tab broadcast so both bells (desktop top bar, phone bar) clear their dot at once. */
export const NOTICES_SEEN_EVENT = "paperbase:notices-seen";

export function noticesStorageKey(userId: string): string {
  return `paperbase:notices:last-seen:${userId}`;
}

/** The bell dot's colour: red while any unread notice is important, blue for info only, none when all are read. */
export function unreadLevel(
  notices: readonly { id: string; level: NoticeLevel }[],
  unreadIds: ReadonlySet<string>,
): NoticeLevel | null {
  const unread = notices.filter((n) => unreadIds.has(n.id));
  if (unread.length === 0) return null;
  return unread.some((n) => n.level === "important") ? "important" : "info";
}
