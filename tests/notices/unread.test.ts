import { describe, expect, it } from "vitest";

import { parseNotices, type Notice } from "@/lib/api/notices";
import { dotLevel } from "@/lib/notices/unread";

function notice(overrides: Partial<Notice> = {}): Notice {
  return {
    public_id: "sys_1",
    level: "normal",
    title: { en: "Title", bn: "শিরোনাম" },
    message: { en: "Message", bn: "বার্তা" },
    date: "2026-12-04",
    unread: true,
    ...overrides,
  };
}

describe("the siren's dot follows the unread notices' priority", () => {
  it("is red (important) when any unread notice is important", () => {
    expect(
      dotLevel([notice(), notice({ public_id: "sys_2", level: "important" })]),
    ).toBe("important");
  });

  it("is blue (normal) when every unread notice is normal", () => {
    expect(
      dotLevel([notice(), notice({ public_id: "sys_2", level: "important", unread: false })]),
    ).toBe("normal");
  });

  it("is hidden when nothing is unread (each notice opened its daily limit today)", () => {
    expect(dotLevel([notice({ unread: false })])).toBeNull();
    expect(dotLevel([])).toBeNull();
  });
});

describe("parseNotices", () => {
  it("keeps the API's order and shape", () => {
    const rows = [notice({ public_id: "sys_new" }), notice({ public_id: "sys_old", unread: false })];
    expect(parseNotices(rows)).toEqual(rows);
  });

  it("drops rows it cannot show safely", () => {
    const good = notice();
    expect(
      parseNotices([
        good,
        { ...good, public_id: "" },
        { ...good, level: "urgent" },
        { ...good, title: { en: "Only English" } },
        { ...good, message: "flat" },
        { ...good, date: 20261204 },
        { ...good, unread: "yes" },
        null,
      ]),
    ).toEqual([good]);
  });

  it("is empty for anything but a list", () => {
    expect(parseNotices(null)).toEqual([]);
    expect(parseNotices({ results: [] })).toEqual([]);
  });
});

describe("the notices are never kept in the browser", () => {
  it("is left out of the saved query cache, so a reload asks the API again", async () => {
    const { noticesQueryMeta } = await import("@/lib/api/notices");
    const { shouldPersistQuery } = await import("@/lib/queryPersister");
    const loaded = { state: { status: "success" }, meta: noticesQueryMeta };
    expect(shouldPersistQuery(loaded as never)).toBe(false);
    expect(shouldPersistQuery({ ...loaded, meta: undefined } as never)).toBe(true);
  });
});
