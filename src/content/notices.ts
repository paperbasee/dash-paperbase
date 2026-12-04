/**
 * Notices: messages from Paperbase to every merchant, shown under the siren in the
 * dashboard's top bar (beside Activities). Static text, no API: a new notice ships with
 * the next dashboard release, like a What's new entry.
 *
 * Rules for adding a notice:
 * - Newest first. Put the new notice at the top.
 * - Keep AT MOST 30 (NOTICES_MAX_ENTRIES). When adding the 31st, delete the oldest.
 * - `id` is `<date>-<short-slug>`, unique forever once shipped. Never rename or reuse a
 *   shipped one: the bell's dot compares the newest id with the one a merchant last saw.
 * - `date` is the day the notice reaches merchants (YYYY-MM-DD). A notice written ahead
 *   of its release takes the release day, and its id moves with it.
 * - `level`: "info" (blue "Notice" label, blue dot) or "important" (amber "Important" label;
 *   the siren's dot glows red while one is unread).
 * - Write `en` and natural Bangla `bn` (the dashboard's word for shop is দোকান). Plain,
 *   formal words; no code.
 * - Run `npx vitest run tests/notices` before committing.
 */

import type { LocalizedText } from "@/content/whats-new";

export const NOTICE_LEVELS = ["info", "important"] as const;

export type NoticeLevel = (typeof NOTICE_LEVELS)[number];

export interface Notice {
  id: string;
  date: string;
  level: NoticeLevel;
  title: LocalizedText;
  body: LocalizedText;
}

export const NOTICES_MAX_ENTRIES = 30;

export const NOTICES: readonly Notice[] = [
  {
    id: "2026-12-04-platform-updates-and-ownership",
    date: "2026-12-04",
    level: "important",
    title: {
      en: "Platform updates and ownership",
      bn: "প্ল্যাটফর্মের পরিবর্তন ও মালিকানা",
    },
    body: {
      en: "Paperbase updates its features, design and workings from time to time. By continuing to use Paperbase, you accept these changes. The Paperbase software and its code belong to Paperbase. Your shop's content and data remain yours.",
      bn: "Paperbase সময়ে সময়ে এর ফিচার, ডিজাইন ও কার্যপ্রণালী হালনাগাদ করে। Paperbase ব্যবহার অব্যাহত রাখার মাধ্যমে আপনি এসব পরিবর্তনে সম্মতি দিচ্ছেন। Paperbase-এর সফটওয়্যার ও কোড Paperbase-এর নিজস্ব সম্পত্তি। আপনার দোকানের কনটেন্ট ও তথ্য আপনারই থাকবে।",
    },
  },
];
