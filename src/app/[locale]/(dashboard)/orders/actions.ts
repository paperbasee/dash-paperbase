"use server";

import { cookies } from "next/headers";
import { ORDERS_VIEW_COOKIE, ORDERS_VIEW_MAX_AGE_SECONDS, ordersViewFrom } from "@/lib/orders/orders-view";

/** Keeps the Orders page's view (Classic or Split) in this browser; the page is drawn again in it. */
export async function setOrdersView(formData: FormData): Promise<void> {
  const view = ordersViewFrom(String(formData.get("view") ?? ""));
  (await cookies()).set(ORDERS_VIEW_COOKIE, view, {
    path: "/",
    maxAge: ORDERS_VIEW_MAX_AGE_SECONDS,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}
