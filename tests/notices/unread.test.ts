import { describe, expect, it } from "vitest";

import { NOTICES } from "@/content/notices";
import { noticesStorageKey, unreadLevel } from "@/lib/notices/unread";
import {
  computeUnread,
  readLastSeen,
  whatsNewStorageKey,
  writeLastSeen,
  type StorageLike,
} from "@/lib/whats-new/unread";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const ENTRIES = [{ id: "c-newest" }, { id: "b-middle" }, { id: "a-oldest" }];

describe("notices unread dot", () => {
  it("keeps its own key per user, apart from What's new", () => {
    expect(noticesStorageKey("usr_1")).not.toBe(noticesStorageKey("usr_2"));
    expect(noticesStorageKey("usr_1")).toContain("usr_1");
    expect(noticesStorageKey("usr_1")).not.toBe(whatsNewStorageKey("usr_1"));
  });

  it("shows the dot for a merchant who never opened the panel", () => {
    const storage = memoryStorage();
    const lastSeen = readLastSeen(() => storage, "usr_1", noticesStorageKey);
    expect(computeUnread(ENTRIES, lastSeen).hasUnread).toBe(true);
  });

  it("clears the dot once the newest notice is stored as seen", () => {
    const storage = memoryStorage();
    expect(writeLastSeen(() => storage, "usr_1", "c-newest", noticesStorageKey)).toBe(true);
    expect(storage.data[noticesStorageKey("usr_1")]).toBe("c-newest");
    const lastSeen = readLastSeen(() => storage, "usr_1", noticesStorageKey);
    expect(computeUnread(ENTRIES, lastSeen).hasUnread).toBe(false);
  });

  it("is not cleared by opening What's new", () => {
    const storage = memoryStorage({ [whatsNewStorageKey("usr_1")]: "c-newest" });
    const lastSeen = readLastSeen(() => storage, "usr_1", noticesStorageKey);
    expect(computeUnread(ENTRIES, lastSeen).hasUnread).toBe(true);
  });

  it("marks only the notices newer than the last one seen", () => {
    const storage = memoryStorage({ [noticesStorageKey("usr_1")]: "b-middle" });
    const lastSeen = readLastSeen(() => storage, "usr_1", noticesStorageKey);
    expect([...computeUnread(ENTRIES, lastSeen).newIds]).toEqual(["c-newest"]);
  });

  it("shows no dot when there are no notices", () => {
    expect(computeUnread([], { kind: "ok", id: null }).hasUnread).toBe(false);
  });

  it("shows the dot for the shipped notices to someone who has seen none", () => {
    expect(computeUnread(NOTICES, { kind: "ok", id: null }).hasUnread).toBe(NOTICES.length > 0);
  });
});

describe("the dot's colour follows the unread notices' priority", () => {
  const NOTICES_BY_LEVEL = [
    { id: "c-newest", level: "info" as const },
    { id: "b-middle", level: "important" as const },
    { id: "a-oldest", level: "info" as const },
  ];

  it("is important when any unread notice is important", () => {
    expect(unreadLevel(NOTICES_BY_LEVEL, new Set(["c-newest", "b-middle"]))).toBe("important");
  });

  it("is info when every unread notice is info", () => {
    expect(unreadLevel(NOTICES_BY_LEVEL, new Set(["c-newest"]))).toBe("info");
  });

  it("is null when nothing is unread", () => {
    expect(unreadLevel(NOTICES_BY_LEVEL, new Set())).toBeNull();
  });
});
