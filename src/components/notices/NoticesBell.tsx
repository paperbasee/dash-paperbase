"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SirenIcon } from "@phosphor-icons/react";
import NoticesPanel from "@/components/notices/NoticesPanel";
import { NAV_ICON_WEIGHT } from "@/components/sidebar/nav-icons";
import { getNotices, markNoticesOpened, noticesQueryMeta, type NoticeLevel } from "@/lib/api/notices";
import { dotLevel } from "@/lib/notices/unread";
import { noticesQueryKey } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const STALE_MS = 5 * 60 * 1000;

/** Glowing dot colours: red for an unread important notice, blue for normal only. */
const DOT: Record<NoticeLevel, { core: string; glow: string }> = {
  important: { core: "bg-red-500 shadow-[0_0_6px_2px_rgb(239_68_68/0.7)]", glow: "bg-red-500" },
  normal: { core: "bg-sky-500 shadow-[0_0_6px_2px_rgb(14_165_233/0.6)]", glow: "bg-sky-500" },
};

/**
 * The top bar's notices siren (desktop header and phone bar), beside Activities. Notices come
 * from the API (Django admin's Platform notifications). A glowing, pulsing dot while one is
 * unread, coloured by its level; opening the panel counts one open per notice for today, and a
 * notice opened its daily limit times is read until tomorrow.
 */
export default function NoticesBell({ className }: { className?: string }) {
  const tNotices = useTranslations("notices");
  const queryClient = useQueryClient();
  const { data: notices = [] } = useQuery({
    queryKey: noticesQueryKey,
    queryFn: getNotices,
    staleTime: STALE_MS,
    meta: noticesQueryMeta,
  });
  const [open, setOpen] = useState(false);
  /** Notices that were unread when the panel opened; kept until it closes. */
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(() => new Set());

  const opened = useMutation({
    mutationFn: markNoticesOpened,
    onSuccess: (fresh) => {
      // A notice this tab had not loaded yet is new to this person too.
      const known = new Set(notices.map((n) => n.public_id));
      const arrived = fresh.filter((n) => !known.has(n.public_id)).map((n) => n.public_id);
      if (arrived.length > 0) setNewIds((ids) => new Set([...ids, ...arrived]));
      queryClient.setQueryData(noticesQueryKey, fresh);
    },
  });

  const level = dotLevel(notices);

  const openPanel = useCallback(() => {
    setNewIds(new Set(notices.filter((n) => n.unread).map((n) => n.public_id)));
    setOpen(true);
    // Always: the answer is the list as it stands now, so the panel never shows an old one.
    opened.mutate();
  }, [notices, opened]);

  return (
    <>
      <button
        type="button"
        onClick={openPanel}
        aria-label={level ? tNotices("bellUnreadAria") : tNotices("bellAria")}
        className={cn(
          "relative inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <SirenIcon weight={NAV_ICON_WEIGHT} className="size-5" aria-hidden />
        {level ? (
          <span className="absolute right-1.5 top-1.5 flex size-2" aria-hidden>
            <span
              className={cn(
                "absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping",
                DOT[level].glow,
              )}
            />
            <span
              className={cn(
                "relative inline-flex size-2 rounded-full ring-2 ring-background",
                DOT[level].core,
              )}
            />
          </span>
        ) : null}
      </button>
      <NoticesPanel open={open} onOpenChange={setOpen} notices={notices} newIds={newIds} />
    </>
  );
}
