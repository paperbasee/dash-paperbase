"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { SirenIcon } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { NOTICES, type NoticeLevel } from "@/content/notices";
import NoticesPanel from "@/components/notices/NoticesPanel";
import { NOTICES_SEEN_EVENT, noticesStorageKey, unreadLevel } from "@/lib/notices/unread";
import {
  computeUnread,
  readLastSeen,
  writeLastSeen,
  type LastSeen,
} from "@/lib/whats-new/unread";
import { NAV_ICON_WEIGHT } from "@/components/sidebar/nav-icons";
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

/** Glowing dot colours: red for an unread important notice, blue for info only. */
const DOT: Record<NoticeLevel, { core: string; glow: string }> = {
  important: { core: "bg-red-500 shadow-[0_0_6px_2px_rgb(239_68_68/0.7)]", glow: "bg-red-500" },
  info: { core: "bg-sky-500 shadow-[0_0_6px_2px_rgb(14_165_233/0.6)]", glow: "bg-sky-500" },
};

/**
 * The top bar's notices siren (desktop header and phone bar), beside Activities. A glowing,
 * pulsing dot while a notice is unread, coloured by its priority; clicking opens the notices
 * panel and clears the dot.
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

  const dotLevel = useMemo(
    () => unreadLevel(NOTICES, computeUnread(NOTICES, toLastSeen(snapshot)).newIds),
    [snapshot],
  );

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
        aria-label={dotLevel ? tNotices("bellUnreadAria") : tNotices("bellAria")}
        className={cn(
          "relative inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <SirenIcon weight={NAV_ICON_WEIGHT} className="size-5" aria-hidden />
        {dotLevel ? (
          <span className="absolute right-1.5 top-1.5 flex size-2" aria-hidden>
            <span
              className={cn(
                "absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping",
                DOT[dotLevel].glow,
              )}
            />
            <span
              className={cn(
                "relative inline-flex size-2 rounded-full ring-2 ring-background",
                DOT[dotLevel].core,
              )}
            />
          </span>
        ) : null}
      </button>
      <NoticesPanel open={open} onOpenChange={setOpen} notices={NOTICES} newIds={newIds} />
    </>
  );
}
