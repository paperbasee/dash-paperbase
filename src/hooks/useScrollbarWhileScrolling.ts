"use client";

import { useEffect, type RefObject } from "react";

/** How long the bar stays after the last scroll. */
const SHOWN_AFTER_MS = 800;

/**
 * Marks a box `data-scrolling` while it scrolls and for a moment after, so a `.scrollbar-autohide`
 * bar shows only then (owner, 2026-12-02: the Orders list and its open order).
 */
export function useScrollbarWhileScrolling(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      box.setAttribute("data-scrolling", "");
      clearTimeout(timer);
      timer = setTimeout(() => box.removeAttribute("data-scrolling"), SHOWN_AFTER_MS);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      box.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
      box.removeAttribute("data-scrolling");
    };
  }, [ref]);
}
