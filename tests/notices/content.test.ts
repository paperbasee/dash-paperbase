import { describe, expect, it } from "vitest";

import { NOTICE_LEVELS, NOTICES, NOTICES_MAX_ENTRIES } from "@/content/notices";

function isRealCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  );
}

describe("notices content", () => {
  it("stays within the documented cap", () => {
    expect(NOTICES_MAX_ENTRIES).toBe(30);
    expect(NOTICES.length).toBeLessThanOrEqual(NOTICES_MAX_ENTRIES);
  });

  it("every notice has non-empty, translated English and Bangla title and body", () => {
    for (const notice of NOTICES) {
      for (const lang of ["en", "bn"] as const) {
        expect(notice.title[lang]?.trim(), `${notice.id} title.${lang}`).toBeTruthy();
        expect(notice.body[lang]?.trim(), `${notice.id} body.${lang}`).toBeTruthy();
      }
      expect(notice.title.bn, `${notice.id} title.bn is untranslated`).not.toBe(notice.title.en);
      expect(notice.body.bn, `${notice.id} body.bn is untranslated`).not.toBe(notice.body.en);
    }
  });

  it("every notice has a valid level", () => {
    for (const notice of NOTICES) {
      expect(NOTICE_LEVELS, notice.id).toContain(notice.level);
    }
  });

  it("ids are unique and start with the notice date", () => {
    const ids = NOTICES.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const notice of NOTICES) {
      expect(notice.id).toMatch(/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(notice.id.startsWith(`${notice.date}-`), notice.id).toBe(true);
    }
  });

  it("dates are real YYYY-MM-DD calendar dates", () => {
    for (const notice of NOTICES) {
      expect(isRealCalendarDate(notice.date), `${notice.id} date ${notice.date}`).toBe(true);
    }
  });

  it("is sorted newest first", () => {
    for (let i = 1; i < NOTICES.length; i += 1) {
      const prev = NOTICES[i - 1];
      const cur = NOTICES[i];
      expect(prev.date >= cur.date, `${prev.id} before ${cur.id}`).toBe(true);
    }
  });
});
