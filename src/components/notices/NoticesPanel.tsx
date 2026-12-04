"use client";

import { useId, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { XIcon } from "lucide-react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Notice, NoticeLevel } from "@/lib/api/notices";
import { formatWhatsNewDate } from "@/lib/whats-new/unread";
import { cn } from "@/lib/utils";

const LEVEL_CHIP: Record<NoticeLevel, string> = {
  normal: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  important: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
};

const LEVEL_LABEL_KEY = {
  normal: "levelNormal",
  important: "levelImportant",
} as const satisfies Record<NoticeLevel, string>;

interface NoticesPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notices: readonly Notice[];
  newIds: ReadonlySet<string>;
}

/** The notices side panel: the same look as What's new, without a version footer. */
export default function NoticesPanel({ open, onOpenChange, notices, newIds }: NoticesPanelProps) {
  const tNotices = useTranslations("notices");
  const locale = useLocale();
  const lang = locale === "bn" ? "bn" : "en";
  const descriptionId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-describedby={descriptionId}
        className="z-[70] w-full gap-0 p-0 sm:max-w-md"
        onOpenAutoFocus={(event) => {
          // Land on the heading so screen readers announce the panel and the list reads in order.
          event.preventDefault();
          titleRef.current?.focus();
        }}
      >
        <SheetHeader className="shrink-0 gap-1 border-b border-border py-4 pl-4 pr-12">
          <SheetTitle ref={titleRef} tabIndex={-1} className="text-base outline-none">
            {tNotices("panelTitle")}
          </SheetTitle>
          <SheetDescription id={descriptionId} className="text-xs">
            {tNotices("panelDescription")}
          </SheetDescription>
          <SheetClose
            className="absolute right-4 top-4 rounded-xs p-1 text-muted-foreground opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label={tNotices("close")}
          >
            <XIcon className="size-4" aria-hidden />
          </SheetClose>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {notices.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {tNotices("empty")}
            </p>
          ) : (
            <ol className="divide-y divide-border">
              {notices.map((notice) => {
                const titleId = `${descriptionId}-${notice.public_id}`;
                return (
                  <li key={notice.public_id} className="px-4 py-4">
                    <article aria-labelledby={titleId}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex rounded-ui border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                            LEVEL_CHIP[notice.level],
                          )}
                        >
                          {tNotices(LEVEL_LABEL_KEY[notice.level])}
                        </span>
                        {newIds.has(notice.public_id) ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                            {tNotices("unreadMarker")}
                          </span>
                        ) : null}
                        <time dateTime={notice.date} className="ml-auto text-xs text-muted-foreground">
                          {formatWhatsNewDate(notice.date, locale)}
                        </time>
                      </div>
                      <h3 id={titleId} className="mt-2 text-sm font-medium text-foreground">
                        {notice.title[lang]}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {notice.message[lang]}
                      </p>
                    </article>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
