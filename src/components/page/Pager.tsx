"use client";

/**
 * The foot of a dashboard list: how many rows there are, how many a page holds, and how to get
 * to another one.
 *
 * One component for every list, so no page hand-rolls its own buttons again. It draws nothing
 * when there is nothing to page and no size worth changing.
 *
 * The shape is the one the owner chose (2026-11-12): the total on the left, and on the right
 * the rows-a-page picker beside plain chevrons and page numbers, the page being read filled in.
 * No first/last buttons -- page 1 and the last page are always among the numbers, so a second
 * way to reach them only crowded the row, and crowded it worst on a phone. No rule above it
 * either (owner, 2026-11-12): the page's own spacing is the separation it needs.
 *
 * `onPrefetch` is called when a button is hovered or focused, never on its own: a page nobody
 * is about to open costs the database nothing.
 */

import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useLocale, useTranslations } from "next-intl";

import { Select } from "@/components/ui/select";
import { toLocaleDigits } from "@/lib/locale-digits";
import { numberTextClass } from "@/lib/number-font";
import { PAGE_SIZES, compactPageButtons, pageButtons, type PageSize } from "@/lib/paging";
import { cn } from "@/lib/utils";

type PagerProps = {
  /** The page being read, as the server served it. */
  page: number;
  /** How many pages there are, at the current size. */
  pages: number;
  /** How many rows match, across every page. */
  count: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: PageSize) => void;
  onPrefetch?: (page: number) => void;
  /**
   * The narrow form for a side column (the Orders list, owner 2026-12-02): no "Total N", since the
   * page already says how many rows match, the size picker at the left and the page buttons at the
   * right end.
   */
  compact?: boolean;
  className?: string;
};

/** Every button in the row is this size, so the numbers and the chevrons line up. */
const SPOT = "inline-flex size-8 items-center justify-center rounded-full text-sm";

const STEP_CLASS = cn(
  SPOT,
  "text-muted-foreground transition-colors duration-[180ms] ease-in-out",
  "hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30",
  "disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
);

export function Pager({
  page,
  pages,
  count,
  pageSize,
  onPage,
  onPageSize,
  onPrefetch,
  compact = false,
  className,
}: PagerProps) {
  const locale = useLocale();
  const t = useTranslations("pager");
  const numClass = numberTextClass(locale);
  const digits = (value: number) => toLocaleDigits(String(value), locale);

  if (pages <= 1 && count <= PAGE_SIZES[0]) return null;

  // Compact keeps one line in a narrow column: smaller buttons, and five places at most.
  const spot = compact ? cn(SPOT, "size-7") : SPOT;

  const step = (target: number, label: string, icon: React.ReactNode, enabled: boolean) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!enabled}
      onClick={() => onPage(target)}
      onMouseEnter={enabled ? () => onPrefetch?.(target) : undefined}
      onFocus={enabled ? () => onPrefetch?.(target) : undefined}
      className={cn(STEP_CLASS, compact && "size-7")}
    >
      {icon}
    </button>
  );

  return (
    <nav
      aria-label={t("label")}
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3",
        compact && "@container flex-nowrap gap-x-3",
        className
      )}
    >
      {compact ? null : (
        <p className="text-sm text-muted-foreground">
          {t("totalLabel")}{" "}
          <span className={cn("font-semibold text-foreground", numClass)}>{digits(count)}</span>
        </p>
      )}

      {/* `ml-auto` sends the picker and the buttons to the right end. On a phone the picker
          finishes the first line with the total and the full-width button row wraps under it,
          centred; from sm up the three sit on one line. Compact: the picker stays at the left. */}
      <label
        className={cn("flex items-center gap-2 text-sm text-muted-foreground", compact ? "min-w-0" : "ml-auto")}
        title={compact ? t("perPage") : undefined}
      >
        {/* Compact: the words show while the column has room for them beside the buttons. */}
        {compact ? <span className="hidden truncate @[24rem]:inline">{t("perPage")}</span> : t("perPage")}
        <Select
          value={String(pageSize)}
          onChange={(event) => onPageSize(Number(event.target.value) as PageSize)}
          className={cn(
            "h-8 w-[72px] py-0 pl-2.5 text-sm",
            // Compact: the number alone in its box, with no arrow (owner, 2026-12-02).
            compact &&
              "w-12 shrink-0 pl-0 [&>svg]:hidden [&_[data-slot=select]]:px-0 [&_[data-slot=select]]:text-center [&_[data-slot=select]]:[text-align-last:center]",
            numClass
          )}
          aria-label={t("perPageAria")}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {digits(size)}
            </option>
          ))}
        </Select>
      </label>

      <div
        className={cn(
          "flex w-full items-center justify-center gap-0.5 sm:w-auto",
          // Compact: the picker starts the row at the left, and the buttons go to the right end.
          compact && "ml-auto w-auto shrink-0 justify-end"
        )}
      >
        {step(page - 1, t("previous"), <CaretLeft className="size-4" aria-hidden />, page > 1)}

        {(compact ? compactPageButtons : pageButtons)(page, pages).map((one, index) =>
          one === "gap" ? (
            <span key={`gap-${index}`} aria-hidden className={cn(spot, "text-muted-foreground")}>
              …
            </span>
          ) : (
            <button
              key={one}
              type="button"
              aria-current={one === page ? "page" : undefined}
              aria-label={t("goToPage", { page: digits(one) })}
              onClick={() => onPage(one)}
              onMouseEnter={() => onPrefetch?.(one)}
              onFocus={() => onPrefetch?.(one)}
              className={cn(
                spot,
                "transition-colors duration-[180ms] ease-in-out",
                one === page
                  ? "bg-foreground font-semibold text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                numClass
              )}
            >
              {digits(one)}
            </button>
          )
        )}

        {step(page + 1, t("next"), <CaretRight className="size-4" aria-hidden />, page < pages)}
      </div>
    </nav>
  );
}
