"use client";

import { useRef, useState } from "react";
import { TargetIcon, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Popover, Tooltip } from "radix-ui";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { OrderNote } from "@/lib/orders/order-note";
import { cn } from "@/lib/utils";
import type { Order } from "@/types";

import { OrderNoteForm, useOrderNoteDraft } from "./OrderNoteForm";

/** Under this the note opens as a sheet from the bottom, where a keyboard cannot hide it. */
const PHONE_QUERY = "(max-width: 767px)";

const FLOATING_CARD =
  "z-50 rounded-popover border border-border-subtle bg-popover text-popover-foreground [box-shadow:var(--shadow-popover)]";

type OrderNoteButtonProps = {
  order: Pick<
    Order,
    | "public_id"
    | "order_number"
    | "merchant_note"
    | "merchant_note_updated_at"
    | "merchant_note_updated_by"
  >;
  onSaved: (note: OrderNote) => void;
  className?: string;
};

/**
 * The team's one note on an order: a small icon that is faint while there is no note and
 * solid once there is, showing the note when pointed at and opening it when clicked.
 */
export function OrderNoteButton({ order, onSaved, className }: OrderNoteButtonProps) {
  const t = useTranslations("orderNote");
  const orderNumber = order.order_number;
  const note = order.merchant_note ?? "";
  const hasNote = note.length > 0;

  const [open, setOpen] = useState(false);
  const [surface, setSurface] = useState<"card" | "sheet">("card");
  const [peeking, setPeeking] = useState(false);
  // Esc means leave without saving, so the guard on unsaved words stands aside for it.
  const leaving = useRef(false);
  // Focus comes back to the icon when the note closes, which is not someone pointing at it.
  const skipPeek = useRef(false);

  const draft = useOrderNoteDraft(order, { onSaved, onPersisted: close });
  const { changed, left, whoAndWhen } = draft;

  function show() {
    draft.reset();
    setPeeking(false);
    setSurface(window.matchMedia(PHONE_QUERY).matches ? "sheet" : "card");
    setOpen(true);
  }

  function close() {
    skipPeek.current = true;
    leaving.current = false;
    draft.setNudged(false);
    setOpen(false);
  }

  function requestClose() {
    if (changed && !leaving.current) {
      draft.setNudged(true);
      return;
    }
    close();
  }

  function handleOpenChange(next: boolean) {
    if (next) show();
    else requestClose();
  }

  const form = <OrderNoteForm draft={draft} orderNumber={orderNumber} autoFocus />;

  const heading = (Title: "h2" | typeof SheetTitle) => (
    <div className="mb-2.5 flex items-center gap-2">
      <Title className="text-sm font-semibold text-foreground">{t("title")}</Title>
      <span className="text-xs text-muted-foreground tabular-nums">#{orderNumber}</span>
      {left !== null ? (
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {t("left", { count: left })}
        </span>
      ) : null}
      <button
        type="button"
        aria-label={t("close")}
        onClick={requestClose}
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
          left === null && "ml-auto"
        )}
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );

  return (
    // Everything here sits inside a clickable order row, and React carries clicks and keys
    // out of the pop-ups through it: stopped once, here, so none of them opens the order.
    <span
      className="contents"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Popover.Root open={open && surface === "card"} onOpenChange={handleOpenChange}>
        <Tooltip.Root
          delayDuration={120}
          open={hasNote && peeking && !open}
          onOpenChange={(next) => {
            if (next && skipPeek.current) {
              skipPeek.current = false;
              return;
            }
            setPeeking(next);
          }}
        >
          <Tooltip.Trigger asChild>
            <Popover.Trigger asChild>
              <button
                type="button"
                aria-label={
                  hasNote ? t("read", { orderNumber }) : t("add", { orderNumber })
                }
                onPointerEnter={() => {
                  skipPeek.current = false;
                }}
                onClick={() => {
                  // Popover.Trigger opens the card; a phone gets the sheet from `show`.
                  if (open && surface === "sheet") requestClose();
                }}
                className={cn(
                  "inline-flex size-10 shrink-0 items-center justify-center rounded-ui transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring md:size-7",
                  hasNote
                    ? "text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
                    : "text-muted-foreground/60 hover:bg-muted hover:text-foreground",
                  open && "bg-muted",
                  className
                )}
              >
                <TargetIcon
                  className={cn("size-4", hasNote && "fill-amber-400/25")}
                  strokeWidth={1.75}
                  aria-hidden
                />
              </button>
            </Popover.Trigger>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              side="right"
              align="center"
              sideOffset={6}
              collisionPadding={12}
              className={cn(FLOATING_CARD, "w-72 max-w-[calc(100vw-1.5rem)] px-3 py-2.5")}
            >
              <p className="line-clamp-3 text-sm leading-normal whitespace-pre-wrap">{note}</p>
              {whoAndWhen ? (
                <p className="mt-1.5 text-xs text-muted-foreground">{whoAndWhen}</p>
              ) : null}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            collisionPadding={12}
            onEscapeKeyDown={() => {
              leaving.current = true;
            }}
            className={cn(
              FLOATING_CARD,
              "w-[22rem] max-w-[calc(100vw-2rem)] p-3.5 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
            )}
          >
            {heading("h2")}
            {form}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <Sheet open={open && surface === "sheet"} onOpenChange={handleOpenChange}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          onEscapeKeyDown={() => {
            leaving.current = true;
          }}
          className="gap-0 rounded-t-xl px-4 pt-3 pb-5"
        >
          {heading(SheetTitle)}
          {form}
        </SheetContent>
      </Sheet>
    </span>
  );
}
