"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/** A small icon button that copies `value`, and says so for a moment. */
export function CopyIconButton({ value, label, className }: { value: string; label: string; className?: string }) {
  const t = useTranslations("orderPanel");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(id);
  }, [copied]);
  return (
    <button
      type="button"
      title={copied ? t("copied") : label}
      aria-label={copied ? t("copied") : label}
      onClick={() => void navigator.clipboard?.writeText(value).then(() => setCopied(true))}
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-ui text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
    </button>
  );
}
