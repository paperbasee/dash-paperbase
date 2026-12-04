/**
 * Unread tracking for the notices bell. Same rule as What's new (`computeUnread`,
 * `readLastSeen`, `writeLastSeen` in `@/lib/whats-new/unread`), under its own key so
 * opening one panel never clears the other's dot.
 */

/** Same-tab broadcast so both bells (desktop top bar, phone bar) clear their dot at once. */
export const NOTICES_SEEN_EVENT = "paperbase:notices-seen";

export function noticesStorageKey(userId: string): string {
  return `paperbase:notices:last-seen:${userId}`;
}
