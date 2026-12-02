"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  ORDER_NOTE_MAX_LENGTH,
  type OrderNote,
  isOrderNoteChanged,
  orderNoteCharactersLeft,
  saveOrderNote,
} from "@/lib/orders/order-note";
import { notify } from "@/notifications";
import type { Order } from "@/types";

export type OrderNoteOrder = Pick<
  Order,
  "public_id" | "order_number" | "merchant_note" | "merchant_note_updated_at" | "merchant_note_updated_by"
>;

export type OrderNoteDraft = ReturnType<typeof useOrderNoteDraft>;

/**
 * The team's note on an order while it is being written: the words, whether they differ from what is
 * saved, and saving or removing it (with Undo). Written in place under the open order's Note heading
 * (owner, 2026-12-02: no pop-up).
 */
export function useOrderNoteDraft(order: OrderNoteOrder, { onSaved }: { onSaved: (note: OrderNote) => void }) {
  const t = useTranslations("orderNote");
  const format = useFormatter();
  const note = order.merchant_note ?? "";
  const [draft, setDraft] = useState(note);
  const [saving, setSaving] = useState(false);

  const changed = isOrderNoteChanged(draft, order.merchant_note);
  const left = orderNoteCharactersLeft(draft);
  const whoAndWhen =
    note && order.merchant_note_updated_at
      ? t("by", {
          name: order.merchant_note_updated_by ?? "",
          when: format.relativeTime(new Date(order.merchant_note_updated_at), new Date()),
        })
      : "";

  async function persist(text: string): Promise<boolean> {
    setSaving(true);
    try {
      const saved = await saveOrderNote(order.public_id, text);
      onSaved(saved);
      setDraft(saved.merchant_note ?? "");
      return true;
    } catch (error) {
      notify.error(error, { title: t("notSaved"), fallbackMessage: t("tryAgain") });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    if (await persist(draft)) notify.success(draft.trim() ? t("saved") : t("removed"));
  }

  async function remove() {
    const previous = note;
    if (!(await persist(""))) return;
    notify.success(t("removed"), {
      // Long enough to read it and change your mind.
      durationMs: 8000,
      action: {
        label: t("undo"),
        onClick: () => {
          saveOrderNote(order.public_id, previous)
            .then((restored) => {
              onSaved(restored);
              setDraft(restored.merchant_note ?? "");
            })
            .catch((error) => {
              notify.error(error, { title: t("notSaved"), fallbackMessage: t("tryAgain") });
            });
        },
      },
    });
  }

  return { draft, setDraft, saving, changed, left, whoAndWhen, hasNote: note.length > 0, save, remove };
}

/** The note's words, who wrote it and when (or "Only your team can see this."), Remove and Save. */
export function OrderNoteForm({ draft: d, orderNumber }: { draft: OrderNoteDraft; orderNumber: string }) {
  const t = useTranslations("orderNote");
  return (
    <div>
      <Textarea
        value={d.draft}
        maxLength={ORDER_NOTE_MAX_LENGTH}
        placeholder={t("placeholder")}
        aria-label={t("label", { orderNumber })}
        className="max-h-56 min-h-24 resize-none bg-input-surface text-base leading-relaxed md:text-sm"
        onChange={(event) => d.setDraft(event.target.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && d.changed && !d.saving) {
            event.preventDefault();
            void d.save();
          }
        }}
      />
      <div className="mt-2.5 flex min-h-9 items-center gap-2">
        <p className="min-w-0 flex-1 text-xs leading-snug text-muted-foreground">
          {d.whoAndWhen || t("teamOnly")}
          {d.left !== null ? <span className="tabular-nums"> · {t("left", { count: d.left })}</span> : null}
        </p>
        {d.hasNote ? (
          <button
            type="button"
            aria-label={t("remove")}
            title={t("remove")}
            disabled={d.saving}
            onClick={() => void d.remove()}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:hover:bg-rose-500/20 dark:hover:text-rose-200 md:size-8"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        ) : null}
        <Button type="button" size="sm" disabled={!d.changed || d.saving} onClick={() => void d.save()} className="shrink-0">
          {t("save")}
        </Button>
      </div>
    </div>
  );
}
