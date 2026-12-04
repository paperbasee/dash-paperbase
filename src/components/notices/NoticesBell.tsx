"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NOTICES } from "@/content/notices";
import NoticesPanel from "@/components/notices/NoticesPanel";
import { NOTICES_SEEN_EVENT, noticesStorageKey } from "@/lib/notices/unread";
import {
  computeUnread,
  readLastSeen,
  writeLastSeen,
  type LastSeen,
} from "@/lib/whats-new/unread";
import { cn } from "@/lib/utils";

const getLocalStorage = () => window.localStorage;

/** Sentinel snapshot for unavailable storage; a primitive so useSyncExternalStore stays stable. */
const BLOCKED = Symbol("notices-storage-blocked");
type Snapshot = string | null | typeof BLOCKED;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(NOTICES_SEEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(NOTICES_SEEN_EVENT, onChange);
  };
}

function toLastSeen(snapshot: Snapshot): LastSeen {
  return snapshot === BLOCKED ? { kind: "blocked" } : { kind: "ok", id: snapshot };
}

/**
 * The top bar's notices bell (desktop header and phone bar), beside Activities. A green dot
 * while the newest notice is unread; clicking opens the notices panel and clears the dot.
 */
export default function NoticesBell({ className }: { className?: string }) {
  const tNotices = useTranslations("notices");
  const { meProfile, meProfileStatus } = useAuth();
  const userId = meProfileStatus === "ready" ? (meProfile?.public_id ?? null) : null;

  const snapshot = useSyncExternalStore<Snapshot>(
    subscribe,
    () => {
      const result = readLastSeen(getLocalStorage, userId, noticesStorageKey);
      return result.kind === "blocked" ? BLOCKED : result.id;
    },
    // Server render and hydration: no dot, so markup never depends on this browser's storage.
    () => BLOCKED,
  );

  const { hasUnread } = useMemo(() => computeUnread(NOTICES, toLastSeen(snapshot)), [snapshot]);

  const [open, setOpen] = useState(false);
  /** Notices that were unread when the panel opened; kept until it closes. */
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(() => new Set());

  const openPanel = useCallback(() => {
    setNewIds(computeUnread(NOTICES, toLastSeen(snapshot)).newIds);
    setOpen(true);

    const newest = NOTICES[0];
    if (newest && snapshot !== BLOCKED && snapshot !== newest.id) {
      if (writeLastSeen(getLocalStorage, userId, newest.id, noticesStorageKey)) {
        window.dispatchEvent(new Event(NOTICES_SEEN_EVENT));
      }
    }
  }, [snapshot, userId]);

  return (
    <>
      <button
        type="button"
        onClick={openPanel}
        aria-label={hasUnread ? tNotices("bellUnreadAria") : tNotices("bellAria")}
        className={cn(
          "relative inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <Bell className="size-5" aria-hidden />
        {hasUnread ? (
          <span
            className="absolute right-2 top-2 size-2 rounded-full bg-emerald-500 ring-2 ring-background"
            aria-hidden
          />
        ) : null}
      </button>
      <NoticesPanel open={open} onOpenChange={setOpen} notices={NOTICES} newIds={newIds} />
    </>
  );
}
