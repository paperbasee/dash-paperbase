"use client";

import { X } from "lucide-react";

/** The × that closes the right side on a phone, where it covers the list: an open order, or the new order form. */
export function CloseButton({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={label}
      title={label}
      className="inline-flex size-9 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <X className="size-5" aria-hidden />
    </button>
  );
}
